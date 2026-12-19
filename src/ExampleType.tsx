import React from 'react';
import {AbsoluteFill, Composition} from 'remotion';
import {
  EZ, prog, useF, useFps, safeArea, whipTransition,
  StackedType, KineticLine, RGBSplit, TABULAR,
  countUp, drawOn, rgbSplit, impactShake, karaokeFill, typewriter, maskReveal,
} from './mograph_kit';

const FPS = 30;
const W = 576;
const H = 1024;
const FAMILY = 'Inter, Arial, sans-serif';
const INK = '#0b0b10', PAPER = '#f5f1e8', ACCENT = '#ff5a36';

// Contoh kata lirik (frame lokal @30 fps di scene C). Proyek nyata: lyricAt() dari lyrics.json.
const WORDS = [
  {text: 'GERAK', start: 6, end: 20}, {text: 'ITU', start: 20, end: 30}, {text: 'HUKUM', start: 30, end: 50},
];

/**
 * Showcase v4.1 (tipografi kinetik), tiga scene yang disambung whipTransition:
 *  A. StackedType: tiga baris mengisi kotak, mask reveal per baris
 *  B. KineticLine huruf demi huruf + countUp tabular + drawOn + hantaman (RGBSplit + impactShake)
 *  C. karaokeFill yang menyapu kata mengikuti vokal + typewriter
 */
const TypeShowcase: React.FC = () => {
  const f = useF(0);
  const {fr, px, width, height} = useFps();
  const sa = safeArea(width, height);

  const wt1 = whipTransition(f, fr(55), fr(18), 1, width);   // A -> B
  const wt2 = whipTransition(f, fr(115), fr(18), 1, width);  // B -> C
  const blur = Math.max(wt1.blurPx, wt2.blurPx);
  const filter = blur > 0 ? `blur(${blur.toFixed(2)}px)` : undefined;

  // ---- Scene A
  const boxW = sa.w * 0.82, boxH = sa.h * 0.9;

  // ---- Scene B (frame lokal fB = f - 60)
  const fB = f - fr(60);
  const hit = fr(16);
  const shake = impactShake(fB, hit, {dur: fr(12), amp: px(26), rotAmp: 0.5, seed: 11});
  const split = rgbSplit(fB, hit, fr(10), px(16), 12);
  const money = countUp(fB, fr(14), fr(34), 0, 12480000, {prefix: 'Rp '});
  const draw = drawOn(fB, fr(22), fr(22), 1, EZ.sharpDeep);

  // ---- Scene C (frame lokal fC = f - 120)
  const fC = f - fr(120);
  const typed = typewriter(fC, fr(34), 'diketik per grafem, bukan per byte 👍', 0.55 * (30 / fr(30)));

  return (
    <AbsoluteFill style={{background: INK, overflow: 'hidden'}}>
      {/* A */}
      <AbsoluteFill style={{transform: `translate3d(${wt1.outX}px, 0, 0)`, filter}}>
        <div style={{position: 'absolute', left: (width - boxW) / 2, top: (height - boxH) / 2}}>
          <StackedType lines={['KINETIC', 'TYPE', 'PACK']} family={FAMILY} weight={900}
            box={{w: boxW, h: boxH}} f={f} start={fr(4)} colors={[PAPER, ACCENT, PAPER]} per={fr(5)} />
        </div>
      </AbsoluteFill>

      {/* B: satu pembungkus dunia yang bergetar sesaat saat hantaman */}
      <AbsoluteFill style={{background: PAPER, transform: `translate3d(${wt1.inX + wt2.outX}px, 0, 0)`, filter}}>
        <AbsoluteFill style={{transform: `translate(${shake.x}px, ${shake.y}px) rotate(${shake.rot}deg)`}}>
          <RGBSplit amount={split.amount} angleDeg={12} id="rgbB" css={{position: 'absolute', inset: 0}}>
            <div style={{position: 'absolute', left: sa.x, top: height * 0.2, color: INK, fontFamily: FAMILY, fontWeight: 800, fontSize: px(120)}}>
              <KineticLine text="huruf demi huruf" f={fB} start={fr(2)} style="rise" total={fr(14)} />
            </div>
            <div style={{position: 'absolute', left: sa.x, top: height * 0.47, color: ACCENT, fontFamily: FAMILY, fontWeight: 900,
              fontSize: px(190), ...TABULAR}}>{money.text}</div>
            <svg style={{position: 'absolute', left: sa.x, top: height * 0.72, width: px(1100), height: px(40), overflow: 'visible'}} viewBox="0 0 1100 40">
              {draw.visible && (
                <path d="M4 22 C 220 2, 420 38, 640 18 S 980 30, 1096 12" pathLength={1} fill="none" stroke={INK} strokeWidth={10}
                  strokeLinecap="round" strokeDasharray={draw.strokeDasharray} strokeDashoffset={draw.strokeDashoffset} />
              )}
            </svg>
          </RGBSplit>
        </AbsoluteFill>
      </AbsoluteFill>

      {/* C */}
      <AbsoluteFill style={{background: INK, transform: `translate3d(${wt2.inX}px, 0, 0)`, filter}}>
        <div style={{position: 'absolute', left: sa.x, top: sa.y, width: sa.w, height: sa.h, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: px(60)}}>
          <div style={{display: 'flex', gap: px(32), fontFamily: FAMILY, fontWeight: 900, fontSize: px(150)}}>
            {WORDS.map((w) => {
              const p = prog(fC, fr(w.start), fr(w.end));          // LINEAR: mengikuti vokal
              const m = maskReveal(fC, fr(w.start) - fr(8), fr(16));
              return (
                <span key={w.text} style={m.wrap}>
                  <span style={{...m.inner, ...karaokeFill(p, '#4a4a55', PAPER)}}>{w.text}</span>
                </span>
              );
            })}
          </div>
          <div style={{fontFamily: 'ui-monospace, Menlo, monospace', fontSize: px(46), color: ACCENT, minHeight: px(60)}}>
            {typed.shown}
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const RootType: React.FC = () => (
  <Composition id="TypeShowcase" component={TypeShowcase} durationInFrames={180} fps={FPS} width={W} height={H} />
);
