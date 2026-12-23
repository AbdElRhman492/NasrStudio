import type { Timeline } from '../../schema';
import { STAGE } from '../layout';
import { cursorAt, viewAt } from './camera';
import { msToFrames, readingMs } from './timing';

/** Below this the eye sees it as standing still, even if the numbers say it is still settling. */
const VISIBLE_PX = 1;

const moves = (t: Timeline, frame: number): boolean => {
  const recording = t.segments.findLast((s) => s.from <= frame);
  if (recording && recording.rate > 0 && frame < recording.from + recording.duration) return true;
  const px = STAGE.w / t.viewport.width;
  const [a, b] = [viewAt(t, frame), viewAt(t, frame + 1)];
  const [p, q] = [cursorAt(t, frame), cursorAt(t, frame + 1)];
  const camera = Math.hypot(b.cx - a.cx, b.cy - a.cy) * b.zoom * px + (Math.abs(Math.log(b.zoom / a.zoom)) * STAGE.w) / 2;
  const hand = Math.hypot(q.x - p.x, q.y - p.y) * b.zoom * px;
  return camera >= VISIBLE_PX || hand >= VISIBLE_PX;
};

/** Someone is talking, or a sentence is still being read. A stop here has a reason. */
const hasWords = (t: Timeline, frame: number): boolean => {
  const during = (from: number, frames: number) => frame >= from && frame < from + frames;
  return (
    t.narration.some((n) => during(n.from, msToFrames(n.durationMs))) ||
    t.captions.some((c) => during(c.from, msToFrames(readingMs(c.text)))) ||
    t.callouts.some((c) => during(c.from, c.duration))
  );
};

export type Still = { from: number; duration: number };

const spansOf = (t: Timeline, stopped: (frame: number) => boolean): Still[] => {
  const steps = t.scenes.filter((s) => s.kind === 'step');
  if (steps.length === 0) return [];
  const end = steps.at(-1)!.from + steps.at(-1)!.duration;
  const spans: Still[] = [];
  for (let f = steps[0]!.from; f < end; f += 1) {
    if (!stopped(f)) continue;
    const last = spans.at(-1);
    if (last && last.from + last.duration === f) last.duration += 1;
    else spans.push({ from: f, duration: 1 });
  }
  return spans;
};

/** Stops the eye can feel between the first step and the last: the recording, the camera and the cursor are all still. */
export const stillSpans = (t: Timeline): Still[] => spansOf(t, (f) => !moves(t, f));

/** A stop for no reason: nothing moves, and there is nothing to hear or read. */
export const idleSpans = (t: Timeline): Still[] => spansOf(t, (f) => !moves(t, f) && !hasWords(t, f));
