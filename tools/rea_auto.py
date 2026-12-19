#!/usr/bin/env python3
"""REA - Reverse Engineering Auto (v4.3).

Satu perintah yang menjalankan seluruh siklus "bedah referensi -> bangun -> ukur -> perbaiki -> ulangi":

  python3 rea_auto.py ref.mp4 --out rea/                       # tahap 1-2: bedah + rencana bangun
  python3 rea_auto.py ref.mp4 --out rea/ --result hasil.mp4    # + ronde perbandingan (compare) dan rencana perbaikan
  python3 rea_auto.py ref.mp4 --out rea/ --project proj/       # + scaffold proyek Remotion, render, ronde otomatis
  (atau lewat: qa_and_audio_tools.py rea ref.mp4 ...)

Tahap:
  1. reverse   : blueprint (scene, transisi, kamera, kurva EZ, palet, beat). Dipakai ulang bila sudah ada (--redo untuk ulang).
  2. rencana   : REA.md berisi rencana bangun per scene (apa yang harus dibuat, fungsi kit, hal yang harus dibaca manual dari gambar).
  3. proyek    : (opsional, --project) scaffold lewat init_project.sh --reference bila folder belum ada.
  4. render    : (opsional) --render "<perintah dengan {out}>" atau render bawaan proyek (komposisi --comp, default Blueprint).
  5. ronde     : compare hasil vs referensi -> temuan dipetakan ke scene + resep kit, dibandingkan dengan ronde sebelumnya
                 (diperbaiki / bertahan / baru), lalu vonis: LOLOS | MEMBAIK | MACET | MEMBURUK | BERHENTI (batas ronde).
  6. loop      : jalankan lagi setelah memperbaiki kode; riwayat di rea_state.json, ringkasan terbaru di REA.md.

Kode keluar: 0 = LOLOS (atau tahap 1-2 saja), 2 = masih ada pekerjaan / berhenti, 1 = galat. Cocok untuk loop agen.

Yang DIOTOMATISKAN: pengukuran, pemetaan temuan ke scene + fungsi kit, pelacakan kemajuan antar ronde, render.
Yang TIDAK: menulis isi scene (teks, font, objek) dan keputusan estetika. Vonis LOLOS hanya berarti detektor gerak tidak
menemukan cacat berdampak; mata manusia di 30 fps tetap penentu akhir (prinsip 1 skill).
"""
from __future__ import annotations

import argparse
import glob
import hashlib
import json
import os
import shlex
import shutil
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import qa_and_audio_tools as qa  # noqa: E402
import reverse_ref as rv  # noqa: E402

VERSION = "4.3"
STATE_NAME = "rea_state.json"
REPORT_NAME = "REA.md"
TASKS_NAME = "rea_tasks.json"
MATCH_TOL_S = 0.5  # temuan ronde baru dianggap "sama" dengan ronde lama bila jenis sama dan waktunya berdekatan

_LABEL_W = {"TINGGI": 3.0, "SEDANG": 1.0, "RENDAH": 0.25}


# --------------------------------------------------------------------------------------
# Fungsi murni (diuji di test_rea.py)
# --------------------------------------------------------------------------------------
def scene_at(scenes: list, t: float) -> dict | None:
    """Scene blueprint yang mencakup detik `t` (referensi: t0 <= t < t1; t di akhir -> scene terakhir)."""
    if not scenes:
        return None
    for sc in scenes:
        if sc["t0"] <= t < sc["t1"]:
            return sc
    return scenes[-1] if t >= scenes[-1]["t1"] else scenes[0]


def nearest_boundary(scenes: list, t: float) -> tuple[dict | None, float]:
    """(scene yang dimasuki di batas terdekat, jarak detik). Batas = awal scene 2..N."""
    best, dist = None, 1e9
    for sc in scenes[1:]:
        d = abs(sc["t0"] - t)
        if d < dist:
            best, dist = sc, d
    return best, dist


def score_counts(counts: dict) -> float:
    return sum(_LABEL_W[k] * counts.get(k, 0) for k in _LABEL_W)


