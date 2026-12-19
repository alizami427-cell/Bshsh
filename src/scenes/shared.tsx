import React from 'react';
import {staticFile} from 'remotion';
import {EZ, longTail, seededRandom} from '../mograph_kit';

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export const FULL_W = 576;
export const FULL_H = 1024;
export const STAGE_W = 576;
export const STAGE_H = 580;
export const STAGE_TOP = 220;

export const FONT_SANS =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Segoe UI", Roboto, sans-serif';
export const FONT_SERIF =
  '"Playfair Display", "Georgia", "Times New Roman", serif';
export const FONT_MONO =
  '"JetBrains Mono", "Fira Code", "SF Mono", Menlo, Consolas, monospace';

export const AlbumArt: React.FC<{
  size: number;
  radius?: number;
  style?: React.CSSProperties;
}> = ({size, radius = 8, style}) => (
  <img
    src={staticFile('album-cover.png')}
    alt="December - Neck Deep"
    style={{
      width: size,
      height: size,
      borderRadius: radius,
      objectFit: 'cover',
      display: 'block',
      ...style,
    }}
  />
);

/**
 * Hero shared-element Airplane Mode badge used in the Calendar -> Control Center True Match-Cut.
 */
export const AirplaneBadge: React.FC<{
  size: number;
  glow?: number;
  style?: React.CSSProperties;
}> = ({size, glow = 1, style}) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: '50%',
      background: 'radial-gradient(circle at 35% 30%, #3ca0ff 0%, #0d84fa 65%, #0663c7 100%)',
      boxShadow: `0 0 ${Math.round(size * 0.45 * glow)}px rgba(13, 132, 250, ${0.65 * glow})`,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      ...style,
    }}
  >
    <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="#ffffff">
      <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
    </svg>
  </div>
);

/**
 * Deterministic rain streaks for Scene 8 (Stage) and Scene 10 (Lock Screen).
 */
export const RainLayer: React.FC<{
  frame: number;
  count?: number;
  opacity?: number;
  seed?: number;
  width?: number;
  height?: number;
}> = ({frame, count = 36, opacity = 0.25, seed = 42, width = STAGE_W, height = STAGE_H}) => {
  const rng = seededRandom(seed);
  const drops: React.ReactNode[] = [];
  for (let i = 0; i < count; i++) {
    const x0 = rng() * width;
    const y0 = rng() * height;
    const speed = 14 + rng() * 14;
    const len = 14 + rng() * 18;
    const op = (0.35 + rng() * 0.65) * opacity;
    const y = (y0 + frame * speed) % (height + 40) - 20;
    const x = (x0 - frame * 2.2 + width * 10) % width;
    drops.push(
      <line
        key={i}
        x1={x}
        y1={y}
        x2={x - 3}
        y2={y + len}
        stroke="#c6dcff"
        strokeWidth={1.1}
        strokeLinecap="round"
        opacity={op}
      />,
    );
  }
  return (
    <svg
      width={width}
      height={height}
      style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}
    >
      {drops}
    </svg>
  );
};

/**
 * Sitting stickman (used in Calendar popup & Lock Screen outro).
 */
