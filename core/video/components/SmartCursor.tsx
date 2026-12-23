import React from 'react';
import type { Timeline } from '../../schema';
import { cursorAt } from '../lib/camera';
import { appear, vanish } from '../lib/motion';

const SIZE = 30;
const PRESS_FRAMES = 4;
/** After the last press in the film the cursor has nothing to do, so it fades away. */
const IDLE_FRAMES = 30;
const HIDE_FRAMES = 12;

/**
 * The cursor itself stays sharp so the eye can follow it, with a faint tail behind it that hides the jumps of 30 frames a second.
 * The copies in the tail are two pixels apart at most. Any wider and they look like separate cursors.
 */
const TRAIL_FRAMES = 0.25;
const TRAIL_STEP_PX = 2;
const TRAIL_FROM_PX = 3;
const LEAD_WEIGHT = 0.6;

const pressScale = (t: Timeline, frame: number): number => {
  const click = t.clicks.findLast((c) => c.frame - PRESS_FRAMES <= frame);
  if (!click) return 1;
  const down = appear(frame, click.frame - PRESS_FRAMES, PRESS_FRAMES);
  const up = appear(frame, click.frame, 12);
  return 1 - 0.16 * (down - up);
};

const Arrow: React.FC<{ x: number; y: number; scale: number; opacity: number }> = ({ x, y, scale, opacity }) => (
  <svg
    width={SIZE} height={SIZE} viewBox="0 0 24 24"
    style={{
      position: 'absolute', left: x, top: y, overflow: 'visible', scale: String(scale), transformOrigin: '0 0', opacity,
      mixBlendMode: 'plus-lighter', filter: 'drop-shadow(0 2px 3px rgba(17,20,26,.35))',
    }}
  >
    <path d="M0 0 L0 17.5 L4.6 13.4 L7.6 20.4 L10.7 19.1 L7.8 12.3 L14 12 Z" fill="#11141A" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
  </svg>
);

/** The tip of the cursor is at (0,0) of the drawing, so the place of the press is the place of the tip. */
export const SmartCursor: React.FC<{ timeline: Timeline; frame: number }> = ({ timeline, frame }) => {
  const now = cursorAt(timeline, frame);
  const before = cursorAt(timeline, frame - TRAIL_FRAMES);
  const length = Math.hypot(now.x - before.x, now.y - before.y);
  const trail = length > TRAIL_FROM_PX ? Math.ceil(length / TRAIL_STEP_PX) : 0;
  const lastUse = Math.max(timeline.clicks.at(-1)?.frame ?? 0, ...timeline.cursor.map((m) => m.from + m.duration));
  const visible = vanish(frame, lastUse + IDLE_FRAMES + HIDE_FRAMES, HIDE_FRAMES);
  if (visible === 0) return null;
  const scale = pressScale(timeline, frame);
  return (
    <div style={{ position: 'absolute', inset: 0, isolation: 'isolate', opacity: visible }}>
      {Array.from({ length: trail }, (_, i) => {
        const at = cursorAt(timeline, frame - (TRAIL_FRAMES * (i + 1)) / trail);
        return <Arrow key={i} x={at.x} y={at.y} scale={scale} opacity={(1 - LEAD_WEIGHT) / trail} />;
      })}
      <Arrow x={now.x} y={now.y} scale={scale} opacity={trail > 0 ? LEAD_WEIGHT : 1} />
    </div>
  );
};