def count_labels(issues: list, total: int | None = None) -> dict:
    c = {"TINGGI": 0, "SEDANG": 0, "RENDAH": 0}
    for it in issues:
        c[it["label"]] += 1
    c["total"] = total if total is not None else len(issues)
    return c


def issue_delta(prev: list, cur: list, tol_s: float = MATCH_TOL_S) -> dict:
    """Bandingkan temuan dua ronde. Cocok bila `kind` sama dan interval waktu (diperlebar tol_s) beririsan."""
    used = set()
    persistent, new = [], []
    for it in cur:
        hit = None
        for j, p in enumerate(prev):
            if j in used or p["kind"] != it["kind"]:
                continue
            if it["t0"] - tol_s <= p["t1"] and p["t0"] - tol_s <= it["t1"]:
                hit = j
                break
        if hit is None:
            new.append(it)
        else:
            used.add(hit)
            persistent.append(it)
    fixed = [p for j, p in enumerate(prev) if j not in used]
    return {"fixed": fixed, "persistent": persistent, "new": new}


def decide_verdict(counts: dict, prev_counts: dict | None, history_verdicts: list, round_no: int,
                   max_rounds: int, pass_medium: int = 3) -> str:
    """LOLOS | BARU | MEMBAIK | MACET | MEMBURUK | BERHENTI.

    LOLOS: tanpa temuan TINGGI dan SEDANG <= pass_medium. BERHENTI: batas ronde tercapai atau MACET 2 ronde berturut-turut.
    """
    if counts["TINGGI"] == 0 and counts["SEDANG"] <= pass_medium:
        return "LOLOS"
    if prev_counts is None:
        v = "BARU"
    else:
        a, b = score_counts(counts), score_counts(prev_counts)
        v = "MEMBAIK" if a < b - 1e-9 else "MEMBURUK" if a > b + 1e-9 else "MACET"
    if v == "MACET" and history_verdicts and history_verdicts[-1] == "MACET":
        return "BERHENTI"
    if round_no >= max_rounds:
        return "BERHENTI"
    return v


def tasks_for_issue(it: dict, scenes: list, fps: float) -> dict:
    """Ubah satu temuan `compare` menjadi tugas konkret: scene, resep kit, dan saran."""
    t0, t1 = it["t0"], it["t1"]
    mid = 0.5 * (t0 + t1)
    sc = scene_at(scenes, mid)
    b_sc, b_dist = nearest_boundary(scenes, mid)
    kind = it["kind"]
    hints = []
    if sc:
        # resep scene yang relevan dengan jenis temuan
        rec = sc.get("recipes", [])
        if kind == "freeze":
            hints += [r for r in rec if r.startswith("Burst") or r.startswith("Gerak stabil")][:3]
        elif kind in ("hard_cut", "missing_cut"):
            pass
        elif kind == "extra_motion":
            hints += [r for r in rec if "statis" in r or "Kamera" in r][:2]
    tr_txt = None
    if kind in ("hard_cut", "missing_cut") and b_sc is not None and b_dist <= 0.35:
        tin = b_sc["transition_in"]
        tr_txt = f"batas blueprint terdekat: awal scene {b_sc['id']} ({b_sc['t0']:.2f}s), transisi referensi = {tin['type']}"
        hints += [r for r in b_sc.get("recipes", []) if r.startswith("Masuk")][:1]
    elif kind == "missing_cut":
        tr_txt = "tidak ada batas blueprint dalam 0,35s: kemungkinan peristiwa dalam scene (kilat/ganti objek); cek strip frame"
    elif kind == "hard_cut":
        tr_txt = "referensi tidak melompat di sini: lunakkan dengan layerCrossfade/whipTransition atau perbaiki boolean snap"
    if kind == "beat_miss":
        hints.append(f"Tambah respons di beat kuat frame {int(round(mid * fps))}: `beatPulse()`, `beatBloom()`, atau `impactShake()` (jebakan T: hanya beat kuat).")
    return {"kind": kind, "label": it["label"], "t0": t0, "t1": t1,
            "scene": sc["id"] if sc else None,
            "scene_window": [sc["t0"], sc["t1"]] if sc else None,
            "ours": it["ours"], "ref": it["ref"], "advice": qa._ADVICE[kind],
            "transition_note": tr_txt, "recipes": hints, "strip": it.get("strip")}


