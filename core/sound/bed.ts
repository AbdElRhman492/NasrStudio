import type { Timeline } from '../schema';
import { RATE, SAMPLES_PER_FRAME, dbToGain, type Pcm, type Stereo } from './pcm';
import { steadyNoise } from './room';

/**
 * The quiet air of a room, made by arithmetic. It has no notes, no tune and no beat, so it is not music, and nobody owns any rights to it.
 * Without it the film would drop into dead silence between two clicks, which sounds like a fault.
 */
const LOW_HZ = 90;
const HIGH_HZ = 520;

/**
 * The average level of the background before the final adjustment, in dB. Speech averages -20 LUFS, so the background stays more
 * than 20dB under it for the whole film, and the ear notices noise sooner than a tone, so it is lower still. That is the level that keeps speech clear for people with weak hearing too (WCAG 1.4.7).
 */
export const BED_DB = { card: -48, work: -52 };
const GLIDE_SECONDS = 1.6;
const FADE_IN_SECONDS = 0.8;
const FADE_OUT_SECONDS = 1.6;

const smooth = (p: number): number => {
  const x = Math.min(1, Math.max(0, p));
  return x * x * (3 - 2 * x);
};

/** Higher under the opening and the ending, low during the work, with a gentle slope between. It starts and ends in silence. */
const levelAt = (t: Timeline, total: number): ((seconds: number) => number) => {
  const work = t.scenes.filter((s) => s.kind === 'step' || s.kind === 'proof');
  const last = work.at(-1);
  const [from, to] = last ? [work[0]!.from / t.fps, (last.from + last.duration) / t.fps] : [total, total];
  return (s) => {
    const down = smooth((s - from + GLIDE_SECONDS / 2) / GLIDE_SECONDS) * (1 - smooth((s - to + GLIDE_SECONDS / 2) / GLIDE_SECONDS));
    return dbToGain(BED_DB.card + (BED_DB.work - BED_DB.card) * down) * smooth(s / FADE_IN_SECONDS) * smooth((total - s) / FADE_OUT_SECONDS);
  };
};

const pole = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / RATE);

/** Steady noise with the hiss and the rumble taken off. Each ear has its own, which makes it wide. */
const side = (length: number, seed: number): Pcm => {
  const noise = steadyNoise(seed);
  const [high, low] = [pole(HIGH_HZ), pole(LOW_HZ)];
  const out = new Float32Array(length);
  let [a, b, rumble] = [0, 0, 0];
  let power = 0;
  for (let i = 0; i < length; i += 1) {
    a += high * (noise() - a);
    b += high * (a - b);
    rumble += low * (b - rumble);
    out[i] = b - rumble;
    power += out[i]! ** 2;
  }
  const rms = Math.sqrt(power / Math.max(1, length));
  return rms === 0 ? out : out.map((v) => v / rms);
};

export const makeBed = (t: Timeline): Stereo => {
  const length = t.durationInFrames * SAMPLES_PER_FRAME;
  const level = levelAt(t, length / RATE);
  const [left, right] = [side(length, 31), side(length, 32)];
  for (let i = 0; i < length; i += 1) {
    // A very slow breath, so it does not sound constant like a fan.
    const now = level(i / RATE) * (1 + 0.14 * Math.sin((2 * Math.PI * 0.07 * i) / RATE));
    left[i]! *= now;
    right[i]! *= now;
  }
  return { left, right };
};
