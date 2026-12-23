import { dbToGain, peakOf, samples, toMs, type Pcm } from '../sound/pcm';
import { phrasesOf } from '../video/lib/words';

const WINDOW_MS = 10;
/** This far under the loudest point of the sentence, the speaker has paused. */
const PAUSE_DB = -34;
const MIN_PAUSE_MS = 90;
/** A faint letter between two pauses does not split them. */
const BLIP_MS = 30;
/** A pause one second away from where the comma is expected has to be this much longer to win. */
const FAR_COST = 0.2;
const MAX_MISS_MS = 1500;

type Pause = { from: number; to: number };

const pausesIn = (pcm: Pcm): Pause[] => {
  const size = samples(WINDOW_MS);
  const floor = peakOf(pcm) * dbToGain(PAUSE_DB);
  const quiet: Pause[] = [];
  for (let i = 0; i * size < pcm.length; i += 1) {
    if (peakOf(pcm.subarray(i * size, (i + 1) * size)) > floor) continue;
    const [from, to] = [i * WINDOW_MS, (i + 1) * WINDOW_MS];
    const last = quiet.at(-1);
    if (last && from - last.to <= BLIP_MS) last.to = to;
    else quiet.push({ from, to });
  }
  return quiet.filter((p) => p.from > 0 && p.to < toMs(pcm.length) - WINDOW_MS && p.to - p.from >= MIN_PAUSE_MS);
};

/**
 * Where each part of a sentence starts in its audio, in milliseconds. There are more pauses than commas, because speakers breathe,
 * so the pick is a long pause close to where the comma should be by counting letters. `null` when it is not clear: a cut in the middle
 * of a word is worse than no cut.
 */
export const phraseStarts = (pcm: Pcm, text: string): number[] | null => {
  const letters = phrasesOf(text).map((p) => p.replace(/[^\p{L}\p{N}]/gu, '').length);
  const all = letters.reduce((a, b) => a + b, 0);
  let run = 0;
  const expected = letters.slice(0, -1).map((n) => ((run += n) / all) * toMs(pcm.length));
  const pauses = pausesIn(pcm);

  const pick = (comma: number, first: number): { score: number; starts: number[] } | null => {
    if (comma === expected.length) return { score: 0, starts: [] };
    let best: { score: number; starts: number[] } | null = null;
    for (let i = first; i < pauses.length; i += 1) {
      const p = pauses[i]!;
      const miss = Math.abs(p.to - expected[comma]!);
      const rest = miss <= MAX_MISS_MS ? pick(comma + 1, i + 1) : null;
      const score = rest && rest.score + (p.to - p.from) - miss * FAR_COST;
      if (rest && score !== null && (!best || score > best.score)) best = { score, starts: [p.to, ...rest.starts] };
    }
    return best;
  };
  const found = pick(0, 0);
  return found && [0, ...found.starts];
};
