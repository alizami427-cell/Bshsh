#!/usr/bin/env python3
"""
Kinetic Mograph Audio & QA Tool (v4.3)

Subcommands:
  audio   <video> <out.mp3> <out.json> [--fps 30]   30 fps RMS envelope JSON (LiveWaveform & beat sync)
  sheet   <video> <out.png> [--fps 2] [--cols 8] [--rows 6]   contact sheet (alias: contact)
  metrics <video> [--fps 10] [--center 0.5] [--thresh 0.15]    near_static / mean_jerk, FULL + CENTER crop
  radar   <video> <ref>   [--fps 30]                           frozen dead-stop runs & jump spikes vs reference
  beats   <wave.json> <out.json> [--min-gap 0.2] [--k 1.0]     beat/onset frames + silences from the RMS JSON (v3.2)
  compare <video> <ref> [--out report.md] [--json r.json] [--strips N]   full output-vs-reference report (v3.3)
  selfcheck <video> [--beats beats.json] [--strips N] [--out report.md]  QA satu video TANPA referensi (v3.5)
  reverse <ref.mp4> [--out blueprint/] [--scenes N] [--sensitivity S]  bedah referensi otomatis -> blueprint.{json,md,ts} + scaffold (v4.2)
  rea     <ref.mp4> [--out rea/] [--result hasil.mp4 | --project proj/ | --render "cmd {out}"]  siklus otomatis bedah -> bangun -> ukur -> perbaiki (v4.3)
  lyrics  <lirik.srt|lrc|json> <out.json> [--fps 30] [--offset S] [--beats beats.json]  lirik -> frame (v3.5)

Metrics and radar are SECONDARY detectors. Human visual review at 30 fps comes first.
Requires: ffmpeg + ffprobe on PATH, numpy; radar also needs Pillow.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

try:
    import numpy as np
except ImportError:  # pragma: no cover
    sys.exit("numpy is required: pip install numpy")


def check_deps(need_pillow: bool = False) -> None:
    missing = [b for b in ("ffmpeg", "ffprobe") if shutil.which(b) is None]
    if missing:
        sys.exit(f"Missing required binaries on PATH: {', '.join(missing)}")
    if need_pillow:
        try:
            import PIL  # noqa: F401
        except ImportError:
            sys.exit("Pillow is required for radar: pip install pillow")


def _run(cmd, **kw):
    try:
        return subprocess.run(cmd, check=True, **kw)
    except subprocess.CalledProcessError as e:
        err = (e.stderr or b"").decode(errors="ignore")[-400:] if hasattr(e, "stderr") else ""
        sys.exit(f"Command failed: {' '.join(cmd[:3])} ...\n{err}")


def _pcm_to_rms(samples: np.ndarray, sr: int, fps: int):
    step = max(1, int(sr / fps))
    n_frames = max(1, len(samples) // step)
    rms = []
    for i in range(n_frames):
        chunk = samples[i * step : (i + 1) * step]
        rms.append(float(np.sqrt(np.mean(chunk**2))) if len(chunk) else 0.0)
    peak = max(rms) if rms else 1.0
    return [round(min(1.0, v / (peak + 1e-6)), 4) for v in rms]


def extract_audio_and_rms(video_path: str, out_mp3: str, out_json: str, fps: int = 30, lowpass_hz: int = 180):
    _run(
        ["ffmpeg", "-y", "-i", video_path, "-vn", "-c:a", "libmp3lame", "-b:a", "192k", out_mp3],
        stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
    )
    sr = 16000
    proc = _run(
        ["ffmpeg", "-i", out_mp3, "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"],
        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
    )
    norm = _pcm_to_rms(np.frombuffer(proc.stdout, dtype=np.float32), sr, fps)
    # Ekstrak juga pita frekuensi rendah (kick/bass <= lowpass_hz) agar deteksi beat lebih tahan terhadap vokal/pad
    proc_low = _run(
        ["ffmpeg", "-i", out_mp3, "-af", f"lowpass=f={lowpass_hz}", "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"],
        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
    )
    norm_low = _pcm_to_rms(np.frombuffer(proc_low.stdout, dtype=np.float32), sr, fps)
    with open(out_json, "w") as f:
        json.dump({"fps": fps, "frames": len(norm), "rms": norm, "rms_low": norm_low, "lowpass_hz": lowpass_hz}, f)
    print(f"Saved {out_mp3} & {out_json} ({len(norm)} frames @ {fps} fps, incl. rms_low <= {lowpass_hz}Hz)")


def make_contact_sheet(video_path: str, out_png: str, fps: float = 2, cols: int = 8, rows: int = 6):
    vf = f"fps={fps},scale=320:-1,tile={cols}x{rows}"
    _run(
        ["ffmpeg", "-y", "-i", video_path, "-vf", vf, "-frames:v", "1", out_png],
        stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
    )
    print(f"Saved contact sheet: {out_png} ({fps:g} fps, {cols}x{rows})")


def _compute_stats(frames: np.ndarray, thresh: float):
    diffs = np.mean(np.abs(frames[1:] - frames[:-1]), axis=(1, 2))
    near_static = float(np.mean(diffs < thresh) * 100.0)
    jerk = float(np.mean(np.abs(np.diff(diffs, n=2)))) if len(diffs) > 2 else 0.0
    return float(np.mean(diffs)), near_static, jerk


def measure_metrics(video_path: str, sample_fps: float = 10.0, center_ratio: float = 0.5, thresh: float = 0.15):
    size = 160
    vf = f"fps={sample_fps},scale={size}:{size},format=gray"
    proc = _run(
        ["ffmpeg", "-i", video_path, "-vf", vf, "-f", "rawvideo", "-"],
        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
    )
    frames = np.frombuffer(proc.stdout, dtype=np.uint8).reshape(-1, size, size).astype(np.float32)
    if len(frames) < 2:
        sys.exit("Video too short for metrics (need at least 2 sampled frames).")
    full_diff, full_static, full_jerk = _compute_stats(frames, thresh)

    # Center crop so drifting backgrounds / bottom waveforms cannot mask a static main subject
    margin = int(size * (1.0 - center_ratio) / 2.0)
    center_frames = frames[:, margin : size - margin, margin : size - margin]
    ctr_diff, ctr_static, ctr_jerk = _compute_stats(center_frames, thresh)

    print(
        f"[{video_path}] sample_fps={sample_fps:g} | frames={len(frames)} | thresh={thresh}\n"
        f"  FULL FRAME         : mean_diff={full_diff:.3f}, near_static={full_static:.2f}%, mean_jerk={full_jerk:.3f}\n"
        f"  CENTER ({int(center_ratio*100)}%x{int(center_ratio*100)}%) : mean_diff={ctr_diff:.3f}, near_static={ctr_static:.2f}%, mean_jerk={ctr_jerk:.3f}\n"
        "  NOTE: secondary detector only. Never add sin/cos wobble to chase near_static = 0%."
    )


def detect_spikes_and_freezes(video_path: str, ref_path: str, fps: int = 30) -> None:
    """30fps Motion Radar: frozen dead-stop runs & unnatural jump spikes vs reference."""
    from PIL import Image

    with tempfile.TemporaryDirectory() as td:
        rdir, odir = os.path.join(td, "ref"), os.path.join(td, "our")
        os.makedirs(rdir)
        os.makedirs(odir)
        for src, dst in [(ref_path, rdir), (video_path, odir)]:
            _run(
                ["ffmpeg", "-y", "-i", src, "-vf", f"fps={fps}", "-q:v", "4", os.path.join(dst, "f_%04d.jpg")],
                stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
            )

        def curve(d: str):
            fs = sorted(fn for fn in os.listdir(d) if fn.endswith(".jpg"))
            vals, prev = [], None
            for fn in fs:
                im = np.asarray(Image.open(os.path.join(d, fn)).convert("L").resize((144, 144)), dtype=np.float32)
                if prev is not None:
                    vals.append(float(np.mean(np.abs(im - prev))))
                prev = im
            return np.array(vals)

        mr, mo = curve(rdir), curve(odir)
        n = min(len(mr), len(mo))
        if n < 3:
            sys.exit("Not enough frames to compare.")
        if abs(len(mr) - len(mo)) > fps:
            print(f"WARNING: duration differs by {abs(len(mr) - len(mo))} frames; comparing the first {n} pairs only.")
        mr, mo = mr[:n], mo[:n]
        print(f"=== {fps}fps MOTION RADAR ({n} frame pairs) ===")
        print("--- FROZEN DEAD-STOP RUNS (our diff < 0.8 while REF moves > 1.2) ---")
        run_s = None
        found = False
        for f in range(n + 1):  # n+1 flushes a run that reaches the last frame
            moving_ok = f < n and mo[f] < 0.8
            if moving_ok:
                if run_s is None:
                    run_s = f
            else:
                if run_s is not None and (f - run_s) >= 4 and mr[run_s:f].mean() > 1.2:
                    found = True
                    print(f"  f{run_s:03d}-f{f-1:03d} ({f-run_s:2d}fr): OUR={mo[run_s:f].mean():.2f} | REF={mr[run_s:f].mean():.2f}")
                run_s = None
        if not found:
            print("  none")
        print("--- UNNATURAL JUMP SPIKES (not in REF) ---")
        found = False
        for f in range(1, n - 1):
            jump = mo[f] - 0.5 * (mo[f - 1] + mo[f + 1])
            if jump > 10.0 and mr[f] < mo[f] * 0.65:
                found = True
                print(f"  f{f:03d} ({f/fps:.2f}s): OUR={mo[f]:5.1f} vs REF={mr[f]:5.1f} (spike +{jump:4.1f})")
        if not found:
            print("  none")


def detect_beats(rms, fps: int = 30, min_gap_s: float = 0.2, k: float = 1.0, win_s: float = 1.0,
                 silence_thresh: float = 0.03, silence_min_s: float = 0.4, min_rel: float = 0.15):
    """Onset/beat detection from the per-frame RMS envelope (no audio decoding needed).

    Returns dict(fps, beats, strong, silences, bpm). `beats` are attack frames (+-1 fr),
    `strong` the top ~20% by onset strength (good cut / slam candidates), `silences` are
    [start, end] frame runs where a deliberate freeze is allowed (see anti-wobble rules).
    """
    x = np.log1p(20.0 * np.asarray(rms, dtype=np.float64))
    sm = np.convolve(np.pad(x, 1, mode="edge"), np.ones(3) / 3.0, mode="valid") if len(x) >= 3 else x
    onset = np.maximum(0.0, np.diff(sm, prepend=sm[0] if len(sm) else 0.0))
    w = max(3, int(win_s * fps))
    thr = np.array([
        onset[max(0, i - w): i + w + 1].mean() + k * onset[max(0, i - w): i + w + 1].std()
        for i in range(len(onset))
    ])
    min_gap = max(1, int(min_gap_s * fps))
    floor = min_rel * float(onset.max()) if len(onset) else 0.0  # abaikan onset <15% dari yang terkuat (mis. suara kembali setelah hening)
    peaks = []
    for i in range(1, len(onset) - 1):
        if onset[i] >= onset[i - 1] and onset[i] >= onset[i + 1] and onset[i] > thr[i] and onset[i] > max(1e-3, floor):
            if peaks and i - peaks[-1] < min_gap:
                if onset[i] > onset[peaks[-1]]:
                    peaks[-1] = i
            else:
                peaks.append(i)
    strong = []
    if peaks:
        cut = float(np.percentile([onset[i] for i in peaks], 80))
        strong = [i for i in peaks if onset[i] >= cut]
    silences, run = [], None
    arr = np.asarray(rms, dtype=np.float64)
    for i in range(len(arr) + 1):
        quiet = i < len(arr) and arr[i] < silence_thresh
        if quiet and run is None:
            run = i
        elif not quiet and run is not None:
            if i - run >= int(silence_min_s * fps):
                silences.append([run, i - 1])
            run = None
    bpm = None
    if len(peaks) >= 3:
        med = float(np.median(np.diff(peaks)))
        bpm = round(60.0 * fps / med, 1) if med > 0 else None
    return {"fps": fps, "beats": [int(i) for i in peaks], "strong": [int(i) for i in strong],
            "silences": silences, "bpm": bpm}


# =============================================================================
# compare (v3.3): bandingkan video hasil vs video referensi secara otomatis
# =============================================================================

def _probe(video: str) -> dict:
    out = _run(["ffprobe", "-v", "error", "-print_format", "json", "-show_streams", "-show_format", video],
               stdout=subprocess.PIPE, stderr=subprocess.PIPE).stdout
    j = json.loads(out)
    v = next((s for s in j["streams"] if s["codec_type"] == "video"), None)
    if v is None:
        sys.exit(f"No video stream in {video}")
    num, den = (str(v.get("r_frame_rate", "30/1")).split("/") + ["1"])[:2]
    fps = float(num) / float(den) if float(den) else 30.0
    return {"width": int(v["width"]), "height": int(v["height"]), "fps": fps,
            "duration": float(j["format"].get("duration", 0) or 0),
            "has_audio": any(s["codec_type"] == "audio" for s in j["streams"])}


def _gray_frames(video: str, fps: float, size: int = 144, crop=None) -> np.ndarray:
    vf = []
    if crop:
        x, y, w, h = crop
        vf.append(f"crop={w}:{h}:{x}:{y}")
    vf += [f"fps={fps}", f"scale={size}:{size}", "format=gray"]
    proc = _run(["ffmpeg", "-v", "error", "-i", video, "-vf", ",".join(vf), "-f", "rawvideo", "-"],
                stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    return np.frombuffer(proc.stdout, dtype=np.uint8).reshape(-1, size, size)


def _curve(frames: np.ndarray, chunk: int = 400) -> np.ndarray:
    out = []
    for s in range(0, max(0, len(frames) - 1), chunk):
        a = frames[s: s + chunk + 1].astype(np.int16)
        out.append(np.abs(a[1:] - a[:-1]).mean(axis=(1, 2)))
    return np.concatenate(out) if out else np.zeros(0)


def detect_content_box(video: str, samples: int = 48, probe_w: int = 192):
    """Cari area konten sebenarnya (x, y, w, h) lewat variasi temporal per baris/kolom.

    Letterbox hitam DAN elemen statis (header 'Edit by ...', badge pojok) punya variasi ~0,
    jadi otomatis terbuang. Mengembalikan None bila tidak ada yang perlu dipotong.
    """
    info = _probe(video)
    W, H = info["width"], info["height"]
    pw = probe_w
    ph = max(2, int(round(H * pw / W / 2)) * 2)
    fps_s = max(0.2, samples / max(info["duration"], 1.0))
    proc = _run(["ffmpeg", "-v", "error", "-i", video, "-vf", f"fps={fps_s},scale={pw}:{ph},format=gray",
                 "-f", "rawvideo", "-"], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    fr = np.frombuffer(proc.stdout, dtype=np.uint8).reshape(-1, ph, pw).astype(np.float32)
    if len(fr) < 4:
        return None
    sd = fr.std(axis=0)
    if float(np.percentile(sd, 90)) < 1.0:
        # Konten hampir diam; hindari auto-crop yang bisa memotong adegan
        return None

    def bounds(profile, n):
        thr = 0.15 * np.percentile(profile, 90)
        idx = np.where(profile > thr)[0]
        if len(idx) == 0:
            return 0, n
        a, b = int(idx[0]), int(idx[-1]) + 1
        if a / n < 0.04:      # abaikan pemangkasan sangat tipis
            a = 0
        if (n - b) / n < 0.04:
            b = n
        return a, b

    r0, r1 = bounds(sd.mean(axis=1), ph)
    c0, c1 = bounds(sd.mean(axis=0), pw)
    x, y = int(c0 * W / pw) // 2 * 2, int(r0 * H / ph) // 2 * 2
    w, h = int((c1 - c0) * W / pw) // 2 * 2, int((r1 - r0) * H / ph) // 2 * 2
    if w * h < 0.25 * W * H or (x == 0 and y == 0 and w >= W - 2 and h >= H - 2):
        return None
    return (x, y, w, h)


def _resolve_crop(spec: str, video: str):
    if spec in (None, "none"):
        return None
    if spec == "auto":
        return detect_content_box(video)
    try:
        x, y, w, h = (int(v) for v in spec.split(":"))
        return (x, y, w, h)
    except ValueError:
        sys.exit("--crop harus 'auto', 'none', atau x:y:w:h")


def rms_envelope(video: str, fps: float, sr: int = 16000):
    if not _probe(video)["has_audio"]:
        return None
    proc = _run(["ffmpeg", "-v", "error", "-i", video, "-vn", "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"],
                stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    s = np.frombuffer(proc.stdout, dtype=np.float32)
    step = max(1, int(sr / fps))
    n = len(s) // step
    if n < 2:
        return None
    rms = np.sqrt((s[: n * step].reshape(n, step) ** 2).mean(axis=1))
    return rms / (rms.max() + 1e-6)


def estimate_lag(ours, ref, max_lag: int = 45):
    """Lag L (frame) yang memaksimalkan korelasi ours[t+L] ~ ref[t]. L>0: hasil kita terlambat L frame."""
    best = (0, -2.0)
    for L in range(-max_lag, max_lag + 1):
        if L >= 0:
            a, b = ours[L:], ref
        else:
            a, b = ours, ref[-L:]
        n = min(len(a), len(b))
        if n < 30:
            continue
        a, b = a[:n], b[:n]
        if a.std() < 1e-9 or b.std() < 1e-9:
            continue
        c = float(np.corrcoef(a, b)[0, 1])
        if c > best[1]:
            best = (L, c)
    return best


def _align(ours, ref, lag: int):
    """Kembalikan (ours', ref', r0) yang sejajar; r0 = indeks frame referensi untuk elemen pertama."""
    if lag >= 0:
        o, r, r0 = ours[lag:], ref, 0
    else:
        o, r, r0 = ours, ref[-lag:], -lag
    n = min(len(o), len(r))
    return o[:n], r[:n], r0


def _runs(mask, min_len: int, merge_gap: int = 1):
    runs, start = [], None
    for i, m in enumerate(list(mask) + [False]):
        if m and start is None:
            start = i
        elif not m and start is not None:
            runs.append([start, i - 1])
            start = None
    merged = []
    for r in runs:
        if merged and r[0] - merged[-1][1] - 1 <= merge_gap:
            merged[-1][1] = r[1]
        else:
            merged.append(r)
    return [(a, b) for a, b in merged if b - a + 1 >= min_len]


def _impact_label(x: float) -> str:
    return "TINGGI" if x >= 1.0 else "SEDANG" if x >= 0.4 else "RENDAH"


def find_issues(ours, ref, fps: float, strong_beats=None):
    """Temuan gerak: freeze, extra_motion, hard_cut, missing_cut, beat_miss.

    `impact` ~ perkiraan detik yang terganggu (freeze = durasi; hard cut/missing cut/beat miss = nilai tetap kecil).
    Kurva = rata-rata |selisih piksel| antar frame (gray 144x144); satuan sama untuk ours & ref.
    """
    n = len(ours)
    issues = []
    for a, b in _runs(ours < 0.8, min_len=4):
        om, rm = float(ours[a:b + 1].mean()), float(ref[a:b + 1].mean())
        if rm > 1.2 and rm > 2.0 * max(om, 0.05):
            issues.append({"kind": "freeze", "from": a, "to": b, "impact": (b - a + 1) / fps,
                           "ours": round(om, 2), "ref": round(rm, 2)})
    for a, b in _runs((ours > 2.5) & (ref < 0.6), min_len=6, merge_gap=2):
        om, rm = float(ours[a:b + 1].mean()), float(ref[a:b + 1].mean())
        if om > 3.0 * max(rm, 0.05):
            issues.append({"kind": "extra_motion", "from": a, "to": b, "impact": 0.5 * (b - a + 1) / fps,
                           "ours": round(om, 2), "ref": round(rm, 2)})
    last_hc, last_mc = -99, -99
    for f in range(1, n - 1):
        jo = ours[f] - 0.5 * (ours[f - 1] + ours[f + 1])
        jr = ref[f] - 0.5 * (ref[f - 1] + ref[f + 1])
        near_ref = float(ref[max(0, f - 2): f + 3].max())
        near_our = float(ours[max(0, f - 3): f + 4].max())
        if jo > 10.0 and near_ref < 0.65 * ours[f] and f - last_hc > 5:
            last_hc = f
            issues.append({"kind": "hard_cut", "from": f, "to": f, "impact": 0.3 + 0.7 * min(1.0, jo / 60.0),
                           "ours": round(float(ours[f]), 1), "ref": round(near_ref, 1)})
        if jr > 10.0 and near_our < 0.4 * ref[f] and f - last_mc > 5:
            last_mc = f
            issues.append({"kind": "missing_cut", "from": f, "to": f, "impact": 0.4,
                           "ours": round(near_our, 1), "ref": round(float(ref[f]), 1)})
    if strong_beats:
        rmed, omed = float(np.median(ref)) + 1e-6, float(np.median(ours)) + 1e-6
        last = -99
        for b in strong_beats:
            if b < 2 or b >= n - 2 or b - last < 8:
                continue
            rp, op = float(ref[b - 2: b + 3].max()), float(ours[b - 2: b + 3].max())
            if rp > 2.5 * rmed and op < 0.4 * rp and op < 2.0 * omed + 0.5:
                last = b
                issues.append({"kind": "beat_miss", "from": b, "to": b, "impact": 0.2,
                               "ours": round(op, 1), "ref": round(rp, 1)})
    issues.sort(key=lambda d: (-d["impact"], d["from"]))
    return issues


def _smooth(x, k: int = 5):
    return np.convolve(np.pad(x, (k // 2, k // 2), mode="edge"), np.ones(k) / k, mode="valid") if len(x) >= k else x


def segment_table(ours, ref, fps: float, seconds: float = 2.0):
    seg = max(1, int(seconds * fps))
    rows = []
    for s in range(0, len(ours), seg):
        o, r = ours[s: s + seg], ref[s: s + seg]
        om, rm = float(o.mean()), float(r.mean())
        ratio = om / rm if rm > 1e-6 else (99.0 if om > 1e-6 else 1.0)
        flag = ("kurang gerak" if ratio < 0.5 and rm > 1.0 else "gerak berlebih" if ratio > 2.0 and om > 1.0 else "")
        rows.append({"t0": round(s / fps, 1), "t1": round(min(len(ours), s + seg) / fps, 1),
                     "ours": round(om, 2), "ref": round(rm, 2), "ratio": round(ratio, 2), "flag": flag})
    return rows


_ADVICE = {
    "freeze": "Gerak berhenti padahal referensi masih bergerak. Bedah momen itu di 30 fps, lalu isi dengan gerak yang hilang "
              "(longTail 38-118 fr atau overlap aditif add()); verifikasi dengan auditMotion().",
    "extra_motion": "Hasil bergerak saat referensi diam. Hapus gerak/osilasi yang tidak ada di referensi, atau tahan elemennya "
                    "(jeda boleh bila audio hening, lihat inSilence()).",
    "hard_cut": "Pergantian layar mendadak sementara referensi bertransisi halus. Pakai dissolve dengan dua layer tumpang tindih "
                "(layerCrossfade 6-9 fr) + beatBloom/garis cahaya, jangan unmount scene langsung.",
    "missing_cut": "Referensi punya transisi/whip di sini yang tidak ada di hasil. Tambahkan whip/zoom-through dengan velBlur() "
                   "dan kurva EZ.whipExit/hyperExit/ultraWhip.",
    "beat_miss": "Beat kuat di referensi punya respons visual (hit/denyut), hasil tidak. Kunci dengan snapToBeat(), beatPulse(), slamIn().",
}
_KIND_ID = {"freeze": "Gerak beku", "extra_motion": "Gerak berlebih", "hard_cut": "Hard cut",
            "missing_cut": "Transisi hilang", "beat_miss": "Beat tanpa respons"}


def make_strip(ours_video, ref_video, ours_crop, ref_crop, t0, dur, lag_s, out_png, cells: int = 8, size: int = 150):
    from PIL import Image
    rows = []
    for vid, crop, start in ((ref_video, ref_crop, t0), (ours_video, ours_crop, t0 + lag_s)):
        vf = []
        if crop:
            x, y, w, h = crop
            vf.append(f"crop={w}:{h}:{x}:{y}")
        vf += [f"fps={cells / max(dur, 0.2)}", f"scale={size}:{size}", f"tile={cells}x1"]
        tmp = out_png + ".tmp.png"
        _run(["ffmpeg", "-y", "-v", "error", "-ss", f"{max(0.0, start):.3f}", "-t", f"{dur:.3f}", "-i", vid,
              "-vf", ",".join(vf), "-frames:v", "1", tmp], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        rows.append(Image.open(tmp).convert("RGB"))
        os.remove(tmp)
    canvas = Image.new("RGB", (max(r.width for r in rows), sum(r.height for r in rows)), (20, 20, 20))
    y = 0
    for r in rows:
        canvas.paste(r, (0, y))
        y += r.height
    canvas.save(out_png)


def compare_videos(ours_video, ref_video, fps=30.0, our_crop="auto", ref_crop="auto", offset="auto",
                   strips=0, strips_dir="compare_strips", top=15):
    oi, ri = _probe(ours_video), _probe(ref_video)
    oc, rc = _resolve_crop(our_crop, ours_video), _resolve_crop(ref_crop, ref_video)
    ofr = _gray_frames(ours_video, fps, crop=oc)
    rfr = _gray_frames(ref_video, fps, crop=rc)
    oc_curve, rc_curve = _curve(ofr), _curve(rfr)

    def aspect(info, crop):
        return (crop[2] / crop[3]) if crop else info["width"] / info["height"]

    res = {"fps": fps, "ours": {"file": os.path.basename(ours_video), **oi, "crop": oc, "aspect": round(aspect(oi, oc), 3)},
           "ref": {"file": os.path.basename(ref_video), **ri, "crop": rc, "aspect": round(aspect(ri, rc), 3)},
           "warnings": []}
    if abs(res["ours"]["aspect"] / res["ref"]["aspect"] - 1) > 0.06:
        res["warnings"].append(f"Rasio area konten berbeda (hasil {res['ours']['aspect']} vs referensi {res['ref']['aspect']}): "
                               "gerak dibandingkan setelah diskalakan, hasil kurang presisi. Periksa --our-crop/--ref-crop.")
    if abs(oi["duration"] - ri["duration"]) > 0.5:
        res["warnings"].append(f"Durasi berbeda: hasil {oi['duration']:.2f}s vs referensi {ri['duration']:.2f}s.")

    oa, ra = rms_envelope(ours_video, fps), rms_envelope(ref_video, fps)
    lag, corr, beats_info = 0, None, None
    if oa is not None and ra is not None:
        L, c = estimate_lag(oa, ra)
        corr = round(c, 3)
        if offset == "auto":
            lag = L if (c > 0.8 and abs(L) <= 30) else 0
        else:
            lag = int(offset)
        if offset == "auto" and lag == 0 and c <= 0.8:
            res["warnings"].append(f"Audio tidak cukup mirip (korelasi {c:.2f}); sinkron tidak dikoreksi.")
        ob, rb = detect_beats(oa.tolist(), int(fps)), detect_beats(ra.tolist(), int(fps))
        ob_al = [b - lag for b in ob["beats"]]
        matched = sum(1 for b in rb["beats"] if any(abs(b - x) <= 2 for x in ob_al))
        beats_info = {"ref_beats": len(rb["beats"]), "ours_beats": len(ob["beats"]), "matched": matched,
                      "match_pct": round(100.0 * matched / max(1, len(rb["beats"])), 1), "bpm_ref": rb["bpm"],
                      "bpm_ours": ob["bpm"], "ref_strong": rb["strong"]}
    elif offset not in ("auto",):
        lag = int(offset)
    res["audio"] = {"corr": corr, "lag_frames": lag, "lag_seconds": round(lag / fps, 3)}
    res["beats"] = {k: v for k, v in (beats_info or {}).items() if k != "ref_strong"} or None

    o, r, r0 = _align(oc_curve, rc_curve, lag)
    strong = [b - r0 for b in (beats_info or {}).get("ref_strong", [])]
    issues = find_issues(o, r, fps, strong)
    for it in issues:
        it["label"] = _impact_label(it["impact"])
        it["t0"], it["t1"] = round((it["from"] + r0) / fps, 2), round((it["to"] + r0 + 1) / fps, 2)
    sm_o, sm_r = _smooth(o), _smooth(r)
    mc = float(np.corrcoef(sm_o, sm_r)[0, 1]) if len(o) > 10 and sm_o.std() > 1e-9 and sm_r.std() > 1e-9 else None
    res["motion"] = {"corr": None if mc is None else round(mc, 3), "pairs": len(o),
                     "near_static_ours_pct": round(float(np.mean(o < 0.15) * 100), 1),
                     "near_static_ref_pct": round(float(np.mean(r < 0.15) * 100), 1)}
    res["issues"] = issues[:top]
    res["issues_total"] = len(issues)
    res["segments"] = segment_table(o, r, fps)
    res["r0"] = r0
    if strips and issues:
        os.makedirs(strips_dir, exist_ok=True)
        res["strips"] = []
        for i, it in enumerate(issues[:strips], 1):
            t0 = max(0.0, it["t0"] - 0.2)
            dur = (it["t1"] - it["t0"]) + 0.4
            path = os.path.join(strips_dir, f"strip_{i:02d}_{it['kind']}_{it['t0']:.1f}s.png")
            make_strip(ours_video, ref_video, oc, rc, t0, max(0.6, dur), lag / fps, path)
            it["strip"] = path
            res["strips"].append(path)
    return res


def render_report(res: dict) -> str:
    o, r = res["ours"], res["ref"]
    L = []
    L.append("# Laporan Perbandingan: Hasil vs Referensi\n")
    L.append("## Ringkasan\n")
    L.append("| | Hasil | Referensi |\n|---|---|---|")
    L.append(f"| File | {o['file']} | {r['file']} |")
    L.append(f"| Resolusi / fps | {o['width']}x{o['height']} @ {o['fps']:g} | {r['width']}x{r['height']} @ {r['fps']:g} |")
    L.append(f"| Durasi | {o['duration']:.2f}s | {r['duration']:.2f}s |")
    L.append(f"| Area konten (crop) | {o['crop'] or 'penuh'} | {r['crop'] or 'penuh'} |")
    L.append(f"| Rasio konten | {o['aspect']} | {r['aspect']} |")
    a = res["audio"]
    if a["corr"] is not None:
        L.append(f"\n- Audio: korelasi {a['corr']}, offset {a['lag_frames']} frame ({a['lag_seconds']}s)"
                 + (" (hasil terlambat)" if a["lag_frames"] > 0 else " (hasil lebih awal)" if a["lag_frames"] < 0 else ""))
    b = res["beats"]
    if b:
        L.append(f"- Beat: {b['matched']}/{b['ref_beats']} beat referensi cocok (±2 frame, {b['match_pct']}%); "
                 f"BPM referensi {b['bpm_ref']}, hasil {b['bpm_ours']}")
    m = res["motion"]
    L.append(f"- Kemiripan kurva gerak (korelasi): {m['corr']} dari {m['pairs']} pasang frame")
    L.append(f"- Frame hampir-diam: hasil {m['near_static_ours_pct']}% vs referensi {m['near_static_ref_pct']}%")
    for w in res["warnings"]:
        L.append(f"- PERINGATAN: {w}")
    L.append(f"\n## Temuan ({res['issues_total']} total, menampilkan {len(res['issues'])} teratas)\n")
    if not res["issues"]:
        L.append("Tidak ada temuan gerak yang melewati ambang.\n")
    for i, it in enumerate(res["issues"], 1):
        span = f"{it['t0']:.2f}s" if it["from"] == it["to"] else f"{it['t0']:.2f}-{it['t1']:.2f}s"
        L.append(f"{i}. **[{it['label']}] {_KIND_ID[it['kind']]}** pada {span} "
                 f"(frame {it['from'] + res['r0']}-{it['to'] + res['r0']}): hasil={it['ours']} vs referensi={it['ref']}")
        L.append(f"   - Saran: {_ADVICE[it['kind']]}")
        if it.get("strip"):
            L.append(f"   - Strip frame (atas referensi, bawah hasil): {it['strip']}")
    L.append("\n## Energi gerak per 2 detik\n")
    L.append("| Waktu | Hasil | Referensi | Rasio | Catatan |\n|---|---|---|---|---|")
    for s in res["segments"]:
        L.append(f"| {s['t0']}-{s['t1']}s | {s['ours']} | {s['ref']} | {s['ratio']} | {s['flag']} |")
    L.append("\n_Catatan: ini detektor sekunder. Konfirmasi tiap temuan dengan menonton strip/frame 30 fps berdampingan; "
             "tingkat dampak (TINGGI >=1s, SEDANG >=0,4s) adalah perkiraan kasar._")
    return "\n".join(L) + "\n"


# ---------------- v3.5: selfcheck (QA tanpa referensi) ----------------

_SELF_KIND_ID = {
    "blank_frame": "Frame kosong/hampir rata di tengah gerak (vanishing frame)",
    "black_flash": "Kedipan gelap 1-3 frame",
    "spike": "Lonjakan 1 frame (snap / hard cut tak selaras beat)",
    "freeze": "Gerak beku (jeda mati V~0)",
}
_SELF_ADVICE = {
    "blank_frame": "Cek rotateY mendekati 90deg (pakai safeFlip), spring() dari scale(0) setelah beat-hit (pakai slamIn), "
                   "atau wrapper opaque yang menutup scene sebelum elemen baru muncul.",
    "black_flash": "Cek crossfade opacity = inP * (1 - outP) (jebakan 8) dan unmount scene lama sebelum kamera identik (jebakan 15). "
                   "Bila memang blackout artistik, abaikan.",
    "spike": "Cek boolean snap (jebakan 4 -> layerCrossfade), piecewise if/else (-> add() aditif), atau bocor frame antar scene (jebakan 2). "
             "Bila memang cut/flash yang disengaja, tambahkan --beats agar yang selaras beat dikecualikan.",
    "freeze": "Sambung dengan Additive Overlapping atau Long-Tail Sharp Easing; jalankan auditMotion() pada fungsi geraknya. "
              "Adegan gelap dengan teks diketik bisa tampak beku karena sedikit piksel berubah.",
}


def analyze_selfcheck(frames: np.ndarray, fps: float, beats=None, silences=None,
                      freeze_min: int = 8, spike_min: float = 10.0, spike_ratio: float = 6.0,
                      beat_tol: int = 2) -> dict:
    """Analisis satu video (frame gray N x H x W). Murni numpy sehingga mudah diuji.

    Mengembalikan {'issues': [...], 'spikes_on_beat': int, 'stats': {...}}.
    Temuan: blank_frame, black_flash, spike, freeze. 'impact' ~ perkiraan detik yang terganggu.
    """
    n = len(frames)
    if n < 6:
        return {"issues": [], "spikes_on_beat": 0, "stats": {"frames": n}}
    f32 = frames.astype(np.float32)
    lum = f32.mean(axis=(1, 2))
    sd = f32.std(axis=(1, 2))
    d = _curve(frames)  # d[i] = selisih frame i -> i+1
    beats = sorted(beats or [])
    silences = silences or []

    def near_beat(f):
        return any(abs(f - b) <= beat_tol for b in beats)

    def in_sil(f):
        return any(s <= f <= e for s, e in silences)

    issues = []
    # 1) frame kosong / rata mendadak (1-2 frame) di antara frame yang berisi
    flat = sd < 2.0
    for a, b in _runs(flat, min_len=1, merge_gap=0):
        if b - a + 1 > 2 or a < 3 or b > n - 4:
            continue
        before, after = float(sd[max(0, a - 3): a].mean()), float(sd[b + 1: b + 4].mean())
        if before > 12 and after > 12 and not near_beat(a):
            issues.append({"kind": "blank_frame", "from": a, "to": b, "impact": 1.0,
                           "detail": f"std piksel {float(sd[a:b+1].mean()):.1f} vs tetangga {before:.0f}/{after:.0f}"})
    # 2) kedipan gelap 1-3 frame
    dark = (lum < 0.35 * np.minimum(np.roll(lum, 3), np.roll(lum, -3))) & (lum < 25)
    for a, b in _runs(dark, min_len=1, merge_gap=0):
        if b - a + 1 > 3 or a < 4 or b > n - 5:
            continue
        around = min(float(lum[a - 3]), float(lum[min(n - 1, b + 3)]))
        if around > 40 and not any(i["from"] <= a <= i["to"] and i["kind"] == "blank_frame" for i in issues):
            issues.append({"kind": "black_flash", "from": a, "to": b, "impact": 0.8,
                           "detail": f"luminansi {float(lum[a:b+1].mean()):.0f} vs sekitar {around:.0f}"})
    # 3) lonjakan 1 frame; yang selaras beat dikecualikan (kemungkinan flash/cut yang disengaja)
    on_beat, last = 0, -99
    for i in range(1, len(d) - 1):
        nb = 0.5 * (d[i - 1] + d[i + 1])
        if d[i] > spike_min and d[i] > spike_ratio * max(nb, 1e-6) and i - last > 5:
            last = i
            f = i + 1  # frame tujuan lonjakan
            if near_beat(f) or near_beat(i):
                on_beat += 1
                continue
            issues.append({"kind": "spike", "from": f, "to": f, "impact": 0.3 + 0.7 * min(1.0, float(d[i]) / 60.0),
                           "detail": f"selisih {float(d[i]):.1f} vs tetangga {nb:.1f}"})
    # 4) freeze di tengah video (bukan 10 frame awal/akhir, bukan jendela hening)
    for a, b in _runs(d < 0.8, min_len=freeze_min):
        if a < 10 or b > len(d) - 10 or in_sil(a + 1) or in_sil(b + 1):
            continue
        issues.append({"kind": "freeze", "from": a + 1, "to": b + 1, "impact": (b - a + 1) / fps,
                       "detail": f"selisih rata-rata {float(d[a:b+1].mean()):.2f} selama {b - a + 1} frame"})
    for it in issues:
        it["label"] = _impact_label(it["impact"])
        it["t0"], it["t1"] = it["from"] / fps, it["to"] / fps
    issues.sort(key=lambda x: (-x["impact"], x["from"]))
    return {"issues": issues, "spikes_on_beat": on_beat,
            "stats": {"frames": n, "mean_diff": round(float(d.mean()), 3),
                      "near_static_pct": round(float(np.mean(d < 0.15) * 100), 2)}}


def make_issue_strip(video: str, issue: dict, fps: float, out_png: str, cells: int = 8) -> None:
    """Strip frame berwarna di sekitar temuan (maks. 8 sel), diurutkan waktu."""
    a, b = max(0, issue["from"] - 3), issue["to"] + 3
    span = max(cells, b - a + 1) / fps
    cell_fps = min(fps, cells / span)
    _run(["ffmpeg", "-y", "-v", "error", "-ss", f"{a / fps:.4f}", "-i", video,
          "-vf", f"fps={cell_fps:.4f},scale=180:-1,tile={cells}x1", "-frames:v", "1", out_png],
         stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def selfcheck_video(video: str, fps: float = 30.0, beats_json=None, strips: int = 0,
                    strips_dir: str = "selfcheck_strips", top: int = 15) -> dict:
    info = _probe(video)
    frames = _gray_frames(video, fps, size=144)
    beats, silences = None, None
    if beats_json:
        with open(beats_json) as fh:
            bj = json.load(fh)
        beats, silences = bj.get("beats"), bj.get("silences")
    res = analyze_selfcheck(frames, fps, beats, silences)
    res["file"] = os.path.basename(video)
    res["info"] = info
    res["total"] = len(res["issues"])
    res["issues"] = res["issues"][:top]
    if strips > 0 and res["issues"]:
        os.makedirs(strips_dir, exist_ok=True)
        for k, it in enumerate(res["issues"][:strips], 1):
            p = os.path.join(strips_dir, f"selfcheck_{k:02d}_{it['kind']}_f{it['from']}.png")
            make_issue_strip(video, it, fps, p)
            it["strip"] = p
    return res


def render_selfcheck_report(res: dict) -> str:
    i, s = res["info"], res["stats"]
    L = ["# Laporan QA Mandiri (tanpa referensi)\n",
         f"- File: {res['file']} | {i['width']}x{i['height']} @ {i['fps']:g} fps | {i['duration']:.2f}s",
         f"- Frame hampir-diam: {s.get('near_static_pct', 0)}% | rata-rata selisih {s.get('mean_diff', 0)}",
         f"- Lonjakan selaras beat (dikecualikan, kemungkinan disengaja): {res['spikes_on_beat']}",
         f"\n## Temuan ({res['total']} total, menampilkan {len(res['issues'])} teratas)\n"]
    if not res["issues"]:
        L.append("Tidak ada temuan yang melewati ambang.\n")
    for k, it in enumerate(res["issues"], 1):
        span = f"{it['t0']:.2f}s" if it["from"] == it["to"] else f"{it['t0']:.2f}-{it['t1']:.2f}s"
        L.append(f"{k}. **[{it['label']}] {_SELF_KIND_ID[it['kind']]}** pada {span} (frame {it['from']}-{it['to']}): {it['detail']}")
        L.append(f"   - Saran: {_SELF_ADVICE[it['kind']]}")
        if it.get("strip"):
            L.append(f"   - Strip frame: {it['strip']}")
    L.append("\n_Catatan: detektor sekunder. Tonton strip/frame 30 fps sebelum memperbaiki; "
             "blackout, flash, dan cut yang disengaja bisa muncul sebagai temuan._")
    return "\n".join(L) + "\n"


# ---------------- v3.5: lyrics (SRT / LRC / JSON -> frame) ----------------

def _ts_to_s(ts: str) -> float:
    ts = ts.strip().replace(",", ".")
    parts = ts.split(":")
    sec = 0.0
    for p in parts:
        sec = sec * 60 + float(p)
    return sec


def parse_srt(text: str):
    out = []
    for block in re.split(r"\n\s*\n", text.replace("\r\n", "\n").strip()):
        lines = [l for l in block.split("\n") if l.strip()]
        for idx, l in enumerate(lines):
            m = re.match(r"\s*([\d:.,]+)\s*-->\s*([\d:.,]+)", l)
            if m:
                body = " ".join(x.strip() for x in lines[idx + 1:])
                body = re.sub(r"<[^>]+>", "", body).strip()
                if body:
                    out.append({"text": body, "start": _ts_to_s(m.group(1)), "end": _ts_to_s(m.group(2))})
                break
    return out


def parse_lrc(text: str):
    rows = []
    for line in text.replace("\r\n", "\n").split("\n"):
        stamps = re.findall(r"\[(\d+:\d+(?:[.:]\d+)?)\]", line)
        if not stamps:
            continue
        body = re.sub(r"\[[^\]]*\]|<[^>]*>", "", line).strip()
        if not body:
            continue
        for st in stamps:
            rows.append({"text": body, "start": _ts_to_s(st)})
    rows.sort(key=lambda r: r["start"])
    for k, r in enumerate(rows):
        r["end"] = rows[k + 1]["start"] if k + 1 < len(rows) else r["start"] + 3.0
    return rows


def parse_json_lyrics(obj):
    segs = obj.get("segments") if isinstance(obj, dict) else obj
    if segs is None and isinstance(obj, dict) and "words" in obj:
        w = obj["words"]
        segs = [{"text": " ".join(x.get("word", x.get("text", "")).strip() for x in w),
                 "start": w[0]["start"], "end": w[-1]["end"], "words": w}] if w else []
    out = []
    for sg in segs or []:
        row = {"text": str(sg.get("text", "")).strip(), "start": float(sg["start"]), "end": float(sg["end"])}
        if sg.get("words"):
            row["words"] = [{"text": str(w.get("word", w.get("text", ""))).strip(),
                             "start": float(w["start"]), "end": float(w["end"])} for w in sg["words"]]
        if row["text"]:
            out.append(row)
    return out


def lyrics_to_frames(rows, fps: float = 30.0, offset_s: float = 0.0):
    """Baris dalam detik -> frame. Kata tanpa timing dibagi proporsional panjang karakter."""
    lines = []
    for r in rows:
        s = max(0, round((r["start"] + offset_s) * fps))
        e = max(s + 1, round((r["end"] + offset_s) * fps))
        words = r.get("words")
        if not words:
            toks = r["text"].split()
            weights = [len(t) + 1 for t in toks] or [1]
            total, acc, words = float(sum(weights)), 0.0, []
            dur = r["end"] - r["start"]
            for t, w in zip(toks, weights):
                ws = r["start"] + dur * acc / total
                acc += w
                words.append({"text": t, "start": ws, "end": r["start"] + dur * acc / total})
        fw = []
        for w in words:
            ws = min(max(s, round((w["start"] + offset_s) * fps)), e - 1)
            we = min(e, max(ws + 1, round((w["end"] + offset_s) * fps)))
            fw.append({"text": w["text"], "start": ws, "end": we})
        lines.append({"start": s, "end": e, "text": r["text"], "words": fw})
    lines.sort(key=lambda l: l["start"])
    return lines


def snap_lines_to_beats(lines, beats, max_shift: int = 3):
    """Geser awal baris/kata ke beat terdekat (maks max_shift frame) tanpa mengubah durasi total baris."""
    if not beats:
        return lines
    bs = sorted(beats)

    def snap(f):
        b = min(bs, key=lambda x: abs(x - f))
        return b if abs(b - f) <= max_shift else f
    for l in lines:
        ns = snap(l["start"])
        shift = ns - l["start"]
        if shift:
            l["start"] += shift
            for w in l["words"]:
                w["start"] = max(l["start"], w["start"] + shift)
                w["end"] = max(w["start"] + 1, w["end"] + shift)
            l["end"] = max(l["end"], l["words"][-1]["end"], l["start"] + 1)
    return lines


def convert_lyrics(path: str, fps: float = 30.0, offset_s: float = 0.0, beats_json=None, fmt: str = "auto"):
    with open(path, encoding="utf-8") as fh:
        raw = fh.read()
    ext = os.path.splitext(path)[1].lower()
    fmt = ext.lstrip(".") if fmt == "auto" else fmt
    if fmt == "srt":
        rows = parse_srt(raw)
    elif fmt == "lrc":
        rows = parse_lrc(raw)
    elif fmt == "json":
        rows = parse_json_lyrics(json.loads(raw))
    else:
        sys.exit(f"Format lirik tidak dikenal: {fmt} (pakai srt | lrc | json)")
    if not rows:
        sys.exit("Tidak ada baris lirik yang terbaca.")
    lines = lyrics_to_frames(rows, fps, offset_s)
    if beats_json:
        with open(beats_json) as fh:
            lines = snap_lines_to_beats(lines, json.load(fh).get("beats"))
    return {"fps": fps, "lines": lines}


def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    a = sub.add_parser("audio", help="extract mp3 + per-frame RMS JSON")
    a.add_argument("video"); a.add_argument("out_mp3"); a.add_argument("out_json")
    a.add_argument("--fps", type=int, default=30)

    s = sub.add_parser("sheet", aliases=["contact"], help="contact sheet PNG")
    s.add_argument("video"); s.add_argument("out_png")
    s.add_argument("--fps", type=float, default=2.0)
    s.add_argument("--cols", type=int, default=8); s.add_argument("--rows", type=int, default=6)

    m = sub.add_parser("metrics", help="near_static / mean_jerk (secondary detector)")
    m.add_argument("video")
    m.add_argument("--fps", type=float, default=10.0)
    m.add_argument("--center", type=float, default=0.5)
    m.add_argument("--thresh", type=float, default=0.15)

    r = sub.add_parser("radar", help="frozen runs & jump spikes vs reference")
    r.add_argument("video"); r.add_argument("ref")
    r.add_argument("--fps", type=int, default=30)

    b = sub.add_parser("beats", help="beat/onset frames from the RMS JSON made by `audio`")
    b.add_argument("wave_json"); b.add_argument("out_json")
    b.add_argument("--min-gap", type=float, default=0.2, help="minimum seconds between beats")
    b.add_argument("--k", type=float, default=1.0, help="threshold = local mean + k*std (higher = fewer beats)")
    b.add_argument("--band", choices=["full", "low"], default="full", help="full (default) atau low (kick/bass <=180Hz jika tersedia)")

    c = sub.add_parser("compare", help="laporan lengkap hasil vs referensi (crop otomatis, sinkron audio, temuan gerak)")
    c.add_argument("video", help="video hasil"); c.add_argument("ref", help="video referensi")
    c.add_argument("--fps", type=float, default=30.0)
    c.add_argument("--our-crop", default="auto", help="auto | none | x:y:w:h (area konten hasil)")
    c.add_argument("--ref-crop", default="auto", help="auto | none | x:y:w:h (area konten referensi, mis. buang letterbox)")
    c.add_argument("--offset", default="auto", help="auto | N frame (positif = hasil terlambat)")
    c.add_argument("--out", help="simpan laporan Markdown")
    c.add_argument("--json", dest="json_out", help="simpan hasil mentah sebagai JSON")
    c.add_argument("--strips", type=int, default=0, help="buat strip frame (ref atas, hasil bawah) untuk N temuan teratas")
    c.add_argument("--strips-dir", default="compare_strips")
    c.add_argument("--top", type=int, default=15, help="jumlah temuan ditampilkan")
    sc = sub.add_parser("selfcheck", help="QA satu video tanpa referensi: frame kosong, kedipan gelap, lonjakan, freeze")
    sc.add_argument("video")
    sc.add_argument("--fps", type=float, default=30.0)
    sc.add_argument("--beats", help="beats.json dari `beats`: lonjakan selaras beat dan jendela hening dikecualikan")
    sc.add_argument("--out", help="simpan laporan Markdown")
    sc.add_argument("--json", dest="json_out", help="simpan hasil mentah sebagai JSON")
    sc.add_argument("--strips", type=int, default=0, help="buat strip frame untuk N temuan teratas")
    sc.add_argument("--strips-dir", default="selfcheck_strips")
    sc.add_argument("--top", type=int, default=15)

    rv = sub.add_parser("reverse", help="bedah video referensi otomatis -> blueprint (scene, transisi, kamera, kurva EZ, palet, beat, kode)")
    import reverse_ref
    reverse_ref.add_arguments(rv)

    ra = sub.add_parser("rea", help="REA (Reverse Engineering Auto): bedah referensi -> rencana bangun -> render -> compare -> ronde perbaikan otomatis")
    import rea_auto
    rea_auto.add_arguments(ra)

    ly = sub.add_parser("lyrics", help="konversi lirik SRT/LRC/JSON (Whisper) ke JSON frame untuk lyricAt()")
    ly.add_argument("lyrics"); ly.add_argument("out_json")
    ly.add_argument("--fps", type=float, default=30.0)
    ly.add_argument("--offset", type=float, default=0.0, help="geser semua timing (detik, positif = lebih lambat)")
    ly.add_argument("--beats", help="beats.json: snap awal baris ke beat terdekat (maks 3 frame)")
    ly.add_argument("--format", choices=["auto", "srt", "lrc", "json"], default="auto")
    return ap


def main(argv=None) -> None:
    args = build_parser().parse_args(argv)
    if args.cmd not in ("beats", "lyrics", "reverse", "rea"):
        check_deps(need_pillow=(args.cmd == "radar" or (args.cmd == "compare" and args.strips > 0)))
    if args.cmd == "audio":
        extract_audio_and_rms(args.video, args.out_mp3, args.out_json, args.fps)
    elif args.cmd in ("sheet", "contact"):
        make_contact_sheet(args.video, args.out_png, args.fps, args.cols, args.rows)
    elif args.cmd == "metrics":
        measure_metrics(args.video, args.fps, args.center, args.thresh)
    elif args.cmd == "radar":
        detect_spikes_and_freezes(args.video, args.ref, args.fps)
    elif args.cmd == "compare":
        res = compare_videos(args.video, args.ref, args.fps, args.our_crop, args.ref_crop, args.offset,
                             args.strips, args.strips_dir, args.top)
        report = render_report(res)
        print(report)
        if args.out:
            with open(args.out, "w") as fh:
                fh.write(report)
        if args.json_out:
            with open(args.json_out, "w") as fh:
                json.dump(res, fh, default=lambda o: o.tolist() if hasattr(o, "tolist") else str(o), indent=1)
    elif args.cmd == "beats":
        with open(args.wave_json) as fh:
            wave = json.load(fh)
        series = wave.get("rms_low") if (args.band == "low" and "rms_low" in wave) else wave["rms"]
        if args.band == "low" and "rms_low" not in wave:
            print("WARNING: rms_low tidak ada di wave JSON; jatuh kembali ke pita full.", file=sys.stderr)
        res = detect_beats(series, wave.get("fps", 30), args.min_gap, args.k)
        res["band"] = args.band if (args.band == "low" and "rms_low" in wave) else "full"
        with open(args.out_json, "w") as fh:
            json.dump(res, fh)
        print(f"Saved {args.out_json} (band={res['band']}): {len(res['beats'])} beats ({len(res['strong'])} strong), "
              f"{len(res['silences'])} silences, bpm~{res['bpm']}")
    elif args.cmd == "selfcheck":
        res = selfcheck_video(args.video, args.fps, args.beats, args.strips, args.strips_dir, args.top)
        report = render_selfcheck_report(res)
        print(report)
        if args.out:
            with open(args.out, "w") as fh:
                fh.write(report)
        if args.json_out:
            with open(args.json_out, "w") as fh:
                json.dump(res, fh, default=lambda o: o.tolist() if hasattr(o, "tolist") else str(o), indent=1)
    elif args.cmd == "reverse":
        import reverse_ref
        reverse_ref.run(args)
    elif args.cmd == "rea":
        import rea_auto
        sys.exit(rea_auto.run(args))
    elif args.cmd == "lyrics":
        out = convert_lyrics(args.lyrics, args.fps, args.offset, args.beats, args.format)
        with open(args.out_json, "w", encoding="utf-8") as fh:
            json.dump(out, fh, ensure_ascii=False)
        print(f"Saved {args.out_json}: {len(out['lines'])} baris, "
              f"{sum(len(l['words']) for l in out['lines'])} kata @ {args.fps:g} fps")


if __name__ == "__main__":
    main()
