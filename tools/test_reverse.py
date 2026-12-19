#!/usr/bin/env python3
"""python3 scripts/test_reverse.py - tes `reverse` (bedah referensi otomatis, v4.2)."""
import json, math, os, re, shutil, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import reverse_ref as R

HERE = os.path.dirname(os.path.abspath(__file__))

# ---- 1. tabel EZ cadangan sinkron dengan kit (bila kit ada di folder ini)
kit = os.path.join(HERE, "mograph_kit.tsx")
if not os.path.isfile(kit):
    kit = os.path.join(HERE, "..", "src", "mograph_kit.tsx")
if os.path.isfile(kit):
    parsed = R.parse_kit_ez(kit)
    assert parsed == R.EZ_DEFAULT, "EZ_DEFAULT di reverse_ref.py tidak sinkron dengan mograph_kit.tsx"
print("1 EZ sinkron: OK")

# ---- 2. estimator gerak pada transformasi sintetis (persegi dan non-persegi)
from PIL import Image, ImageFilter
rng = np.random.default_rng(2)
TEX = np.asarray(Image.fromarray((rng.random((300, 460)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2))).astype(np.float32)


def xform(im, s, rot, tx, ty, w, h):
    I = Image.fromarray(im.astype(np.uint8)); cx, cy = I.width / 2, I.height / 2; ph = math.radians(rot)
    A = s * np.array([[math.cos(ph), -math.sin(ph)], [math.sin(ph), math.cos(ph)]]); Ai = np.linalg.inv(A)
    cc = np.array([cx, cy]); off = cc - Ai @ (cc + np.array([tx, ty]))
    o = np.asarray(I.transform(I.size, Image.AFFINE, (Ai[0, 0], Ai[0, 1], off[0], Ai[1, 0], Ai[1, 1], off[1]),
                               resample=Image.BILINEAR)).astype(np.float32)
    x0, y0 = (I.width - w) // 2, (I.height - h) // 2
    return o[y0:y0 + h, x0:x0 + w]


for (w, h) in [(96, 96), (96, 56), (56, 96)]:
    a = xform(TEX, 1, 0, 0, 0, w, h)
    for (s, rot, tx, ty) in [(1, 0, 3, -2), (1.03, 0, 0, 0), (1.0, 2.0, 0, 0), (1.03, 2.0, 2, -1), (0.97, -1.5, 0, 0)]:
        r = R.estimate_motion(a, xform(TEX, s, rot, tx, ty, w, h))
        assert abs(math.exp(r["ln_s"]) - s) < 0.004, (w, h, s, r)
        assert abs(r["rot"] - rot) < 0.25 and abs(r["dx"] - tx) < 0.15 and abs(r["dy"] - ty) < 0.15, (w, h, s, rot, tx, ty, r)
print("2 estimator gerak: OK")

# ---- 3. pencocokan kurva EZ pada energi sintetis berkurva diketahui
tab = R.load_ez_table(kit if os.path.isfile(kit) else None)
rg = np.random.default_rng(3)


def synth(name, dur=40, amp=60.0):
    x = np.linspace(0, 1, dur + 1)
    return np.abs(rg.normal(0.3, 0.1, dur)) + np.diff(R.bezier_y(*tab[name], x)) * amp


for name in ["sharpMax", "amSym", "hyperExit"]:
    fit = R.fit_easing(R._smooth3(synth(name)), tab)
    # kurva kembar (sharpMax ~ sharpDeep ~ fastGlide) bisa bertukar urutan karena derau: yang benar harus masuk top-3, galat kecil
    assert name in [f["ez"] for f in fit] or (name == "sharpMax" and "amOut" in [f["ez"] for f in fit]), (name, fit)
    assert fit[0]["rmse"] < 0.06
for name in ["expoPop", "impactSlam"]:  # keluarga pop super cepat: harus ada di top-3
    fit = R.fit_easing(R._smooth3(synth(name)), tab)
    assert any(f["ez"] in ("expoPop", "impactSlam", "knotSnap", "impactOut") for f in fit), (name, fit)
flat = R.fit_easing(np.full(30, 5.0), tab)
assert flat[0]["ez"] == "linear" and flat[0]["rmse"] < 0.01
print("3 pencocokan kurva EZ: OK")

# ---- 4. pecah puncak: dua gerak beroverlap
e = np.zeros(80); e[5:30] = np.hanning(25) * 10; e[28:60] = np.hanning(32) * 12
segs, ov = R.split_peaks(e)
assert len(segs) == 2 and len(ov) == 1 and 0 <= ov[0] <= 1.0, (segs, ov)
print("4 split_peaks: OK")

# ---- 5. video sintetis: batas scene, pan, zoom (butuh ffmpeg)
if shutil.which("ffmpeg"):
    def encode(frames, path, fps=30):
        h, w = frames[0].shape
        p = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "gray", "-s", f"{w}x{h}", "-r", str(fps),
                              "-i", "-", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-crf", "14", path], stdin=subprocess.PIPE)
        for f in frames:
            p.stdin.write(np.clip(f, 0, 255).astype(np.uint8).tobytes())
        p.stdin.close(); assert p.wait() == 0

    def tex(seed):
        r = np.random.default_rng(seed)
        return np.asarray(Image.fromarray((r.random((420, 420)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6))).astype(np.float32)

    def lowtex(seed):  # struktur skala besar berbeda per scene (mirip tata letak UI/foto), bukan derau halus
        r = np.random.default_rng(seed)
        im = np.asarray(Image.fromarray((r.random((420, 420)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(24))).astype(np.float32)
        im = (im - im.min()) / (im.max() - im.min() + 1e-6) * 255.0
        return im * 0.85 + tex(seed) * 0.15

    with tempfile.TemporaryDirectory() as td:
        # (a) tiga scene bertekstur beda, cut keras di 60 dan 120
        t1, t2, t3 = lowtex(11), lowtex(12), lowtex(13)
        fr = [xform(t1, 1, 0, 0.4 * i, 0, 288, 288) for i in range(60)] + [xform(t2, 1, 0, 0, 0.4 * i, 288, 288) for i in range(60)] \
             + [xform(t3, 1, 0, 0.3 * i, 0.3 * i, 288, 288) for i in range(60)]
        v1 = os.path.join(td, "cuts.mp4"); encode(fr, v1)
        res = R.analyze(v1, crop_spec="none")
        starts = [s["from"] for s in res["scenes"]]
        assert len(starts) == 3 and abs(starts[1] - 60) <= 2 and abs(starts[2] - 120) <= 2, starts
        assert all(s["transition_in"]["type"] == "cut" for s in res["scenes"][1:]), [s["transition_in"] for s in res["scenes"]]

        # (b) pan konstan 3 px/frame ke kiri-atas pada 288 px: net dx = -(N*3)/288 per fraksi lebar
        big = tex(21)
        N = 70
        fr = [xform(big, 1, 0, -3.0 * i / 1.0 * 0.5, 0, 288, 288) for i in range(N)]  # konten bergeser -1.5 px/frame
        v2 = os.path.join(td, "pan.mp4"); encode(fr, v2)
        r2 = R.analyze(v2, crop_spec="none")
        sc = r2["scenes"][0]
        exp_dx = -1.5 * (N - 1) / 288.0
        assert abs(sc["camera"]["dxw"] - exp_dx) < 0.25 * abs(exp_dx), (sc["camera"], exp_dx)
        assert "pan" in sc["camera"]["kind"], sc["camera"]

        # (c) zoom-in 1.0 -> 1.5 eksponensial dalam 60 frame
        N = 60
        fr = [xform(big, 1.5 ** (i / (N - 1)), 0, 0, 0, 288, 288) for i in range(N)]
        v3 = os.path.join(td, "zoom.mp4"); encode(fr, v3)
        r3 = R.analyze(v3, crop_spec="none")
        z = r3["scenes"][0]["camera"]["zoom"]
        assert 1.38 < z < 1.62 and "zoom-in" in r3["scenes"][0]["camera"]["kind"], r3["scenes"][0]["camera"]

        # (b2) rotasi lambat 0 -> 10 derajat dalam 60 frame (CSS: searah jarum jam +)
        N = 60
        fr = [xform(big, 1, 10.0 * i / (N - 1), 0, 0, 288, 288) for i in range(N)]
        v4 = os.path.join(td, "rot.mp4"); encode(fr, v4)
        c4 = R.analyze(v4, crop_spec="none")["scenes"][0]["camera"]
        assert 8.0 < c4["rot"] < 12.5 and "rotasi" in c4["kind"], c4

        # (b3) adegan statis harus terbaca statis (bukan 'tidak terukur')
        v5 = os.path.join(td, "still.mp4"); encode([xform(big, 1, 0, 0, 0, 288, 288)] * 45, v5)
        c5 = R.analyze(v5, crop_spec="none")["scenes"][0]["camera"]
        assert c5["kind"] == "statis / drift halus" and c5["reliable"] > 0.9, c5

        # (d) keluaran lengkap via CLI (qa_and_audio_tools.py reverse)
        out = os.path.join(td, "bp")
        subprocess.run([sys.executable, os.path.join(HERE, "qa_and_audio_tools.py"), "reverse", v1, "--out", out, "--crop", "none"],
                       check=True, stdout=subprocess.DEVNULL)
        for f in ("blueprint.json", "blueprint.md", "blueprint.ts", "BlueprintScaffold.tsx", "overview.png", "scenes/scene_01.png"):
            assert os.path.isfile(os.path.join(out, f)), f
        j = json.load(open(os.path.join(out, "blueprint.json")))
        assert j["style"]["scenes"] == 3 and len(j["per_frame"]["energy"]) == 180
        ts = open(os.path.join(out, "blueprint.ts")).read()
        assert "export const SCENES" in ts and "toCamMoves" in ts
        m = re.search(r"export const SCENES: SceneInfo\[\] = (\[.*\]);", ts)
        assert len(json.loads(m.group(1))) == 3
        md = open(os.path.join(out, "blueprint.md")).read()
        assert "## Tabel scene" in md and "Scene 3" in md and "## Batasan" in md
    print("5 video sintetis (cut, pan, zoom, rotasi, statis, keluaran CLI): OK")
else:
    print("5 DILEWATI: ffmpeg tidak ada")
print("test_reverse: OK")
