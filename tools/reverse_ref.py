#!/usr/bin/env python3
"""Reference Video Reverse Engineering otomatis (v4.2).

Bedah video referensi menjadi "blueprint" yang bisa langsung dipakai membuat ulang gaya geraknya di Remotion:

  python3 reverse_ref.py ref.mp4 --out blueprint/        (atau: qa_and_audio_tools.py reverse ref.mp4 --out blueprint/)

Keluaran di folder --out:
  blueprint.json          data lengkap (scene, transisi, kamera, burst gerak + kurva EZ terdekat, palet, beat, kurva per frame)
  blueprint.md            laporan bedah berbahasa Indonesia + resep implementasi per scene (fungsi kit)
  blueprint.ts            data siap-impor untuk Remotion (SCENES, BEATS, CAM_MOVES, toCamMoves)
  BlueprintScaffold.tsx   komposisi kerangka: tiap scene pada frame yang benar + kamera hasil ukur + denyut beat
  overview.png, scenes/   kontak sheet satu frame per scene dan strip 8 frame per scene (untuk dibaca/dilihat agen)

Yang diukur otomatis: batas scene + jenis transisi (cut / whip / fade / dissolve), gerak kamera global
(translasi, zoom, rotasi), lonjakan gerak (burst) dan kurva easing EZ yang paling mirip, palet dan kecerahan,
beat audio + kecocokan batas scene dengan beat. Yang TIDAK diukur: isi teks, font, bentuk objek (baca overview.png).
Semua angka adalah perkiraan; konfirmasi dengan `compare` setelah scaffold dibangun.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import shutil
import subprocess
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import qa_and_audio_tools as qa  # noqa: E402

VERSION = "4.2"

# --------------------------------------------------------------------------------------
# Tabel kurva EZ (cadangan; diuji sinkron dengan mograph_kit.tsx oleh test_reverse.py)
# --------------------------------------------------------------------------------------
EZ_DEFAULT = {
    "expoPop": (0.06, 0.96, 0.0, 1.0), "sharpMax": (0.42, 0.0, 0.0, 1.0), "sharpDeep": (0.42, 0.0, 0.08, 1.0),
    "fastGlide": (0.42, 0.0, 0.1407, 1.0), "p5Null1": (0.42, 0.0, 0.1851, 1.0), "amTail": (0.42, 0.0, 0.3556, 1.0),
    "amMid": (0.42, 0.0, 0.4388, 1.0), "amSmooth": (0.42, 0.0, 0.4984, 1.0), "amSym": (0.42, 0.0, 0.58, 1.0),
    "amOut": (0.42, 0.0, 0.0, 1.0), "whip": (0.68, 0.0, 0.28, 1.0), "impactSlam": (0.0, 1.0, 0.0, 1.0),
    "knotSnap": (0.0, 0.27, 0.0, 1.0), "impactOut": (0.0, 0.0, 0.0, 1.0), "cardUnfold": (0.34, 0.0, 0.0, 1.0),
    "whipExit": (0.63, 0.0, 0.35, 1.0), "hyperExit": (0.8918, 0.0, 0.3185, 1.0), "ultraWhip": (1.0, 0.0, 0.3905, 1.0),
    "arcTension": (1.0, 0.0, 0.0, 1.0),
}
_EZ_RE = re.compile(r"^\s*(\w+):\s*Easing\.bezier\(([^)]*)\),?", re.M)


def parse_kit_ez(path: str) -> dict:
    src = open(path, encoding="utf-8").read()
    return {m.group(1): tuple(float(v) for v in m.group(2).split(",")) for m in _EZ_RE.finditer(src)}


def load_ez_table(kit_path: str | None = None) -> dict:
    cands = [kit_path] if kit_path else [os.path.join(HERE, "mograph_kit.tsx"),
                                         os.path.join(HERE, "..", "src", "mograph_kit.tsx")]
    for p in cands:
        if p and os.path.isfile(p):
            t = parse_kit_ez(p)
            if len(t) >= 8:
                return t
    return dict(EZ_DEFAULT)


def bezier_y(x1, y1, x2, y2, t):
    """Progres y untuk cubic-bezier CSS pada waktu t (array)."""
    t = np.asarray(t, dtype=np.float64)
    lo, hi = np.zeros_like(t), np.ones_like(t)
    for _ in range(40):
        u = (lo + hi) / 2
        x = 3 * (1 - u) ** 2 * u * x1 + 3 * (1 - u) * u * u * x2 + u ** 3
        lo = np.where(x < t, u, lo)
        hi = np.where(x < t, hi, u)
    u = (lo + hi) / 2
    return 3 * (1 - u) ** 2 * u * y1 + 3 * (1 - u) * u * u * y2 + u ** 3


# --------------------------------------------------------------------------------------
# Estimator gerak global: korelasi fase (translasi kasar) + Lucas-Kanade similarity iteratif
# --------------------------------------------------------------------------------------
def _hann(h: int, w: int) -> np.ndarray:
    return np.outer(np.hanning(h), np.hanning(w)).astype(np.float32)


def _subpix(r, iy, ix):
    h, w = r.shape

    def par(m, c, p):
        d = m - 2 * c + p
        return 0.0 if abs(d) < 1e-12 else 0.5 * (m - p) / d

    return (par(r[(iy - 1) % h, ix], r[iy, ix], r[(iy + 1) % h, ix]),
            par(r[iy, (ix - 1) % w], r[iy, ix], r[iy, (ix + 1) % w]))


def phase_corr(a, b, win=None):
    """Pergeseran konten a -> b (dy, dx) dalam piksel dan psr (keyakinan puncak)."""
    h, w = a.shape
    if win is None:
        win = _hann(h, w)
    R = np.fft.fft2(b * win) * np.conj(np.fft.fft2(a * win))
    R /= (np.abs(R) + 1e-9)
    r = np.real(np.fft.ifft2(R))
    iy, ix = np.unravel_index(int(np.argmax(r)), r.shape)
    peak = float(r[iy, ix])
    sy, sx = _subpix(r, iy, ix)
    dy = iy + sy if iy <= h // 2 else iy - h + sy
    dx = ix + sx if ix <= w // 2 else ix - w + sx
    rc = np.roll(r, (h // 2 - iy, w // 2 - ix), axis=(0, 1))
    y0, y1, x0, x1 = max(0, h // 2 - 3), min(h, h // 2 + 4), max(0, w // 2 - 3), min(w, w // 2 + 4)
    reg = rc[y0:y1, x0:x1]
    cnt = r.size - reg.size
    s1 = float(r.sum() - reg.sum()); s2 = float((r ** 2).sum() - (reg ** 2).sum())
    mean = s1 / cnt
    std = math.sqrt(max(1e-18, s2 / cnt - mean * mean))
    return float(dy), float(dx), (peak - mean) / (std + 1e-9)


def _warp(b, A, t, cx, cy):
    """b'(x) = b(M x), M(x) = A (x - c) + c + t; interpolasi bilinear."""
    h, w = b.shape
    yy, xx = np.mgrid[:h, :w].astype(np.float32)
    rx, ry = xx + 0.5 - cx, yy + 0.5 - cy
    sx = A[0, 0] * rx + A[0, 1] * ry + cx + t[0] - 0.5
    sy = A[1, 0] * rx + A[1, 1] * ry + cy + t[1] - 0.5
    x0 = np.floor(sx).astype(int); y0 = np.floor(sy).astype(int)
    fx = (sx - x0).astype(np.float32); fy = (sy - y0).astype(np.float32)
    valid = (x0 >= 0) & (x0 < w - 1) & (y0 >= 0) & (y0 < h - 1)
    x0c = np.clip(x0, 0, w - 2); y0c = np.clip(y0, 0, h - 2)
    out = (b[y0c, x0c] * (1 - fy) * (1 - fx) + b[y0c, x0c + 1] * (1 - fy) * fx
           + b[y0c + 1, x0c] * fy * (1 - fx) + b[y0c + 1, x0c + 1] * fy * fx)
    return out, valid


