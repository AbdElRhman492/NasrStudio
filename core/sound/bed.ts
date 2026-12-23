import type { Timeline } from '../schema';
import { RATE, SAMPLES_PER_FRAME, dbToGain, type Pcm, type Stereo } from './pcm';

/**
 * A very quiet background made by arithmetic, so nobody owns any rights to it. Long chords in C that melt into each other,
 * with no beat and no tune to pull the ear away from the lesson. It is heard at the start and the end, and sinks to a feeling during the work.
 */
const CHORDS = [
  [130.81, 196.0, 293.66, 329.63],
  [110.0, 164.81, 261.63, 392.0],
  [87.31, 174.61, 220.0, 329.63],
  [98.0, 146.83, 261.63, 293.66],
] as const;
const CHORD_SECONDS = 9;
const BLEND_SECONDS = 3.5;
/** A tiny difference in pitch between the two ears, which makes the sound wide. */
const DETUNE = 0.0016;
const PARTIALS = [1, 0.32, 0.12];

/**
 * The average level of the background before the final adjustment, in dB. Speech averages -20 LUFS, so the background stays more
 * than 20dB under it for the whole film. That is the level that keeps speech clear for people with weak hearing too (WCAG 1.4.7).
 */
export const BED_DB = { card: -42, work: -46 };
const GLIDE_SECONDS = 1.6;
const FADE_IN_SECONDS = 0.8;
const FADE_OUT_SECONDS = 1.6;

const smooth = (p: number): number => {
  const x = Math.min(1, Math.max(0, p));
  return x * x * (3 - 2 * x);
};

/** How loud chord `n` is at second `t`. It rises while the one before it falls, so the sum stays steady. */
const chordLevel = (t: number, n: number): number => {
  const at = t - n * CHORD_SECONDS;
  return (n === 0 ? 1 : smooth(at / BLEND_SECONDS)) * (1 - smooth((at - CHORD_SECONDS) / BLEND_SECONDS));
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

/** A steady tone, made by one small rotation per sample instead of `sin`: the same sound, much faster. */
const tone = (hz: number, loud: number) => {
  const step = (2 * Math.PI * hz) / RATE;
  const [c, s] = [Math.cos(step), Math.sin(step)];
  let x = 1;
  let y = 0;
  return (): number => {
    const next = x * c - y * s;
    y = x * s + y * c;
    x = next;
    return y * loud;
  };
};

const side = (length: number, spread: number): Pcm => {
  const out = new Float32Array(length);
  for (let n = 0; n * CHORD_SECONDS * RATE < length; n += 1) {
    const from = Math.floor(n * CHORD_SECONDS * RATE);
    const to = Math.min(length, Math.ceil(from + (CHORD_SECONDS + BLEND_SECONDS) * RATE));
    const voices = CHORDS[n % CHORDS.length]!.flatMap((note, v) =>
      PARTIALS.map((amp, p) => tone(note * (p + 1) * (1 + spread * DETUNE * (v % 2 === 0 ? 1 : -1)), amp / (1 + v * 0.35))));
    for (let i = from; i < to; i += 1) {
      let sum = 0;
      for (const voice of voices) sum += voice();
      out[i]! += sum * chordLevel(i / RATE, n);
    }
  }
  const rms = Math.sqrt(out.reduce((sum, v) => sum + v * v, 0) / Math.max(1, length));
  return rms === 0 ? out : out.map((v) => v / rms);
};

export const makeBed = (t: Timeline): Stereo => {
  const length = t.durationInFrames * SAMPLES_PER_FRAME;
  const level = levelAt(t, length / RATE);
  const [left, right] = [side(length, 1), side(length, -1)];
  for (let i = 0; i < length; i += 1) {
    // A very slow breath, so it does not sound constant like a fan.
    const now = level(i / RATE) * (1 + 0.14 * Math.sin((2 * Math.PI * 0.07 * i) / RATE));
    left[i]! *= now;
    right[i]! *= now;
  }
  return { left, right };
};