def fingerprint(path: str) -> str:
    """Sidik cepat file hasil (ukuran + hash 1 MB pertama dan terakhir) untuk mendeteksi 'hasil tidak berubah'."""
    size = os.path.getsize(path)
    h = hashlib.sha1(str(size).encode())
    with open(path, "rb") as fh:
        h.update(fh.read(1 << 20))
        if size > (2 << 20):
            fh.seek(-(1 << 20), os.SEEK_END)
            h.update(fh.read(1 << 20))
    return h.hexdigest()[:16]


# --------------------------------------------------------------------------------------
# State
# --------------------------------------------------------------------------------------
def load_state(out: str) -> dict:
    p = os.path.join(out, STATE_NAME)
    if os.path.isfile(p):
        with open(p, encoding="utf-8") as fh:
            return json.load(fh)
    return {"version": VERSION, "ref": None, "rounds": []}


def save_state(out: str, st: dict) -> None:
    with open(os.path.join(out, STATE_NAME), "w", encoding="utf-8") as fh:
        json.dump(st, fh, ensure_ascii=False, indent=1)


# --------------------------------------------------------------------------------------
# Laporan
# --------------------------------------------------------------------------------------
def render_build_plan(bp: dict) -> list:
    src, st = bp["source"], bp["style"]
    L = ["## Rencana bangun (dari blueprint)\n",
         f"- Referensi: `{src['file']}` {src['content_w']}x{src['content_h']} (konten), {src['duration']}s, {st['scenes']} scene, "
         f"rata-rata {st['avg_scene_s']}s/scene, transisi {st['transitions']}.",
         "- Urutan kerja: (1) beri nama/isi tiap scene dari `blueprint/overview.png` dan `blueprint/scenes/scene_XX.png` "
         "(teks, font, objek TIDAK diukur otomatis); (2) isi `SceneStub` di komposisi `Blueprint` satu per satu; "
         "(3) kunci cut/slam ke `BEATS`/`STRONG_BEATS`; (4) render lalu jalankan `rea` lagi dengan `--result`.\n",
         "| Scene | Waktu | Transisi masuk | Kamera | Isi (WAJIB diisi manual dari gambar) |", "|---|---|---|---|---|"]
    for sc in bp["scenes"]:
        tin = sc["transition_in"]["type"]
        L.append(f"| {sc['id']} | {sc['t0']:.2f}-{sc['t1']:.2f}s | {tin} | {sc['camera']['kind']} | `scenes/scene_{sc['id']:02d}.png` |")
    L.append("")
    for sc in bp["scenes"]:
        if not sc.get("recipes"):
            continue
        L.append(f"**Scene {sc['id']}** ({sc['t0']:.2f}-{sc['t1']:.2f}s):")
        L += [f"- {r}" for r in sc["recipes"][:6]]
        L.append("")
    return L


