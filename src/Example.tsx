import React from 'react';
import {AbsoluteFill, Composition} from 'remotion';
import {
  EZ, add, longTail, expZoomFocus, prog, velBlur, useF, useFps, msToFrames, resScale,
  registerMotion, auditAll, beatPulse, wordBlurIn, stagger,
  lyricAt, safeArea, steppedGlitch, irisClip, irisMaxRadius, whipTransition,
  type LyricLine,
} from './mograph_kit';

const FPS = 30;
const W = 576;
const H = 1024;

// Hasil `qa_and_audio_tools.py beats wave.json beats.json` (contoh: 120 BPM pada 30 fps).
// `init_project.sh` mengganti baris ini dengan impor src/beats.json.
import beatsJson from './beats.json';
const BEATS: number[] = beatsJson.beats;
const WORDS = ['KINETIC', 'MOGRAPH', 'V3.5'];

// Hasil `qa_and_audio_tools.py lyrics lirik.srt lyrics.json` (contoh kecil; frame @30 fps).
// Proyek nyata: `import lyricsJson from './lyrics.json'; const LYRICS = lyricsJson.lines;`
const LYRICS: LyricLine[] = [
  {start: 6, end: 40, text: 'GERAK ITU HUKUM', words: [
    {text: 'GERAK', start: 6, end: 16}, {text: 'ITU', start: 16, end: 24}, {text: 'HUKUM', start: 24, end: 40}]},
  {start: 42, end: 84, text: 'BUKAN SLIDE', words: [
    {text: 'BUKAN', start: 42, end: 60}, {text: 'SLIDE', start: 60, end: 84}]},
];

// Gerak bola sebagai fungsi murni. registerMotion() mendaftarkannya agar ikut di-lint oleh auditAll()
// tanpa render: jeda mati V~0 dan snap 1 frame terdeteksi sebelum Anda menonton hasilnya.
const ballYAt = registerMotion('ballY', (f: number) => {
  const up = {s: 10, e: 10 + msToFrames(1500, FPS)};
  const down = {s: up.s + Math.round((up.e - up.s) * 0.78), e: up.e + msToFrames(1200, FPS)};
  return 700 + add(f, up.s, up.e, -410, EZ.sharpMax) + add(f, down.s, down.e, +394, EZ.fastGlide);
}, 0, 150);

// MOTION LINT (hanya saat dev): satu panggilan untuk semua gerak terdaftar
if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') auditAll();

/**
 * Scene demo: satu World Container (Unified Parenting), tiga teknik inti:
 *  - longTail  : kartu tumbuh 1 arah (EZ.expoPop)
 *  - add()     : bola naik lalu jatuh, ADITIF (tanpa if/else piecewise)
 *  - expZoom   : zoom 6x -> 1x eksponensial dengan focus-lock, plus velBlur pada kecepatan kamera
 */
