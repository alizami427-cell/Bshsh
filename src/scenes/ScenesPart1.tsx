import React from 'react';
import {AbsoluteFill} from 'remotion';
import {
  EZ,
  add,
  beatPulse,
  evalCamChain,
  longTail,
  seededRandom,
  typewriter,
  velBlur,
  wordBlurIn,
} from '../mograph_kit';
import {BEATS} from '../blueprint';
import {
  AlbumArt,
  FONT_MONO,
  FONT_SANS,
  FONT_SERIF,
  STAGE_H,
  STAGE_W,
  clamp01,
} from './shared';

// ============================================================================
// SCENE 1: Intro Title (global f0 .. f49)
// ============================================================================
export const Scene1Intro: React.FC<{frame: number}> = ({frame}) => {
  const scale = longTail(frame, 0, 49, 0.96, 1.25, EZ.sharpDeep);
  const rot = longTail(frame, 0, 49, 0.6, -1.6, EZ.sharpDeep);
  const cardOp = clamp01(frame / 10);
  const titleStyle = wordBlurIn(frame, 4, 24);
  const pulse = beatPulse(frame, BEATS, 7);

  return (
    <AbsoluteFill style={{background: '#08080a', overflow: 'hidden'}}>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          transformOrigin: '50% 50%',
          transform: `scale(${scale.toFixed(4)}) rotate(${rot.toFixed(3)}deg)`,
        }}
      >
        {/* Top subtle metadata */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            width: 210,
            fontSize: 7,
            letterSpacing: 1.6,
            color: 'rgba(255,255,255,0.42)',
            fontFamily: FONT_SANS,
            marginBottom: 14,
            opacity: cardOp,
          }}
        >
          <span>REL. 2015 // LNOTGY</span>
          <span>TRACK 05</span>
        </div>

        {/* Album art x Star tile */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            opacity: cardOp,
          }}
        >
          <AlbumArt
            size={84}
            radius={6}
            style={{
              boxShadow: '0 8px 24px rgba(0,0,0,0.65)',
              transform: `scale(${(1 + pulse * 0.035).toFixed(4)})`,
            }}
          />
          <span
            style={{
              color: 'rgba(255,255,255,0.45)',
              fontSize: 11,
              fontFamily: FONT_SANS,
            }}
          >
            ×
          </span>
          <div
            style={{
              width: 84,
              height: 84,
              borderRadius: 6,
              background: '#121216',
              border: '1px solid rgba(255,255,255,0.09)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 8px 24px rgba(0,0,0,0.65)',
            }}
          >
            <svg width={24} height={24} viewBox="0 0 24 24" fill="#ffffff">
              <path d="M12 2 L14.5 9.5 L22 12 L14.5 14.5 L12 22 L9.5 14.5 L2 12 L9.5 9.5 Z" />
            </svg>
          </div>
        </div>

        {/* Main serif title */}
        <div
          style={{
            marginTop: 28,
            color: '#f4f4f6',
            fontFamily: FONT_SERIF,
            fontSize: 28,
            fontWeight: 600,
            letterSpacing: 7,
            paddingLeft: 7,
            ...titleStyle,
          }}
        >
          DECEMBER
        </div>
        <div
          style={{
            marginTop: 8,
            fontSize: 7.5,
            letterSpacing: 2.2,
            color: 'rgba(255,255,255,0.45)',
            fontFamily: FONT_SANS,
            opacity: clamp01((frame - 10) / 12),
          }}
        >
          NECK DEEP  ·  MV EDIT
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ============================================================================
// SCENE 2: VS Code Editor + Diagonal Blade Slash Split (global f49 .. f187)
// ============================================================================
const CodeEditorCanvas: React.FC<{local: number}> = ({local}) => {
  // Typed lines matching reference timing:
  // line 2: pain.isNever(permanent);   (f49..f112 -> local 0..63)
  // line 3: but(tonight).killing(me);  (f114..f168 -> local 65..119)
  const line2Full = 'pain.isNever(permanent);';
  const line3Full = 'but(tonight).killing(me);';
  const t2 = typewriter(local, 2, line2Full, 0.45);
  const t3 = typewriter(local, 64, line3Full, 0.52);

  // Additive camera chain from blueprint + smooth tilt
  const cam = evalCamChain(
    local,
    [
      {s: 0, e: 22, dx: 26, dy: 4, ds: 0.14, dr: -5.2, ez: EZ.sharpMax},
      {s: 20, e: 55, dx: -34, dy: 8, ds: 0.04, dr: -1.4, ez: EZ.amMid},
      {s: 52, e: 88, dx: 24, dy: -16, ds: 0.06, dr: -1.6, ez: EZ.amMid},
      {s: 84, e: 122, dx: -20, dy: 6, ds: 0.07, dr: 0.6, ez: EZ.amSym},
    ],
    {x: 0, y: 0, s: 1.0, r: -1.0},
  );

  const renderLine2 = (s: string) => {
    const parts: React.ReactNode[] = [];
    const tokens: [string, string][] = [
      ['pain', '#56c2d6'],
      ['.', '#d4d4d4'],
      ['isNever', '#dcdcaa'],
      ['(', '#ffd700'],
      ['permanent', '#ce9178'],
      [');', '#d4d4d4'],
    ];
    let left = s;
    tokens.forEach(([tok, col], idx) => {
      if (!left) return;
      const take = left.slice(0, tok.length);
      left = left.slice(take.length);
      parts.push(
        <span key={idx} style={{color: col}}>
          {take}
        </span>,
      );
    });
    return parts;
  };

  const renderLine3 = (s: string) => {
    const parts: React.ReactNode[] = [];
    const tokens: [string, string][] = [
      ['but', '#c586c0'],
      ['(', '#ffd700'],
      ['tonight', '#9cdcfe'],
      [').', '#d4d4d4'],
      ['killing', '#e05263'],
      ['(', '#ffd700'],
      ['me', '#ff6b7a'],
      [');', '#d4d4d4'],
    ];
    let left = s;
    tokens.forEach(([tok, col], idx) => {
      if (!left) return;
      const take = left.slice(0, tok.length);
      left = left.slice(take.length);
      parts.push(
        <span key={idx} style={{color: col}}>
          {take}
        </span>,
      );
    });
    return parts;
  };

  const cursorOn = Math.floor(local / 8) % 2 === 0;

  return (
    <AbsoluteFill style={{background: '#1b1c1e', overflow: 'hidden'}}>
      <div
        style={{
          position: 'absolute',
          inset: -60,
          transformOrigin: '50% 50%',
          transform: `translate3d(${cam.x.toFixed(2)}px, ${cam.y.toFixed(2)}px, 0) scale(${cam.s.toFixed(4)}) rotate(${cam.r.toFixed(3)}deg)`,
          display: 'flex',
        }}
      >
        {/* Minimal VS Code sidebar */}
        <div
          style={{
            width: 118,
            background: '#18181a',
            borderRight: '1px solid rgba(255,255,255,0.06)',
            padding: '86px 14px',
            fontFamily: FONT_SANS,
            fontSize: 9,
            color: 'rgba(255,255,255,0.34)',
            lineHeight: 2.1,
          }}
        >
          <div style={{fontSize: 8, letterSpacing: 1.2, marginBottom: 8}}>EXPLORER</div>
          <div style={{color: 'rgba(255,255,255,0.72)'}}>december.ts</div>
          <div>memories.json</div>
          <div>ballroom.css</div>
        </div>

        {/* Main editor pane */}
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            paddingLeft: 28,
            fontFamily: FONT_MONO,
            fontSize: 17.5,
            lineHeight: 1.85,
          }}
        >
          <div style={{display: 'flex', gap: 18}}>
            <span style={{color: 'rgba(255,255,255,0.22)', width: 14}}>1</span>
            <div>
              <span style={{color: '#569cd6'}}>function </span>
              <span style={{color: '#dcdcaa'}}>december</span>
              <span style={{color: '#d4d4d4'}}>() {'{'}</span>
            </div>
          </div>

          <div style={{display: 'flex', gap: 18}}>
            <span style={{color: 'rgba(255,255,255,0.22)', width: 14}}>2</span>
            <div style={{paddingLeft: 18}}>
              {renderLine2(t2.shown)}
              {!t2.done && (
                <span style={{color: '#fff', opacity: cursorOn ? 1 : 0.2}}>|</span>
              )}
            </div>
          </div>

          {local >= 62 && (
            <div style={{display: 'flex', gap: 18}}>
              <span style={{color: 'rgba(255,255,255,0.22)', width: 14}}>3</span>
              <div style={{paddingLeft: 18}}>
                {renderLine3(t3.shown)}
                <span style={{color: '#fff', opacity: cursorOn ? 1 : 0.2}}>|</span>
              </div>
            </div>
          )}

          <div style={{display: 'flex', gap: 18}}>
            <span style={{color: 'rgba(255,255,255,0.22)', width: 14}}>
              {local >= 62 ? 4 : 3}
            </span>
            <span style={{color: '#d4d4d4'}}>{'}'}</span>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const Scene2CodeEditor: React.FC<{frame: number}> = ({frame}) => {
  const local = frame - 49;
  // Diagonal blade slash starts at global f170 (local 121) -> splits apart f174..f187
  const slashDraw = longTail(frame, 169, 6, 0, 1, EZ.expoPop);
  const splitP = longTail(frame, 173, 15, 0, 1, EZ.whipExit);
  const prevSplit = longTail(frame - 1, 173, 15, 0, 1, EZ.whipExit);
  const splitOffset = splitP * 340;
  const blurPx = velBlur(splitOffset, prevSplit * 340, 0.12, 10);

  if (frame < 173) {
    return (
      <AbsoluteFill style={{overflow: 'hidden'}}>
        <CodeEditorCanvas local={local} />
        {/* Glowing diagonal blade slash f169..f173 */}
        {frame >= 169 && (
          <svg
            width={STAGE_W}
            height={STAGE_H}
            style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}
          >
            <line
              x1={STAGE_W * 1.05}
              y1={-STAGE_H * 0.05}
              x2={STAGE_W * 1.05 - STAGE_W * 1.15 * slashDraw}
              y2={-STAGE_H * 0.05 + STAGE_H * 1.15 * slashDraw}
              stroke="#ffd4de"
              strokeWidth={4.5}
              style={{filter: 'drop-shadow(0 0 12px #ff5c82)'}}
            />
            <line
              x1={STAGE_W * 1.05}
              y1={-STAGE_H * 0.05}
              x2={STAGE_W * 1.05 - STAGE_W * 1.15 * slashDraw}
              y2={-STAGE_H * 0.05 + STAGE_H * 1.15 * slashDraw}
              stroke="#ffffff"
              strokeWidth={1.8}
            />
          </svg>
        )}
      </AbsoluteFill>
    );
  }

  // Split into upper-left and lower-right halves sliding apart along the 45-deg normal
  const dx = splitOffset * 0.707;
  const dy = splitOffset * 0.707;
  return (
    <AbsoluteFill style={{overflow: 'hidden', pointerEvents: 'none'}}>
      {/* Top-left half */}
      <AbsoluteFill
        style={{
          clipPath: 'polygon(0% 0%, 100% 0%, 0% 100%)',
          transform: `translate3d(${(-dx).toFixed(2)}px, ${(-dy).toFixed(2)}px, 0)`,
          filter: blurPx > 0.3 ? `blur(${blurPx.toFixed(2)}px)` : undefined,
        }}
      >
        <CodeEditorCanvas local={local} />
        <svg width={STAGE_W} height={STAGE_H} style={{position: 'absolute', inset: 0}}>
          <line
            x1={STAGE_W}
            y1={0}
            x2={0}
            y2={STAGE_H}
            stroke="#ff9fb4"
            strokeWidth={3}
            opacity={1 - splitP * 0.7}
          />
        </svg>
      </AbsoluteFill>
      {/* Bottom-right half */}
      <AbsoluteFill
        style={{
          clipPath: 'polygon(100% 0%, 100% 100%, 0% 100%)',
          transform: `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`,
          filter: blurPx > 0.3 ? `blur(${blurPx.toFixed(2)}px)` : undefined,
        }}
      >
        <CodeEditorCanvas local={local} />
        <svg width={STAGE_W} height={STAGE_H} style={{position: 'absolute', inset: 0}}>
          <line
            x1={STAGE_W}
            y1={0}
            x2={0}
            y2={STAGE_H}
            stroke="#ff9fb4"
            strokeWidth={3}
            opacity={1 - splitP * 0.7}
          />
        </svg>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ============================================================================
// SCENE 3: iMessage Dark Mode (global f176 .. f290)
// ============================================================================
export const Scene3IMessage: React.FC<{frame: number}> = ({frame}) => {
  const local = frame - 180;
  // Vertical filmstrip whip-up exit f278..f290 (synced with Scene4GoogleDocs entering below!)
  const whipY = -longTail(frame, 278, 12, 0, STAGE_H, EZ.whipExit);
  const prevWhipY = -longTail(frame - 1, 278, 12, 0, STAGE_H, EZ.whipExit);
  const whipBlur = velBlur(whipY, prevWhipY, 0.14, 14);

  // Additive camera: zoom into left grey bubble -> pan right & zoom out to show blue bubble
  const cam = evalCamChain(
    local,
    [
      {s: 0, e: 48, dx: 46, dy: -10, ds: 0.38, dr: -5.5, ez: EZ.sharpDeep},
      {s: 42, e: 78, dx: -112, dy: -20, ds: -0.18, dr: 6.5, ez: EZ.amMid},
      {s: 74, e: 100, dx: 52, dy: 18, ds: -0.22, dr: -1.8, ez: EZ.amMid},
    ],
    {x: 0, y: 0, s: 1.0, r: -1.5},
  );

  // Words inside grey bubble: "I hope" (from start) + "you" (local 26) + "got" (local 33)
  const wYou = wordBlurIn(local, 24, 14);
  const wGot = wordBlurIn(local, 32, 14);

  // Blue bubble pops in at global f230 (local 50): "your" -> "ballroom" -> "floor"
  const bluePop = longTail(local, 48, 18, 0, 1, EZ.expoPop);
  const wBall = wordBlurIn(local, 58, 14);
  const wFloor = wordBlurIn(local, 76, 14);

  return (
    <AbsoluteFill
      style={{
        background: '#000002',
        overflow: 'hidden',
        transform: `translate3d(0, ${whipY.toFixed(2)}px, 0)`,
        filter: whipBlur > 0.3 ? `blur(${whipBlur.toFixed(2)}px)` : undefined,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transformOrigin: '50% 50%',
          transform: `translate3d(${cam.x.toFixed(2)}px, ${cam.y.toFixed(2)}px, 0) scale(${cam.s.toFixed(4)}) rotate(${cam.r.toFixed(3)}deg)`,
          fontFamily: FONT_SANS,
        }}
      >
        {/* Timestamp */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 196,
            textAlign: 'center',
            fontSize: 10,
            color: 'rgba(255,255,255,0.34)',
            fontWeight: 500,
          }}
        >
          Today 1:16 AM
        </div>

        {/* Left grey incoming bubble */}
        <div
          style={{
            position: 'absolute',
            left: 52,
            top: 236,
            background: '#262629',
            color: '#f2f2f5',
            padding: '12px 20px',
            borderRadius: '22px 22px 22px 6px',
            fontSize: 22,
            fontWeight: 500,
            display: 'flex',
            gap: 7,
            whiteSpace: 'nowrap',
          }}
        >
          <span>I hope</span>
          {local >= 24 && <span style={wYou}>you</span>}
          {local >= 32 && <span style={wGot}>got</span>}
        </div>

        {/* Right blue outgoing bubble */}
        {local >= 48 && (
          <div
            style={{
              position: 'absolute',
              right: 44,
              top: 306,
              background: '#0983fc',
              color: '#ffffff',
              padding: '13px 22px',
              borderRadius: '22px 22px 6px 22px',
              fontSize: 23,
              fontWeight: 600,
              boxShadow: '0 8px 30px rgba(9, 131, 252, 0.45)',
              transform: `scale(${(0.75 + 0.25 * bluePop).toFixed(4)}) translateY(${((1 - bluePop) * 18).toFixed(2)}px)`,
              opacity: clamp01(bluePop * 2),
              display: 'flex',
              gap: 7,
              whiteSpace: 'nowrap',
            }}
          >
            <span>your</span>
            {local >= 58 && <span style={wBall}>ballroom</span>}
            {local >= 76 && <span style={wFloor}>floor</span>}
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};

// ============================================================================
// SCENE 4: Google Docs Light Mode + Falling Rose Petals (global f278 .. f397)
// ============================================================================
export const Scene4GoogleDocs: React.FC<{frame: number}> = ({frame}) => {
  // Enters locked directly below Scene3 during vertical whip f278..f290
  const whipInY = longTail(frame, 278, 12, STAGE_H, 0, EZ.whipExit);
  const prevWhipInY = longTail(frame - 1, 278, 12, STAGE_H, 0, EZ.whipExit);
  const whipBlur = velBlur(whipInY, prevWhipInY, 0.14, 14);

  // Exits via Horizontal Glowing Rose-Pink Wipe left -> right (f383..f397)
  const wipeP = longTail(frame, 383, 14, 0, 1, EZ.sharpMax);

  const local = Math.max(0, frame - 286);
  const cam = evalCamChain(
    local,
    [
      {s: 0, e: 45, dx: 0, dy: 0, ds: 0.08, dr: -3.5, ez: EZ.sharpDeep},
      {s: 40, e: 96, dx: -38, dy: 68, ds: 0.14, dr: 10.5, ez: EZ.amMid},
    ],
    {x: 0, y: 0, s: 1.02, r: -2.0},
  );

  // Typing: "Your perfect house with " then "rose red doors"
  const prefix = 'Your perfect house with ';
  const rosePart = 'rose red doors';
  const typed = typewriter(local, 6, prefix + rosePart, 0.44);
  const shownPrefix = typed.shown.slice(0, prefix.length);
  const shownRose = typed.shown.slice(prefix.length);

  // Deterministic falling rose petals triggered when "rose red" begins (local ~58)
  const rng = seededRandom(2026);
  const petals: React.ReactNode[] = [];
  for (let i = 0; i < 20; i++) {
    const startF = 56 + Math.floor(rng() * 24);
    const x0 = 30 + rng() * (STAGE_W - 60);
    const drift = (rng() - 0.5) * 90;
    const speed = 3.2 + rng() * 3.8;
    const size = 9 + rng() * 11;
    const rot0 = rng() * 360;
    const rotV = (rng() - 0.5) * 9;
    const col = i % 2 === 0 ? '#c92a4b' : '#e6496b';
    if (local >= startF) {
      const dt = local - startF;
      const py = -20 + dt * speed;
      const px = x0 + Math.sin(dt * 0.12 + i) * 18 + drift * (dt / 50);
      petals.push(
        <div
          key={i}
          style={{
            position: 'absolute',
            left: px,
            top: py,
            width: size,
            height: size * 0.72,
            borderRadius: '65% 35% 60% 40%',
            background: col,
            opacity: 0.9,
            transform: `rotate(${(rot0 + dt * rotV).toFixed(1)}deg)`,
            boxShadow: '0 2px 6px rgba(180,30,60,0.25)',
          }}
        />,
      );
    }
  }

  return (
    <AbsoluteFill
      style={{
        overflow: 'hidden',
        transform: `translate3d(0, ${whipInY.toFixed(2)}px, 0)`,
        filter: whipBlur > 0.3 ? `blur(${whipBlur.toFixed(2)}px)` : undefined,
        clipPath: wipeP > 0 ? `inset(0 0 0 ${(wipeP * 100).toFixed(2)}%)` : undefined,
      }}
    >
      <AbsoluteFill style={{background: '#f2f4f8'}}>
        <div
          style={{
            position: 'absolute',
            inset: -40,
            transformOrigin: '50% 50%',
            transform: `translate3d(${cam.x.toFixed(2)}px, ${cam.y.toFixed(2)}px, 0) scale(${cam.s.toFixed(4)}) rotate(${cam.r.toFixed(3)}deg)`,
          }}
        >
          {/* Blue top toolbar bar */}
          <div
            style={{
              height: 46,
              background: '#2b579a',
              display: 'flex',
              alignItems: 'center',
              padding: '0 54px',
              gap: 18,
              color: 'rgba(255,255,255,0.85)',
              fontFamily: FONT_SANS,
              fontSize: 10,
            }}
          >
            <span style={{fontWeight: 700}}>Home</span>
            <span>Insert</span>
            <span>Draw</span>
            <span>Design</span>
            <span>Layout</span>
          </div>

          {/* White document page */}
          <div
            style={{
              margin: '26px 46px 0 46px',
              height: 560,
              background: '#ffffff',
              boxShadow: '0 8px 34px rgba(20, 30, 60, 0.12)',
              padding: '84px 48px',
              fontFamily: FONT_SERIF,
              fontSize: 25,
              lineHeight: 1.45,
              color: '#1b1d22',
            }}
          >
            <span>{shownPrefix}</span>
            {shownRose && (
              <span
                style={{
                  color: '#b91c3c',
                  textDecoration: 'underline',
                  textDecorationColor: '#d9264a',
                  textUnderlineOffset: 5,
                }}
              >
                {shownRose}
              </span>
            )}
            <span
              style={{
                display: 'inline-block',
                width: 2,
                height: 24,
                background: '#1b1d22',
                marginLeft: 2,
                verticalAlign: 'middle',
                opacity: Math.floor(local / 9) % 2 === 0 ? 1 : 0.15,
              }}
            />
          </div>
        </div>

        {/* Falling rose petals overlay */}
        <AbsoluteFill style={{pointerEvents: 'none'}}>{petals}</AbsoluteFill>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
