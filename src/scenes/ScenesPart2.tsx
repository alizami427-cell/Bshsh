import React from 'react';
import {AbsoluteFill} from 'remotion';
import {
  EZ,
  beatBloom,
  beatPulse,
  drawOn,
  evalCamChain,
  layerCrossfade,
  longTail,
  slamIn,
  stagger,
  typewriter,
  velBlur,
  wordBlurIn,
} from '../mograph_kit';
import {BEATS} from '../blueprint';
import waveData from '../wave.json';
import {
  AlbumArt,
  FONT_SANS,
  FONT_SERIF,
  HeartSplit,
  RainLayer,
  STAGE_H,
  STAGE_W,
  SittingStickman,
  StageStickman,
  clamp01,
} from './shared';

const WAVE_RMS: number[] = (waveData as {rms?: number[]}).rms ?? [];

// ============================================================================
// SCENE 5: Dark Vinyl Music Player (global f383 .. f482)
// ============================================================================
export const Scene5VinylPlayer: React.FC<{frame: number}> = ({frame}) => {
  const local = Math.max(0, frame - 390);
  const cam = evalCamChain(
    local,
    [
      {s: 0, e: 32, dx: 22, dy: 2, ds: 0.14, dr: 0.4, ez: EZ.sharpMax},
      {s: 28, e: 78, dx: -38, dy: -8, ds: 0.06, dr: 0.8, ez: EZ.amMid},
    ],
    {x: 0, y: 0, s: 1.0, r: -1.2},
  );

  // Spinning vinyl disc
  const spinDeg = local * 3.4;
  const pulse = beatPulse(frame, BEATS, 7);

  // Audio-reactive equalizer bars (22 bars)
  const rmsNow = WAVE_RMS[Math.min(WAVE_RMS.length - 1, Math.max(0, frame))] ?? 0.4;
  const bars = Array.from({length: 22}, (_, i) => {
    const phase = Math.sin(local * 0.28 + i * 0.72) * 0.5 + 0.5;
    const h = 4 + (0.28 + rmsNow * 0.72) * (0.35 + phase * 0.65) * 20;
    return (
      <div
        key={i}
        style={{
          width: 4,
          height: h,
          borderRadius: 2,
          background: i < 14 ? '#d45a73' : 'rgba(212,90,115,0.45)',
        }}
      />
    );
  });

  // Lyrics timing matching reference strip:
  // "I'm" (local 6), "the" (local 18), "last" (local 26), "thing" (local 33),
  // "you'd" (local 48), "remember" (local 60)
  const wIm = wordBlurIn(local, 6, 14);
  const wThe = wordBlurIn(local, 18, 12);
  const wLast = wordBlurIn(local, 25, 12);
  const wThing = wordBlurIn(local, 32, 14);
  const wYoud = wordBlurIn(local, 48, 14);
  const wRem = wordBlurIn(local, 60, 18);

  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(circle at 30% 45%, #2a1520 0%, #160e15 55%, #0e0a0f 100%)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transformOrigin: '50% 50%',
          transform: `translate3d(${cam.x.toFixed(2)}px, ${cam.y.toFixed(2)}px, 0) scale(${cam.s.toFixed(4)}) rotate(${cam.r.toFixed(3)}deg)`,
          display: 'flex',
          alignItems: 'center',
          padding: '0 34px',
          gap: 30,
        }}
      >
        {/* Left Vinyl Player Card */}
        <div
          style={{
            width: 224,
            background: '#17141a',
            borderRadius: 18,
            padding: '20px 18px 18px 18px',
            border: '1px solid rgba(255,255,255,0.07)',
            boxShadow: '0 18px 42px rgba(0,0,0,0.6)',
            transform: 'perspective(700px) rotateY(8deg)',
            flexShrink: 0,
          }}
        >
          {/* Vinyl Disc */}
          <div
            style={{
              width: 168,
              height: 168,
              margin: '0 auto 18px auto',
              borderRadius: '50%',
              background:
                'repeating-radial-gradient(circle at 50% 50%, #101014 0px, #101014 3px, #1a1a20 4px, #101014 6px)',
              border: '2px solid rgba(255,255,255,0.06)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transform: `rotate(${spinDeg.toFixed(2)}deg) scale(${(1 + pulse * 0.025).toFixed(4)})`,
              boxShadow: '0 8px 24px rgba(0,0,0,0.65)',
            }}
          >
            <AlbumArt size={68} radius={34} />
          </div>

          <div style={{fontFamily: FONT_SANS, color: '#f5f5f7', fontSize: 15, fontWeight: 700}}>
            December
          </div>
          <div style={{fontFamily: FONT_SANS, color: 'rgba(255,255,255,0.45)', fontSize: 10, marginBottom: 12}}>
            Neck Deep
          </div>

          {/* Equalizer */}
          <div
            style={{
              height: 24,
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              marginBottom: 8,
            }}
          >
            {bars}
          </div>

          {/* Progress bar */}
          <div style={{height: 3, background: 'rgba(255,255,255,0.12)', borderRadius: 2}}>
            <div
              style={{
                width: `${(38 + (local / 90) * 14).toFixed(1)}%`,
                height: '100%',
                background: '#e05874',
                borderRadius: 2,
              }}
            />
          </div>
        </div>

        {/* Right Lyric Column */}
        <div style={{flex: 1, fontFamily: FONT_SANS}}>
          <div style={{fontSize: 11, color: 'rgba(255,255,255,0.22)', marginBottom: 10}}>
            Your perfect house with rose red doors
          </div>
          <div
            style={{
              fontSize: 24,
              fontWeight: 700,
              color: '#ffffff',
              lineHeight: 1.32,
              minHeight: 70,
            }}
          >
            <div style={{display: 'flex', gap: 6, flexWrap: 'wrap'}}>
              {local >= 6 && <span style={wIm}>I&apos;m</span>}
              {local >= 18 && <span style={wThe}>the</span>}
              {local >= 25 && <span style={wLast}>last</span>}
              {local >= 32 && <span style={wThing}>thing</span>}
            </div>
            <div style={{display: 'flex', gap: 7, alignItems: 'baseline'}}>
              {local >= 48 && <span style={wYoud}>you&apos;d</span>}
              {local >= 60 && (
                <span
                  style={{
                    ...wRem,
                    fontFamily: FONT_SERIF,
                    fontStyle: 'italic',
                    fontWeight: 600,
                    color: '#e85f7b',
                    fontSize: 27,
                  }}
                >
                  remember
                </span>
              )}
            </div>
          </div>
          <div style={{fontSize: 11, color: 'rgba(255,255,255,0.2)', marginTop: 12}}>
            It&apos;s been a long, lonely December
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ============================================================================
// SCENE 6: Google Calendar Light Mode (global f476 .. f586)
// ============================================================================
export const Scene6Calendar: React.FC<{frame: number}> = ({frame}) => {
  const local = Math.max(0, frame - 477);
  const isDec = frame >= 520;

  // Whip exit to the LEFT at f576..f586 while shared Airplane icon stays anchored!
  const whipOutX = -longTail(frame, 576, 10, 0, STAGE_W * 1.15, EZ.whipExit);
  const prevWhipX = -longTail(frame - 1, 576, 10, 0, STAGE_W * 1.15, EZ.whipExit);
  const whipBlur = velBlur(whipOutX, prevWhipX, 0.14, 16);

  // Camera: zoom into popup (f477..f535), hold softly, then zoom out slightly (f559..f576)
  const cam = evalCamChain(
    local,
    [
      {s: 6, e: 44, dx: -30, dy: 42, ds: 0.34, dr: -0.5, ez: EZ.sharpDeep},
      {s: 80, e: 98, dx: 24, dy: -28, ds: -0.26, dr: 0.5, ez: EZ.amMid},
    ],
    {x: 0, y: 0, s: 1.0, r: 0},
  );

  // Popup modal enters at f524 (local 47)
  const modalPop = longTail(frame, 524, 16, 0, 1, EZ.expoPop);
  const decWord = wordBlurIn(frame, 560, 14);

  const days = Array.from({length: 28}, (_, i) => i + 1);

  return (
    <AbsoluteFill
      style={{
        background: '#fcfcfd',
        overflow: 'hidden',
        transform: `translate3d(${whipOutX.toFixed(2)}px, 0, 0)`,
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
          color: '#202124',
        }}
      >
        {/* Calendar Header */}
        <div
          style={{
            height: 52,
            borderBottom: '1px solid #e3e6eb',
            display: 'flex',
            alignItems: 'center',
            padding: '0 20px',
            gap: 14,
          }}
        >
          <div
            style={{
              width: 24,
              height: 24,
              borderRadius: 5,
              background: '#1a73e8',
              color: '#fff',
              fontSize: 11,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            31
          </div>
          <span style={{fontSize: 15, fontWeight: 500, color: '#5f6368'}}>Calendar</span>
          <div
            style={{
              marginLeft: 10,
              padding: '4px 10px',
              border: '1px solid #dadce0',
              borderRadius: 6,
              fontSize: 10,
            }}
          >
            Today
          </div>
          <span style={{fontSize: 15, fontWeight: 600, marginLeft: 8}}>
            {isDec ? 'December 2026' : 'November 2026'}
          </span>
        </div>

        {/* Body: Sidebar + Grid */}
        <div style={{display: 'flex', height: STAGE_H - 52}}>
          <div
            style={{
              width: 96,
              borderRight: '1px solid #eceff3',
              padding: '14px 10px',
              fontSize: 9,
              color: '#5f6368',
            }}
          >
            <div
              style={{
                padding: '7px 12px',
                borderRadius: 18,
                boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
                fontWeight: 600,
                color: '#202124',
                marginBottom: 16,
                textAlign: 'center',
              }}
            >
              + Create
            </div>
            <div style={{fontWeight: 600, marginBottom: 6}}>My calendars</div>
            <div style={{marginBottom: 4}}>■ Lonely December</div>
            <div style={{marginBottom: 4}}>■ Memories</div>
            <div>■ Holidays</div>
          </div>

          <div
            style={{
              flex: 1,
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              gridTemplateRows: 'repeat(4, 1fr)',
            }}
          >
            {days.map((d) => (
              <div
                key={d}
                style={{
                  borderRight: '1px solid #edf0f4',
                  borderBottom: '1px solid #edf0f4',
                  padding: 6,
                  fontSize: 9,
                  color: '#70757a',
                  position: 'relative',
                }}
              >
                <div>{d}</div>
                {d === 4 && (
                  <div style={{marginTop: 4, background: '#1a73e8', color: '#fff', borderRadius: 3, padding: '2px 4px', fontSize: 7}}>
                    Lonely Dec
                  </div>
                )}
                {d === 12 && (
                  <div style={{marginTop: 4, background: '#3c4043', color: '#fff', borderRadius: 3, padding: '2px 4px', fontSize: 7}}>
                    Quiet night
                  </div>
                )}
                {d === 22 && (
                  <div style={{marginTop: 4, background: '#1e8e3e', color: '#fff', borderRadius: 3, padding: '2px 4px', fontSize: 7}}>
                    Winter chill
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Event Popup Card + Sitting Stickman (f524+) */}
        {frame >= 524 && (
          <div
            style={{
              position: 'absolute',
              left: 112,
              top: 214,
              width: 348,
              background: '#ffffff',
              borderRadius: 14,
              border: '1.5px solid #4285f4',
              boxShadow: '0 16px 40px rgba(25, 55, 115, 0.2)',
              padding: '16px 20px 14px 20px',
              transform: `scale(${(0.84 + 0.16 * modalPop).toFixed(4)}) translateY(${((1 - modalPop) * 16).toFixed(2)}px)`,
              opacity: clamp01(modalPop * 2),
            }}
          >
            {/* Sitting stickman perched on top-left of card */}
            <div style={{position: 'absolute', left: 16, top: -35}}>
              <SittingStickman size={38} color="#202124" />
            </div>

            <div style={{fontSize: 9, color: '#1a73e8', fontWeight: 600, marginBottom: 4}}>
              ● Going · Yes
            </div>
            <div style={{fontSize: 12, color: '#3c4043', marginBottom: 2}}>
              It&apos;s been a long, <span style={{color: '#1a73e8', fontWeight: 600}}>lonely</span>
            </div>
            <div
              style={{
                fontSize: 28,
                fontWeight: 800,
                color: '#181a1f',
                letterSpacing: -0.6,
                marginBottom: 8,
                ...(frame >= 560 ? decWord : {opacity: 0.18}),
              }}
            >
              December
            </div>
            <div style={{fontSize: 9.5, color: '#5f6368', marginBottom: 14}}>
              Tuesday, December 1 · All day · Reminder active
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderTop: '1px solid #eef1f5',
                paddingTop: 10,
                fontSize: 10,
              }}
            >
              <span style={{color: '#5f6368'}}>Going?</span>
              <div style={{display: 'flex', gap: 6}}>
                <span style={{background: '#1a73e8', color: '#fff', padding: '4px 12px', borderRadius: 12, fontWeight: 600}}>
                  ✓ Yes
                </span>
                <span style={{border: '1px solid #dadce0', padding: '4px 10px', borderRadius: 12}}>No</span>
                <span style={{border: '1px solid #dadce0', padding: '4px 10px', borderRadius: 12}}>Maybe</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};

// ============================================================================
// SCENE 7: iOS Control Center Dark Mode (global f584 .. f676)
// ============================================================================
export const Scene7ControlCenter: React.FC<{frame: number}> = ({frame}) => {
  // Background crossfades in from f584..f593 behind the shared Airplane icon!
  const bgFade = layerCrossfade(frame, 584, 9);

  // Vertical whip-up exit on strong beat f669 (f668..f676)
  const whipOutY = -longTail(frame, 668, 8, 0, STAGE_H, EZ.hyperExit);
  const prevWhipY = -longTail(frame - 1, 668, 8, 0, STAGE_H, EZ.hyperExit);
  const whipBlur = velBlur(whipOutY, prevWhipY, 0.15, 16);

  const local = Math.max(0, frame - 588);
  const cam = evalCamChain(
    local,
    [
      {s: 0, e: 26, dx: 0, dy: 0, ds: -0.06, dr: -5.5, ez: EZ.sharpMax},
      {s: 24, e: 76, dx: 6, dy: 4, ds: -0.05, dr: 4.0, ez: EZ.amMid},
    ],
    {x: 0, y: 0, s: 1.04, r: -1.5},
  );

  // Tile bloom & staggered icons behind the anchored Airplane icon
  const tilePop = longTail(frame, 591, 16, 0, 1, EZ.expoPop);
  const cellPop = longTail(frame, stagger(0, 3, 594), 12, 0, 1, EZ.expoPop);
  const wifiPop = longTail(frame, stagger(1, 3, 594), 12, 0, 1, EZ.expoPop);
  const focusPop = longTail(frame, 597, 14, 0, 1, EZ.expoPop);
  const mediaPop = longTail(frame, 598, 16, 0, 1, EZ.expoPop);

  // Sliders: "that less" (white, starts ~82% -> drops to ~24%), "is more" (blue, rises to ~86%)
  const leftFill = longTail(frame, 608, 34, 82, 24, EZ.sharpDeep);
  const rightFill = longTail(frame, 620, 30, 18, 88, EZ.expoPop);

  // Lyrics: "I wish" (f598) -> "I'd" (f612) -> "known" (f618)
  const wWish = wordBlurIn(frame, 598, 12);
  const wId = wordBlurIn(frame, 612, 12);
  const wKnown = wordBlurIn(frame, 618, 14);

  return (
    <AbsoluteFill
      style={{
        background: `rgba(18, 19, 28, ${bgFade.toFixed(3)})`,
        overflow: 'hidden',
        transform: `translate3d(0, ${whipOutY.toFixed(2)}px, 0)`,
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
          padding: '108px 34px',
          display: 'flex',
          gap: 14,
        }}
      >
        {/* Left Column: Connectivity tile + Focus tile */}
        <div style={{flex: 1.05, display: 'flex', flexDirection: 'column', gap: 14}}>
          {/* Connectivity Tile */}
          <div
            style={{
              height: 210,
              background: '#1e202c',
              borderRadius: 26,
              padding: 20,
              border: '1px solid rgba(255,255,255,0.06)',
              transform: `scale(${(0.72 + 0.28 * tilePop).toFixed(4)})`,
              opacity: clamp01(tilePop * 2.2),
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            {/* Row of 3 circular icons (slot 1 is occupied by Shared AirplaneBadge until f604, then seamlessly inside) */}
            <div style={{display: 'flex', gap: 12, alignItems: 'center'}}>
              {/* Placeholder slot keeping exact layout alignment */}
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: '50%',
                  background: frame >= 602 ? '#0d84fa' : 'transparent',
                  boxShadow: frame >= 602 ? '0 0 18px rgba(13,132,250,0.55)' : undefined,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {frame >= 602 && (
                  <svg width={24} height={24} viewBox="0 0 24 24" fill="#fff">
                    <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
                  </svg>
                )}
              </div>

              {/* Green Cellular */}
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: '50%',
                  background: '#28cd41',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transform: `scale(${cellPop.toFixed(4)})`,
                  opacity: clamp01(cellPop * 2),
                }}
              >
                <div style={{width: 14, height: 14, borderRadius: 4, border: '2px solid #fff'}} />
              </div>

              {/* Blue Wi-Fi / AirDrop */}
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: '50%',
                  background: '#0d84fa',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transform: `scale(${wifiPop.toFixed(4)})`,
                  opacity: clamp01(wifiPop * 2),
                }}
              >
                <div style={{width: 10, height: 10, borderRadius: '50%', background: '#fff'}} />
              </div>
            </div>

            <div>
              <div style={{color: '#ffffff', fontSize: 22, fontWeight: 700, display: 'flex', gap: 6, flexWrap: 'wrap'}}>
                {frame >= 598 && <span style={wWish}>I wish</span>}
                {frame >= 612 && <span style={wId}>I&apos;d</span>}
                {frame >= 618 && <span style={wKnown}>known</span>}
              </div>
              <div style={{color: 'rgba(255,255,255,0.36)', fontSize: 10, marginTop: 4}}>
                Control Center · AirDrop
              </div>
            </div>
          </div>

          {/* Focus Tile */}
          <div
            style={{
              height: 76,
              background: '#1e202c',
              borderRadius: 22,
              padding: '0 18px',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              transform: `scale(${(0.8 + 0.2 * focusPop).toFixed(4)})`,
              opacity: clamp01(focusPop * 2),
            }}
          >
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: '50%',
                background: '#5e5ce6',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                fontSize: 15,
              }}
            >
              ☾
            </div>
            <div>
              <div style={{color: '#fff', fontSize: 13, fontWeight: 600}}>Focus</div>
              <div style={{color: 'rgba(255,255,255,0.4)', fontSize: 9.5}}>Less is more</div>
            </div>
          </div>
        </div>

        {/* Right Column: Mini Player + Two Vertical Sliders */}
        <div style={{flex: 1, display: 'flex', flexDirection: 'column', gap: 14}}>
          {/* Mini Player */}
          <div
            style={{
              height: 76,
              background: '#1e202c',
              borderRadius: 22,
              padding: '0 14px',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              transform: `scale(${(0.8 + 0.2 * mediaPop).toFixed(4)})`,
              opacity: clamp01(mediaPop * 2),
            }}
          >
            <AlbumArt size={42} radius={8} />
            <div style={{flex: 1}}>
              <div style={{color: 'rgba(255,255,255,0.45)', fontSize: 9}}>Neck Deep</div>
              <div style={{color: '#fff', fontSize: 13, fontWeight: 700}}>December</div>
            </div>
            <span style={{color: '#fff', fontSize: 14}}>▶</span>
          </div>

          {/* Two Vertical Sliders ("that less" & "is more") */}
          <div style={{flex: 1, display: 'flex', gap: 12}}>
            {/* Left Slider: that less */}
            <div
              style={{
                flex: 1,
                background: '#1c1e28',
                borderRadius: 24,
                overflow: 'hidden',
                position: 'relative',
                opacity: clamp01((frame - 602) / 8),
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: `${leftFill.toFixed(1)}%`,
                  background: '#f7f8fa',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  color: leftFill > 55 ? '#161820' : '#ffffff',
                  fontSize: 14,
                  fontWeight: 700,
                  lineHeight: 1.2,
                }}
              >
                <span>that</span>
                <span>less</span>
                <span style={{fontSize: 9, opacity: 0.65, marginTop: 4}}>
                  {Math.round(leftFill)}%
                </span>
              </div>
            </div>

            {/* Right Slider: is more */}
            <div
              style={{
                flex: 1,
                background: '#1c1e28',
                borderRadius: 24,
                overflow: 'hidden',
                position: 'relative',
                opacity: clamp01((frame - 614) / 8),
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: `${rightFill.toFixed(1)}%`,
                  background: '#0d84fa',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  color: '#ffffff',
                  fontSize: 14,
                  fontWeight: 700,
                  lineHeight: 1.2,
                }}
              >
                <span>is</span>
                <span>more</span>
                <span style={{fontSize: 9, opacity: 0.75, marginTop: 4}}>
                  {Math.round(rightFill)}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ============================================================================
// SCENE 8: Spotlight Rain Stage + Heart Crack + Stickman Collapse (f668..f786)
// ============================================================================
export const Scene8RainStage: React.FC<{frame: number}> = ({frame}) => {
  // Enters locked below Control Center whip-up f668..f676
  const whipInY = longTail(frame, 668, 8, STAGE_H, 0, EZ.hyperExit);
  const prevWhipInY = longTail(frame - 1, 668, 8, STAGE_H, 0, EZ.hyperExit);
  const whipBlur = velBlur(whipInY, prevWhipInY, 0.15, 16);

  // Exits via Fast Dark Shadow Sweep right -> left (f780..f786)
  const sweepP = longTail(frame, 780, 6, 0, 1, EZ.whipExit);

  const local = Math.max(0, frame - 668);
  const cam = evalCamChain(
    local,
    [
      {s: 6, e: 28, dx: 4, dy: -22, ds: 0.14, dr: -4.2, ez: EZ.amMid},
      {s: 30, e: 76, dx: -12, dy: 12, ds: -0.24, dr: 5.0, ez: EZ.amSym},
    ],
    {x: 0, y: 0, s: 1.08, r: -1.0},
  );

  // Lyrics: "BUT I" (f688), "WAS PASSED OUT" (f708), "on the floor" (f733)
  const subTextOp = clamp01((frame - 688) / 10);
  const floorSlam = slamIn(frame, 732, 16);

  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(ellipse at 50% 0%, #1d2b45 0%, #0e1422 55%, #090c14 100%)',
        overflow: 'hidden',
        transform: `translate3d(0, ${whipInY.toFixed(2)}px, 0)`,
        filter: whipBlur > 0.3 ? `blur(${whipBlur.toFixed(2)}px)` : undefined,
        clipPath: sweepP > 0 ? `inset(0 ${(sweepP * 100).toFixed(2)}% 0 0)` : undefined,
      }}
    >
      {/* Volumetric blue spotlight cone */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: -30,
          width: 280,
          height: 520,
          marginLeft: -140,
          background:
            'linear-gradient(180deg, rgba(130,175,245,0.28) 0%, rgba(75,115,185,0.08) 70%, transparent 100%)',
          clipPath: 'polygon(30% 0%, 70% 0%, 100% 100%, 0% 100%)',
          pointerEvents: 'none',
        }}
      />

      <RainLayer frame={frame} count={42} opacity={0.26} seed={88} />

      <div
        style={{
          position: 'absolute',
          inset: 0,
          transformOrigin: '50% 50%',
          transform: `translate3d(${cam.x.toFixed(2)}px, ${cam.y.toFixed(2)}px, 0) scale(${cam.s.toFixed(4)}) rotate(${cam.r.toFixed(3)}deg)`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: FONT_SANS,
        }}
      >
        {/* Subtle giant background typography */}
        <div
          style={{
            position: 'absolute',
            top: 196,
            textAlign: 'center',
            fontSize: 54,
            fontWeight: 900,
            lineHeight: 0.96,
            color: 'rgba(155, 185, 235, 0.085)',
            letterSpacing: 2,
            userSelect: 'none',
          }}
        >
          <div>PASSED OUT</div>
          <div>ON THE FLOOR</div>
        </div>

        {/* Heart + Stickman */}
        <div style={{marginBottom: 4}}>
          <HeartSplit localFrame={local} />
        </div>
        <div style={{marginTop: -6}}>
          <StageStickman localFrame={local} />
        </div>

        {/* Floor horizon line */}
        <div
          style={{
            width: 340,
            height: 1.5,
            background: 'linear-gradient(90deg, transparent, rgba(160,195,255,0.35), transparent)',
            marginTop: -16,
          }}
        />

        {/* Subtitle: BUT I WAS PASSED OUT */}
        <div
          style={{
            marginTop: 14,
            fontSize: 13,
            fontWeight: 700,
            letterSpacing: 3,
            color: '#9dbbe8',
            opacity: subTextOp,
          }}
        >
          {frame < 708 ? 'BUT I' : 'BUT I WAS PASSED OUT'}
        </div>

        {/* Hero punchline: on the floor */}
        {frame >= 732 && (
          <div
            style={{
              marginTop: 10,
              fontSize: 38,
              fontWeight: 800,
              color: '#f5f7fc',
              letterSpacing: -0.8,
              ...floorSlam,
            }}
          >
            on the floor
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};

// ============================================================================
// SCENE 9: Apple Notes Dark Mode (global f780 .. f886)
// ============================================================================
export const Scene9AppleNotes: React.FC<{frame: number}> = ({frame}) => {
  const local = Math.max(0, frame - 783);
  const cam = evalCamChain(
    local,
    [
      {s: 0, e: 88, dx: 18, dy: 34, ds: 0.24, dr: -5.2, ez: EZ.sharpDeep},
    ],
    {x: 0, y: 0, s: 1.0, r: -0.8},
  );

  // Zoom-out + Gaussian blur crossfade exit f874..f886
  const exitP = layerCrossfade(frame, 874, 12);
  const exitScale = 1 - exitP * 0.14;
  const exitBlur = exitP * 9;

  // Typing: "That's the last thing\nI remember"
  const line1 = "That's the last thing";
  const line2 = 'I remember';
  const t1 = typewriter(local, 8, line1, 0.44);
  const t2 = typewriter(local, 54, line2, 0.38);
  const underline = drawOn(local, 64, 24, 1, EZ.sharpMax);

  return (
    <AbsoluteFill
      style={{
        background: '#19191c',
        overflow: 'hidden',
        opacity: 1 - exitP,
        filter: exitBlur > 0.2 ? `blur(${exitBlur.toFixed(2)}px)` : undefined,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transformOrigin: '50% 50%',
          transform: `translate3d(${cam.x.toFixed(2)}px, ${cam.y.toFixed(2)}px, 0) scale(${(cam.s * exitScale).toFixed(4)}) rotate(${cam.r.toFixed(3)}deg)`,
          fontFamily: FONT_SANS,
          padding: '44px 44px',
        }}
      >
        {/* Status bar + Notes nav */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 9.5,
            color: 'rgba(255,255,255,0.45)',
            marginBottom: 8,
          }}
        >
          <span>02:48</span>
          <span>LTE · 58%</span>
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 13,
            color: '#f2c037',
            fontWeight: 600,
            marginBottom: 56,
          }}
        >
          <span>‹ Notes</span>
          <span>Done</span>
        </div>

        {/* Typed note body */}
        <div style={{fontSize: 28, fontWeight: 700, color: '#f4f4f6', lineHeight: 1.38}}>
          <div>
            {t1.shown}
            {!t1.done && (
              <span style={{color: '#f2c037', marginLeft: 2}}>|</span>
            )}
          </div>
          {local >= 52 && (
            <div style={{position: 'relative', display: 'inline-block'}}>
              {t2.shown}
              <span style={{color: '#f2c037', marginLeft: 2}}>|</span>
              {/* Yellow draw-on underline */}
              {underline.visible && (
                <svg
                  width={180}
                  height={10}
                  viewBox="0 0 180 10"
                  style={{position: 'absolute', left: 0, bottom: -6}}
                >
                  <path
                    d="M 2 5 Q 90 8 178 4"
                    pathLength={1}
                    fill="none"
                    stroke="#f2c037"
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    strokeDasharray={underline.strokeDasharray}
                    strokeDashoffset={underline.strokeDashoffset}
                  />
                </svg>
              )}
            </div>
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ============================================================================
// SCENE 10: iOS Lock Screen Outro (global f874 .. f1080)
// ============================================================================
export const Scene10LockScreen: React.FC<{frame: number}> = ({frame}) => {
  // Blur crossfade entrance f874..f886
  const inP = layerCrossfade(frame, 874, 12);
  const inBlur = (1 - inP) * 9;

  // Long-tail zoom-out across outro + gentle fade during silence (f1047..f1079)
  const scale = longTail(frame, 881, 199, 1.08, 0.88, EZ.sharpDeep);
  const outroDim = 1 - longTail(frame, 1046, 33, 0, 0.65, EZ.amMid);

  const w1 = wordBlurIn(frame, 892, 16);
  const w2 = wordBlurIn(frame, 908, 16);
  const w3 = wordBlurIn(frame, 926, 16);
  const w4 = wordBlurIn(frame, 944, 18);

  return (
    <AbsoluteFill
      style={{
        background: '#0b0c14',
        overflow: 'hidden',
        opacity: inP * outroDim,
        filter: inBlur > 0.2 ? `blur(${inBlur.toFixed(2)}px)` : undefined,
      }}
    >
      <RainLayer frame={frame} count={18} opacity={0.14} seed={99} />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transformOrigin: '50% 50%',
          transform: `scale(${scale.toFixed(4)})`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: FONT_SANS,
        }}
      >
        <div style={{fontSize: 12, color: 'rgba(255,255,255,0.68)', fontWeight: 500, marginBottom: 4}}>
          Wednesday, December 31
        </div>
        <div
          style={{
            fontSize: 66,
            fontWeight: 700,
            color: '#f7f8fc',
            letterSpacing: -2,
            lineHeight: 1,
            marginBottom: 18,
          }}
        >
          12:00
        </div>

        {/* Lyric line */}
        <div
          style={{
            fontSize: 18,
            fontWeight: 700,
            display: 'flex',
            gap: 6,
            marginBottom: 44,
          }}
        >
          {frame >= 892 && <span style={{...w1, color: '#4d9bff'}}>It&apos;s been</span>}
          {frame >= 908 && <span style={{...w2, color: '#4d9bff'}}>a long,</span>}
          {frame >= 926 && <span style={{...w3, color: '#4d9bff'}}>lonely</span>}
          {frame >= 944 && <span style={{...w4, color: '#ffffff'}}>December</span>}
        </div>

        {/* Dark Lock Screen Player Widget with Sitting Stickman perched on top */}
        <div style={{position: 'relative', width: 344}}>
          <div style={{position: 'absolute', left: 32, top: -37}}>
            <SittingStickman size={40} color="#dce6f7" />
          </div>
          <div
            style={{
              height: 62,
              background: 'rgba(32, 34, 44, 0.88)',
              borderRadius: 18,
              border: '1px solid rgba(255,255,255,0.08)',
              padding: '0 16px',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              boxShadow: '0 12px 32px rgba(0,0,0,0.55)',
            }}
          >
            <AlbumArt size={38} radius={7} />
            <div style={{flex: 1}}>
              <div style={{color: '#fff', fontSize: 13, fontWeight: 700}}>December</div>
              <div style={{color: 'rgba(255,255,255,0.45)', fontSize: 10}}>Neck Deep</div>
            </div>
            <div
              style={{
                width: 24,
                height: 24,
                borderRadius: '50%',
                background: '#ffffff',
                color: '#12131c',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 10,
                paddingLeft: 2,
              }}
            >
              ▶
            </div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ============================================================================
// OVERLAY TRANSITIONS (Glow Lines & White Light-Bloom)
// ============================================================================
export const RoseWipeGlowOverlay: React.FC<{frame: number}> = ({frame}) => {
  if (frame < 382 || frame > 398) return null;
  const p = longTail(frame, 383, 14, 0, 1, EZ.sharpMax);
  const x = p * STAGE_W;
  const op = Math.sin(clamp01(p) * Math.PI);
  return (
    <div
      style={{
        position: 'absolute',
        left: x - 26,
        top: 0,
        width: 52,
        height: STAGE_H,
        background:
          'linear-gradient(90deg, transparent 0%, rgba(232,95,123,0.65) 42%, rgba(255,235,240,0.95) 50%, rgba(232,95,123,0.65) 58%, transparent 100%)',
        opacity: op,
        pointerEvents: 'none',
      }}
    />
  );
};

export const WhiteFlareOverlay: React.FC<{frame: number}> = ({frame}) => {
  if (frame < 473 || frame > 484) return null;
  const p = longTail(frame, 474, 9, 0, 1, EZ.amSym);
  const bloom = beatBloom(frame, 479, 5, 1.0);
  const x = STAGE_W * (1.1 - p * 1.4);
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: `radial-gradient(ellipse 55% 120% at ${x.toFixed(1)}px 50%, rgba(255,255,255,0.98) 0%, rgba(235,245,255,0.75) 45%, transparent 80%)`,
        opacity: clamp01(bloom * 1.25),
        pointerEvents: 'none',
      }}
    />
  );
};
