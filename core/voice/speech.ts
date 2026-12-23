import { dbToGain, peakOf, samples, toMs, type Pcm } from '../sound/pcm';

const WINDOW_MS = 10;
/** This far under the peak counts as silence. */
const SILENCE_DB = -42;
const KEEP_BEFORE_MS = 40;
const KEEP_AFTER_MS = 90;
const FADE_MS = 8;

const loudWindows = (pcm: Pcm): boolean[] => {
  const size = samples(WINDOW_MS);
  const floor = peakOf(pcm) * dbToGain(SILENCE_DB);
  return Array.from({ length: Math.ceil(pcm.length / size) }, (_, i) => peakOf(pcm.subarray(i * size, (i + 1) * size)) > floor);
};

/** Removes the silence at both ends, so the 300ms after a sentence are counted from the real end of the words. */
export const trimSpeech = (pcm: Pcm): Pcm => {
  const loud = loudWindows(pcm);
  if (peakOf(pcm) < 1e-4) throw new Error('The sentence came out silent');
  const size = samples(WINDOW_MS);
  const from = Math.max(0, loud.indexOf(true) * size - samples(KEEP_BEFORE_MS));
  const to = Math.min(pcm.length, (loud.lastIndexOf(true) + 1) * size + samples(KEEP_AFTER_MS));
  const fade = samples(FADE_MS);
  return pcm.slice(from, to).map((v, i, all) => v * Math.min(1, i / fade, (all.length - 1 - i) / fade));
};

export const longestPauseMs = (pcm: Pcm): number => {
  let [run, best] = [0, 0];
  for (const loud of loudWindows(pcm)) {
    run = loud ? 0 : run + 1;
    best = Math.max(best, run);
  }
  return best * WINDOW_MS;
};

const MIN_LETTERS_PER_SECOND = 6;
const MAX_LETTERS_PER_SECOND = 24;
const MAX_PAUSE_MS = 1200;
/** One letter in a code, or one digit, is said as a whole word. */
const LETTERS_PER_CODE_SIGN = 4;

/** Catches a sentence the voice cut short, stretched, or stopped in the middle of. Whether the words are right takes an ear. */
export const speechProblems = (pcm: Pcm, text: string): string[] => {
  const signs = text.match(/[\p{L}\p{N}]*\d[\p{L}\p{N}]*/gu)?.join('').length ?? 0;
  const letters = text.replace(/[\p{L}\p{N}]*\d[\p{L}\p{N}]*/gu, '').replace(/[^\p{L}]/gu, '').length + signs * LETTERS_PER_CODE_SIGN;
  const rate = letters / (toMs(pcm.length) / 1000);
  const problems: string[] = [];
  if (rate > MAX_LETTERS_PER_SECOND) problems.push(`fast or cut short: ${rate.toFixed(1)} letters a second`);
  if (rate < MIN_LETTERS_PER_SECOND) problems.push(`slow, or it has extra words: ${rate.toFixed(1)} letters a second`);
  const pause = longestPauseMs(pcm);
  if (pause > MAX_PAUSE_MS) problems.push(`a ${pause}ms pause inside it`);
  return problems;
};
