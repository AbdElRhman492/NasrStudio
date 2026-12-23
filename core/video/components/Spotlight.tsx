import React from 'react';
import type { Timeline } from '../../schema';
import { appear, vanish } from '../lib/motion';
import { useTheme } from '../theme';
import { Corners } from './Corners';

const PAD = 10;
/** The brand color over the rest of the page. Any stronger and the words around the target become hard to read. */
const TINT = 0.22;
const FOCUS_FRAMES = 16;
const RELEASE_FRAMES = 9;
/** The frame starts this much wider than the target and closes in on it. */
const WIDE_BY = 220;

const rounded = (x: number, y: number, w: number, h: number, r: number): string =>
  `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;

/** The viewfinder closes on the target. The target stays clear, and what is around it takes on the brand color and can still be read. */
export const Spotlight: React.FC<{ timeline: Timeline; frame: number }> = ({ timeline, frame }) => {
  const { colors, stage, radius } = useTheme();
  const s = timeline.spotlights.find((x) => frame >= x.from && frame < x.from + x.duration);
  if (!s) return null;
  const focus = appear(frame, s.from, FOCUS_FRAMES);
  const p = Math.min(focus, vanish(frame, s.from + s.duration, RELEASE_FRAMES));
  const { width, height } = timeline.viewport;
  const extra = PAD + (1 - focus) * WIDE_BY;
  const rect = { x: s.rect.x - extra, y: s.rect.y - extra, w: s.rect.w + extra * 2, h: s.rect.h + extra * 2 };
  const r = Math.min(radius + (1 - focus) * 40, rect.w / 2, rect.h / 2);
  const arm = Math.min(30, rect.w * 0.32, rect.h * 0.4);
  return (
    <svg width={width} height={height} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
      <path d={`M0 0H${width}V${height}H0Z ${rounded(rect.x, rect.y, rect.w, rect.h, r)}`} fillRule="evenodd" fill={stage.glow} opacity={TINT * p} />
      <Corners rect={rect} arm={arm} radius={r} width={9} color="#FFFFFF" opacity={0.75 * p} />
      <Corners rect={rect} arm={arm} radius={r} width={4} color={colors.accent} opacity={p} />
    </svg>
  );
};