def render_round(r: dict, history: list) -> list:
    c = r["counts"]
    L = [f"## Ronde {r['round']}: **{r['verdict']}**\n",
         f"- Hasil: `{r['result']}` | temuan: TINGGI {c['TINGGI']}, SEDANG {c['SEDANG']}, RENDAH {c['RENDAH']} (total {c['total']})",
         f"- Korelasi gerak {r['metrics']['motion_corr']} | beat cocok {r['metrics']['beat_match_pct']}% | "
         f"offset audio {r['metrics']['lag_frames']} fr | hampir-diam hasil {r['metrics']['near_static_ours_pct']}% vs ref {r['metrics']['near_static_ref_pct']}%"]
    if r.get("delta"):
        d = r["delta"]
        L.append(f"- Dibanding ronde {r['round'] - 1}: {len(d['fixed'])} diperbaiki, {len(d['persistent'])} bertahan, {len(d['new'])} baru")
    for w in r.get("warnings", []):
        L.append(f"- PERINGATAN: {w}")
    L.append("")
    nxt = {"LOLOS": "Detektor tidak menemukan cacat berdampak. Tonton hasil di 30 fps berdampingan dengan referensi sebelum menyerahkan.",
           "BERHENTI": "Berhenti otomatis (batas ronde atau macet 2 ronde). Tinjau manual strip frame; mungkin sisa temuan adalah false positive "
                       "(adegan gelap dengan teks diketik tampak beku) atau butuh keputusan desain.",
           "MEMBURUK": "Skor memburuk dibanding ronde lalu: periksa perubahan terakhir (kemungkinan regresi) sebelum lanjut.",
           "MACET": "Skor tidak berubah: perbaikan terakhir tidak menyentuh temuan; kerjakan dari dampak TINGGI di bawah.",
           "MEMBAIK": "Skor membaik: lanjutkan dari temuan dampak tertinggi yang tersisa.",
           "BARU": "Ronde pertama: kerjakan dari dampak TINGGI."}[r["verdict"]]
    L.append(f"> {nxt}\n")
    if r["tasks"]:
        L.append("### Tugas perbaikan (urut dampak)\n")
    for i, t in enumerate(r["tasks"], 1):
        span = f"{t['t0']:.2f}s" if abs(t["t1"] - t["t0"]) < 0.05 else f"{t['t0']:.2f}-{t['t1']:.2f}s"
        scn = f"scene {t['scene']}" if t["scene"] else "scene ?"
        L.append(f"{i}. **[{t['label']}] {qa._KIND_ID[t['kind']]}** pada {span} ({scn}): hasil={t['ours']} vs referensi={t['ref']}")
        L.append(f"   - Saran: {t['advice']}")
        if t["transition_note"]:
            L.append(f"   - Blueprint: {t['transition_note']}")
        for h in t["recipes"]:
            L.append(f"   - Resep: {h}")
        if t.get("strip"):
            L.append(f"   - Strip frame (atas referensi, bawah hasil): {t['strip']}")
    if r.get("delta") and r["delta"]["fixed"]:
        L.append("\n### Sudah diperbaiki\n")
        for p in r["delta"]["fixed"]:
            L.append(f"- {qa._KIND_ID[p['kind']]} pada {p['t0']:.2f}s")
    return L


def render_history(rounds: list) -> list:
    L = ["## Riwayat ronde\n", "| Ronde | Vonis | TINGGI | SEDANG | RENDAH | Korelasi gerak | Beat cocok |", "|---|---|---|---|---|---|---|"]
    for r in rounds:
        c = r["counts"]
        L.append(f"| {r['round']} | {r['verdict']} | {c['TINGGI']} | {c['SEDANG']} | {c['RENDAH']} | "
                 f"{r['metrics']['motion_corr']} | {r['metrics']['beat_match_pct']}% |")
    L.append("")
    return L


def write_report(out: str, bp: dict, st: dict) -> str:
    L = [f"# REA: Reverse Engineering Auto (v{VERSION})\n",
         f"Referensi: `{st['ref']}` | folder kerja: `{out}`\n"]
    if st["rounds"]:
        L += render_history(st["rounds"])
        L += render_round(st["rounds"][-1], st["rounds"])
        L.append("")
    L += render_build_plan(bp)
    L.append("\n_Catatan: vonis dari detektor gerak global. Isi scene, tipografi, warna, dan hierarki visual dinilai mata manusia di 30 fps._")
    p = os.path.join(out, REPORT_NAME)
    with open(p, "w", encoding="utf-8") as fh:
        fh.write("\n".join(L) + "\n")
    return p


