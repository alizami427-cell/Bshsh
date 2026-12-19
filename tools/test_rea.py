#!/usr/bin/env python3
"""python3 scripts/test_rea.py - tes `rea` (Reverse Engineering Auto, v4.3)."""
import json, math, os, shutil, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import rea_auto as A

HERE = os.path.dirname(os.path.abspath(__file__))


def iss(kind, t0, t1=None, label="TINGGI"):
    return {"kind": kind, "label": label, "t0": t0, "t1": t0 if t1 is None else t1, "ours": 0.1, "ref": 5.0, "impact": 1.0}


# ---- 1. scene_at / nearest_boundary
SC = [{"id": 1, "t0": 0.0, "t1": 2.0, "transition_in": {"type": "start"}, "recipes": ["Burst f3-20: `longTail(...)`."]},
      {"id": 2, "t0": 2.0, "t1": 4.0, "transition_in": {"type": "whip", "axis": "x", "width": 6}, "recipes": ["Masuk: whip (x) 6 fr: `whipTransition()`."]},
      {"id": 3, "t0": 4.0, "t1": 6.0, "transition_in": {"type": "cut"}, "recipes": []}]
assert A.scene_at(SC, 0.0)["id"] == 1 and A.scene_at(SC, 2.0)["id"] == 2 and A.scene_at(SC, 3.99)["id"] == 2
assert A.scene_at(SC, 6.5)["id"] == 3 and A.scene_at(SC, -1)["id"] == 1 and A.scene_at([], 1) is None
b, d = A.nearest_boundary(SC, 2.1)
assert b["id"] == 2 and abs(d - 0.1) < 1e-9
print("1 scene_at / nearest_boundary: OK")

# ---- 2. count_labels / score_counts
c = A.count_labels([iss("freeze", 1, 2), iss("hard_cut", 3, label="SEDANG"), iss("beat_miss", 4, label="RENDAH")], total=9)
assert c == {"TINGGI": 1, "SEDANG": 1, "RENDAH": 1, "total": 9}
assert abs(A.score_counts(c) - 4.25) < 1e-9
print("2 count_labels / score: OK")

# ---- 3. issue_delta: sama jenis + waktu berdekatan = bertahan; hilang = diperbaiki; baru = baru
prev = [iss("freeze", 2.0, 3.0), iss("hard_cut", 5.0), iss("beat_miss", 7.0, label="RENDAH")]
cur = [iss("freeze", 2.2, 3.1), iss("hard_cut", 9.0), iss("missing_cut", 5.0)]
d = A.issue_delta(prev, cur)
assert [x["kind"] for x in d["persistent"]] == ["freeze"]
assert sorted(x["kind"] for x in d["new"]) == ["hard_cut", "missing_cut"]
assert sorted(x["kind"] for x in d["fixed"]) == ["beat_miss", "hard_cut"]
d2 = A.issue_delta([], cur)
assert len(d2["new"]) == 3 and not d2["fixed"] and not d2["persistent"]
# satu temuan lama tidak boleh dicocokkan dua kali
d3 = A.issue_delta([iss("freeze", 2.0, 3.0)], [iss("freeze", 2.0, 2.5), iss("freeze", 2.6, 3.0)])
assert len(d3["persistent"]) == 1 and len(d3["new"]) == 1
print("3 issue_delta: OK")

# ---- 4. decide_verdict
z = {"TINGGI": 0, "SEDANG": 0, "RENDAH": 0, "total": 0}
h1 = {"TINGGI": 1, "SEDANG": 0, "RENDAH": 0, "total": 1}
h2 = {"TINGGI": 2, "SEDANG": 0, "RENDAH": 0, "total": 2}
s3 = {"TINGGI": 0, "SEDANG": 3, "RENDAH": 5, "total": 8}
s4 = {"TINGGI": 0, "SEDANG": 4, "RENDAH": 0, "total": 4}
assert A.decide_verdict(z, None, [], 1, 6) == "LOLOS"
assert A.decide_verdict(s3, None, [], 1, 6) == "LOLOS"            # SEDANG <= 3, tanpa TINGGI
assert A.decide_verdict(s4, None, [], 1, 6) == "BARU"
assert A.decide_verdict(h1, None, [], 1, 6) == "BARU"
assert A.decide_verdict(h1, h2, ["BARU"], 2, 6) == "MEMBAIK"
assert A.decide_verdict(h2, h1, ["BARU"], 2, 6) == "MEMBURUK"
assert A.decide_verdict(h1, h1, ["BARU"], 2, 6) == "MACET"
assert A.decide_verdict(h1, h1, ["BARU", "MACET"], 3, 6) == "BERHENTI"   # macet 2 ronde berturut-turut
assert A.decide_verdict(h1, h2, ["BARU"], 6, 6) == "BERHENTI"            # batas ronde
assert A.decide_verdict(z, h1, ["MACET", "MACET"], 9, 6) == "LOLOS"      # LOLOS selalu menang
assert A.decide_verdict(s4, s4, [], 2, 6, pass_medium=4) == "LOLOS"
print("4 decide_verdict: OK")

