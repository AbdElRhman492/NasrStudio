import type { Timeline } from '../../schema';
import { STAGE, WIDTH } from '../layout';
import { appear, glide } from './motion';

/** Where the app's screen stands on the stage: its center, its size, and its tilt in degrees. */
export type Pose = { x: number; y: number; scale: number; turn: number; tilt: number; shown: number };

const HOME = { x: STAGE.x + STAGE.w / 2, y: STAGE.y + STAGE.h / 2, scale: 1, turn: 0, tilt: 0 };
/** A tilted card beside the words. Mirrored for left-to-right films, where the words are on the left. */
const CARD = { x: 536, y: 540, scale: 0.58, turn: 18, tilt: 5 };

const ENTER_FRAMES = 34;
/** The card starts rising while the intro is still opening, so the stage is never empty. */
export const ENTER_BEFORE = 10;
/** The screen starts moving closer before the first step, so it is almost in place when the work begins. */
const DOCK_BEFORE = 28;
const DOCK_FRAMES = 58;
const LEAVE_FRAMES = 64;
/** `glide` is fastest at 30% of its time. The sound follows these frames, counted from the start of the work and of the ending. */
const GLIDE_FASTEST = 0.3;
export const DOCK_FASTEST_FRAME = Math.round(DOCK_FRAMES * GLIDE_FASTEST) - DOCK_BEFORE;
export const LEAVE_FASTEST_FRAME = Math.round(LEAVE_FRAMES * GLIDE_FASTEST);

const mix = (a: number, b: number, p: number) => a + (b - a) * p;

/** One screen from the question to the steps to the ending, without a cut: it comes closer, stops, and goes back to a card. */
export const poseAt = (t: Pick<Timeline, 'scenes' | 'dir'>, frame: number): Pose => {
  const question = t.scenes.find((s) => s.kind === 'question');
  const work = t.scenes.find((s) => s.kind === 'step' || s.kind === 'proof');
  const outro = t.scenes.find((s) => s.kind === 'outro');
  const docked = !work || !question ? 1 : glide((frame - (work.from - DOCK_BEFORE)) / DOCK_FRAMES);
  const left = outro ? glide((frame - outro.from) / LEAVE_FRAMES) : 0;
  const home = docked * (1 - left);
  const shown = question ? appear(frame, question.from - ENTER_BEFORE, ENTER_FRAMES) : 1;
  // The card floats a little, and the float dies as it docks, so the work itself is steady.
  const float = 1 - home;
  const side = t.dir === 'rtl' ? 1 : -1;
  const cardX = side === 1 ? CARD.x : WIDTH - CARD.x;
  return {
    x: mix(cardX, HOME.x, home),
    y: mix(CARD.y, HOME.y, home) + float * (Math.sin(frame / 34) * 7 + (1 - shown) * 90),
    scale: mix(CARD.scale, HOME.scale, home),
    turn: side * (mix(CARD.turn, HOME.turn, home) + float * Math.sin(frame / 47) * 1.6),
    tilt: mix(CARD.tilt, HOME.tilt, home) + float * Math.cos(frame / 41) * 0.8,
    shown,
  };
};