def _blur(x: np.ndarray) -> np.ndarray:
    """Gaussian binomial 5-tap terpisah (sigma ~1 px)."""
    k = np.array([1, 4, 6, 4, 1], np.float32) / 16.0
    p = np.pad(x, ((0, 0), (2, 2)), mode="edge")
    x = sum(k[i] * p[:, i:i + x.shape[1]] for i in range(5))
    p = np.pad(x, ((2, 2), (0, 0)), mode="edge")
    return sum(k[i] * p[i:i + x.shape[0], :] for i in range(5))


def estimate_motion(a, b, iters: int = 4) -> dict:
    """Transformasi similarity konten a -> b.

    Model: titik konten y di a muncul di M(y) = s R(phi) (y - c) + c + t pada b (phi = rotasi CSS, searah jarum jam +).
    Mengembalikan dx, dy (piksel), ln_s, rot (derajat), psr (keyakinan translasi), explained (0..1, varians yang dijelaskan).
    """
    h, w = a.shape
    cx, cy = w / 2.0, h / 2.0
    a = a.astype(np.float32); b = b.astype(np.float32)
    dy, dx, psr = phase_corr(a, b)
    a, b = _blur(a), _blur(b)  # haluskan ringan: linearisasi gradien LK stabil pada tekstur frekuensi tinggi (aliasing)
    A = np.eye(2, dtype=np.float32); t = np.array([dx, dy], np.float32)
    yy, xx = np.mgrid[:h, :w].astype(np.float32)
    rx, ry = xx + 0.5 - cx, yy + 0.5 - cy
    m = (np.abs(rx) < 0.46 * w) & (np.abs(ry) < 0.46 * h)
    base_err = float(np.mean((a - b) ** 2)) + 1e-9
    for _ in range(iters):
        bw, valid = _warp(b, A, t, cx, cy)
        wm = m & valid
        if wm.sum() < 64:
            break
        gy, gx = np.gradient(bw)
        J = np.stack([gx[wm], gy[wm], (gx * rx + gy * ry)[wm], (-gx * ry + gy * rx)[wm]], axis=1)
        sol, *_ = np.linalg.lstsq(J, -(bw - a)[wm], rcond=None)
        dtx, dty, ds, dphi = (float(v) for v in sol)
        ds = max(-0.1, min(0.1, ds)); dphi = max(-0.15, min(0.15, dphi))
        D = np.array([[1 + ds, -dphi], [dphi, 1 + ds]], np.float32)
        t = A @ np.array([dtx, dty], np.float32) + t
        A = A @ D
    bw, valid = _warp(b, A, t, cx, cy)
    wm = m & valid
    err = float(np.mean(((bw - a) ** 2)[wm])) if wm.any() else base_err
    explained = max(0.0, 1.0 - err / base_err)
    s = math.sqrt(max(1e-9, float(np.linalg.det(A))))
    phi = math.degrees(math.atan2(float(A[1, 0] - A[0, 1]), float(A[0, 0] + A[1, 1])))
    return {"dx": float(t[0]), "dy": float(t[1]), "ln_s": math.log(s), "rot": phi, "psr": float(psr), "explained": explained}


# --------------------------------------------------------------------------------------
# Pemuat frame + kurva dasar
# --------------------------------------------------------------------------------------
def _dims(w: int, h: int, target: int = 96):
    if w >= h:
        W, H = target, h * target / w
    else:
        H, W = target, w * target / h
    r4 = lambda v: max(24, int(round(v / 4.0)) * 4)  # noqa: E731
    return r4(W), r4(H)


def load_frames(video: str, fps: float, W: int, H: int, crop, max_seconds: float | None):
    vf = []
    if crop:
        x, y, w, h = crop
        vf.append(f"crop={w}:{h}:{x}:{y}")
    vf += [f"fps={fps}", f"scale={W}:{H}:flags=area", "format=rgb24"]
    cmd = ["ffmpeg", "-v", "error"] + (["-t", f"{max_seconds}"] if max_seconds else []) + ["-i", video, "-vf", ",".join(vf),
                                                                                           "-f", "rawvideo", "-"]
    proc = qa._run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    return np.frombuffer(proc.stdout, dtype=np.uint8).reshape(-1, H, W, 3)


def to_gray(rgb: np.ndarray, chunk: int = 400) -> np.ndarray:
    n = len(rgb)
    out = np.empty(rgb.shape[:3], np.uint8)
    wts = np.array([0.299, 0.587, 0.114], np.float32)
    for s in range(0, n, chunk):
        out[s:s + chunk] = np.clip(rgb[s:s + chunk].astype(np.float32) @ wts, 0, 255).astype(np.uint8)
    return out


def energy_curve(gray: np.ndarray, chunk: int = 400) -> np.ndarray:
    """e[i] = rata-rata |gray[i] - gray[i-1]| (e[0] = 0)."""
    n = len(gray)
    e = np.zeros(n, np.float32)
    for s in range(1, n, chunk):
        a = gray[s - 1:s + chunk].astype(np.int16)
        e[s:s + len(a) - 1] = np.abs(a[1:] - a[:-1]).mean(axis=(1, 2))
    return e