# ---- 5. tasks_for_issue: pemetaan ke scene + resep
t = A.tasks_for_issue(iss("freeze", 0.2, 1.0), SC, 30)
assert t["scene"] == 1 and any("longTail" in r for r in t["recipes"]) and t["advice"]
t = A.tasks_for_issue(iss("missing_cut", 2.05), SC, 30)
assert t["scene"] == 2 and "whip" in t["transition_note"] and any("whipTransition" in r for r in t["recipes"])
t = A.tasks_for_issue(iss("missing_cut", 3.0), SC, 30)
assert "tidak ada batas blueprint" in t["transition_note"]
t = A.tasks_for_issue(iss("hard_cut", 3.0, label="SEDANG"), SC, 30)
assert "referensi tidak melompat" in t["transition_note"]
t = A.tasks_for_issue(iss("beat_miss", 4.0, label="RENDAH"), SC, 30)
assert t["scene"] == 3 and any("beatPulse" in r for r in t["recipes"])
print("5 tasks_for_issue: OK")

# ---- 6. fingerprint berubah bila isi berubah
with tempfile.TemporaryDirectory() as td:
    a, b = os.path.join(td, "a.bin"), os.path.join(td, "b.bin")
    open(a, "wb").write(os.urandom(5000)); shutil.copy(a, b)
    assert A.fingerprint(a) == A.fingerprint(b)
    open(b, "ab").write(b"x")
    assert A.fingerprint(a) != A.fingerprint(b)
    big1, big2 = os.path.join(td, "c.bin"), os.path.join(td, "d.bin")
    data = bytearray(os.urandom(5 << 20)); open(big1, "wb").write(data)
    data[-10] ^= 0xFF; open(big2, "wb").write(data)
    assert A.fingerprint(big1) != A.fingerprint(big2)      # perubahan di ekor file terbaca
print("6 fingerprint: OK")

