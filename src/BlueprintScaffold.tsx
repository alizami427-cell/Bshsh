// AUTO-GENERATED oleh `reverse` (v4.2). Kerangka komposisi: tiap scene pada frame yang benar, kamera hasil ukur, denyut beat.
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
          transformOrigin: '50% 50%',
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
            borderRadius: '50%',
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
