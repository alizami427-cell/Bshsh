import React from 'react';
import {AbsoluteFill, Composition, useCurrentFrame} from 'remotion';
import {EZ, longTail} from './mograph_kit';
import {FPS, TOTAL_FRAMES} from './blueprint';
import {
  AirplaneBadge,
  FULL_H,
  FULL_W,
  STAGE_H,
  STAGE_TOP,
  STAGE_W,
  clamp01,
} from './scenes/shared';
import {
  Scene1Intro,
  Scene2CodeEditor,
  Scene3IMessage,
  Scene4GoogleDocs,
} from './scenes/ScenesPart1';
import {
  RoseWipeGlowOverlay,
  Scene5VinylPlayer,
  Scene6Calendar,
  Scene7ControlCenter,
  Scene8RainStage,
  Scene9AppleNotes,
  Scene10LockScreen,
  WhiteFlareOverlay,
} from './scenes/ScenesPart2';

/**
 * Shared-element Airplane Mode icon spanning Calendar (Scene 6) -> Control Center (Scene 7).
 * Pops on the left of the Calendar popup (f556), stays anchored as Calendar whips left (f576..f586),
 * arcs smoothly into slot 1 of the Control Center connectivity card (f576..f600),
 * and hands off seamlessly at f602.
 */
const SharedAirplaneMatchCut: React.FC<{frame: number}> = ({frame}) => {
  if (frame < 556 || frame >= 602) return null;

  const popIn = longTail(frame, 556, 14, 0, 1, EZ.expoPop);
  const arcP = longTail(frame, 576, 24, 0, 1, EZ.sharpMax);

  // Start position (left edge of Calendar popup) -> Target (slot 1 inside Control Center tile)
  const x = 68 + (76 - 68) * arcP;
  const y = 318 + (148 - 318) * arcP;
  const size = (66 + (44 - 66) * arcP) * (0.4 + 0.6 * popIn);

  return (
    <div
      style={{
        position: 'absolute',
        left: x - size / 2,
        top: y - size / 2,
        opacity: clamp01(popIn * 2.2),
        pointerEvents: 'none',
      }}
    >
      <AirplaneBadge size={size} glow={1.0 - 0.25 * arcP} />
    </div>
  );
};

export const DecemberRebuild: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <AbsoluteFill style={{background: '#000000'}}>
      {/* Active 576x580 square stage centered at y=220 (exact reference layout) */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: STAGE_TOP,
          width: STAGE_W,
          height: STAGE_H,
          overflow: 'hidden',
          background: '#08080a',
        }}
      >
        {/* Scene 1: Intro (f0..f48) */}
        {frame < 49 && <Scene1Intro frame={frame} />}

        {/* Scene 3: iMessage sits behind Scene 2's diagonal split from f173..f290 */}
        {frame >= 173 && frame <= 290 && <Scene3IMessage frame={frame} />}

        {/* Scene 2: VS Code sits on top of Scene 3 during diagonal split f173..f187 */}
        {frame >= 49 && frame <= 187 && <Scene2CodeEditor frame={frame} />}

        {/* Scene 5: Vinyl Player sits behind Scene 4's rose wipe from f383..f479 */}
        {frame >= 383 && frame <= 479 && <Scene5VinylPlayer frame={frame} />}

        {/* Scene 4: Google Docs enters via vertical whip f278..f290, exits via rose wipe f383..f397 */}
        {frame >= 278 && frame <= 397 && <Scene4GoogleDocs frame={frame} />}
        <RoseWipeGlowOverlay frame={frame} />

        {/* Scene 6: Google Calendar appears behind WhiteFlare peak at f479, whips left f576..f586 */}
        {frame >= 479 && frame <= 586 && <Scene6Calendar frame={frame} />}
        <WhiteFlareOverlay frame={frame} />

        {/* Scene 7: iOS Control Center fades in f584..f593, whips up f668..f676 */}
        {frame >= 584 && frame <= 676 && <Scene7ControlCenter frame={frame} />}

        {/* Shared-element True Match-Cut Airplane icon across Scene 6 -> Scene 7 */}
        <SharedAirplaneMatchCut frame={frame} />

        {/* Scene 9: Apple Notes sits behind Scene 8's dark sweep from f780..f886 */}
        {frame >= 780 && frame <= 886 && <Scene9AppleNotes frame={frame} />}

        {/* Scene 8: Rain Stage whips in f668..f676, exits via dark sweep f780..f786 */}
        {frame >= 668 && frame <= 786 && <Scene8RainStage frame={frame} />}

        {/* Scene 10: iOS Lock Screen crossfades in f874..f886, holds to f1080 */}
        {frame >= 874 && <Scene10LockScreen frame={frame} />}
      </div>
    </AbsoluteFill>
  );
};

export const DecemberRoot: React.FC = () => (
  <Composition
    id="DecemberRebuild"
    component={DecemberRebuild}
    durationInFrames={TOTAL_FRAMES}
    fps={FPS}
    width={FULL_W}
    height={FULL_H}
  />
);