# ---- 7. e2e dengan video sintetis (butuh ffmpeg): reverse -> rencana -> ronde buruk -> ronde baik -> render otomatis
if shutil.which("ffmpeg"):
    from PIL import Image, ImageFilter

    def tex(seed, blur=1.6):
        r = np.random.default_rng(seed)
        return np.asarray(Image.fromarray((r.random((560, 560)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(blur))).astype(np.float32)

    def lowtex(seed):
        r = np.random.default_rng(seed)
        im = np.asarray(Image.fromarray((r.random((560, 560)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(24))).astype(np.float32)
        im = (im - im.min()) / (im.max() - im.min() + 1e-6) * 255.0
        return im * 0.85 + tex(seed) * 0.15

    def crop(im, dx, dy, w=288, h=288):
        x0, y0 = int(round(140 + dx)), int(round(140 + dy))
        return im[y0:y0 + h, x0:x0 + w]

    def encode(frames, path, fps=30):
        h, w = frames[0].shape
        p = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "gray", "-s", f"{w}x{h}", "-r", str(fps),
                              "-i", "-", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-crf", "14", path], stdin=subprocess.PIPE)
        for f in frames:
            p.stdin.write(np.clip(f, 0, 255).astype(np.uint8).tobytes())
        p.stdin.close(); assert p.wait() == 0

    T1, T2, T3 = lowtex(31), lowtex(32), lowtex(33)
    # tiga scene, pan cepat 3 px/frame; cut keras di 60 dan 120
    good = [crop(T1, 3.0 * i % 120, 0) for i in range(60)] + [crop(T2, 0, 3.0 * i % 120) for i in range(60)] \
        + [crop(T3, 2.0 * i % 100, 2.0 * i % 100) for i in range(60)]
    bad = list(good)
    for i in range(66, 112):          # beku 46 frame (1,5 detik) di tengah scene 2: referensi bergerak, hasil diam
        bad[i] = good[66]

    QA = [sys.executable, os.path.join(HERE, "qa_and_audio_tools.py")]

    def rea(*a):
        return subprocess.run(QA + ["rea"] + list(a), capture_output=True, text=True)

    with tempfile.TemporaryDirectory() as td:
        ref, vgood, vbad = (os.path.join(td, n) for n in ("ref.mp4", "good.mp4", "bad.mp4"))
        encode(good, ref); encode(good, vgood); encode(bad, vbad)
        out = os.path.join(td, "rea")
        common = ["--crop", "none", "--our-crop", "none", "--ref-crop", "none", "--strips", "1"]

        # tahap 1-2 saja
        r = rea(ref, "--out", out, *common)
        assert r.returncode == 0, r.stdout + r.stderr
        for f in ("blueprint/blueprint.json", "blueprint/BlueprintScaffold.tsx", "REA.md", "rea_state.json"):
            assert os.path.isfile(os.path.join(out, f)), f
        md = open(os.path.join(out, "REA.md")).read()
        assert "Rencana bangun" in md and "scenes/scene_03.png" in md and "WAJIB diisi manual" in md
        assert json.load(open(os.path.join(out, "rea_state.json")))["rounds"] == []

        # ronde 1: hasil dengan freeze -> exit 2, temuan dipetakan ke scene 2
        r = rea(ref, "--out", out, "--result", vbad, *common)
        assert r.returncode == 2, r.stdout + r.stderr
        st = json.load(open(os.path.join(out, "rea_state.json")))
        assert len(st["rounds"]) == 1 and st["rounds"][0]["verdict"] == "BARU", st["rounds"]
        tasks = json.load(open(os.path.join(out, "rea_tasks.json")))["tasks"]
        fz = [t for t in tasks if t["kind"] == "freeze"]
        assert fz and fz[0]["scene"] == 2 and fz[0]["label"] == "TINGGI", tasks
        assert os.path.isfile(os.path.join(out, "rounds", "round_01", "compare.md"))

        # hasil yang sama persis: tidak dihitung ronde baru
        r = rea(ref, "--out", out, "--result", vbad, *common)
        assert r.returncode == 2 and "tidak berubah" in r.stdout, r.stdout
        assert len(json.load(open(os.path.join(out, "rea_state.json")))["rounds"]) == 1

        # ronde 2: hasil diperbaiki -> LOLOS, exit 0, temuan freeze tercatat diperbaiki
        r = rea(ref, "--out", out, "--result", vgood, *common)
        assert r.returncode == 0, r.stdout + r.stderr
        st = json.load(open(os.path.join(out, "rea_state.json")))
        assert [x["verdict"] for x in st["rounds"]] == ["BARU", "LOLOS"], st["rounds"]
        assert any(p["kind"] == "freeze" for p in st["rounds"][1]["delta"]["fixed"]), st["rounds"][1]["delta"]
        md = open(os.path.join(out, "REA.md")).read()
        assert "Riwayat ronde" in md and "LOLOS" in md and "Sudah diperbaiki" in md

        # --status membaca riwayat tanpa referensi
        r = rea("--out", out, "--status")
        assert r.returncode == 0 and "LOLOS" in r.stdout, r.stdout + r.stderr

        # referensi lain di folder yang sama ditolak
        r = rea(vbad, "--out", out, *common)
        assert r.returncode != 0 and "referensi lain" in (r.stdout + r.stderr)

        # --render: perintah render sendiri ({out} diganti jalur ronde)
        out2 = os.path.join(td, "rea2")
        r = rea(ref, "--out", out2, "--render", f"cp {vgood} {{out}}", *common)
        assert r.returncode == 0, r.stdout + r.stderr
        st2 = json.load(open(os.path.join(out2, "rea_state.json")))
        assert st2["rounds"][0]["verdict"] == "LOLOS" and os.path.isfile(os.path.join(out2, "rounds", "round_01", "result.mp4"))

        # render gagal -> galat jelas, tanpa ronde palsu
        out3 = os.path.join(td, "rea3")
        r = rea(ref, "--out", out3, "--render", "false", *common)
        assert r.returncode != 0 and "Render gagal" in (r.stdout + r.stderr)
        assert not json.load(open(os.path.join(out3, "rea_state.json")))["rounds"] if os.path.isfile(os.path.join(out3, "rea_state.json")) else True
    print("7 e2e (reverse, rencana, ronde buruk/baik, delta, status, --render): OK")
else:
    print("7 DILEWATI: ffmpeg tidak ada")
print("test_rea: OK")
