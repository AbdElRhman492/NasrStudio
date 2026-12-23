import React from 'react';
import { AbsoluteFill } from 'remotion';
import { HEIGHT, WIDTH } from '../layout';
import { appear, glide } from '../lib/motion';
import { INTRO_FOCUS_FRAME, INTRO_OPENS_BEFORE } from '../lib/timing';
import type { IntroProps } from '../project';
import { useTheme } from '../theme';
import { Corners } from './Corners';
import { Wordmark } from './Logo';

const FRAME = { w: 860, h: 420 };
const START = { w: 1720, h: 900 };

/** A viewfinder closes in on the logo and finds its focus, then opens past the edges and leaves us inside the episode. */
export const Intro: React.FC<IntroProps> = ({ frame, duration }) => {
  const { stage } = useTheme();
  const close = glide(frame / (INTRO_FOCUS_FRAME * 1.5));
  const leave = Math.max(0, frame - (duration - INTRO_OPENS_BEFORE)) / INTRO_OPENS_BEFORE;
  const open = leave ** 2.2;
  const w = START.w + (FRAME.w - START.w) * close + (WIDTH * 1.25 - FRAME.w) * open;
  const h = START.h + (FRAME.h - START.h) * close + (HEIGHT * 1.35 - FRAME.h) * open;
  const locked = appear(frame, INTRO_FOCUS_FRAME, 12);
  const kick = Math.sin(Math.PI * locked) * 10;
  const rect = { x: (WIDTH - w - kick) / 2, y: (HEIGHT - h - kick) / 2, w: w + kick, h: h + kick };
  const clear = appear(frame, 5, INTRO_FOCUS_FRAME);
  const gone = 1 - Math.min(1, leave * 1.7);
  return (
    <AbsoluteFill dir="ltr">
      <svg width={WIDTH} height={HEIGHT} style={{ position: 'absolute' }}>
        <Corners rect={rect} arm={96} radius={26} width={5 + 5 * (1 - close)} color={stage.line} opacity={appear(frame, 0, 8) * 0.92} />
      </svg>
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: clear * gone, filter: clear < 1 ? `blur(${(1 - clear) * 22}px)` : undefined, scale: String(1.07 - 0.07 * clear + 0.14 * open) }}>
        <Wordmark box={{ w: FRAME.w - 170, h: FRAME.h - 190 }} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
