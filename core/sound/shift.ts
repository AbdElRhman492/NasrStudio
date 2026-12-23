import { samples, toMs, type Pcm } from './pcm';

const WINDOW_MS = 1000;
const SEARCH_MS = 60;

/** How late the final sound is compared to the mix. It takes the loudest second of the mix and looks for the best match. */
export const shiftMs = (mix: Pcm, final: Pcm): number => {
  const [size, reach] = [samples(WINDOW_MS), samples(SEARCH_MS)];
  if (mix.length < size + 2 * reach || final.length < size + 2 * reach) throw new Error('The sound is too short to measure');
  let start = reach;
  let best = -1;
  for (let at = reach; at + size + reach <= Math.min(mix.length, final.length); at += size / 2) {
    const energy = mix.subarray(at, at + size).reduce((sum, v) => sum + v * v, 0);
    if (energy > best) [best, start] = [energy, at];
  }
  const match = (lag: number) => {
    let sum = 0;
    for (let i = 0; i < size; i += 1) sum += mix[start + i]! * final[start + i + lag]!;
    return sum;
  };
  let lag = 0;
  let top = -Infinity;
  for (let l = -reach; l <= reach; l += 1) {
    const m = match(l);
    if (m > top) [top, lag] = [m, l];
  }
  return toMs(lag);
};