export const SittingStickman: React.FC<{
  size?: number;
  color?: string;
  style?: React.CSSProperties;
}> = ({size = 38, color = '#1c1e24', style}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    fill="none"
    stroke={color}
    strokeWidth={2.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    style={style}
  >
    {/* Head tilted slightly down */}
    <circle cx="22" cy="12" r="5.5" />
    {/* Hunched torso */}
    <path d="M21 17.5 C19 24, 18 29, 17 34" />
    {/* Arms hugging knees */}
    <path d="M20 22 L28 29 L24 34" />
    {/* Bent legs */}
    <path d="M17 34 L26 30 L28 40" />
    <path d="M17 34 L22 39 L31 40" />
  </svg>
);

/**
 * Animated standing -> kneeling -> collapsed stickman for Scene 8 (f682..f735).
 */
export const StageStickman: React.FC<{
  localFrame: number; // relative to global f668
}> = ({localFrame}) => {
  // Global f703 -> local 35 (kneel start), f715 -> local 47 (kneeled)
  // Global f721 -> local 53 (fall start), f732 -> local 64 (flat on floor)
  const kneelP = longTail(localFrame, 32, 16, 0, 1, EZ.amMid);
  const fallP = longTail(localFrame, 52, 14, 0, 1, EZ.impactSlam);
  const rippleP = longTail(localFrame, 60, 22, 0, 1, EZ.sharpMax);

  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const pose = (stand: number, kneel: number, flat: number) =>
    lerp(lerp(stand, kneel, kneelP), flat, fallP);

  const headX = pose(60, 56, 30);
  const headY = pose(24, 52, 92);
  const neckX = pose(60, 58, 40);
  const neckY = pose(34, 60, 94);
  const hipX = pose(60, 62, 68);
  const hipY = pose(64, 80, 96);
  const kneeX = pose(57, 74, 84);
  const kneeY = pose(82, 96, 97);
  const footX = pose(56, 86, 98);
  const footY = pose(100, 97, 98);

  const knee2X = pose(64, 70, 82);
  const knee2Y = pose(82, 95, 98);
  const foot2X = pose(66, 82, 95);
  const foot2Y = pose(100, 97, 99);

  const handX = pose(52, 54, 48);
  const handY = pose(58, 86, 97);
  const hand2X = pose(68, 66, 54);
  const hand2Y = pose(58, 84, 98);

  return (
    <svg
      width={120}
      height={115}
      viewBox="0 0 120 115"
      fill="none"
      style={{overflow: 'visible'}}
    >
      {/* Floor impact ripple when hitting the ground */}
      {rippleP > 0 && rippleP < 0.99 && (
        <ellipse
          cx={62}
          cy={98}
          rx={18 + rippleP * 44}
          ry={3 + rippleP * 6}
          stroke="#9cc2ff"
          strokeWidth={1.4}
          opacity={(1 - rippleP) * 0.55}
        />
      )}
      <g
        stroke="#f4f7ff"
        strokeWidth={2.7}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{filter: 'drop-shadow(0 0 6px rgba(170,210,255,0.55))'}}
      >
        <circle cx={headX} cy={headY} r={7.2} />
        <line x1={neckX} y1={neckY} x2={hipX} y2={hipY} />
        <line x1={neckX} y1={neckY + 3} x2={handX} y2={handY} />
        <line x1={neckX} y1={neckY + 3} x2={hand2X} y2={hand2Y} />
        <polyline points={`${hipX},${hipY} ${kneeX},${kneeY} ${footX},${footY}`} />
        <polyline points={`${hipX},${hipY} ${knee2X},${knee2Y} ${foot2X},${foot2Y}`} />
      </g>
    </svg>
  );
};

/**
 * Heart that cracks and splits in two halves with a lightning flash (global f685..f715).
 */
export const HeartSplit: React.FC<{
  localFrame: number; // relative to global f668
}> = ({localFrame}) => {
  // Global f685 = local 17 (crack appears), f697 = local 29 (lightning + split starts)
  const crackOp = clamp01((localFrame - 16) / 6);
  const splitP = longTail(localFrame, 28, 22, 0, 1, EZ.sharpMax);
  const lightning = localFrame >= 28 && localFrame <= 31 ? 1 - (localFrame - 28) / 4 : 0;
  const dim = 1 - splitP * 0.25;

  const sep = splitP * 11;
  const tilt = splitP * 14;

  return (
    <div style={{position: 'relative', width: 72, height: 68}}>
      {/* Thin lightning bolt above heart at f697 */}
      {lightning > 0 && (
        <svg
          width={40}
          height={64}
          viewBox="0 0 40 64"
          style={{
            position: 'absolute',
            left: 16,
            top: -54,
            opacity: lightning,
            filter: 'drop-shadow(0 0 8px #ffffff)',
          }}
        >
          <polyline
            points="22,0 14,22 23,26 16,50 20,62"
            fill="none"
            stroke="#eef6ff"
            strokeWidth={2}
          />
        </svg>
      )}
      <svg
        width={72}
        height={68}
        viewBox="0 0 72 68"
        style={{
          overflow: 'visible',
          filter: `drop-shadow(0 0 ${10 * dim}px rgba(211,30,73,0.55))`,
          opacity: dim,
        }}
      >
        {/* Left half */}
        <g transform={`translate(${-sep}, ${splitP * 3}) rotate(${-tilt} 36 36)`}>
          <path
            d="M36 58 L14 37 C4 27 6 12 19 9 C27 7 33 12 36 18 L33 27 L38 35 L33 44 L36 58 Z"
            fill="#d31e49"
          />
        </g>
        {/* Right half */}
        <g transform={`translate(${sep}, ${splitP * 3}) rotate(${tilt} 36 36)`}>
          <path
            d="M36 58 L33 44 L38 35 L33 27 L36 18 C39 12 45 7 53 9 C66 12 68 27 58 37 L36 58 Z"
            fill="#f06f85"
          />
        </g>
        {/* Crack line before full split */}
        {crackOp > 0 && splitP < 0.35 && (
          <polyline
            points="36,18 33,27 38,35 33,44 36,56"
            fill="none"
            stroke="#fff4f6"
            strokeWidth={1.6}
            opacity={crackOp * (1 - splitP * 2.5)}
          />
        )}
      </svg>
    </div>
  );
};