def smear_curve(gray: np.ndarray, chunk: int = 400, k: int = 31) -> np.ndarray:
    """log(gx/gy) dikurangi median bergulir: negatif = blur horizontal (whip horizontal), positif = blur vertikal."""
    n = len(gray)
    r = np.zeros(n, np.float32)
    for s in range(0, n, chunk):
        g = gray[s:s + chunk].astype(np.int16)
        gx = np.abs(g[:, :, 1:] - g[:, :, :-1]).mean(axis=(1, 2))
        gy = np.abs(g[:, 1:, :] - g[:, :-1, :]).mean(axis=(1, 2))
        r[s:s + len(g)] = np.log((gx + 1.0) / (gy + 1.0))
    pad = np.pad(r, (k // 2, k // 2), mode="edge")
    base = np.median(np.lib.stride_tricks.sliding_window_view(pad, k), axis=1)
    return (r - base).astype(np.float32)


def motion_series(gray: np.ndarray) -> dict:
    n, H, W = gray.shape
    g = gray.astype(np.float32)
    out = np.zeros((n, 6), np.float32)  # dx, dy (fraksi lebar/tinggi), ln_s, rot, psr, explained
    for i in range(1, n):
        r = estimate_motion(g[i - 1], g[i])
        out[i] = (r["dx"] / W, r["dy"] / H, r["ln_s"], r["rot"], r["psr"], r["explained"])
    return {"dx": out[:, 0], "dy": out[:, 1], "ln_s": out[:, 2], "rot": out[:, 3], "psr": out[:, 4], "expl": out[:, 5]}


# --------------------------------------------------------------------------------------
# Deteksi scene + klasifikasi transisi
# --------------------------------------------------------------------------------------
def boundary_scores(rgb: np.ndarray, W: int = 6) -> np.ndarray:
    """Skor perubahan antara rata-rata W frame sebelum dan W frame sesudah tiap frame (skala 0-255)."""
    n, H, Wd, _ = rgb.shape
    small = np.empty((n, (H // 4) * (Wd // 4) * 3), np.float32)
    for s in range(0, n, 300):
        blk = rgb[s:s + 300].astype(np.float32)
        small[s:s + len(blk)] = blk.reshape(len(blk), H // 4, 4, Wd // 4, 4, 3).mean(axis=(2, 4)).reshape(len(blk), -1)
    cs = np.concatenate([np.zeros((1, small.shape[1])), np.cumsum(small, axis=0, dtype=np.float64)])
    score = np.zeros(n, np.float32)
    for f in range(1, n):
        a0, b1 = max(0, f - W), min(n, f + W)
        bef = (cs[f] - cs[a0]) / (f - a0)
        aft = (cs[b1] - cs[f]) / (b1 - f)
        score[f] = float(np.abs(aft - bef).mean())
    return score


def pick_boundaries(score: np.ndarray, thr: float, min_gap: int, W: int = 6, n_scenes: int | None = None):
    n = len(score)
    use_thr = min(thr, 3.0) if n_scenes else thr
    cands = [f for f in range(1, n - 1)
             if score[f] >= use_thr and score[f] >= score[max(0, f - W): f + W + 1].max()]
    cands.sort(key=lambda f: -score[f])
    acc = []
    for f in cands:
        if f < min_gap or f > n - min_gap:
            continue
        if all(abs(f - a) >= min_gap for a in acc):
            acc.append(f)
            if n_scenes and len(acc) >= n_scenes - 1:
                break
    return sorted(acc)


def transition_extent(e: np.ndarray, b: int, lim: int = 12):
    lo, hi = max(0, b - lim), min(len(e), b + lim + 1)
    seg = e[lo:hi]
    pk = float(seg.max())
    pi = lo + int(seg.argmax())
    thr = max(3.0, 0.35 * pk)
    a = pi
    while a > lo and (e[a - 1] > thr or (a - 2 >= lo and e[a - 2] > thr)):
        a -= 1
    z = pi
    while z < hi - 1 and (e[z + 1] > thr or (z + 2 < hi and e[z + 2] > thr)):
        z += 1
    while a < pi and e[a] <= thr:
        a += 1
    while z > pi and e[z] <= thr:
        z -= 1
    return a, z, pk


def classify_transition(b: int, e: np.ndarray, L: np.ndarray, smear: np.ndarray, score_b: float) -> dict:
    a, z, pk = transition_extent(e, b)
    tw = z - a + 1
    pre = float(L[max(0, a - 7):max(1, a - 1)].mean())
    post = float(L[min(len(L) - 1, z + 2):z + 8].mean()) if z + 2 < len(L) else float(L[-1])
    mid = L[a:z + 1]
    sm = smear[max(0, a - 2):z + 3]
    sv = float(sm[int(np.abs(sm).argmax())]) if len(sm) else 0.0
    # Perubahan kecerahan murni (crossfade putih<->gelap) menghasilkan energi per frame besar tanpa gerak;
    # rasio energi puncak terhadap perubahan kecerahan per frame memisahkan whip (gerak) dari dissolve.
    delta = abs(post - pre) / max(tw, 1)
    ratio = pk / (delta + 2.0)
    kind, axis = "dissolve", None
    if tw <= 10 and float(mid.min()) < 0.55 * min(pre, post) - 4:
        kind = "fade"
    elif tw <= 10 and float(mid.max()) > 1.35 * max(pre, post) + 12:
        kind = "flash"
    elif tw <= 2 or (tw <= 5 and ratio < 2.2):
        kind = "cut"
    elif tw <= 20 and pk >= 8.0 and (abs(sv) >= 0.2 or ratio >= 2.2):
        kind = "whip"
        if abs(sv) >= 0.15:
            axis = "horizontal" if sv < 0 else "vertikal/garis"
    return {"type": kind, "axis": axis, "from": int(a), "to": int(z), "width": int(tw), "peak": round(pk, 1),
            "smear": round(sv, 2), "ratio": round(float(ratio), 2), "score": round(float(score_b), 1)}


def strength_label(score: float) -> str:
    return "kuat" if score >= 40 else "sedang" if score >= 15 else "lemah"


# --------------------------------------------------------------------------------------
# Burst gerak + pencocokan kurva EZ
# --------------------------------------------------------------------------------------
def _smooth3(x: np.ndarray) -> np.ndarray:
    return np.convolve(np.pad(x, 1, mode="edge"), np.ones(3) / 3.0, mode="valid") if len(x) >= 3 else x


def split_peaks(seg: np.ndarray):
    """Pecah burst menjadi segmen gerak (satu puncak per segmen). Mengembalikan (segmen[(a,b)], info_overlap[...])."""
    n = len(seg)
    vmax = float(seg.max())
    maxima = [i for i in range(n) if (i == 0 or seg[i] >= seg[i - 1]) and (i == n - 1 or seg[i] > seg[i + 1])]
    peaks = []
    for i in maxima:
        if seg[i] < 0.35 * vmax:
            continue
        if peaks:
            j = peaks[-1]
            valley = float(seg[j:i + 1].min())
            if i - j >= 6 and valley <= 0.75 * min(seg[j], seg[i]):
                peaks.append(i)
            elif seg[i] > seg[j]:
                peaks[-1] = i
        else:
            peaks.append(i)
    if not peaks:
        return [(0, n)], []
    cuts, overlaps = [0], []
    for p, q in zip(peaks, peaks[1:]):
        v = p + int(np.argmin(seg[p:q + 1]))
        cuts.append(v)
        overlaps.append(round(float(seg[v]) / max(1e-6, min(seg[p], seg[q])), 2))
    cuts.append(n)
    return list(zip(cuts[:-1], cuts[1:])), overlaps


def fit_easing(energy_seg: np.ndarray, table: dict, top: int = 3) -> list:
    """Cocokkan progres kumulatif energi terhadap kurva EZ. Energi ~ kecepatan, jadi cumsum ~ posisi (perkiraan)."""
    n = len(energy_seg)
    tot = float(energy_seg.sum())
    if n < 4 or tot <= 1e-9:
        return []
    prog = np.cumsum(energy_seg) / tot
    x = (np.arange(n) + 1.0) / n
    seen, fits = set(), []
    for name, p in table.items():
        key = tuple(round(v, 4) for v in p)
        if key in seen:
            continue
        seen.add(key)
        fits.append((name, float(np.sqrt(np.mean((bezier_y(*p, x) - prog) ** 2)))))
    fits.append(("linear", float(np.sqrt(np.mean((x - prog) ** 2)))))
    fits.sort(key=lambda t: t[1])
    return [{"ez": n_, "rmse": round(r, 3)} for n_, r in fits[:top]]


def fit_quality(rmse: float) -> str:
    return "tinggi" if rmse < 0.06 else "sedang" if rmse < 0.12 else "rendah"


def reliable_mask(ms: dict, e: np.ndarray) -> np.ndarray:
    """Frame terukur: korelasi fase tajam (psr tinggi) DAN model global menjelaskan sebagian perubahan,
    atau frame nyaris diam (tidak ada gerak untuk diukur; nol adalah jawaban yang benar)."""
    return ((ms["psr"] >= 10.0) & (ms["expl"] >= 0.10)) | (e < 0.35)


def net_motion(ms: dict, lo: int, hi: int) -> dict:
    sl = slice(lo, hi)
    rel = ms["rel"][sl]
    k = int(rel.sum())
    out = {"reliable": round(float(rel.mean()) if hi > lo else 0.0, 2), "dxw": 0.0, "dyh": 0.0, "zoom": 1.0, "rot": 0.0,
           "max_speed": 0.0}
    if k:
        out["dxw"] = round(float(ms["dx"][sl][rel].sum()), 4)
        out["dyh"] = round(float(ms["dy"][sl][rel].sum()), 4)
        out["zoom"] = round(float(math.exp(ms["ln_s"][sl][rel].sum())), 4)
        out["rot"] = round(float(ms["rot"][sl][rel].sum()), 2)
        out["max_speed"] = round(float(np.hypot(ms["dx"][sl][rel], ms["dy"][sl][rel]).max()), 4)
    return out


def camera_kind(net: dict) -> str:
    if net["reliable"] < 0.25:
        return "tidak terukur"
    parts = []
    z = net["zoom"]
    if z > 1.15: parts.append("zoom-in")
    elif z < 0.87: parts.append("zoom-out")
    elif z > 1.04: parts.append("zoom-in ringan")
    elif z < 0.96: parts.append("zoom-out ringan")
    if abs(net["rot"]) >= 4: parts.append("rotasi/tilt")
    if math.hypot(net["dxw"], net["dyh"]) >= 0.05: parts.append("pan")
    return " + ".join(parts) if parts else "statis / drift halus"


# --------------------------------------------------------------------------------------
# Palet + kecerahan
# --------------------------------------------------------------------------------------
def palette_of(rgb: np.ndarray, k: int = 4) -> dict:
    px = rgb.reshape(-1, 3)
    q = (px >> 4).astype(np.int32)
    idx = q[:, 0] * 256 + q[:, 1] * 16 + q[:, 2]
    cnt = np.bincount(idx, minlength=4096)
    sums = np.stack([np.bincount(idx, weights=px[:, c].astype(np.float64), minlength=4096) for c in range(3)], axis=1)
    groups = []
    for bi in np.argsort(-cnt)[:250]:
        if cnt[bi] == 0:
            break
        c = sums[bi] / cnt[bi]
        for g in groups:
            if np.linalg.norm(g["c"] - c) < 48:
                g["n"] += cnt[bi]; g["s"] = g["s"] + sums[bi]; g["c"] = g["s"] / g["n"]
                break
        else:
            groups.append({"n": float(cnt[bi]), "s": sums[bi].copy(), "c": c})
    groups.sort(key=lambda g: -g["n"])
    total = float(len(px))
    hexf = lambda c: "#%02x%02x%02x" % tuple(int(round(v)) for v in c)  # noqa: E731
    colors = [{"hex": hexf(g["c"]), "pct": round(100 * g["n"] / total, 1)} for g in groups[:k]]
    accent = None
    best = 0.0
    for g in groups[1:]:
        chroma = float(g["c"].max() - g["c"].min())
        pct = 100 * g["n"] / total
        if pct >= 0.5 and chroma >= 40 and chroma * (pct ** 0.3) > best:
            best, accent = chroma * (pct ** 0.3), hexf(g["c"])
    return {"bg": colors[0]["hex"] if colors else "#000000", "colors": colors, "accent": accent}


def brightness_mode(luma_mean: float) -> str:
    return "gelap" if luma_mean < 60 else "terang" if luma_mean > 160 else "sedang"


def sample_frames(rgb: np.ndarray, lo: int, hi: int, excl: list, k: int = 12) -> np.ndarray:
    idx = [i for i in np.linspace(lo, max(lo, hi - 1), num=min(k * 2, max(1, hi - lo))).astype(int)
           if not any(a <= i <= z for a, z in excl)]
    idx = idx[:k] if idx else [min(max(lo, 0), len(rgb) - 1)]
    return rgb[idx]


# --------------------------------------------------------------------------------------
# Sinkron beat
# --------------------------------------------------------------------------------------
def beat_sync(video: str, fps: float, e: np.ndarray, boundaries: list):
    rms = qa.rms_envelope(video, fps)
    if rms is None:
        return None
    n = len(e)
    rms = rms[:n]
    det = qa.detect_beats(rms.tolist(), int(round(fps)))
    beats = det["beats"]
    aligned = sum(1 for b in boundaries if beats and min(abs(b - x) for x in beats) <= 2)
    med = float(np.median(e)) + 1e-6
    strong = det["strong"]
    hits = sum(1 for b in strong if 2 <= b < n - 2 and float(e[b - 2:b + 3].max()) > 2.5 * med + 0.5)
    return {"beats": beats, "strong": strong, "silences": det["silences"], "bpm": det["bpm"],
            "boundaries_total": len(boundaries), "boundaries_on_beat": aligned,
            "boundary_on_beat_pct": round(100.0 * aligned / len(boundaries), 1) if boundaries else None,
            "strong_total": len(strong), "strong_with_motion": hits,
            "strong_motion_pct": round(100.0 * hits / len(strong), 1) if strong else None}


# --------------------------------------------------------------------------------------
# Orkestrasi analisis
# --------------------------------------------------------------------------------------
def _fmt_t(frames: float, fps: float) -> str:
    return f"{frames / fps:.2f}s"


def analyze(video: str, fps: float = 30.0, crop_spec: str = "auto", sensitivity: float = 1.0, min_scene_s: float = 0.8,
            n_scenes: int | None = None, max_seconds: float | None = 180.0, kit: str | None = None) -> dict:
    info = qa._probe(video)
    warnings = []
    crop = qa._resolve_crop(crop_spec, video)
    cw, ch = (crop[2], crop[3]) if crop else (info["width"], info["height"])
    W, H = _dims(cw, ch)
    limit = max_seconds if (max_seconds and info["duration"] > max_seconds) else None
    if limit:
        warnings.append(f"Video {info['duration']:.0f}s dipotong ke {limit:.0f}s pertama (--max-seconds).")
    rgb = load_frames(video, fps, W, H, crop, limit)
    n = len(rgb)
    if n < 12:
        sys.exit("Video terlalu pendek untuk dianalisis (kurang dari 12 frame).")
    if n > 6000:
        warnings.append(f"{n} frame dianalisis; memori besar. Pertimbangkan --fps 15 atau --max-seconds.")
    gray = to_gray(rgb)
    L = gray.reshape(n, -1).mean(axis=1)
    e = energy_curve(gray)
    smear = smear_curve(gray)
    ms = motion_series(gray)
    ms["rel"] = reliable_mask(ms, e)
    score = boundary_scores(rgb)
    bnds = pick_boundaries(score, 8.0 / max(0.1, sensitivity), max(6, int(round(min_scene_s * fps))), n_scenes=n_scenes)
    trans = [classify_transition(b, e, L, smear, float(score[b])) for b in bnds]
    excl = [(t["from"] - 2, t["to"] + 2) for t in trans]
    keep = np.ones(n, bool)
    for a, z in excl:
        keep[max(0, a):z + 1] = False
    g90 = float(np.percentile(e[keep], 90)) if keep.any() else float(np.percentile(e, 90))
    burst_thr = max(0.9, 0.2 * g90)
    es = _smooth3(e)
    table = load_ez_table(kit)
    starts, ends = [0] + bnds, bnds + [n]
    scenes = []
    for i, (s0, s1) in enumerate(zip(starts, ends)):
        tin = trans[i - 1] if i > 0 else None
        tout = trans[i] if i < len(trans) else None
        lo = s0 if tin is None else min(s1 - 1, max(s0, tin["to"] + 3))
        hi = s1 if tout is None else max(lo + 1, min(s1, tout["from"] - 2))
        samp = sample_frames(rgb, lo, hi, excl)
        pal = palette_of(samp)
        luma = float(L[lo:hi].mean()) if hi > lo else float(L[s0:s1].mean())
        net = net_motion(ms, lo, hi)
        seg_e = e[lo:hi]
        bursts = []
        for a, b in qa._runs(es[lo:hi] > burst_thr, 8, 3):
            a, b = lo + a, lo + b + 1
            segs, overlaps = split_peaks(es[a:b])
            segments = []
            for sa, sb in segs:
                sa, sb = a + sa, a + sb
                if sb - sa < 4:
                    continue
                part = es[sa:sb]
                pk_i = int(part.argmax())
                tail = float((part[pk_i:] < 0.25 * part[pk_i]).mean()) if len(part[pk_i:]) else 0.0
                fits = fit_easing(part, table)
                cv = float(part.std() / (part.mean() + 1e-9))
                cam = net_motion(ms, sa, sb)
                segments.append({"from": int(sa - s0), "to": int(sb - s0), "dur": int(sb - sa),
                                 "peak_at": round(pk_i / len(part), 2), "tail": round(tail, 2),
                                 "energy_peak": round(float(part[pk_i]), 1), "fit": fits, "cv": round(cv, 2),
                                 "steady": bool(cv < 0.35 and (sb - sa) >= 12),
                                 "quality": fit_quality(fits[0]["rmse"]) if fits else "rendah", "cam": cam})
            if segments:
                bursts.append({"from": int(a - s0), "to": int(b - s0), "dur": int(b - a), "overlaps": overlaps,
                               "weight": float(es[a:b].sum()), "segments": segments})
        bursts.sort(key=lambda d: -d["weight"])
        bursts = sorted(bursts[:8], key=lambda d: d["from"])
        for bu in bursts:
            bu["weight"] = round(bu["weight"], 1)
        cam_moves = []
        for bu in bursts:
            for sg in bu["segments"]:
                c = sg["cam"]
                if c["reliable"] >= 0.5 and (abs(c["dxw"]) >= 0.01 or abs(c["dyh"]) >= 0.01 or abs(c["zoom"] - 1) >= 0.01
                                             or abs(c["rot"]) >= 0.5):
                    ez = sg["fit"][0]["ez"] if sg["fit"] and sg["fit"][0]["ez"] != "linear" and not sg["steady"] else "amMid"
                    cam_moves.append({"s": sg["from"], "e": sg["to"], "dxw": c["dxw"], "dyh": c["dyh"],
                                      "ds": round(c["zoom"] - 1, 4), "dr": c["rot"], "ez": ez})
        scenes.append({
            "id": i + 1, "from": int(s0), "to": int(s1), "dur": int(s1 - s0), "t0": round(s0 / fps, 2), "t1": round(s1 / fps, 2),
            "strength": "awal" if tin is None else strength_label(tin["score"]),
            "transition_in": tin or {"type": "start", "axis": None, "from": 0, "to": 0, "width": 0, "peak": 0.0,
                                     "smear": 0.0, "ratio": 0.0, "score": 0.0},
            "palette": pal, "luma": round(luma, 1), "mode": brightness_mode(luma),
            "energy": {"mean": round(float(seg_e.mean()) if len(seg_e) else 0.0, 2),
                       "p95": round(float(np.percentile(seg_e, 95)) if len(seg_e) else 0.0, 2),
                       "static_pct": round(float((seg_e < 0.15).mean() * 100) if len(seg_e) else 0.0, 1)},
            "camera": {"kind": camera_kind(net), **net}, "bursts": bursts, "cam_moves": cam_moves,
        })
    sync = beat_sync(video, fps, e, bnds)
    allpal = palette_of(sample_frames(rgb, 0, n, excl, k=24))
    res = {
        "version": VERSION,
        "source": {"file": os.path.basename(video), "width": info["width"], "height": info["height"], "fps": fps,
                   "duration": round(info["duration"], 2), "frames": int(n), "crop": list(crop) if crop else None,
                   "content_w": int(cw), "content_h": int(ch), "analysis_size": [W, H]},
        "scenes": scenes, "beat": sync, "palette": allpal, "warnings": warnings,
        "params": {"threshold": round(8.0 / max(0.1, sensitivity), 2), "min_scene_s": min_scene_s, "burst_threshold": round(burst_thr, 2),
                   "n_scenes": n_scenes},
        "per_frame": {"energy": [round(float(v), 2) for v in e], "dx": [round(float(v), 4) for v in ms["dx"]],
                      "dy": [round(float(v), 4) for v in ms["dy"]], "ln_s": [round(float(v), 4) for v in ms["ln_s"]],
                      "rot": [round(float(v), 2) for v in ms["rot"]], "explained": [round(float(v), 2) for v in ms["expl"]],
                      "boundary_score": [round(float(v), 1) for v in score]},
    }
    res["style"] = summarize_style(res)
    for sc in scenes:
        sc["recipes"] = scene_recipes(sc, res["beat"])
    return res


def summarize_style(res: dict) -> dict:
    sc = res["scenes"]
    fps = res["source"]["fps"]
    dur = res["source"]["frames"] / fps
    kinds = {}
    for s in sc[1:]:
        kinds[s["transition_in"]["type"]] = kinds.get(s["transition_in"]["type"], 0) + 1
    cams = {}
    for s in sc:
        cams[s["camera"]["kind"]] = cams.get(s["camera"]["kind"], 0) + 1
    modes = {}
    for s in sc:
        modes[s["mode"]] = modes.get(s["mode"], 0) + 1
    fits = {}
    for s in sc:
        for b in s["bursts"]:
            for g in b["segments"]:
                if g["fit"] and g["quality"] != "rendah" and not g["steady"] and g["fit"][0]["ez"] != "linear":
                    fits[g["fit"][0]["ez"]] = fits.get(g["fit"][0]["ez"], 0) + 1
    return {"scenes": len(sc), "avg_scene_s": round(dur / max(1, len(sc)), 2),
            "cuts_per_min": round((len(sc) - 1) * 60.0 / max(dur, 1e-6), 1), "transitions": kinds, "camera": cams,
            "modes": modes, "easing_votes": dict(sorted(fits.items(), key=lambda kv: -kv[1]))}


def scene_recipes(sc: dict, beat: dict | None) -> list:
    r = []
    t = sc["transition_in"]
    ty = t["type"]
    on_beat = False
    if beat and beat["beats"]:
        on_beat = min(abs(sc["from"] - b) for b in beat["beats"]) <= 2
    if ty == "cut":
        r.append("Masuk: cut keras" + (" tepat di beat: `snapToBeat(frame, BEATS, 2)`." if on_beat else "; boleh dikunci ke beat bila perlu (`snapToBeat`)."))
    elif ty == "whip":
        ax = f" ({t['axis']})" if t.get("axis") else ""
        r.append(f"Masuk: whip{ax} {t['width']} fr: `whipTransition()` + `velBlur()` (keluar scene lama `EZ.whipExit`/`EZ.hyperExit`).")
    elif ty == "fade":
        r.append(f"Masuk: fade lewat gelap/terang {t['width']} fr: opacity lapisan atas, jangan hard cut.")
    elif ty == "flash":
        r.append(f"Masuk: kilat cahaya {t['width']} fr: `beatBloom()` pada beat, lalu pergantian layar.")
    elif ty == "dissolve":
        r.append(f"Masuk: dissolve/blend ~{max(t['width'], 6)} fr: `layerCrossfade(f, start, {max(t['width'], 6)})` dengan dua layer tumpang tindih (jangan unmount langsung).")
    cam = sc["camera"]
    k = cam["kind"]
    if k == "tidak terukur":
        r.append("Kamera tidak terukur (konten berubah/objek dominan bergerak); bedah manual di 30 fps (Lapis 3).")
    elif "zoom" in k:
        big = cam["zoom"] > 2.0 or cam["zoom"] < 0.5
        r.append(f"Kamera {k} (net x{cam['zoom']}): " + ("`expZoomFocus()` (zoom >2x wajib eksponensial)." if big else "`longTail(...)` pada skala atau `expZoom()`; kurva lihat burst di bawah."))
    if "pan" in k:
        r.append(f"Pan net ({cam['dxw']:+.2f}W, {cam['dyh']:+.2f}H): rantai `add()`/`evalCamChain()` dengan overlap 65-84% bila arah berganti.")
    if "rotasi" in k:
        r.append(f"Rotasi net {cam['rot']:+.1f} derajat: `evalCam6D()` atau `world3D()` (perspektif/tilt); hindari wobble sin/cos.")
    if k == "statis / drift halus":
        r.append("Kamera statis/drift halus: tahan elemen; bila ada drift pelan pakai `longTail` panjang (60-118 fr) beramplitudo kecil, bukan sin/cos.")
    if sc["energy"]["static_pct"] > 70 and not sc["bursts"]:
        r.append("Scene hampir statis (ketik/teks); jangan menambah gerak yang tidak ada di referensi.")
    for bu in sc["bursts"][:4]:
        for sg in bu["segments"][:3]:
            if not sg["fit"]:
                continue
            f0 = sg["fit"][0]
            if sg["steady"]:
                r.append(f"Gerak stabil f{sg['from']}-{sg['to']} ({sg['dur']} fr, kecepatan relatif konstan: drift/ketik/loop): `longTail` panjang beramplitudo kecil atau ketik (`typewriter`); kurva EZ tidak bermakna di sini.")
                continue
            q = {"tinggi": "", "sedang": " (kecocokan sedang)", "rendah": " (kecocokan rendah; cek manual)"}[sg["quality"]]
            if f0["ez"] == "linear":
                r.append(f"Burst f{sg['from']}-{sg['to']} ({sg['dur']} fr): profil kecepatan datar (mendekati linear){q}; bila ini gerak objek, ganti dengan `EZ.sharpMax`/`EZ.expoPop`.")
            else:
                r.append(f"Burst f{sg['from']}-{sg['to']} ({sg['dur']} fr): `longTail(f, {sg['from']}, {sg['dur']}, ..., EZ.{f0['ez']})`{q}.")
        if len(bu["segments"]) > 1:
            ov = ", ".join(f"{o:.2f}" for o in bu["overlaps"])
            r.append(f"Burst f{bu['from']}-{bu['to']} terdiri dari {len(bu['segments'])} puncak (valley/puncak: {ov}): pecah menjadi {len(bu['segments'])} `add()` beroverlap 65-84%.")
    return r


# --------------------------------------------------------------------------------------
# Penulis keluaran
# --------------------------------------------------------------------------------------
def _jdump(o, **kw):
    return json.dumps(o, ensure_ascii=False, default=lambda v: v.tolist() if hasattr(v, "tolist") else str(v), **kw)


def render_md(res: dict) -> str:
    src, st, fps = res["source"], res["style"], res["source"]["fps"]
    L = [f"# Bedah Referensi Otomatis: {src['file']}\n",
         f"_Dibuat oleh `reverse` (kinetic-mograph-master v{res['version']}). Semua angka adalah perkiraan; "
         "konfirmasi dengan menonton `overview.png` / `scenes/` dan jalankan `compare` setelah scaffold dibangun._\n",
         "## Ringkasan\n",
         f"- Sumber: {src['width']}x{src['height']} @ {fps:g} fps, {src['duration']}s ({src['frames']} frame dianalisis)"
         + (f"; area konten {src['crop']}" if src["crop"] else "; tanpa crop"),
         f"- Scene terdeteksi: **{st['scenes']}** (rata-rata {st['avg_scene_s']}s, {st['cuts_per_min']} pergantian/menit)",
         "- Transisi masuk: " + (", ".join(f"{k} x{v}" for k, v in st["transitions"].items()) or "-"),
         "- Gerak kamera: " + ", ".join(f"{k} x{v}" for k, v in st["camera"].items()),
         "- Tema: " + ", ".join(f"{k} x{v}" for k, v in st["modes"].items()),
         "- Palet global: " + ", ".join(f"{c['hex']} ({c['pct']}%)" for c in res["palette"]["colors"])
         + (f"; aksen {res['palette']['accent']}" if res["palette"]["accent"] else ""),
         "- Kurva EZ dominan (burst dinamis, kecocokan >= sedang): "
         + (", ".join(f"EZ.{k} x{v}" for k, v in list(st["easing_votes"].items())[:5]) or "tidak ada yang meyakinkan")]
    b = res["beat"]
    if b:
        L.append(f"- Audio: BPM ~{b['bpm']}; {b['boundaries_on_beat']}/{b['boundaries_total']} pergantian scene jatuh di beat (+-2 fr, "
                 f"{b['boundary_on_beat_pct']}%); {b['strong_with_motion']}/{b['strong_total']} beat kuat punya respons gerak "
                 f"({b['strong_motion_pct']}%)")
    else:
        L.append("- Audio: tidak ada trek audio; sinkron beat dilewati.")
    for w in res["warnings"]:
        L.append(f"- PERINGATAN: {w}")
    L.append("\n## Tabel scene\n")
    L.append("| # | Waktu | Dur (fr) | Masuk | Kekuatan | Tema | Palet (latar / aksen) | Kamera | Burst |")
    L.append("|---|---|---|---|---|---|---|---|---|")
    for s in res["scenes"]:
        t = s["transition_in"]
        tin = t["type"] + (f" {t['axis']}" if t.get("axis") else "") + (f" {t['width']}fr" if t["type"] != "start" else "")
        L.append(f"| {s['id']} | {s['t0']}-{s['t1']}s | {s['dur']} | {tin} | {s['strength']} | {s['mode']} | "
                 f"{s['palette']['bg']} / {s['palette']['accent'] or '-'} | {s['camera']['kind']} | {len(s['bursts'])} |")
    L.append("\n## Detail dan resep per scene\n")
    for s in res["scenes"]:
        cam = s["camera"]
        L.append(f"### Scene {s['id']}: {s['t0']}-{s['t1']}s ({s['dur']} fr), {s['mode']}, latar {s['palette']['bg']}\n")
        L.append(f"- Energi gerak rata-rata {s['energy']['mean']} (p95 {s['energy']['p95']}), {s['energy']['static_pct']}% frame hampir-diam")
        L.append(f"- Kamera terukur: {cam['kind']}; net dx {cam['dxw']:+.3f}W, dy {cam['dyh']:+.3f}H, zoom x{cam['zoom']}, rotasi {cam['rot']:+.1f} derajat "
                 f"(keyakinan {int(cam['reliable'] * 100)}% frame)")
        for rc in s["recipes"]:
            L.append(f"- {rc}")
        L.append("")
    L.append("## Cara memakai blueprint\n")
    L.append("1. Lihat `overview.png` dan `scenes/scene_XX.png` untuk membaca isi tiap scene (teks, objek, tata letak); itu TIDAK diukur otomatis.")
    L.append("2. Bila jumlah scene terasa terlalu banyak/sedikit, ulangi dengan `--scenes N` atau `--sensitivity` (lebih kecil = lebih sedikit batas).")
    L.append("3. Salin `blueprint.ts` dan `BlueprintScaffold.tsx` ke `src/` proyek (bersama `mograph_kit.tsx`), daftarkan komposisi `Blueprint`, lalu `npm run dev`.")
    L.append("4. Isi tiap scene mengikuti resep di atas; pakai `BEATS`, `STRONG_BEATS`, `SILENCES`, dan `toCamMoves(sceneId, W, H)` dari `blueprint.ts`.")
    L.append("5. Render lalu `python3 tools/qa_and_audio_tools.py compare out/final.mp4 <referensi> --strips 5`; kerjakan temuan dampak TINGGI.\n")
    L.append("## Batasan\n")
    L.append("- Kamera diukur sebagai gerak GLOBAL (similarity: translasi, zoom, rotasi). Objek yang bergerak sendiri, perspektif 3D, dan konten yang berubah total tidak terukur dengan baik (lihat keyakinan).")
    L.append("- Kurva EZ dicocokkan dari energi gerak (proksi kecepatan); gerak stabil (ketik, drift) ditandai dan tidak diberi kurva. Kecocokan 'rendah' = tebakan.")
    L.append("- Jenis transisi (cut/whip/dissolve/fade) adalah heuristik; whip vs dissolve bisa tertukar pada transisi dengan perubahan kecerahan besar.")
    L.append("- Batas scene pada video gelap/UI yang mirip bisa terlewat, dan peristiwa di dalam scene bisa terhitung batas (kolom Kekuatan 'lemah').")
    L.append("- Teks, font, bentuk objek, efek 3D, dan semantik tidak dibaca; itu tugas pengamatan visual.\n")
    return "\n".join(L)


def render_ts(res: dict) -> str:
    src, b = res["source"], res["beat"]
    scenes = [{"id": s["id"], "from": s["from"], "dur": s["dur"], "transitionIn": s["transition_in"]["type"],
               "axis": s["transition_in"]["axis"], "strength": s["strength"], "bg": s["palette"]["bg"],
               "accent": s["palette"]["accent"], "colors": [c["hex"] for c in s["palette"]["colors"]], "mode": s["mode"],
               "camera": s["camera"]["kind"]} for s in res["scenes"]]
    cam = {str(s["id"]): s["cam_moves"] for s in res["scenes"] if s["cam_moves"]}
    return f'''// AUTO-GENERATED oleh `reverse` (kinetic-mograph-master v{res["version"]}) dari "{src["file"]}". Jangan edit tangan; jalankan ulang bila referensi berubah.
// Letakkan di src/ bersama mograph_kit.tsx. Semua nilai adalah PERKIRAAN hasil ukur otomatis.
import {{CamMove, EZ}} from './mograph_kit';

export const FPS = {src["fps"]:g};
export const TOTAL_FRAMES = {src["frames"]};
/** Area konten referensi (px) setelah crop letterbox. */
export const REF_SIZE = {{w: {src["content_w"]}, h: {src["content_h"]}}};
export const BEATS: number[] = {_jdump(b["beats"] if b else [])};
export const STRONG_BEATS: number[] = {_jdump(b["strong"] if b else [])};
export const SILENCES: [number, number][] = {_jdump(b["silences"] if b else [])};

export type TransitionKind = 'start' | 'cut' | 'whip' | 'fade' | 'flash' | 'dissolve';
export type SceneInfo = {{
  id: number; from: number; dur: number; transitionIn: TransitionKind; axis: string | null;
  strength: 'awal' | 'kuat' | 'sedang' | 'lemah'; bg: string; accent: string | null; colors: string[];
  mode: 'gelap' | 'sedang' | 'terang'; camera: string;
}};
export const SCENES: SceneInfo[] = {_jdump(scenes)};

/**
 * Perpindahan KONTEN pada layar per burst (s/e = frame relatif awal scene).
 * dxw/dyh = fraksi lebar/tinggi, ds = selisih skala (1 -> 1+ds), dr = derajat CSS (searah jarum jam +).
 * Pakai sebagai translate(x,y) scale(s) rotate(r) pada World Container (lihat BlueprintScaffold.tsx).
 */
export type CamMoveFrac = {{s: number; e: number; dxw?: number; dyh?: number; ds?: number; dr?: number; ez: string}};
export const CAM_MOVES: Record<number, CamMoveFrac[]> = {_jdump({int(k): v for k, v in cam.items()})};

const EZMAP = EZ as unknown as Record<string, (t: number) => number>;
export const toCamMoves = (sceneId: number, W: number, H: number): CamMove[] =>
  (CAM_MOVES[sceneId] ?? []).map((m) => ({{
    s: m.s,
    e: m.e,
    dx: m.dxw !== undefined ? m.dxw * W : undefined,
    dy: m.dyh !== undefined ? m.dyh * H : undefined,
    ds: m.ds,
    dr: m.dr,
    ez: EZMAP[m.ez] ?? EZ.amMid,
  }}));
'''


def render_scaffold(res: dict) -> str:
    return '''// AUTO-GENERATED oleh `reverse` (v%s). Kerangka komposisi: tiap scene pada frame yang benar, kamera hasil ukur, denyut beat.
// Salin ke src/ bersama blueprint.ts dan mograph_kit.tsx. Ganti SceneStub dengan isi scene sebenarnya (lihat resep di blueprint.md).
import React from 'react';
import {AbsoluteFill, Composition, Sequence, useCurrentFrame} from 'remotion';
import {beatPulse, evalCamChain} from './mograph_kit';
import {BEATS, FPS, SCENES, TOTAL_FRAMES, toCamMoves} from './blueprint';

// Ukuran proyek (ubah sesuai target). Kamera blueprint berupa fraksi lebar/tinggi sehingga ikut menyesuaikan.
const W = 1080;
const H = 1080;

const sec = (f: number) => (f / FPS).toFixed(2) + 's';

const SceneStub: React.FC<{index: number}> = ({index}) => {
  const sc = SCENES[index];
  const local = useCurrentFrame();
  const cam = evalCamChain(local, toCamMoves(sc.id, W, H));
  const pulse = beatPulse(local + sc.from, BEATS, 8);
  const ink = sc.mode === 'terang' ? '#111111' : '#f2f2f2';
  return (
    <AbsoluteFill style={{background: sc.bg, overflow: 'hidden'}}>
      {/* WORLD CONTAINER: seluruh isi scene masuk ke sini agar kamera blueprint berlaku untuk semuanya */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transformOrigin: '50%% 50%%',
          transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.s}) rotate(${cam.r}deg)`,
        }}
      >
        <div style={{position: 'absolute', left: W * 0.08, top: H * 0.1, color: ink, fontFamily: 'Inter, sans-serif', fontWeight: 800, fontSize: H * 0.09}}>
          SCENE {sc.id}
        </div>
        <div style={{position: 'absolute', left: W * 0.08, top: H * 0.22, color: ink, opacity: 0.7, fontFamily: 'Inter, sans-serif', fontSize: H * 0.026}}>
          {sec(sc.from)} - {sec(sc.from + sc.dur)} | masuk: {sc.transitionIn}{sc.axis ? ` (${sc.axis})` : ''} | kamera: {sc.camera}
        </div>
        <div
          style={{
            position: 'absolute',
            left: W * 0.5 - H * 0.08,
            top: H * 0.55,
            width: H * 0.16,
            height: H * 0.16,
            borderRadius: '50%%',
            background: sc.accent ?? ink,
            transform: `scale(${1 + 0.35 * pulse})`,
          }}
        />
        <div style={{position: 'absolute', left: W * 0.08, bottom: H * 0.08, display: 'flex', gap: H * 0.012}}>
          {sc.colors.map((c) => (
            <div key={c} style={{width: H * 0.05, height: H * 0.05, background: c, border: '1px solid rgba(128,128,128,0.5)'}} />
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const BlueprintScaffold: React.FC = () => (
  <AbsoluteFill style={{background: '#000000'}}>
    {SCENES.map((sc, i) => (
      <Sequence key={sc.id} from={sc.from} durationInFrames={sc.dur}>
        <SceneStub index={i} />
      </Sequence>
    ))}
  </AbsoluteFill>
);

/** Daftarkan di Root: <BlueprintRoot /> atau salin <Composition> ini ke Root Anda. */
export const BlueprintRoot: React.FC = () => (
  <Composition id="Blueprint" component={BlueprintScaffold} durationInFrames={TOTAL_FRAMES} fps={FPS} width={W} height={H} />
);
''' % res["version"]


def make_scene_strips(video: str, crop, res: dict, out_dir: str, cells: int = 8, size: int = 160) -> list:
    sdir = os.path.join(out_dir, "scenes")
    os.makedirs(sdir, exist_ok=True)
    fps = res["source"]["fps"]
    paths = []
    for s in res["scenes"]:
        t0, dur = s["from"] / fps, max(0.3, s["dur"] / fps)
        vf = []
        if crop:
            x, y, w, h = crop
            vf.append(f"crop={w}:{h}:{x}:{y}")
        vf += [f"fps={cells / dur}", f"scale={size}:-2", f"tile={cells}x1"]
        path = os.path.join(sdir, f"scene_{s['id']:02d}.png")
        qa._run(["ffmpeg", "-y", "-v", "error", "-ss", f"{t0:.3f}", "-t", f"{dur:.3f}", "-i", video, "-vf", ",".join(vf),
                 "-frames:v", "1", path], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        paths.append(path)
    return paths


def make_overview(res: dict, strip_paths: list, out_png: str, cols: int = 4, thumb_w: int = 240):
    try:
        from PIL import Image, ImageDraw
    except ImportError:
        return None
    cells = []
    for s, p in zip(res["scenes"], strip_paths):
        im = Image.open(p).convert("RGB")
        cw = im.width // 8
        mid = im.crop((cw * 3, 0, cw * 4, im.height))
        mid = mid.resize((thumb_w, max(1, int(mid.height * thumb_w / mid.width))))
        cells.append((s, mid))
    if not cells:
        return None
    th = max(m.height for _, m in cells)
    rows = (len(cells) + cols - 1) // cols
    pad, lab = 6, 18
    canvas = Image.new("RGB", (cols * (thumb_w + pad) + pad, rows * (th + lab + pad) + pad), (24, 24, 24))
    d = ImageDraw.Draw(canvas)
    for i, (s, m) in enumerate(cells):
        x, y = pad + (i % cols) * (thumb_w + pad), pad + (i // cols) * (th + lab + pad)
        canvas.paste(m, (x, y + lab))
        d.text((x, y + 3), f"S{s['id']:02d} {s['t0']}s {s['transition_in']['type']}", fill=(235, 235, 235))
    canvas.save(out_png)
    return out_png


def write_outputs(res: dict, video: str, out_dir: str, crop, strips: bool = True, scaffold: bool = True) -> dict:
    os.makedirs(out_dir, exist_ok=True)
    files = {}

    def w(name, text):
        p = os.path.join(out_dir, name)
        with open(p, "w", encoding="utf-8") as fh:
            fh.write(text)
        files[name] = p

    w("blueprint.json", _jdump(res))
    w("blueprint.md", render_md(res))
    w("blueprint.ts", render_ts(res))
    if scaffold:
        w("BlueprintScaffold.tsx", render_scaffold(res))
    if strips:
        sp = make_scene_strips(video, crop, res, out_dir)
        files["scenes/"] = os.path.join(out_dir, "scenes")
        ov = make_overview(res, sp, os.path.join(out_dir, "overview.png"))
        if ov:
            files["overview.png"] = ov
    return files


# --------------------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------------------
def add_arguments(p: argparse.ArgumentParser) -> None:
    p.add_argument("video", help="video referensi")
    p.add_argument("--out", default="blueprint", help="folder keluaran (default: blueprint)")
    p.add_argument("--fps", type=float, default=30.0, help="fps analisis (default 30)")
    p.add_argument("--crop", default="auto", help="auto | none | x:y:w:h (area konten; auto membuang letterbox/header statis)")
    p.add_argument("--sensitivity", type=float, default=1.0, help="peka deteksi batas scene (lebih kecil = lebih sedikit scene)")
    p.add_argument("--min-scene", type=float, default=0.8, help="jarak minimum antar batas scene (detik)")
    p.add_argument("--scenes", type=int, default=None, help="paksa jumlah scene (ambil batas terkuat)")
    p.add_argument("--max-seconds", type=float, default=180.0, help="analisis hanya N detik pertama (0 = semua)")
    p.add_argument("--kit", default=None, help="jalur mograph_kit.tsx untuk tabel EZ (default: otomatis)")
    p.add_argument("--no-strips", action="store_true", help="lewati scenes/ dan overview.png")
    p.add_argument("--no-scaffold", action="store_true", help="lewati BlueprintScaffold.tsx")


def run(args) -> dict:
    qa.check_deps(need_pillow=not args.no_strips)
    if not os.path.isfile(args.video):
        sys.exit(f"Video tidak ada: {args.video}")
    res = analyze(args.video, args.fps, args.crop, args.sensitivity, args.min_scene, args.scenes,
                  args.max_seconds or None, args.kit)
    crop = tuple(res["source"]["crop"]) if res["source"]["crop"] else None
    files = write_outputs(res, args.video, args.out, crop, strips=not args.no_strips, scaffold=not args.no_scaffold)
    st = res["style"]
    print(f"Reverse engineering selesai: {st['scenes']} scene, rata-rata {st['avg_scene_s']}s, "
          f"transisi {st['transitions']}, kamera {len(st['camera'])} jenis.")
    for k, v in files.items():
        print(f"  {k:24s} -> {v}")
    for wmsg in res["warnings"]:
        print(f"PERINGATAN: {wmsg}", file=sys.stderr)
    return res


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    add_arguments(ap)
    run(ap.parse_args(argv))


if __name__ == "__main__":
    main()
