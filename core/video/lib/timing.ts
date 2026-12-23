import type { Segment } from '../../schema';

export const FPS = 30;
export const AUDIO_TAIL_MS = 300;
/** The cursor already slows down before it arrives, so this pause feels longer than its number. */
export const CURSOR_PAUSE_MS = 100;
/** The least rest between two camera moves, even for a target outside the picture. */
export const CAMERA_REST_MS = 1500;
/** A zoom that is only for clarity waits until the camera has rested this long. */
export const CAMERA_WANTS_REST_MS = 3000;
export const RIPPLE_MS = 450;
export const SETTLE_MS = 300;
/** The screen holds for a moment after a press, so the ripple shows on the button even when the app closes the dialog at once. */
export const PRESS_MS = 130;
export const SELECT_OPEN_MS = 1000;
/** How many frames after the result appears the tick starts to draw, with its sound. */
export const SUCCESS_TICK_FRAME = 14;
/** In the intro, the frame closes around the logo at this point, and its sound comes with it. */
export const INTRO_FOCUS_FRAME = 20;
/** And at the end of the intro it opens past the edges of the picture over this many frames. */
export const INTRO_OPENS_BEFORE = 14;
/** Anything longer than this in the recording, like a long text being typed, is sped up. */
export const LONG_ACTION_MS = 3000;
export const LONG_ACTION_RATE = 2;
/** The longest wait for a server on screen. All of it is shown, only faster, so the picture never stops without a reason. */
export const WAIT_SHOWN_MS = 800;
export const MAX_RATE = 8;

const READING_CHARS_PER_SECOND = 16;
const READING_START_MS = 400;

export const msToFrames = (ms: number): number => Math.round((ms / 1000) * FPS);
export const framesToMs = (frames: number): number => (frames / FPS) * 1000;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const readingMs = (text: string): number => {
  const letters = text.replace(/[\s\[\]]|\p{Mn}/gu, '').length;
  return Math.round(READING_START_MS + (letters / READING_CHARS_PER_SECOND) * 1000);
};

export const sceneDurationMs = (t: { audioMs?: number; readingMs: number; minMs: number }): number =>
  Math.max(t.audioMs === undefined ? 0 : t.audioMs + AUDIO_TAIL_MS, t.readingMs, t.minMs);

/** The moment of the recording that shows on a given frame of the film. */
export const sourceMsAt = (frame: number, segments: readonly Segment[]): number => {
  const seg = segments.findLast((s) => s.from <= frame) ?? segments[0];
  if (!seg) throw new Error('The timeline has no segments');
  const inside = clamp(frame - seg.from, 0, seg.duration);
  return seg.srcMs + framesToMs(inside) * seg.rate;
};

/** The other way round: which frame of the film shows this moment of the recording. */
export const frameAtSourceMs = (ms: number, segments: readonly Segment[]): number => {
  const seg = segments.find((s) => s.rate > 0 && ms >= s.srcMs && ms <= s.srcMs + framesToMs(s.duration) * s.rate);
  if (!seg) throw new Error(`Moment ${ms}ms of the recording is not shown in the film`);
  return seg.from + msToFrames((ms - seg.srcMs) / seg.rate);
};
