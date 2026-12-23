import React, { useLayoutEffect, useRef } from 'react';
import { cancelRender } from 'remotion';
import { CAPTION } from '../layout';
import { appear } from '../lib/motion';
import { SUCCESS_TICK_FRAME } from '../lib/timing';
import { useTheme } from '../theme';
import { LitText } from './LitText';

/** Measures the sentence once it is drawn in the real font. More than two lines stops the render, instead of giving a film with words cut off. */
export const Caption: React.FC<{ text: string; litAt: number[]; frame: number; width?: number }> = ({ text, litAt, frame, width = CAPTION.width }) => {
  const { stage } = useTheme();
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const lines = Math.round(ref.current!.offsetHeight / (CAPTION.fontSize * CAPTION.lineHeight));
    if (lines > CAPTION.maxLines) cancelRender(new Error(`This caption takes ${lines} lines, and the limit is ${CAPTION.maxLines}: ${text}`));
  }, [text]);

  return (
    <div ref={ref} style={{ width, fontSize: CAPTION.fontSize, lineHeight: CAPTION.lineHeight, fontWeight: 600, color: stage.ink, textAlign: 'center', textWrap: 'balance' }}>
      <LitText text={text} litAt={litAt} frame={frame} />
    </div>
  );
};

const TICK = 92;

/** The tick. `frame` is counted from the moment the result itself appears. */
export const SuccessTick: React.FC<{ frame: number }> = ({ frame }) => {
  const { colors } = useTheme();
  const p = appear(frame, 6, 18);
  // The tick is drawn after the circle, so the eye catches it.
  const tick = appear(frame, SUCCESS_TICK_FRAME, 14);
  const wave = appear(frame, SUCCESS_TICK_FRAME, 34);
  return (
    <svg width={TICK} height={TICK} viewBox="0 0 72 72" style={{ flex: 'none', overflow: 'visible', opacity: p }}>
      <circle cx={36} cy={36} r={34 + wave * 30} fill="none" stroke={colors.success} strokeWidth={3} opacity={tick * (1 - wave)} />
      <circle cx={36} cy={36} r={34 * p} fill={colors.success} />
      <path d="M21 37 L32 48 L52 26" fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - tick} opacity={tick > 0 ? 1 : 0} />
    </svg>
  );
};