# --------------------------------------------------------------------------------------
# Tahap-tahap
# --------------------------------------------------------------------------------------
def stage_reverse(args, out: str) -> dict:
    bp_dir = os.path.join(out, "blueprint")
    bj = os.path.join(bp_dir, "blueprint.json")
    if os.path.isfile(bj) and not args.redo:
        print(f"[1/5] reverse: memakai blueprint yang ada ({bj}); --redo untuk mengulang")
        with open(bj, encoding="utf-8") as fh:
            return json.load(fh)
    print("[1/5] reverse: membedah referensi ...")
    ns = argparse.Namespace(**vars(args))
    ns.out = bp_dir
    return rv.run(ns)


def stage_project(args, out: str, bp: dict) -> str | None:
    """Pastikan proyek Remotion ada. Mengembalikan jalur proyek atau None."""
    if not args.project:
        return None
    proj = os.path.abspath(args.project)
    if os.path.isfile(os.path.join(proj, "package.json")):
        print(f"[3/5] proyek: memakai {proj}")
        return proj
    if os.path.exists(proj) and os.listdir(proj):
        sys.exit(f"Folder proyek {proj} sudah berisi file tetapi bukan proyek Remotion (tanpa package.json).")
    src = bp["source"]
    w, h = args.size.split("x") if args.size else (str(src["content_w"] // 2 * 2), str(src["content_h"] // 2 * 2))
    cmd = ["bash", os.path.join(HERE, "init_project.sh"), proj, "--fps", str(int(args.fps)), "--size", f"{w}x{h}",
           "--reference", os.path.abspath(args.video)]
    if not args.install:
        cmd.append("--no-install")
    audio = os.path.join(out, "audio.mp3")
    if _extract_audio(args.video, audio):
        cmd += ["--audio", audio]
    print("[3/5] proyek: scaffold lewat init_project.sh --reference ...")
    r = subprocess.run(cmd)
    if r.returncode != 0:
        sys.exit("init_project.sh gagal; lihat pesan di atas.")
    return proj


def _extract_audio(video: str, out_mp3: str) -> bool:
    if shutil.which("ffprobe") is None or shutil.which("ffmpeg") is None:
        return False
    pr = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_type",
                         "-of", "csv=p=0", video], capture_output=True, text=True)
    if "audio" not in pr.stdout:
        return False
    r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", video, "-vn", "-c:a", "libmp3lame", "-b:a", "192k", out_mp3])
    return r.returncode == 0 and os.path.isfile(out_mp3)


def stage_render(args, out: str, proj: str | None, round_no: int) -> str | None:
    """Jalankan render bila diminta. Mengembalikan jalur video hasil atau None bila tidak ada yang dirender."""
    rd = os.path.join(out, "rounds", f"round_{round_no:02d}")
    os.makedirs(rd, exist_ok=True)
    target = os.path.join(rd, "result.mp4")
    if args.render:
        cmd = args.render.replace("{out}", shlex.quote(target))
        print(f"[4/5] render: {cmd}")
        r = subprocess.run(cmd, shell=True, cwd=proj or os.getcwd())
        if r.returncode != 0 or not os.path.isfile(target):
            sys.exit(f"Render gagal (kode {r.returncode}) atau {target} tidak dibuat.")
        return target
    if proj and not args.result:
        if not os.path.isdir(os.path.join(proj, "node_modules")):
            print("[4/5] render DILEWATI: node_modules belum ada. Jalankan `npm install` di proyek (atau ulangi dengan --install).")
            return None
        auds = sorted(glob.glob(os.path.join(proj, "public", "audio.*")))
        if not auds:
            print("[4/5] render DILEWATI: public/audio.* tidak ada (referensi tanpa audio?). Pakai --render dengan perintah sendiri.")
            return None
        cmd = ["bash", "tools/render_and_mux.sh", "src/index.ts", args.comp, os.path.relpath(auds[0], proj), target]
        if args.gl:
            cmd += ["--gl", args.gl]
        if args.browser:
            cmd += ["--browser", args.browser]
        print(f"[4/5] render: {' '.join(shlex.quote(c) for c in cmd)}")
        r = subprocess.run(cmd, cwd=proj)
        if r.returncode != 0 or not os.path.isfile(target):
            sys.exit("Render proyek gagal; lihat pesan di atas (three.js: coba --gl swangle).")
        return target
    return None


