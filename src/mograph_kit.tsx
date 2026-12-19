import React from 'react';
import {AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';

export const CLAMP = {
  extrapolateLeft: 'clamp' as const,
  extrapolateRight: 'clamp' as const,
};

/**
 * Koleksi Kurva cubicBezier Terverifikasi Matematis (Alight Motion Project 4, 5, & 23).
 * ATURAN PENTING: Jangan terpaku 1 template! Pilih kurva sesuai durasi & kebutuhan kecepatan awal:
 * - Butuh pop instan (78.9% di t=10%) + ekor panjang (1 arah) -> EZ.expoPop
 * - Keyframe panjang (60-118 fr) dengan ease-in rapi & ekor panjang -> EZ.sharpMax / EZ.sharpDeep
 * - Objek cepat tapi mendarat mulus (Project 4) -> EZ.fastGlide
 * - Estafet kamera multi-segmen (Project 5 & 23) -> EZ.p5Null1, EZ.amTail, EZ.amMid, EZ.amSmooth, EZ.amSym
 */
export const EZ = {
  expoPop: Easing.bezier(0.06, 0.96, 0.0, 1.0),     // Pop instan (78.9% @ t=10%) + ekor sangat panjang (Long-Tail Sharp Easing)
  sharpMax: Easing.bezier(0.42, 0.0, 0.0, 1.0),     // Ease-In-Out paling tajam (86.0% @ t=50%, Project 5 Null 2 & Project 4)
  sharpDeep: Easing.bezier(0.42, 0.0, 0.08, 1.0),   // Tajam untuk long-keyframe zoom/pan 45-60 frame (83.0% @ t=50%)
  fastGlide: Easing.bezier(0.42, 0.0, 0.1407, 1.0), // Cepat & mendarat halus (80.2% @ t=50%, Project 4 Null 1)
  p5Null1: Easing.bezier(0.42, 0.0, 0.1851, 1.0),   // Estafet kamera panjang awal (77.9% @ t=50%, Project 5 Null 1)
  amTail: Easing.bezier(0.42, 0.0, 0.3556, 1.0),    // Masuk tegas, ekor pengereman panjang (Project 23 Move 1)
  amMid: Easing.bezier(0.42, 0.0, 0.4388, 1.0),     // Standar kamera estafet (Project 23 Move 2 & 4)
  amSmooth: Easing.bezier(0.42, 0.0, 0.4984, 1.0),  // Settle & drift halus (Project 23 Move 5)
  amSym: Easing.bezier(0.42, 0.0, 0.58, 1.0),       // S-curve ease-in-out seimbang (50.0% @ t=50%)
  amOut: Easing.bezier(0.42, 0.0, 0.0, 1.0),        // Alias kompatibilitas v1 (= sharpMax)
  whip: Easing.bezier(0.68, 0.0, 0.28, 1.0),        // Whip-pan cepat antar scene (kurva umum, BELUM dari bedah proyek; pertimbangkan whipExit)
  // -- 8 Kurva Baru Terverifikasi Matematis (Alight Motion Gemini 3 & Project 86, 60 fps) --
  impactSlam: Easing.bezier(0.0, 1.0, 0.0, 1.0),      // Hantaman skala ekstrem (74.8% @ t=5%, 84.6% @ t=10%)
  knotSnap: Easing.bezier(0.0, 0.27, 0.0, 1.0),       // Tarikan balik ujung vektor <knot> (55.4% @ t=10%)
  impactOut: Easing.bezier(0.0, 0.0, 0.0, 1.0),       // Shockwave/ghost echo tanpa ease-in (44.6% @ t=10%, 89.0% @ t=50%)
  cardUnfold: Easing.bezier(0.34, 0.0, 0.0, 1.0),     // Mekar width/height kartu tanpa distorsi scale (49.2% @ t=25%)
  whipExit: Easing.bezier(0.63, 0.0, 0.35, 1.0),      // Akselerasi rotasi/zoom keluar scene (1.0% @ t=10%, 93.0% @ t=75%)
  hyperExit: Easing.bezier(0.8918, 0.0, 0.3185, 1.0), // Tahan lama lalu terbang menembus kamera (25.1% @ t=50%, 92.5% @ t=75%)
  ultraWhip: Easing.bezier(1.0, 0.0, 0.3905, 1.0),    // Swipe keluar ekstrem di ujung scene (16.4% @ t=50%, 88.5% @ t=75%)
  arcTension: Easing.bezier(1.0, 0.0, 0.0, 1.0),      // Ketegangan loading ring lalu melesat di tengah (0.4% @ t=10%, 50.0% @ t=50%)
};

/**
 * Additive Keyframe Overlapping (equivalen parenting Null estafet di Alight Motion).
 * Untuk gerak multi-arah (2+ perubahan arah), jumlahkan beberapa add() dengan overlap 65%-84%.
 */
export const add = (
  f: number,
  start: number,
  end: number,
  delta: number,
  easing: (t: number) => number = EZ.amMid
): number => interpolate(f, [start, end], [0, delta], {easing, ...CLAMP});

/**
 * Long-Tail Sharp Easing ("Keyframe Ekor Panjang" - New Project 5).
 * Gunakan untuk gerak 1 arah tunggal (foto kecil->besar, tile grid muncul, logo geser)
 * agar 20% awal tetap cepat/punchy dan 80% sisanya meluncur halus tanpa pernah jatuh ke V = 0.
 */
export const longTail = (
  f: number,
  start: number,
  durationFrames: number,
  from: number,
  to: number,
  easing: (t: number) => number = EZ.expoPop
): number =>
  interpolate(f, [start, start + durationFrames], [from, to], {easing, ...CLAMP});

export type CamMove = {
  s: number; // start frame (mulai di 65%-84% segmen sebelumnya untuk overlapping!)
  e: number; // end frame
  dx?: number;
  dy?: number;
  ds?: number;
  dr?: number;
  drx?: number;
  dry?: number;
  ez?: (t: number) => number;
};

/**
 * Evaluator Rantai Kamera Estafet 2D (Ping-Pong Null Camera Rig).
 * Menjumlahkan seluruh vektor perpindahan sehingga V_total = sum(V_i).
 * CATATAN: Jangan tambahkan Math.sin/cos wobble pada hasil kamera!
 */
export const evalCamChain = (
  f: number,
  moves: CamMove[],
  base: {x?: number; y?: number; s?: number; r?: number} = {}
) => {
  let x = base.x ?? 0;
  let y = base.y ?? 0;
  let s = base.s ?? 1;
  let r = base.r ?? 0;
  for (const m of moves) {
    const ez = m.ez ?? EZ.amMid;
    if (m.dx) x += add(f, m.s, m.e, m.dx, ez);
    if (m.dy) y += add(f, m.s, m.e, m.dy, ez);
    if (m.ds) s += add(f, m.s, m.e, m.ds, ez);
    if (m.dr) r += add(f, m.s, m.e, m.dr, ez);
  }
  return {x, y, s, r};
};

/**
 * Evaluator Rantai Kamera Estafet 6D (x, y, scale, rotZ, rotX, rotY).
 * Pasang bersama `transformOrigin: '0 0'` dan `translate3d(cx, cy, 0) ... translate3d(-cx, -cy, 0)`.
 */
export const evalCam6D = (
  f: number,
  moves: CamMove[],
  base: {x?: number; y?: number; s?: number; rz?: number; rx?: number; ry?: number} = {}
) => {
  let x = base.x ?? 0;
  let y = base.y ?? 0;
  let s = base.s ?? 1;
  let rz = base.rz ?? 0;
  let rx = base.rx ?? 0;
  let ry = base.ry ?? 0;
  for (const m of moves) {
    const ez = m.ez ?? EZ.amMid;
    if (m.dx) x += add(f, m.s, m.e, m.dx, ez);
    if (m.dy) y += add(f, m.s, m.e, m.dy, ez);
    if (m.ds) s += add(f, m.s, m.e, m.ds, ez);
    if (m.dr) rz += add(f, m.s, m.e, m.dr, ez);
    if (m.drx) rx += add(f, m.s, m.e, m.drx, ez);
    if (m.dry) ry += add(f, m.s, m.e, m.dry, ez);
  }
  return {x, y, s, rz, rx, ry};
};

/** Hook frame lokal per scene agar tiap scene bisa ditulis mulai dari frame 0 */
export const useF = (sceneStartFrame: number): number => {
  const globalFrame = useCurrentFrame();
  return globalFrame - sceneStartFrame;
};

const _estimateTextWidth = (text: string, font: string): number => {
  const m = font.match(/(\d+(?:\.\d+)?)px/);
  const px = m ? parseFloat(m[1]) : 64;
  return text.length * px * 0.56;
};

let _measureCtx: CanvasRenderingContext2D | null = null;
export const measureTextWidth = (text: string, font: string): number => {
  if (typeof document === 'undefined') {
    return _estimateTextWidth(text, font);
  }
  if (!_measureCtx) {
    _measureCtx = document.createElement('canvas').getContext('2d');
  }
  if (!_measureCtx) return _estimateTextWidth(text, font);
  _measureCtx.font = font;
  return _measureCtx.measureText(text).width;
};

/**
 * Row: Baris kata kinetic typography dengan blur-in per kata dan re-center otomatis.
 */
export const Row: React.FC<{
  words: string[];
  f: number;
  startFrame?: number;
  stagger?: number;
  dur?: number;
  y?: number;
  canvasWidth?: number;
  fontSize?: number;
  fontWeight?: number;
  fontFamily?: string;
  color?: string;
  gap?: number;
}> = ({
  words,
  f,
  startFrame = 0,
  stagger = 7,
  dur = 28,
  y = 540,
  canvasWidth = 1080,
  fontSize = 72,
  fontWeight = 700,
  fontFamily = '"Inter", -apple-system, sans-serif',
  color = '#111114',
  gap = 20,
}) => {
  const fontSpec = `${fontWeight} ${fontSize}px ${fontFamily}`;
  const widths = words.map((w) => measureTextWidth(w, fontSpec));
  const progs = words.map((_, i) =>
    interpolate(f, [startFrame + i * stagger, startFrame + i * stagger + dur], [0, 1], {
      easing: EZ.expoPop,
      ...CLAMP,
    })
  );

  let totalW = 0;
  words.forEach((_, i) => {
    const p = progs[i];
    if (p > 0.001) {
      totalW += widths[i] * p + (i > 0 ? gap * p : 0);
    }
  });

  let cursorX = (canvasWidth - totalW) / 2;

  return (
    <div style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>
      {words.map((word, i) => {
        const p = progs[i];
        const x = cursorX;
        cursorX += widths[i] * p + gap * p;
        if (p <= 0.001) return null;
        const blur = (1 - p) * 14;
        const ty = (1 - p) * 18;
        const sc = 0.94 + 0.06 * p;
        return (
          <span
            key={`${word}-${i}`}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              fontFamily,
              fontSize,
              fontWeight,
              color,
              whiteSpace: 'nowrap',
              opacity: Math.min(1, p * 2.2),
              filter: blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : undefined,
              transform: `translateY(${ty.toFixed(1)}px) scale(${sc.toFixed(4)})`,
              transformOrigin: 'left center',
            }}
          >
            {word}
          </span>
        );
      })}
    </div>
  );
};

