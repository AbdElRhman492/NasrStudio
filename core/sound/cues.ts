import type { Timeline } from '../schema';
import { viewAt } from '../video/lib/camera';
import { proofShownAt } from '../video/lib/effects';
import { DOCK_FASTEST_FRAME, LEAVE_FASTEST_FRAME } from '../video/lib/pose';
import { INTRO_FOCUS_FRAME, INTRO_OPENS_BEFORE, SUCCESS_TICK_FRAME, msToFrames } from '../video/lib/timing';
import { TRANSITION_PEAK_MS, type SoundKind } from './effects';

/** `pan` goes from -1 (left) to 1 (right), following where the event is on the screen. */
export type Cue = { kind: SoundKind; frame: number; pan: number };

/** Any wider and the sound seems to be in one ear only. */
const WIDEST_PAN = 0.45;

/** Every sound sits on the frame of its event in the timeline. There is no sound without something happening on the screen. */
export const soundCues = (t: Timeline): Cue[] => {
  const panAt = (frame: number, x: number): number => {
    const view = viewAt(t, frame);
    return Math.max(-1, Math.min(1, ((x - view.cx) * view.zoom * 2) / t.viewport.width)) * WIDEST_PAN;
  };
  const here = (kind: SoundKind, frame: number, x?: number): Cue => ({ kind, frame, pan: x === undefined ? 0 : panAt(frame, x) });
  // The air starts a moment before the movement, and its loudest point falls on the fastest frame.
  const sweep = (fastest: number): Cue => here('transition', Math.max(0, fastest - msToFrames(TRANSITION_PEAK_MS)));
  const lastClick = (frame: number) => t.clicks.findLast((c) => c.frame <= frame)?.x;

  const intro = t.scenes.find((s) => s.kind === 'intro');
  const work = t.scenes.find((s) => s.kind === 'step' || s.kind === 'proof');
  const outro = t.scenes.find((s) => s.kind === 'outro');
  const cues: Cue[] = [
    ...(intro ? [here('focus', intro.from + INTRO_FOCUS_FRAME), sweep(intro.from + intro.duration - Math.round(INTRO_OPENS_BEFORE / 3))] : []),
    ...(work ? [sweep(work.from + DOCK_FASTEST_FRAME)] : []),
    ...(outro ? [sweep(outro.from + LEAVE_FASTEST_FRAME)] : []),
    ...t.clicks.map((c) => here('click', c.frame, c.x)),
    ...t.typing.flatMap((k) => k.frames.map((frame) => here('typing', frame, lastClick(frame)))),
    // The first chapter begins as the screen moves in, and that already has its own sound.
    ...t.chapters.slice(1).map((c) => here('chapter', c.from)),
    ...t.scenes.filter((s) => s.kind === 'proof').map(() => here('success', proofShownAt(t) + SUCCESS_TICK_FRAME)),
    ...t.spotlights.map((s) => here('highlight', s.from, s.rect.x + s.rect.w / 2)),
    ...t.callouts.map((c) => here('highlight', c.from, c.rect.x + c.rect.w / 2)),
  ];
  return cues.sort((a, b) => a.frame - b.frame);
};