def stage_round(args, out: str, bp: dict, st: dict, result: str) -> dict:
    n = len(st["rounds"]) + 1
    rd = os.path.join(out, "rounds", f"round_{n:02d}")
    os.makedirs(rd, exist_ok=True)
    print(f"[5/5] ronde {n}: compare {os.path.basename(result)} vs {os.path.basename(args.video)} ...")
    qa.check_deps(need_pillow=args.strips > 0)
    res = qa.compare_videos(result, args.video, args.fps, args.our_crop, args.ref_crop, "auto",
                            args.strips, os.path.join(rd, "strips"), args.top)
    report = qa.render_report(res)
    with open(os.path.join(rd, "compare.md"), "w", encoding="utf-8") as fh:
        fh.write(report)
    with open(os.path.join(rd, "compare.json"), "w", encoding="utf-8") as fh:
        json.dump(res, fh, default=lambda o: o.tolist() if hasattr(o, "tolist") else str(o), indent=1)
    issues = res["issues"]
    counts = count_labels(issues, res["issues_total"])
    prev = st["rounds"][-1] if st["rounds"] else None
    delta = issue_delta(prev["issues"], issues) if prev else None
    verdict = decide_verdict(counts, prev["counts"] if prev else None, [r["verdict"] for r in st["rounds"]],
                             n, args.max_rounds, args.pass_medium)
    b = res.get("beats") or {}
    rnd = {"round": n, "time": time.strftime("%Y-%m-%d %H:%M:%S"), "result": os.path.abspath(result),
           "fingerprint": fingerprint(result), "counts": counts, "verdict": verdict, "warnings": res["warnings"],
           "metrics": {"motion_corr": res["motion"]["corr"], "beat_match_pct": b.get("match_pct"),
                       "lag_frames": res["audio"]["lag_frames"], "near_static_ours_pct": res["motion"]["near_static_ours_pct"],
                       "near_static_ref_pct": res["motion"]["near_static_ref_pct"]},
           "issues": [{k: v for k, v in it.items() if k in ("kind", "label", "t0", "t1", "ours", "ref", "impact", "strip")} for it in issues],
           "delta": None if delta is None else {k: [{"kind": x["kind"], "t0": x["t0"], "t1": x["t1"]} for x in v] for k, v in delta.items()}}
    fps = float(bp["source"]["fps"])
    rnd["tasks"] = [tasks_for_issue(it, bp["scenes"], fps) for it in issues]
    return rnd


# --------------------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------------------
def add_arguments(p: argparse.ArgumentParser) -> None:
    rv.add_arguments(p)
    p.set_defaults(out="rea")
    for a in p._actions:  # video opsional agar `--status` tidak butuh referensi
        if a.dest == "video":
            a.nargs, a.required, a.default = "?", False, None
    p.add_argument("--redo", action="store_true", help="ulangi `reverse` walau blueprint sudah ada")
    p.add_argument("--result", help="video hasil untuk ronde perbandingan (tanpa ini dan tanpa render: hanya tahap 1-2)")
    p.add_argument("--project", help="folder proyek Remotion; dibuat lewat init_project.sh --reference bila belum ada")
    p.add_argument("--size", help="LEBARxTINGGI proyek baru (default: ukuran konten referensi, dibulatkan genap)")
    p.add_argument("--install", action="store_true", help="jalankan npm install saat membuat proyek baru")
    p.add_argument("--render", help="perintah render dengan placeholder {out} (dijalankan di folder proyek bila --project)")
    p.add_argument("--comp", default="Blueprint", help="komposisi untuk render bawaan proyek (default Blueprint)")
    p.add_argument("--gl", help="renderer OpenGL Chromium untuk render bawaan (mis. swangle)")
    p.add_argument("--browser", help="jalur Chromium/chrome-headless-shell untuk render bawaan")
    p.add_argument("--our-crop", default="auto"); p.add_argument("--ref-crop", default="auto")
    p.add_argument("--strips", type=int, default=5, help="strip frame untuk N temuan teratas per ronde (0 = mati)")
    p.add_argument("--top", type=int, default=15, help="jumlah temuan per ronde")
    p.add_argument("--max-rounds", type=int, default=6, help="berhenti otomatis setelah N ronde (default 6)")
    p.add_argument("--pass-medium", type=int, default=3, help="LOLOS bila tanpa TINGGI dan SEDANG <= N (default 3)")
    p.add_argument("--force", action="store_true", help="hitung ronde baru walau file hasil tidak berubah sejak ronde terakhir")
    p.add_argument("--status", action="store_true", help="tampilkan riwayat ronde dari folder --out lalu keluar")