export const Tile: React.FC<{
  width?: number;
  height?: number;
  radius?: number;
  bg?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({width = 220, height = 220, radius = 36, bg = '#FFFFFF', style, children}) => (
  <div
    style={{
      width,
      height,
      borderRadius: radius,
      backgroundColor: bg,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow:
        '0 4px 12px rgba(0,0,0,0.06), 0 18px 40px rgba(0,0,0,0.12), 0 32px 64px rgba(0,0,0,0.08)',
      ...style,
    }}
  >
    {children}
  </div>
);

/**
 * Trans: Pembungkus transisi tumpang tindih (+/-8 frame) anti black-flash.
 * Scene lama TETAP opaque (opacity = inP) saat keluar sambil blur + sedikit scale.
 */
export const Trans: React.FC<{
  f: number;
  dur: number;
  overlap?: number;
  children: React.ReactNode;
}> = ({f, dur, overlap = 8, children}) => {
  if (f < -2 || f > dur + overlap + 2) return null;
  const inP = interpolate(f, [0, overlap], [0, 1], {easing: EZ.expoPop, ...CLAMP});
  const outP = interpolate(f, [dur - overlap, dur], [0, 1], {easing: EZ.amMid, ...CLAMP});
  const blur = (1 - inP) * 10 + outP * 10;
  const scale = 1 + outP * 0.04;
  return (
    <AbsoluteFill
      style={{
        opacity: inP,
        filter: blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : undefined,
        transform: `scale(${scale.toFixed(4)})`,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

export const LiveWaveform: React.FC<{
  f: number;
  rms: number[];
  dark?: boolean;
  bottom?: number;
}> = ({f, rms, dark = false, bottom = 34}) => {
  const idx = Math.max(0, Math.min(rms.length - 1, f));
  const amp = rms[idx] ?? 0.2;
  const pts: string[] = [];
  const count = 44;
  const w = 360;
  const h = 44;
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const x = t * w;
    const env = Math.sin(t * Math.PI);
    const wave = Math.sin(i * 1.65 + f * 0.65) * 0.6 + Math.cos(i * 2.9 - f * 0.9) * 0.4;
    const y = h / 2 + wave * env * amp * 19;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return (
    <div style={{position: 'absolute', left: 0, right: 0, bottom, display: 'flex', justifyContent: 'center', pointerEvents: 'none', zIndex: 50}}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        <polyline
          points={pts.join(' ')}
          fill="none"
          stroke={dark ? 'rgba(255,255,255,0.88)' : 'rgba(18,18,22,0.85)'}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};

/** Progres linear ter-clamp [0, 1] untuk opacity/fade singkat. */
export const prog = (f: number, s: number, e: number): number =>
  Math.max(0, Math.min(1, (f - s) / Math.max(1, e - s)));

/**
 * Exponential Optical Zoom (v3.0):
 * s(p) = s0 * (s1 / s0)^p agar laju perubahan optik d(ln s)/dp konstan pada zoom >2x.
 */
export const expZoom = (s0: number, s1: number, p: number): number =>
  s0 * Math.pow(s1 / s0, Math.max(0, Math.min(1, p)));

/**
 * Focus-Lock untuk Exponential Optical Zoom (v3.0):
 * Menjaga titik fokus (x0, y0) -> (x1, y1) bergerak lurus sempurna tanpa meleset saat skala berubah ekstrem.
 */
export const expZoomFocus = (
  x0: number,
  y0: number,
  s0: number,
  x1: number,
  y1: number,
  s1: number,
  p: number
) => {
  const s = expZoom(s0, s1, p);
  const denom = 1 / s1 - 1 / s0;
  const w = Math.abs(denom) < 1e-6 ? p : (1 / s - 1 / s0) / denom;
  return {x: x0 + (x1 - x0) * w, y: y0 + (y1 - y0) * w, s};
};

/**
 * Velocity-Driven Motion Blur (v3.0):
 * Mengubah kecepatan finite-difference |now - prev| menjadi radius blur SVG (0 px saat lambat).
 */
export const velBlur = (now: number, prev: number, gain = 0.14, maxBlur = 28): number => {
  const b = Math.abs(now - prev) * gain;
  return b < 0.5 ? 0 : Math.min(maxBlur, b);
};

/**
 * Radial Exposure Light-Bloom (v3.0):
 * Mengembalikan opacity [0..maxOpacity] berbentuk kurva parabolik halus tepat di puncak beat cut.
 */
export const beatBloom = (frame: number, peakF: number, halfWidth = 6, maxOpacity = 0.28): number => {
  const dist = Math.abs(frame - peakF);
  if (dist > halfWidth) return 0;
  const x = 1 - dist / halfWidth;
  return maxOpacity * x * x;
};

/**
 * Helper FPS & resolusi (v3.1).
 * Semua durasi di dokumentasi diverifikasi pada 30 fps. Tulis durasi dalam ms agar portabel antar-fps.
 */
export const msToFrames = (ms: number, fps = 30): number => Math.max(1, Math.round((ms / 1000) * fps));

/** Konversi jumlah frame dari fps sumber ke fps proyek (mis. 118 fr @30 -> 236 fr @60). */
export const scaleFrames = (frames: number, fromFps: number, toFps: number): number =>
  Math.max(1, Math.round((frames * toFps) / fromFps));

/** Skala nilai piksel (blur, jarak, ambang) dari lebar referensi 1920 ke lebar komposisi saat ini. */
export const resScale = (px: number, width: number, refWidth = 1920): number => (px * width) / refWidth;

/* ===================== v3.2: Beat sync, Motion Lint, Safe Presets ===================== */

/** Hasil `qa_and_audio_tools.py beats` (frame beat pada fps proyek). */
export type BeatMap = {fps?: number; beats: number[]; strong?: number[]; silences?: [number, number][]; bpm?: number | null};

/** Indeks beat terakhir <= f (-1 jika belum ada). Array beat harus terurut naik. */
const lastBeatIndex = (f: number, beats: number[]): number => {
  let lo = 0, hi = beats.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (beats[mid] <= f) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
};

/** Beat terdekat (maju atau mundur) terhadap f; null jika daftar kosong. */
export const nearestBeat = (f: number, beats: number[]): number | null => {
  if (!beats.length) return null;
  const i = lastBeatIndex(f, beats);
  const a = i >= 0 ? beats[i] : null;
  const b = i + 1 < beats.length ? beats[i + 1] : null;
  if (a === null) return b;
  if (b === null) return a;
  return f - a <= b - f ? a : b;
};

/** Tarik frame ke beat terdekat bila jaraknya <= maxShift (untuk mengunci cut/slam ke beat). */
export const snapToBeat = (f: number, beats: number[], maxShift = 3): number => {
  const nb = nearestBeat(f, beats);
  return nb !== null && Math.abs(nb - f) <= maxShift ? nb : f;
};

/** Denyut halus: 1 tepat di beat lalu meluruh eksponensial (decay dalam frame). Tidak pernah 0 mendadak. */
export const beatPulse = (f: number, beats: number[], decay = 8): number => {
  const i = lastBeatIndex(f, beats);
  return i < 0 ? 0 : Math.exp(-(f - beats[i]) / decay);
};

/** Fase antar-beat 0..1 (0 di beat, mendekati 1 sebelum beat berikutnya). */
export const beatPhase = (f: number, beats: number[]): number => {
  const i = lastBeatIndex(f, beats);
  if (i < 0 || i + 1 >= beats.length) return 0;
  return (f - beats[i]) / Math.max(1, beats[i + 1] - beats[i]);
};

/** Apakah frame f berada di jendela hening audio (freeze dramatis diperbolehkan di sini). */
export const inSilence = (f: number, silences: [number, number][] = []): boolean =>
  silences.some(([s, e]) => f >= s && f <= e);

export type MotionIssue = {kind: 'freeze' | 'spike'; from: number; to: number; detail: string};

/**
 * MOTION LINT: audit fungsi gerak (nilai skalar per frame, mis. y atau scale) TANPA render.
 * - freeze: jeda mati V~0 DI TENGAH gerak (di antara dua gerakan), bukan diam sebelum mulai / sesudah selesai.
 * - spike : lonjakan 1 frame yang jauh melebihi tetangganya (snap tak disengaja, mis. boolean state / piecewise).
 * Satuan eps/spikeMin mengikuti satuan nilai (px, skala x100, dst.). Jendela hening audio bisa dikecualikan via ignore.
 */
export const auditMotion = (
  fn: (f: number) => number,
  from: number,
  to: number,
  opts: {freezeEps?: number; freezeMinFrames?: number; spikeRatio?: number; spikeMin?: number; ignore?: [number, number][]} = {}
): MotionIssue[] => {
  const eps = opts.freezeEps ?? 0.5;
  const minF = opts.freezeMinFrames ?? 3;
  const ratio = opts.spikeRatio ?? 6;
  const spikeMin = opts.spikeMin ?? 40;
  const v: number[] = [];
  for (let f = from + 1; f <= to; f++) v.push(Math.abs(fn(f) - fn(f - 1)));
  const frameOf = (i: number) => from + 1 + i;
  const issues: MotionIssue[] = [];
  let first = -1, last = -1;
  v.forEach((x, i) => { if (x > eps) { if (first < 0) first = i; last = i; } });
  if (first >= 0) {
    let run = -1;
    for (let i = first; i <= last + 1; i++) {
      const still = i <= last && v[i] <= eps;
      if (still) { if (run < 0) run = i; }
      else {
        if (run >= 0 && i - run >= minF && !inSilence(frameOf(run), opts.ignore)) {
          issues.push({kind: 'freeze', from: frameOf(run), to: frameOf(i - 1),
            detail: `V<=${eps} selama ${i - run} frame di tengah gerak (cek if/else piecewise atau keyframe berurutan tanpa overlap)`});
        }
        run = -1;
      }
    }
  }
  for (let i = 1; i < v.length - 1; i++) {
    const nb = (v[i - 1] + v[i + 1]) / 2;
    if (v[i] > spikeMin && v[i] > ratio * Math.max(nb, 1e-6) && !inSilence(frameOf(i), opts.ignore)) {
      issues.push({kind: 'spike', from: frameOf(i), to: frameOf(i),
        detail: `lonjakan ${v[i].toFixed(1)}/frame vs tetangga ${nb.toFixed(1)} (snap 1 frame?)`});
    }
  }
  return issues;
};

export type EaseKind = 'pop' | 'slam' | 'cameraLong' | 'cameraMid' | 'settle' | 'symmetric' | 'exitSoft' | 'exitHard' | 'unfold';

/** Pilih kurva awal yang masuk akal dari jenis gerak + durasi (titik awal, bukan hukum; sesuaikan dengan intuisi). */
export const pickEasing = (kind: EaseKind, durationFrames = 30): ((t: number) => number) => {
  switch (kind) {
    case 'pop': return EZ.expoPop;
    case 'slam': return EZ.impactSlam;
    case 'cameraLong': return durationFrames >= 90 ? EZ.sharpMax : durationFrames >= 45 ? EZ.sharpDeep : EZ.fastGlide;
    case 'cameraMid': return durationFrames >= 50 ? EZ.p5Null1 : EZ.amMid;
    case 'settle': return EZ.amSmooth;
    case 'symmetric': return EZ.amSym;
    case 'exitSoft': return EZ.whipExit;
    case 'exitHard': return durationFrames >= 40 ? EZ.hyperExit : EZ.ultraWhip;
    case 'unfold': return EZ.cardUnfold;
  }
};

/** Delay berundak untuk daftar kata/kartu: frame mulai item ke-i. */
export const stagger = (index: number, per = 4, start = 0): number => start + index * per;

/** Kata masuk: blur 14->0, naik 18->0, skala 0.94->1 (expoPop). Aman: opacity tidak pernah memicu frame kosong. */
export const wordBlurIn = (f: number, start: number, dur = 27): React.CSSProperties => {
  const p = longTail(f, start, dur, 0, 1, EZ.expoPop);
  return {
    opacity: Math.min(1, p * 1.6),
    filter: `blur(${((1 - p) * 14).toFixed(2)}px)`,
    transform: `translateY(${((1 - p) * 18).toFixed(2)}px) scale(${(0.94 + 0.06 * p).toFixed(4)})`,
  };
};

/** Reveal setelah beat-hit: zoom-slam 1.45->1 + blur 15->0. Objek PENUH di frame pertama (bukan spring dari scale(0)). */
export const slamIn = (f: number, start: number, dur = 18): React.CSSProperties => {
  const p = longTail(f, start, dur, 0, 1, EZ.expoPop);
  return {
    transform: `scale(${(1.45 - 0.45 * p).toFixed(4)})`,
    filter: `blur(${((1 - p) * 15).toFixed(2)}px)`,
  };
};

/** Sudut flip 3D yang aman (maks +-72deg, tidak pernah 90deg) + blur apex. p = progres 0..1. */
export const safeFlip = (p: number, dir: 'out' | 'in' = 'out'): {angle: number; blurPx: number} => {
  const q = Math.max(0, Math.min(1, p));
  return {angle: dir === 'out' ? 72 * q : -72 * (1 - q), blurPx: Math.sin(q * Math.PI) * 5};
};

/** Opacity lapisan atas untuk crossfade 2 lapis (pengganti sakelar boolean val > 0.45). */
export const layerCrossfade = (f: number, start: number, dur = 8): number =>
  interpolate(f, [start, start + dur], [0, 1], {easing: EZ.amSym, ...CLAMP});

/** Mekar width/height (bukan scale) agar gambar/border tidak gepeng. */
export const unfoldSize = (
  f: number, start: number, dur: number,
  w0: number, h0: number, w1: number, h1: number
): {width: number; height: number} => ({
  width: longTail(f, start, dur, w0, w1, EZ.cardUnfold),
  height: longTail(f, start, dur, h0, h1, EZ.cardUnfold),
});

/* ===================== v3.5: Lirik, fps otomatis, safe area, preset transisi, registry lint ===================== */

export type LyricWord = {text: string; start: number; end: number};
export type LyricLine = {start: number; end: number; text: string; words: LyricWord[]};
/** Hasil `qa_and_audio_tools.py lyrics lirik.srt lyrics.json` (frame pada fps proyek). */
export type LyricsData = {fps?: number; lines: LyricLine[]};

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

/**
 * Baris lirik aktif pada frame f (baris dengan start terbaru <= f, selama f < end + holdAfter).
 * index -1 bila tidak ada. progress = 0..1 di dalam baris; wordIndex = kata terakhir yang sudah mulai (-1 bila belum).
 * Pasangkan dengan wordBlurIn(f, word.start) / slamIn(f, line.start) untuk reveal kata demi kata.
 */
export const lyricAt = (
  f: number,
  lines: LyricLine[],
  holdAfter = 0
): {index: number; line: LyricLine | null; progress: number; wordIndex: number; wordProgress: number} => {
  let lo = 0, hi = lines.length - 1, idx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].start <= f) { idx = mid; lo = mid + 1; } else hi = mid - 1;
  }
  if (idx < 0 || f >= lines[idx].end + holdAfter) return {index: -1, line: null, progress: 0, wordIndex: -1, wordProgress: 0};
  const line = lines[idx];
  let wi = -1;
  line.words.forEach((w, i) => { if (w.start <= f) wi = i; });
  const w = wi >= 0 ? line.words[wi] : null;
  return {
    index: idx,
    line,
    progress: clamp01((f - line.start) / Math.max(1, line.end - line.start)),
    wordIndex: wi,
    wordProgress: w ? clamp01((f - w.start) / Math.max(1, w.end - w.start)) : 0,
  };
};

/**
 * fps/resolusi proyek di dalam komponen: tulis durasi dalam frame@30 (angka di dokumentasi) lalu `fr()` menskalakannya.
 *   const {fr, ms, px} = useFps();   // 60 fps -> fr(38) = 76
 */
export const useFps = (refFps = 30) => {
  const {fps, width, height} = useVideoConfig();
  return {
    fps, width, height,
    fr: (frames30: number): number => scaleFrames(frames30, refFps, fps),
    ms: (milliseconds: number): number => msToFrames(milliseconds, fps),
    px: (px1920: number): number => resScale(px1920, width),
  };
};

export type SafeKind = 'vertical' | 'landscape' | 'square';

/**
 * Area aman teks/elemen penting. 'vertical' (9:16 Reels/TikTok/Shorts) menyisakan ruang untuk UI platform
 * (kanan + bawah lebih lebar). Rasio adalah PERKIRAAN KONSERVATIF; cek ulang panduan platform terbaru sebelum rilis.
 */
export const safeArea = (
  width: number,
  height: number,
  kind: SafeKind = width < height ? 'vertical' : width === height ? 'square' : 'landscape'
): {top: number; bottom: number; left: number; right: number; x: number; y: number; w: number; h: number} => {
  const r = kind === 'vertical'
    ? {t: 0.13, b: 0.18, l: 0.055, r: 0.11}
    : {t: 0.05, b: 0.05, l: 0.05, r: 0.05};
  const top = height * r.t, bottom = height * r.b, left = width * r.l, right = width * r.r;
  return {top, bottom, left, right, x: left, y: top, w: width - left - right, h: height - top - bottom};
};

const hash01 = (n: number, seed: number): number => {
  let x = (Math.imul(n | 0, 374761393) + Math.imul(seed | 0, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};

/**
 * Stepped / Staccato Glitch: pose bertahap (hold frame per pose), BUKAN gerak linear dan BUKAN wobble sin/cos.
 * Deterministik (hash bilangan bulat, bukan Math.random) sehingga render ulang selalu identik.
 * progress naik per pose 0 -> 1; offset dx/dy mengecil ke 0 sehingga pose terakhir selalu bersih. Opacity tidak disentuh (tidak ada frame kosong).
 */
export const steppedGlitch = (
  f: number,
  start: number,
  opts: {steps?: number; hold?: number; amp?: number; seed?: number} = {}
): {pose: number; progress: number; dx: number; dy: number; active: boolean} => {
  const steps = Math.max(1, opts.steps ?? 5), hold = Math.max(1, opts.hold ?? 2);
  const amp = opts.amp ?? 24, seed = opts.seed ?? 1;
  const pose = Math.max(0, Math.min(steps, Math.floor((f - start) / hold) + 1));
  const progress = pose / steps;
  const k = 1 - progress;
  return {
    pose, progress,
    dx: (hash01(pose * 2, seed) - 0.5) * 2 * amp * k,
    dy: (hash01(pose * 2 + 1, seed) - 0.5) * 2 * amp * 0.4 * k,
    active: pose > 0 && pose < steps,
  };
};

/** Radius terjauh dari (cx, cy) ke sudut kanvas: batas atas irisClip agar iris menutup layar penuh. */
export const irisMaxRadius = (width: number, height: number, cx = width / 2, cy = height / 2): number =>
  Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy));

/**
 * True Match-Cut (radial iris): objek utama tetap SATU elemen DOM; latar BARU diletakkan di belakangnya dan
 * di-clip dengan style `clipPath` ini, sehingga tidak ada ghosting. Terapkan pada lapisan latar baru.
 */
export const irisClip = (
  f: number, start: number, dur: number,
  cx: number, cy: number, maxR: number,
  easing: (t: number) => number = EZ.sharpDeep
): {radius: number; clipPath: string} => {
  const radius = longTail(f, start, dur, 0, maxR, easing);
  return {radius, clipPath: `circle(${radius.toFixed(2)}px at ${cx}px ${cy}px)`};
};

/**
 * Whip-pan antar scene gaya "filmstrip": scene lama keluar ke -dir*width, scene baru masuk dari +dir*width
 * dan keduanya selalu bersebelahan (tanpa celah, tanpa sentuh opacity = tanpa black flash).
 * Blur mengikuti kecepatan nyata (velBlur) dan diskalakan ke lebar komposisi.
 */
export const whipTransition = (
  f: number, start: number, dur: number,
  dir: 1 | -1 = 1,
  width = 1920,
  easing: (t: number) => number = EZ.whipExit
): {
  outX: number; inX: number; blurPx: number; done: boolean;
  outStyle: React.CSSProperties; inStyle: React.CSSProperties;
} => {
  const xAt = (ff: number) => -dir * width * longTail(ff, start, dur, 0, 1, easing);
  const outX = xAt(f);
  const k = 1920 / width;
  const blurPx = resScale(velBlur(outX * k, xAt(f - 1) * k), width);
  const filter = blurPx > 0 ? `blur(${blurPx.toFixed(2)}px)` : undefined;
  const inX = outX + dir * width;
  return {
    outX, inX, blurPx, done: f >= start + dur,
    outStyle: {transform: `translate3d(${outX}px, 0, 0)`, filter},
    inStyle: {transform: `translate3d(${inX}px, 0, 0)`, filter},
  };
};

export type AuditOpts = NonNullable<Parameters<typeof auditMotion>[3]>;

const MOTION_REGISTRY: {name: string; fn: (f: number) => number; from: number; to: number; opts?: AuditOpts}[] = [];

/**
 * Daftarkan fungsi gerak (skalar per frame) agar ikut di-lint oleh auditAll(). Mengembalikan fn apa adanya,
 * jadi bisa dipakai inline:  const ballY = registerMotion('ballY', (f) => 700 + add(...) + add(...), 0, 150);
 */
export const registerMotion = (
  name: string, fn: (f: number) => number, from: number, to: number, opts?: AuditOpts
): ((f: number) => number) => {
  const i = MOTION_REGISTRY.findIndex((m) => m.name === name);
  const row = {name, fn, from, to, opts};
  if (i >= 0) MOTION_REGISTRY[i] = row; else MOTION_REGISTRY.push(row);
  return fn;
};

export const clearMotionRegistry = (): void => { MOTION_REGISTRY.length = 0; };

/** Lint SEMUA gerak terdaftar sekaligus (tanpa render). Panggil sekali saat dev; log ke console.warn bila log = true. */
export const auditAll = (log = true): (MotionIssue & {name: string})[] => {
  const all = MOTION_REGISTRY.flatMap((m) => auditMotion(m.fn, m.from, m.to, m.opts).map((i) => ({...i, name: m.name})));
  if (log) all.forEach((i) => console.warn('[motion-lint]', i.name, i.kind, `f${i.from}-${i.to}`, i.detail));
  return all;
};

// =====================================================================================
// v4.0: 3D (matematika murni; tanpa dependensi three/R3F sehingga tetap bisa dites & dipakai di CSS 3D)
// Aturan emasnya sama dengan 2D: kamera = estafet aditif (overlap 65%-84%), zoom = eksponensial,
// motion blur = mengikuti kecepatan layar. Yang baru: 6 derajat kebebasan + FOV + jarak (dolly).
// =====================================================================================

export type V3 = [number, number, number];

export const addV3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const subV3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scaleV3 = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dotV3 = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const lenV3 = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const normV3 = (a: V3): V3 => {
  const l = lenV3(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const crossV3 = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const lerpV3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export const DEG = Math.PI / 180;

/** Kamera 3D (konvensi three.js: Y ke atas, kamera menatap ke `target`, `fov` = FOV VERTIKAL dalam derajat, `roll` dalam derajat). */
export type Cam3D = {pos: V3; target: V3; fov: number; roll: number};

/** Titik di bola orbit: azimuth 0 = +Z (kamera di depan target), naik ke +X; elevation + = di atas target. */
export const orbitPos = (target: V3, azimuthDeg: number, elevationDeg: number, dist: number): V3 => {
  const az = azimuthDeg * DEG, el = elevationDeg * DEG;
  return [
    target[0] + dist * Math.cos(el) * Math.sin(az),
    target[1] + dist * Math.sin(el),
    target[2] + dist * Math.cos(el) * Math.cos(az),
  ];
};

/**
 * Posisi kamera tanpa rotasi: pasang `fov`, lalu jarak yang membuat bidang z = 0 berukuran tepat 1 world unit = 1 px.
 * Ini jembatan 2D -> 3D: koordinat px kit 2D bisa dipakai apa adanya di scene three.js.
 */
export const pixelPerfectDist = (heightPx: number, fovDeg: number): number =>
  heightPx / (2 * Math.tan((fovDeg * DEG) / 2));

/** Jarak kamera agar objek setinggi `objHeight` (world unit) mengisi `fill` (0..1) tinggi frame. */
export const fitDistance = (objHeight: number, fovDeg: number, fill = 1): number =>
  objHeight / Math.max(1e-6, fill) / (2 * Math.tan((fovDeg * DEG) / 2));

/**
 * Exponential Dolly: padanan 3D expZoom. Skala layar objek ~ 1/jarak, jadi jarak harus eksponensial
 * (d = d0 * (d1/d0)^p) agar laju zoom optik konstan pada perubahan jarak > 2x.
 */
export const expDolly = (d0: number, d1: number, p: number): number => expZoom(d0, d1, p);

/**
 * Dolly Zoom (efek "Vertigo"): subjek di jarak dist0 tetap sebesar semula sementara FOV berubah fov0 -> fov1.
 * tan(fov/2) di-interpolasi eksponensial agar laju pelebaran latar konstan. Mengembalikan {fov, dist} untuk frame itu.
 */
export const dollyZoom = (p: number, fov0Deg: number, fov1Deg: number, dist0: number): {fov: number; dist: number} => {
  const t0 = Math.tan((fov0Deg * DEG) / 2), t1 = Math.tan((fov1Deg * DEG) / 2);
  const t = expZoom(t0, t1, p);
  return {fov: 2 * Math.atan(t) / DEG, dist: (dist0 * t0) / t};
};

export type Move3D = {
  s: number;               // frame mulai (overlap 65%-84% dengan segmen sebelumnya)
  e: number;               // frame selesai
  dAz?: number;            // delta azimuth (derajat)
  dEl?: number;            // delta elevasi (derajat)
  zoom?: number;           // rasio jarak segmen ini: dist_akhir / dist_awal (mis. 0.4 = mendekat 2.5x). Aditif di ruang log.
  dTarget?: V3;            // geser titik tatap (pan/truck)
  dFov?: number;           // delta FOV (derajat)
  dRoll?: number;          // delta roll (derajat)
  ez?: (t: number) => number;
};

export type OrbitBase = {target?: V3; az?: number; el?: number; dist?: number; fov?: number; roll?: number};

/**
 * Evaluator Rantai Kamera Orbit 3D (Null Camera Rig versi 3D): jumlahkan semua gerak (aditif, bukan if/else piecewise).
 *  - az/el/target/fov/roll dijumlah linear; jarak dijumlah di RUANG LOG (= perkalian rasio) sehingga zoom multi-segmen tetap eksponensial.
 * Tidak ada wobble sin/cos. Hasil siap dipasang ke <CameraRig cam={...}/> (mograph_3d.tsx).
 */
export const evalCam3D = (f: number, moves: Move3D[], base: OrbitBase = {}): Cam3D & {az: number; el: number; dist: number} => {
  let az = base.az ?? 0, el = base.el ?? 0, logD = Math.log(base.dist ?? 10);
  let target: V3 = base.target ?? [0, 0, 0];
  let fov = base.fov ?? 40, roll = base.roll ?? 0;
  for (const m of moves) {
    const ez = m.ez ?? EZ.amMid;
    if (m.dAz) az += add(f, m.s, m.e, m.dAz, ez);
    if (m.dEl) el += add(f, m.s, m.e, m.dEl, ez);
    if (m.zoom && m.zoom > 0 && m.zoom !== 1) logD += add(f, m.s, m.e, Math.log(m.zoom), ez);
    if (m.dTarget) target = addV3(target, [add(f, m.s, m.e, m.dTarget[0], ez), add(f, m.s, m.e, m.dTarget[1], ez), add(f, m.s, m.e, m.dTarget[2], ez)]);
    if (m.dFov) fov += add(f, m.s, m.e, m.dFov, ez);
    if (m.dRoll) roll += add(f, m.s, m.e, m.dRoll, ez);
  }
  const dist = Math.exp(logD);
  return {pos: orbitPos(target, az, el, dist), target, fov, roll, az, el, dist};
};

/**
 * Proyeksi titik dunia -> piksel layar (model kamera yang sama dengan three.js PerspectiveCamera).
 * `depth` = jarak sepanjang arah pandang (<= 0 berarti di belakang kamera). `scale` = px per world unit pada kedalaman itu.
 */
export const project3D = (p: V3, cam: Cam3D, width: number, height: number): {x: number; y: number; depth: number; scale: number; visible: boolean} => {
  const fwd = normV3(subV3(cam.target, cam.pos));
  let up0: V3 = Math.abs(fwd[1]) > 0.9999 ? [0, 0, -Math.sign(fwd[1])] : [0, 1, 0];
  let right = normV3(crossV3(fwd, up0));
  let up = crossV3(right, fwd);
  if (cam.roll) {
    const c = Math.cos(cam.roll * DEG), s = Math.sin(cam.roll * DEG);
    const r2: V3 = addV3(scaleV3(right, c), scaleV3(up, s));
    const u2: V3 = addV3(scaleV3(up, c), scaleV3(right, -s));
    right = r2; up = u2;
  }
  const d = subV3(p, cam.pos);
  const zv = dotV3(d, fwd);
  const fpx = height / 2 / Math.tan((cam.fov * DEG) / 2);
  const k = zv > 1e-6 ? fpx / zv : 0;
  return {
    x: width / 2 + dotV3(d, right) * k,
    y: height / 2 - dotV3(d, up) * k,
    depth: zv,
    scale: k,
    visible: zv > 1e-6,
  };
};

/** Kecepatan layar (px/frame, skala 1920 px) sebuah titik dunia antara dua kamera/posisi frame berurutan. */
export const screenSpeed3D = (pNow: V3, camNow: Cam3D, pPrev: V3, camPrev: Cam3D, width: number, height: number): number => {
  const a = project3D(pNow, camNow, width, height), b = project3D(pPrev, camPrev, width, height);
  if (!a.visible || !b.visible) return 0;
  return (Math.hypot(a.x - b.x, a.y - b.y) * 1920) / width;
};

/**
 * Motion blur 3D berbasis kecepatan layar titik acuan (mis. subjek atau target kamera). Terapkan sebagai CSS
 * `filter: blur()` pada pembungkus LUAR canvas (seluruh scene). Untuk blur per-piksel yang akurat lihat
 * references/remotion-3d-workflow.md (CameraMotionBlur) -- lebih mahal.
 */
export const velBlur3D = (
  pNow: V3, camNow: Cam3D, pPrev: V3, camPrev: Cam3D, width: number, height: number, gain = 0.14, maxBlur = 28
): number => resScale(velBlur(screenSpeed3D(pNow, camNow, pPrev, camPrev, width, height), 0, gain, maxBlur), width);

/**
 * Daftarkan seluruh sumbu kamera ke lint gerak (freeze V~0 / snap 1 frame) dengan satu panggilan.
 * Ambang px bawaan auditMotion tidak cocok untuk world unit, jadi ambang dihitung dari `unit` (ukuran khas scene,
 * mis. jarak kamera; bawaan 20): eps = unit*0.00026, spikeMin = unit*0.02 (setara 0,5 px dan 40 px pada 1920 px).
 * FOV/roll (derajat) memakai ambang tetap 0,02 dan 2. `opts` menimpa semuanya.
 */
export const registerCam3D = (
  name: string, fn: (f: number) => Cam3D, from: number, to: number, opts: AuditOpts & {unit?: number} = {}
): ((f: number) => Cam3D) => {
  const {unit = 20, ...rest} = opts;
  const lin: AuditOpts = {freezeEps: unit * 0.00026, spikeMin: unit * 0.02, ...rest};
  const ang: AuditOpts = {freezeEps: 0.02, spikeMin: 2, ...rest};
  const axes: [string, (c: Cam3D) => number, AuditOpts][] = [
    ['pos.x', (c) => c.pos[0], lin], ['pos.y', (c) => c.pos[1], lin], ['pos.z', (c) => c.pos[2], lin],
    ['target.x', (c) => c.target[0], lin], ['target.y', (c) => c.target[1], lin], ['target.z', (c) => c.target[2], lin],
    ['fov', (c) => c.fov, ang], ['roll', (c) => c.roll, ang],
  ];
  for (const [ax, pick, o] of axes) registerMotion(`${name}.${ax}`, (f) => pick(fn(f)), from, to, o);
  return fn;
};

/** Generator acak deterministik (mulberry32). PAKAI INI, bukan Math.random: render paralel Remotion harus identik. */
export const seededRandom = (seed: number): (() => number) => {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Tata letak deterministik: titik merata di bola (Fibonacci), cincin, dan grid pusat-nol pada bidang XY. */
export const fibonacciSphere = (n: number, radius = 1): V3[] =>
  Array.from({length: n}, (_, i) => {
    const y = n === 1 ? 0 : 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = Math.PI * (3 - Math.sqrt(5)) * i;
    return [Math.cos(th) * r * radius, y * radius, Math.sin(th) * r * radius] as V3;
  });
export const ringPoints = (n: number, radius = 1, y = 0): V3[] =>
  Array.from({length: n}, (_, i) => [Math.cos((i / n) * Math.PI * 2) * radius, y, Math.sin((i / n) * Math.PI * 2) * radius] as V3);
export const gridPoints = (cols: number, rows: number, gapX: number, gapY: number): V3[] =>
  Array.from({length: cols * rows}, (_, i) => [((i % cols) - (cols - 1) / 2) * gapX, (((rows - 1) / 2) - Math.floor(i / cols)) * gapY, 0] as V3);

// ---------- CSS 3D (tanpa three.js): parallax sumbu-Z ala Alight Motion ----------

/** Faktor skala layar elemen pada kedalaman z (z > 0 mendekat ke kamera) untuk CSS `perspective` P. */
export const zScale = (z: number, perspective: number): number => perspective / Math.max(1e-6, perspective - z);

/** Kompensasi agar elemen di kedalaman z tetap berukuran piksel aslinya (ukuran desain 2D dipertahankan, hanya parallax yang muncul). */
export const zCompensate = (z: number, perspective: number): number => 1 / zScale(z, perspective);

/**
 * Pasangan style untuk dunia CSS 3D. `outer` (perspective) membungkus `inner` (preserve-3d + transform kamera).
 * rx/ry/rz memutar DUNIA di sekitar titik tatap (orbit kamera ke kanan = ry negatif); tx/ty/tz = posisi titik tatap (truck/dolly).
 * ATURAN: filter/opacity/overflow/clip-path/mask TIDAK boleh ada pada elemen di antara `inner` dan anak 3D-nya
 * (meratakan preserve-3d). Taruh velBlur di pembungkus LUAR `outer`.
 */
export const world3D = (opts: {
  width: number; height: number; perspective?: number;
  rx?: number; ry?: number; rz?: number; tx?: number; ty?: number; tz?: number;
}): {outer: React.CSSProperties; inner: React.CSSProperties} => {
  const P = opts.perspective ?? 1200;
  const {width, height} = opts;
  return {
    outer: {position: 'absolute', inset: 0, perspective: `${P}px`, perspectiveOrigin: `${width / 2}px ${height / 2}px`},
    inner: {
      position: 'absolute', inset: 0, transformStyle: 'preserve-3d', transformOrigin: `${width / 2}px ${height / 2}px`,
      transform: `rotateX(${opts.rx ?? 0}deg) rotateY(${opts.ry ?? 0}deg) rotateZ(${opts.rz ?? 0}deg) translate3d(${-(opts.tx ?? 0)}px, ${-(opts.ty ?? 0)}px, ${-(opts.tz ?? 0)}px)`,
    },
  };
};

/** Style satu lapisan di kedalaman z (preserve-3d) dengan opsi kompensasi ukuran. */
export const layerZ = (z: number, perspective: number, keepSize = false): React.CSSProperties => ({
  position: 'absolute', inset: 0, transformStyle: 'preserve-3d',
  transform: `translate3d(0, 0, ${z}px)${keepSize ? ` scale(${zCompensate(z, perspective)})` : ''}`,
});

// =====================================================================================
// v4.1: Tipografi kinetik. Semua fungsi murni (fungsi dari frame) kecuali komponen di bagian bawah.
// Tujuan: mengisi celah antara "satu kata masuk" (wordBlurIn) dan layout kinetik penuh:
// huruf demi huruf, mask reveal per baris, baris yang mengisi kotak, counter, garis tergambar,
// split RGB, serta guncangan hantaman yang meluruh tepat ke 0.
// =====================================================================================

/** Frame beat terakhir <= f (null bila belum ada). Pasangan impactShake / beatPulse. Array beat harus terurut naik. */
export const lastBeat = (f: number, beats: number[]): number | null => {
  const i = lastBeatIndex(f, beats);
  return i < 0 ? null : beats[i];
};

export type CharUnit = {ch: string; i: number; space: boolean};

/**
 * Pecah teks menjadi grafem (aman untuk huruf beraksen dan emoji ZWJ; memakai Intl.Segmenter bila ada).
 * `i` = urutan di antara karakter NON-spasi (spasi tidak ikut dianimasikan, jadi stagger tidak "bolong").
 */
export const splitChars = (text: string): CharUnit[] => {
  const Seg = (Intl as unknown as {Segmenter?: new (l?: string, o?: object) => {segment: (s: string) => Iterable<{segment: string}>}}).Segmenter;
  const parts: string[] = Seg ? Array.from(new Seg(undefined, {granularity: 'grapheme'}).segment(text), (s) => s.segment) : Array.from(text);
  let i = 0;
  return parts.map((ch) => {
    const space = /^\s+$/.test(ch);
    return {ch, space, i: space ? -1 : i++};
  });
};

export type StaggerFrom = 'start' | 'end' | 'center' | 'edges' | 'random';

/**
 * Delay (frame) unit ke-i dari n unit. `total` membatasi panjang seluruh stagger (delay terakhir = total),
 * jadi kalimat panjang tidak molor melewati beat; tanpa `total` dipakai `per` frame antar unit.
 * from: start (kiri ke kanan) | end | center (tengah ke luar) | edges (tepi ke tengah) | random (deterministik via seed).
 */
export const unitDelay = (
  i: number, n: number,
  opts: {per?: number; total?: number; from?: StaggerFrom; seed?: number} = {}
): number => {
  const last = Math.max(1, n - 1);
  const per = opts.total !== undefined ? opts.total / last : opts.per ?? 2;
  const from = opts.from ?? 'start';
  let rank: number;
  switch (from) {
    case 'end': rank = n - 1 - i; break;
    case 'center': rank = Math.abs(i - (n - 1) / 2) * 2; break;
    case 'edges': rank = n - 1 - Math.abs(i - (n - 1) / 2) * 2; break;
    case 'random': rank = hash01(i, opts.seed ?? 1) * (n - 1); break;
    default: rank = i;
  }
  return Math.max(0, rank) * per;
};

export type CharStyle = 'rise' | 'drop' | 'blur' | 'slam';

/**
 * Gaya masuk satu huruf (pakai di span `display: inline-block`; satuan em sehingga tidak bergantung ukuran font).
 * Semua berakhir BERSIH (tanpa transform/blur tersisa). Opacity naik cepat dan tidak pernah dipakai untuk
 * menyembunyikan huruf yang sudah "mulai", jadi tidak ada frame kosong di tengah gerak.
 */
export const charReveal = (f: number, start: number, style: CharStyle = 'rise', dur = 22): React.CSSProperties => {
  const p = longTail(f, start, dur, 0, 1, EZ.expoPop);
  const q = 1 - p;
  const opacity = Math.min(1, p * 2.2);
  switch (style) {
    case 'drop': return {display: 'inline-block', opacity, filter: `blur(${(q * 6).toFixed(2)}px)`, transform: `translateY(${(-q * 0.7).toFixed(4)}em)`};
    case 'blur': return {display: 'inline-block', opacity, filter: `blur(${(q * 18).toFixed(2)}px)`, transform: `scale(${(1 + 0.12 * q).toFixed(4)})`};
    case 'slam': return {display: 'inline-block', opacity, filter: `blur(${(q * 12).toFixed(2)}px)`, transform: `scale(${(1 + 0.8 * q).toFixed(4)})`};
    default: return {display: 'inline-block', opacity, filter: `blur(${(q * 8).toFixed(2)}px)`, transform: `translateY(${(q * 0.55).toFixed(4)}em)`};
  }
};

/**
 * Mask reveal per baris (teks naik dari balik garis potong): `wrap` = pembungkus overflow hidden,
 * `inner` = teks yang bergeser dari 110% ke 0. Tanpa opacity sama sekali (tidak ada frame kosong, tidak ada ghosting).
 * Padding vertikal kecil di `wrap` menjaga descender (g, y, p) tidak terpotong; atur `pad` bila font Anda lebih tinggi.
 */
export const maskReveal = (
  f: number, start: number, dur = 24, dir: 'up' | 'down' | 'left' | 'right' = 'up', pad = '0.12em'
): {wrap: React.CSSProperties; inner: React.CSSProperties; progress: number} => {
  const p = longTail(f, start, dur, 0, 1, EZ.expoPop);
  const off = ((1 - p) * 110).toFixed(3);
  const t = dir === 'up' ? `translateY(${off}%)` : dir === 'down' ? `translateY(-${off}%)` : dir === 'left' ? `translateX(${off}%)` : `translateX(-${off}%)`;
  return {
    progress: p,
    wrap: {display: 'block', overflow: 'hidden', paddingTop: pad, paddingBottom: pad, marginTop: `-${pad}`, marginBottom: `-${pad}`},
    inner: {display: 'block', transform: t, willChange: 'transform'},
  };
};

/**
 * Karaoke: warna `fill` menyapu kata dari kiri ke kanan mengikuti vokal (progres LINEAR, karena harus sinkron suara,
 * bukan kurva easing). Pakai `lyricAt().wordProgress` atau `prog(f, w.start, w.end)`.
 */
export const karaokeFill = (progress: number, base: string, fill: string): React.CSSProperties => {
  const p = (clamp01(progress) * 100).toFixed(2);
  return {
    backgroundImage: `linear-gradient(90deg, ${fill} ${p}%, ${base} ${p}%)`,
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
    color: 'transparent',
  };
};

/** Ketik teks: potong per grafem. charsPerFrame diberikan untuk 30 fps (skala dengan fps lewat useFps().fr bila perlu). */
export const typewriter = (f: number, start: number, text: string, charsPerFrame = 0.6): {shown: string; count: number; done: boolean} => {
  const g = splitChars(text).map((u) => u.ch);
  const count = Math.max(0, Math.min(g.length, Math.floor((f - start) * charsPerFrame) + (f >= start ? 1 : 0)));
  return {shown: g.slice(0, count).join(''), count, done: count >= g.length};
};

/** Fit satu baris: ukuran font terbesar (px) agar `text` muat dalam maxW. Ukur setelah font SIAP (lihat jebakan 16). */
export const fitFontSize = (
  text: string, family: string, maxW: number,
  opts: {weight?: number | string; min?: number; max?: number} = {}
): number => {
  const probe = 100;
  const w = measureTextWidth(text, `${opts.weight ?? 800} ${probe}px ${family}`);
  const size = w > 0 ? (maxW / w) * probe : opts.max ?? probe;
  return Math.max(opts.min ?? 8, Math.min(opts.max ?? 1e6, size));
};

export type StackLine = {text: string; fontSize: number; width: number; x: number; y: number; height: number};

/**
 * Layout "kata mengisi kotak" (blok tipografi kinetik): tiap baris diskalakan sampai LEBARNYA memenuhi kotak,
 * baris pendek jadi besar, baris panjang jadi kecil. Bila tinggi total melebihi kotak, semua baris dikecilkan seragam
 * (lebar tidak lagi penuh; baris dipusatkan). Posisi `x`/`y` relatif ke pojok kiri-atas kotak; blok dipusatkan vertikal.
 * Tidak memakai letter-spacing; bila font Anda memakainya, ukur dengan font yang sama.
 */
export const stackLayout = (
  lines: string[], family: string, box: {w: number; h: number},
  opts: {weight?: number | string; lineHeight?: number; gap?: number; minSize?: number; maxSize?: number; align?: 'center' | 'left'} = {}
): {lines: StackLine[]; fit: number; totalHeight: number} => {
  const lh = opts.lineHeight ?? 0.92, gap = opts.gap ?? 0, align = opts.align ?? 'center';
  const raw = lines.map((text) => ({text, size: fitFontSize(text, family, box.w, {weight: opts.weight, min: opts.minSize, max: opts.maxSize})}));
  const heightOf = (k: number) => raw.reduce((a, r) => a + r.size * k * lh, 0) + gap * Math.max(0, raw.length - 1);
  const natural = heightOf(1);
  // gap tidak ikut diskalakan; cari k sehingga tinggi total persis memenuhi kotak bila terlalu tinggi
  const sumH = raw.reduce((a, r) => a + r.size * lh, 0);
  const fit = natural > box.h && sumH > 0 ? Math.max(0.01, (box.h - gap * Math.max(0, raw.length - 1)) / sumH) : 1;
  const totalHeight = heightOf(fit);
  let y = (box.h - totalHeight) / 2;
  const out = raw.map((r) => {
    const fontSize = r.size * fit, height = fontSize * lh;
    const width = measureTextWidth(r.text, `${opts.weight ?? 800} ${fontSize}px ${family}`);
    const x = align === 'center' ? (box.w - width) / 2 : 0;
    const line: StackLine = {text: r.text, fontSize, width, x, y, height};
    y += height + gap;
    return line;
  });
  return {lines: out, fit, totalHeight};
};

/** Angka berbasis titik (id) atau koma (en) sebagai pemisah ribuan. Manual agar identik di semua mesin render (tanpa ICU). */
export const formatNumber = (n: number, decimals = 0, locale: 'id' | 'en' = 'id'): string => {
  const neg = n < 0 && Number(Math.abs(n).toFixed(decimals)) !== 0;
  const [int, dec] = Math.abs(n).toFixed(decimals).split('.');
  const thousands = locale === 'id' ? '.' : ',', point = locale === 'id' ? ',' : '.';
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
  return (neg ? '-' : '') + grouped + (dec ? point + dec : '');
};

/** Style untuk angka yang berubah: lebar digit tetap sehingga counter tidak bergetar ke kiri-kanan. */
export const TABULAR: React.CSSProperties = {fontVariantNumeric: 'tabular-nums', fontFeatureSettings: '"tnum"'};

/** Counter 1 arah dengan ekor panjang (cepat di awal, merayap di akhir); frame terakhir TEPAT `to`. */
export const countUp = (
  f: number, start: number, dur: number, from: number, to: number,
  opts: {ease?: (t: number) => number; decimals?: number; locale?: 'id' | 'en'; prefix?: string; suffix?: string} = {}
): {value: number; text: string} => {
  const d = opts.decimals ?? 0;
  const raw = longTail(f, start, dur, from, to, opts.ease ?? EZ.expoPop);
  const k = Math.pow(10, d);
  const value = f >= start + dur ? to : Math.round(raw * k) / k;
  return {value, text: `${opts.prefix ?? ''}${formatNumber(value, d, opts.locale ?? 'id')}${opts.suffix ?? ''}`};
};

/**
 * Garis tergambar (SVG stroke draw-on). Beri `pathLength={1}` pada <path> agar tidak perlu mengukur panjang;
 * `visible` false sebelum mulai (hindari titik dari strokeLinecap round saat progres 0).
 */
export const drawOn = (
  f: number, start: number, dur: number, pathLength = 1,
  easing: (t: number) => number = EZ.sharpDeep
): {strokeDasharray: string; strokeDashoffset: number; progress: number; visible: boolean} => {
  const p = longTail(f, start, dur, 0, 1, easing);
  return {strokeDasharray: `${pathLength}`, strokeDashoffset: pathLength * (1 - p), progress: p, visible: f >= start && p > 0};
};

/**
 * Split RGB (chromatic aberration) sesaat saat hantaman: amount = amp pada frame `hit`, meluruh eksponensial ke 0
 * dan TEPAT 0 setelah `dur`. Merah ke +arah, biru ke -arah, hijau tetap. Render lewat komponen <RGBSplit>.
 */
export const rgbSplit = (
  f: number, hit: number, dur = 10, amp = 14, angleDeg = 0
): {amount: number; r: {x: number; y: number}; g: {x: number; y: number}; b: {x: number; y: number}} => {
  const t = (f - hit) / Math.max(1, dur);
  const amount = t < 0 || t >= 1 ? 0 : amp * Math.pow(1 - t, 2);
  const a = angleDeg * DEG, dx = Math.cos(a) * amount, dy = Math.sin(a) * amount;
  return {amount, r: {x: dx, y: dy}, g: {x: 0, y: 0}, b: {x: -dx, y: -dy}};
};

// noise 1D halus dari hash bilangan bulat (smoothstep antar titik), deterministik
const valueNoise = (t: number, seed: number): number => {
  const i = Math.floor(t), k = t - i, s = k * k * (3 - 2 * k);
  return hash01(i, seed) * (1 - s) + hash01(i + 1, seed) * s;
};

/**
 * Guncangan hantaman (impact shake): HANYA transien. Envelope (1-t)^2 dari frame `hit`, lalu TEPAT 0 setelah `dur`.
 * Ini pengecualian sempit dari larangan wobble: bukan getar terus-menerus, tidak ada sin/cos, noise deterministik
 * (render paralel identik), dan kamera selalu kembali bersih. Jangan didaftarkan ke auditAll tanpa `ignore` pada jendelanya.
 */
export const impactShake = (
  f: number, hit: number,
  opts: {dur?: number; amp?: number; rotAmp?: number; seed?: number; rate?: number} = {}
): {x: number; y: number; rot: number; active: boolean} => {
  const dur = Math.max(1, opts.dur ?? 12), amp = opts.amp ?? 22, rotAmp = opts.rotAmp ?? 0.6, seed = opts.seed ?? 7, rate = opts.rate ?? 0.6;
  const t = (f - hit) / dur;
  if (t < 0 || t >= 1) return {x: 0, y: 0, rot: 0, active: false};
  const env = Math.pow(1 - t, 2), u = (f - hit) * rate + 1;
  const n = (s: number) => (valueNoise(u, seed * 3 + s) - 0.5) * 2;
  return {x: n(0) * amp * env, y: n(1) * amp * 0.7 * env, rot: n(2) * rotAmp * env, active: true};
};

/* ---- Komponen v4.1 ---- */

/**
 * Satu baris teks huruf demi huruf. Kata tidak pernah putus di tengah (tiap kata = inline-block nowrap).
 * `total` (frame) membatasi seluruh stagger; `from` mengatur arah. Gaya/warna teks diwariskan dari pembungkus.
 */
export const KineticLine: React.FC<{
  text: string; f: number; start: number;
  style?: CharStyle; dur?: number; per?: number; total?: number; from?: StaggerFrom; seed?: number;
  css?: React.CSSProperties;
}> = ({text, f, start, style = 'rise', dur = 22, per, total, from = 'start', seed = 1, css}) => {
  const units = splitChars(text);
  const n = units.filter((u) => !u.space).length;
  const words: CharUnit[][] = [];
  let cur: CharUnit[] = [];
  units.forEach((u) => { if (u.space) { if (cur.length) words.push(cur); cur = []; } else cur.push(u); });
  if (cur.length) words.push(cur);
  return (
    <span style={{display: 'inline-block', ...css}}>
      {words.map((w, wi) => (
        <React.Fragment key={wi}>
          <span style={{display: 'inline-block', whiteSpace: 'nowrap'}}>
            {w.map((u) => (
              <span key={u.i} style={charReveal(f, start + unitDelay(u.i, n, {per, total, from, seed}), style, dur)}>{u.ch}</span>
            ))}
          </span>
          {wi < words.length - 1 ? ' ' : null}
        </React.Fragment>
      ))}
    </span>
  );
};

/**
 * Blok kata mengisi kotak (stackLayout + maskReveal per baris). `colors` memberi warna per baris (berulang bila lebih pendek).
 * Posisi absolut di dalam kotak w x h; letakkan di dalam container Anda.
 */
export const StackedType: React.FC<{
  lines: string[]; family: string; box: {w: number; h: number}; f: number; start: number;
  weight?: number | string; lineHeight?: number; gap?: number; colors?: string[]; per?: number; dur?: number;
  dir?: 'up' | 'down' | 'left' | 'right';
}> = ({lines, family, box, f, start, weight = 800, lineHeight = 0.92, gap = 0, colors = ['#fff'], per = 4, dur = 24, dir = 'up'}) => {
  const L = stackLayout(lines, family, box, {weight, lineHeight, gap});
  return (
    <div style={{position: 'relative', width: box.w, height: box.h}}>
      {L.lines.map((ln, i) => {
        const m = maskReveal(f, start + i * per, dur, dir);
        return (
          <div key={i} style={{position: 'absolute', left: ln.x, top: ln.y, height: ln.height, width: Math.ceil(ln.width) + 2}}>
            <div style={{...m.wrap, height: ln.height}}>
              <div style={{...m.inner, fontFamily: family, fontWeight: weight, fontSize: ln.fontSize, lineHeight: `${ln.height}px`,
                color: colors[i % colors.length], whiteSpace: 'nowrap'}}>{ln.text}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

/**
 * Pembungkus split RGB: tiga salinan kanal R/G/B digeser lalu digabung (screen) lewat filter SVG,
 * jadi bekerja untuk konten DOM apa pun. amount = 0 -> children dirender apa adanya (tanpa filter, tanpa biaya).
 * Beri `id` unik bila ada lebih dari satu RGBSplit dalam frame yang sama.
 */
export const RGBSplit: React.FC<{
  amount: number; angleDeg?: number; id?: string; children?: React.ReactNode; css?: React.CSSProperties;
}> = ({amount, angleDeg = 0, id = 'rgbsplit', children, css}) => {
  if (amount < 0.05) return <div style={css}>{children}</div>;
  const a = angleDeg * DEG, dx = Math.cos(a) * amount, dy = Math.sin(a) * amount;
  return (
    <div style={{...css, filter: `url(#${id})`}}>
      <svg width="0" height="0" style={{position: 'absolute'}} aria-hidden>
        <filter id={id} x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
          <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
          <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
          <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
          <feOffset in="r" dx={dx} dy={dy} result="ro" />
          <feOffset in="b" dx={-dx} dy={-dy} result="bo" />
          <feBlend in="ro" in2="g" mode="screen" result="rg" />
          <feBlend in="rg" in2="bo" mode="screen" />
        </filter>
      </svg>
      {children}
    </div>
  );
};
