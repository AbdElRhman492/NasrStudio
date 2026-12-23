import type { Timeline } from '../../schema';
import { RIPPLE_MS, msToFrames } from './timing';

type Effect = 'cursor-move' | 'camera-move' | 'spotlight' | 'ripple' | 'callout';

const active = (frame: number, s: { from: number; duration: number }) => frame >= s.from && frame < s.from + s.duration;

/**
 * Everything that pulls the eye on one frame. Two is the limit.
 * An open menu does not count: it is part of the screen, not an effect.
 */
export const attentionEffects = (t: Timeline, frame: number): Effect[] => {
  const rippleFrames = msToFrames(RIPPLE_MS);
  const found: [Effect, boolean][] = [
    ['cursor-move', t.cursor.some((m) => active(frame, m))],
    ['camera-move', t.camera.some((m) => active(frame, m))],
    ['spotlight', t.spotlights.some((s) => active(frame, s))],
    ['ripple', t.clicks.some((c) => c.ripple && active(frame, { from: c.frame, duration: rippleFrames }))],
    ['callout', t.callouts.some((c) => active(frame, c))],
  ];
  return found.filter(([, on]) => on).map(([name]) => name);
};

/** The first frame that shows the result itself. Before it the screen is still loading, and a tick would run ahead of the truth. */
export const proofShownAt = (t: Timeline): number => {
  const from = t.scenes.find((s) => s.kind === 'proof')?.from ?? 0;
  return t.segments.findLast((s) => s.rate === 0 && s.from >= from)?.from ?? from;
};