def run(args) -> int:
    out = os.path.abspath(args.out)
    os.makedirs(out, exist_ok=True)
    if args.status:
        st = load_state(out)
        if not st["rounds"]:
            print("Belum ada ronde.")
            return 0
        print("\n".join(render_history(st["rounds"])))
        last = st["rounds"][-1]
        print(f"Terakhir: ronde {last['round']} = {last['verdict']}")
        return 0 if last["verdict"] == "LOLOS" else 2
    if not args.video or not os.path.isfile(args.video):
        sys.exit(f"Video referensi tidak ada: {args.video}")
    qa.check_deps(need_pillow=not args.no_strips)
    st = load_state(out)
    ref_abs = os.path.abspath(args.video)
    if st["ref"] and st["ref"] != ref_abs and st["rounds"] and not args.redo:
        sys.exit(f"Folder {out} sudah dipakai untuk referensi lain ({st['ref']}); pakai --out baru atau --redo.")
    st["ref"] = ref_abs
    bp = stage_reverse(args, out)
    print("[2/5] rencana: menyusun REA.md")
    proj = stage_project(args, out, bp)

    result = args.result
    if result and not os.path.isfile(result):
        sys.exit(f"Video hasil tidak ada: {result}")
    if not result:
        result = stage_render(args, out, proj, len(st["rounds"]) + 1)
    if not result:
        p = write_report(out, bp, st)
        save_state(out, st)
        print(f"\nTahap 1-2 selesai. Rencana bangun: {p}")
        print("Langkah berikut: isi scene, render, lalu jalankan lagi dengan --result hasil.mp4 (atau --project/--render untuk render otomatis).")
        return 0

    prev = st["rounds"][-1] if st["rounds"] else None
    if prev and not args.force and prev.get("fingerprint") == fingerprint(result):
        print(f"\nHasil tidak berubah sejak ronde {prev['round']} (sidik sama): ronde baru tidak dihitung. "
              "Perbaiki kode, render ulang, atau pakai --force.")
        write_report(out, bp, st)
        return 0 if prev["verdict"] == "LOLOS" else 2
    rnd = stage_round(args, out, bp, st, result)
    st["rounds"].append(rnd)
    save_state(out, st)
    with open(os.path.join(out, TASKS_NAME), "w", encoding="utf-8") as fh:
        json.dump({"round": rnd["round"], "verdict": rnd["verdict"], "tasks": rnd["tasks"]}, fh, ensure_ascii=False, indent=1)
    p = write_report(out, bp, st)
    c = rnd["counts"]
    print(f"\nRonde {rnd['round']}: {rnd['verdict']} | TINGGI {c['TINGGI']}, SEDANG {c['SEDANG']}, RENDAH {c['RENDAH']}")
    if rnd["delta"]:
        d = rnd["delta"]
        print(f"  dibanding ronde {rnd['round'] - 1}: {len(d['fixed'])} diperbaiki, {len(d['persistent'])} bertahan, {len(d['new'])} baru")
    print(f"  laporan: {p}\n  tugas  : {os.path.join(out, TASKS_NAME)}")
    return 0 if rnd["verdict"] == "LOLOS" else 2


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    add_arguments(ap)
    sys.exit(run(ap.parse_args(argv)))


if __name__ == "__main__":
    main()