const DemoScene: React.FC = () => {
  const f = useF(0);

  // 1) Kartu pop-in (1 arah)
  const cardScale = longTail(f, 0, msToFrames(1800, FPS), 0.12, 1.0, EZ.expoPop);

  // 2) Bola naik lalu jatuh (aditif, lihat ballYAt di atas)
  const ballY = ballYAt(f);

  // 3) Kamera: zoom eksponensial + focus-lock
  const p = prog(f, 0, msToFrames(2500, FPS));
  const cam = expZoomFocus(W * 0.5, H * 0.5, 6, W * 0.5, H * 0.5, 1, EZ.impactOut(p));
  const prevP = prog(f - 1, 0, msToFrames(2500, FPS));
  const prevCam = expZoomFocus(W * 0.5, H * 0.5, 6, W * 0.5, H * 0.5, 1, EZ.impactOut(prevP));
  const blur = resScale(velBlur(cam.s * 100, prevCam.s * 100), W);

  return (
    <AbsoluteFill style={{background: '#0b0b10', overflow: 'hidden'}}>
      {/* WORLD CONTAINER: semua elemen satu ruang kamera di satu parent */}
      <div
        style={{
          position: 'absolute', inset: 0, transformOrigin: '0 0',
          transform: `translate3d(${W / 2}px, ${H / 2}px, 0) scale(${cam.s}) translate3d(${-cam.x}px, ${-cam.y}px, 0)`,
          filter: blur > 0 ? `blur(${blur}px)` : undefined,
        }}
      >
        <div style={{position: 'absolute', left: 660, top: 300, width: 600, height: 380, borderRadius: 32,
          background: '#f5f1e8', transform: `scale(${cardScale})`, transformOrigin: '50% 50%'}} />
        {WORDS.map((w, i) => (
          <div key={w} style={{position: 'absolute', left: 700, top: 360 + i * 90, color: '#0b0b10', fontSize: 72, fontWeight: 800,
            fontFamily: 'Inter, sans-serif', ...wordBlurIn(f, stagger(i, 6, 20))}}>{w}</div>
        ))}
        <div style={{position: 'absolute', left: 930, top: ballY, width: 60, height: 60, borderRadius: 30, background: '#ff5a36', transform: `scale(${1 + 0.25 * beatPulse(f, BEATS)})`}} />
      </div>
    </AbsoluteFill>
  );
};

/**
 * Showcase v3.5: lirik (lyricAt + wordBlurIn), whip-pan filmstrip (whipTransition), iris match-cut (irisClip),
 * stepped glitch (steppedGlitch), safe area, dan durasi yang otomatis ikut fps proyek (useFps).
 */
const ShowcaseScene: React.FC = () => {
  const f = useF(0);
  const {fr, width, height} = useFps();
  const sa = safeArea(width, height);
  const lyric = lyricAt(f, LYRICS.map((l) => ({
    ...l, start: fr(l.start), end: fr(l.end), words: l.words.map((w) => ({...w, start: fr(w.start), end: fr(w.end)})),
  })), fr(6));

  const wt = whipTransition(f, fr(90), fr(24), 1, width);                // scene A -> B
  const iris = irisClip(f, fr(120), fr(24), width / 2, height / 2, irisMaxRadius(width, height));
  const gl = steppedGlitch(f, fr(126), {steps: 5, hold: Math.max(1, fr(2)), amp: resScale(30, width), seed: 7});

  return (
    <AbsoluteFill style={{background: '#0b0b10', overflow: 'hidden'}}>
      {/* Scene A: lirik */}
      <AbsoluteFill style={{...wt.outStyle, background: '#0b0b10'}}>
        <div style={{position: 'absolute', left: sa.x, top: sa.y, width: sa.w, height: sa.h,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: resScale(28, width)}}>
          {lyric.line?.words.map((w) => (
            <span key={w.text + w.start} style={{color: '#f5f1e8', fontSize: resScale(120, width), fontWeight: 800,
              fontFamily: 'Inter, sans-serif', ...wordBlurIn(f, w.start)}}>{w.text}</span>
          ))}
        </div>
      </AbsoluteFill>

      {/* Scene B: latar krem + iris oranye (match-cut) + blok glitch bertahap */}
      <AbsoluteFill style={{...wt.inStyle, background: '#f5f1e8'}}>
        <AbsoluteFill style={{background: '#ff5a36', clipPath: iris.clipPath}} />
        <div style={{position: 'absolute', left: width / 2 - resScale(300, width), top: height / 2 - resScale(60, width),
          width: resScale(600, width) * Math.max(0.0001, gl.progress), height: resScale(120, width),
          background: '#0b0b10', transform: `translate(${gl.dx}px, ${gl.dy}px)`}} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const Root: React.FC = () => (
  <>
    <Composition id="Demo" component={DemoScene} durationInFrames={150} fps={FPS} width={W} height={H} />
    <Composition id="Showcase" component={ShowcaseScene} durationInFrames={180} fps={FPS} width={W} height={H} />
  </>
);
