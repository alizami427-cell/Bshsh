#!/usr/bin/env python3
"""python3 scripts/test_qa_tools.py  - tes detect_beats pada envelope sintetis."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np
from qa_and_audio_tools import detect_beats

fps, n = 30, 300
hits = [30, 60, 90, 120, 180, 240]
env = np.full(n, 0.08)
for h in hits:
    for i in range(h, min(n, h + 12)):
        env[i] = max(env[i], (1.0 if h in (120, 240) else 0.6) * np.exp(-(i - h) / 3.0))
env[140:170] = 0.0  # hening
res = detect_beats(env.tolist(), fps)
print(res)
for h in hits:
    assert any(abs(b - h) <= 1 for b in res["beats"]), f"beat {h} tidak terdeteksi"
extras = [b for b in res["beats"] if not any(abs(b - h) <= 1 for h in hits)]
sil_end = res["silences"][0][1] if res["silences"] else -99
assert all(abs(b - sil_end) <= 2 for b in extras), f"false positive di luar akhir hening: {extras}"
assert any(abs(b - 120) <= 1 for b in res["strong"]) and any(abs(b - 240) <= 1 for b in res["strong"])
assert res["silences"] and res["silences"][0][0] <= 145 and res["silences"][0][1] >= 165
print("test_qa_tools: OK")

# ---------------- v3.3: compare ----------------
import json, shutil, subprocess, tempfile
from qa_and_audio_tools import find_issues, estimate_lag, _align, detect_content_box, compare_videos, render_report

rng = np.random.default_rng(0)
ref = 2.0 + rng.normal(0, 0.1, 300)
ours = ref.copy()
ours[40:71] = 0.2                       # freeze
ours[100] = 50.0                        # hard cut (ref halus)
ref[150] = 40.0                         # transisi referensi yang hilang di hasil
ref[180:201] = 0.3; ours[180:201] = 6.0  # gerak berlebih
iss = find_issues(ours, ref, 30.0)
kinds = {(i["kind"]) for i in iss}
assert {"freeze", "hard_cut", "missing_cut", "extra_motion"} <= kinds, kinds
fz = next(i for i in iss if i["kind"] == "freeze"); assert 38 <= fz["from"] <= 42 and 68 <= fz["to"] <= 72
assert next(i for i in iss if i["kind"] == "hard_cut")["from"] == 100
assert next(i for i in iss if i["kind"] == "missing_cut")["from"] == 150
assert find_issues(ref, ref, 30.0) == [], "identik harus tanpa temuan"

# estimate_lag: hasil terlambat 5 frame => L = +5
env = np.abs(rng.normal(0, 1, 400)) * (rng.random(400) > 0.8)
late = np.concatenate([np.zeros(5), env])[:400]
L, c = estimate_lag(late, env)
assert L == 5 and c > 0.95, (L, c)
L2, _ = estimate_lag(env, late); assert L2 == -5
o, r, r0 = _align(late, env, 5); assert len(o) == len(r) and np.allclose(o, r[: len(o)])

if shutil.which("ffmpeg"):
    with tempfile.TemporaryDirectory() as td:
        def sh(*a): subprocess.run(a, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        base = os.path.join(td, "base.mp4"); lb = os.path.join(td, "lb.mp4"); frz = os.path.join(td, "frz.mp4")
        sh("ffmpeg", "-y", "-f", "lavfi", "-i", "testsrc2=s=288x288:r=30:d=4", "-pix_fmt", "yuv420p", base)
        # letterbox 9:16 + header statis di area bar
        sh("ffmpeg", "-y", "-i", base, "-vf", "pad=288:512:0:112:black,drawbox=x=0:y=0:w=288:h=30:color=white:t=fill",
           "-pix_fmt", "yuv420p", lb)
        box = detect_content_box(lb)
        assert box and abs(box[1] - 112) <= 8 and abs(box[3] - 288) <= 16 and box[2] >= 280, box
        assert detect_content_box(base) is None
        # freeze 30 frame (45..74) pada salinan
        sh("ffmpeg", "-y", "-i", base, "-filter_complex",
           "[0:v]split=3[a][b][c];[a]trim=start_frame=0:end_frame=45,setpts=PTS-STARTPTS[a1];"
           "[b]trim=start_frame=45:end_frame=46,setpts=PTS-STARTPTS,loop=loop=29:size=1[b1];"
           "[c]trim=start_frame=75,setpts=PTS-STARTPTS[c1];[a1][b1][c1]concat=n=3:v=1[v]",
           "-map", "[v]", "-pix_fmt", "yuv420p", frz)
        same = compare_videos(base, base)
        assert same["issues_total"] == 0 and same["motion"]["corr"] > 0.99, same["issues"]
        bad = compare_videos(frz, base)
        fr = [i for i in bad["issues"] if i["kind"] == "freeze"]
        assert fr and 40 <= fr[0]["from"] + bad["r0"] <= 50, bad["issues"]
        assert "Gerak beku" in render_report(bad)
        # ref berletterbox vs hasil persegi: crop otomatis harus menyamakan rasio
        lbres = compare_videos(base, lb)
        assert abs(lbres["ref"]["aspect"] - 1.0) < 0.06 and not lbres["warnings"], lbres["warnings"]
print("v3.3 compare tests: OK")


# ---------- v3.4: audio rms_low, beats --band low, static auto-crop guard ----------
def _test_v34():
    import json, os, subprocess, tempfile
    import qa_and_audio_tools as qa
    with tempfile.TemporaryDirectory() as td:
        # 1. Video statis penuh -> detect_content_box harus mengembalikan None (tidak salah crop)
        static_v = os.path.join(td, "static.mp4")
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error",
             "-f", "lavfi", "-i", "color=c=black:s=160x120:d=2:r=30",
             "-f", "lavfi", "-i", "sine=frequency=90:duration=2",
             "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", static_v],
            check=True,
        )
        assert qa.detect_content_box(static_v) is None, "Video statis tidak boleh di-crop"

        # 2. audio harus menghasilkan rms_low, dan beats --band low harus berjalan mulus
        mp3_out = os.path.join(td, "a.mp3")
        wave_out = os.path.join(td, "wave.json")
        beats_out = os.path.join(td, "beats.json")
        qa.extract_audio_and_rms(static_v, mp3_out, wave_out, fps=30)
        with open(wave_out) as fh:
            w = json.load(fh)
        assert "rms_low" in w and len(w["rms_low"]) == len(w["rms"]), "rms_low hilang atau panjang beda"
        qa.main(["beats", wave_out, beats_out, "--band", "low"])
        with open(beats_out) as fh:
            b = json.load(fh)
        assert b.get("band") == "low", f"band harus low, dapat {b.get('band')}"
    print("v3.4 tests: OK")

_test_v34()

# ---------------- v3.5: selfcheck (analisis murni numpy) ----------------
from qa_and_audio_tools import analyze_selfcheck

rngs = np.random.default_rng(1)
N = 180
base_fr = np.zeros((N, 48, 48), dtype=np.float32)
for i in range(N):  # frame bertekstur + gerak halus
    base_fr[i] = 80 + 60 * np.sin((np.arange(48)[None, :] + 2 * i) / 5.0) + rngs.normal(0, 8, (48, 48))
base_fr = np.clip(base_fr, 0, 255)
clean = analyze_selfcheck(base_fr.astype(np.uint8), 30.0)
assert clean["issues"] == [], clean["issues"]

bad = base_fr.copy()
bad[60] = 128                       # frame rata mendadak (vanishing frame)
bad[100:102] = 2                    # kedipan gelap 2 frame
bad[130:] = bad[130]                # freeze dari f130 sampai akhir...
bad[150:] = base_fr[150:]           # ...berhenti di f150 (20 frame beku)
bad[40:55] = np.clip(255 - bad[40:55], 0, 255)  # hard cut ke versi inversi di f40, kembali di f55
bad_u8 = bad.astype(np.uint8)
got = analyze_selfcheck(bad_u8, 30.0)
kinds = {i["kind"] for i in got["issues"]}
assert {"blank_frame", "freeze", "spike"} <= kinds, (kinds, got["issues"])
# frame gelap rata (std~0) dilaporkan sebagai blank_frame; kedipan gelap bertekstur sebagai black_flash
assert sum(1 for i in got["issues"] if i["kind"] in ("blank_frame", "black_flash")) >= 2, got["issues"]
dim = base_fr.copy(); dim[100:102] = dim[100:102] * 0.04   # gelap tapi masih bertekstur lemah
dim_res = analyze_selfcheck(dim.astype(np.uint8), 30.0)
assert any(i["kind"] in ("blank_frame", "black_flash") and 98 <= i["from"] <= 102 for i in dim_res["issues"]), dim_res["issues"]
fz = next(i for i in got["issues"] if i["kind"] == "freeze"); assert 128 <= fz["from"] <= 133 and 146 <= fz["to"] <= 151, fz
# lonjakan selaras beat dikecualikan; jendela hening mengecualikan freeze
on = analyze_selfcheck(bad_u8, 30.0, beats=[40, 55], silences=[(125, 155)])
assert on["spikes_on_beat"] >= 2, on
assert not any(i["kind"] == "spike" and (38 <= i["from"] <= 42 or 53 <= i["from"] <= 57) for i in on["issues"]), on["issues"]  # lonjakan di beat dikecualikan
assert not any(i["kind"] == "freeze" for i in on["issues"]), on["issues"]                          # freeze di jendela hening dikecualikan
assert any(i["kind"] == "spike" and i["from"] in (100, 150) for i in on["issues"])                # lonjakan lain tetap dilaporkan
assert any(i["kind"] == "spike" and 38 <= i["from"] <= 42 for i in got["issues"])                 # tanpa beats, cut f40 dilaporkan
print("v3.5 selfcheck (numpy) tests: OK")

# ---------------- v3.5: lirik ----------------
from qa_and_audio_tools import parse_srt, parse_lrc, parse_json_lyrics, lyrics_to_frames, snap_lines_to_beats

srt = "1\n00:00:01,000 --> 00:00:03,000\nHalo dunia\n\n2\n00:00:03,500 --> 00:00:05,000\nBaris <i>kedua</i>\ntetap satu\n"
rows = parse_srt(srt)
assert len(rows) == 2 and rows[0]["start"] == 1.0 and rows[1]["text"] == "Baris kedua tetap satu", rows
lrc = "[ar:Seseorang]\n[00:01.00]Satu\n[00:02.50]Dua tiga\n[01:00.00]Akhir\n"
lr = parse_lrc(lrc)
assert [r["start"] for r in lr] == [1.0, 2.5, 60.0] and lr[0]["end"] == 2.5 and lr[2]["end"] == 63.0, lr
js = {"segments": [{"start": 0.5, "end": 2.0, "text": " Ayo pergi",
                    "words": [{"word": " Ayo", "start": 0.5, "end": 1.0}, {"word": " pergi", "start": 1.2, "end": 2.0}]}]}
jr = parse_json_lyrics(js)
assert jr[0]["words"][1]["text"] == "pergi"
fr = lyrics_to_frames(rows + [], 30.0)
assert fr[0]["start"] == 30 and fr[0]["end"] == 90 and fr[0]["words"][0]["start"] == 30
ws = fr[0]["words"]
assert ws[0]["end"] <= ws[1]["start"] + 1 and ws[-1]["end"] <= fr[0]["end"], ws   # kata dibagi proporsional dalam baris
fj = lyrics_to_frames(jr, 30.0, offset_s=0.1)
assert fj[0]["words"][0]["start"] == 18 and fj[0]["words"][1]["start"] == 39, fj
sn = snap_lines_to_beats(lyrics_to_frames(rows, 30.0), [32, 100], max_shift=3)
assert sn[0]["start"] == 32 and sn[0]["words"][0]["start"] >= 32 and sn[1]["start"] == 105, sn
print("v3.5 lyrics tests: OK")

# ---------------- v3.5: selfcheck e2e (butuh ffmpeg) ----------------
if shutil.which("ffmpeg"):
    from qa_and_audio_tools import selfcheck_video, render_selfcheck_report
    with tempfile.TemporaryDirectory() as td:
        def sh2(*a): subprocess.run(a, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        src = os.path.join(td, "src.mp4"); bad_mp4 = os.path.join(td, "bad.mp4")
        sh2("ffmpeg", "-y", "-f", "lavfi", "-i", "testsrc2=s=256x256:r=30:d=6", "-pix_fmt", "yuv420p", src)
        ok = selfcheck_video(src, 30.0)
        assert ok["total"] == 0, ok["issues"]
        # frame 90 jadi hitam penuh (blank/black flash) dan frame 120-149 beku
        sh2("ffmpeg", "-y", "-i", src, "-filter_complex",
            "[0:v]drawbox=x=0:y=0:w=256:h=256:color=black:t=fill:enable='between(n,90,90)'[a];"
            "[a][0:v]freezeframes=first=120:last=149:replace=120[v]", "-map", "[v]", "-pix_fmt", "yuv420p", bad_mp4)
        res = selfcheck_video(bad_mp4, 30.0, strips=1, strips_dir=os.path.join(td, "strips"))
        k = {i["kind"] for i in res["issues"]}
        assert ("blank_frame" in k or "black_flash" in k) and "freeze" in k, res["issues"]
        assert res["issues"][0].get("strip") and os.path.exists(res["issues"][0]["strip"])
        assert "Laporan QA Mandiri" in render_selfcheck_report(res)
    print("v3.5 selfcheck e2e tests: OK")
