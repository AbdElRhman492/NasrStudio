import { RATE, peakOf, samples, type Pcm, type Stereo } from './pcm';

/** Random numbers from -1 to 1 that never change: exactly the same sound every time. */
export const steadyNoise = (seed: number): (() => number) => {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };
};

const ROOM_MS = 380;
const FIRST_ECHO_MS = 9;
const ECHOES = 520;
/** The room swallows the sharp end. */
const ROOM_HZ = 3600;

/** A small furnished room: many short echoes, different in each ear. The sound gets a place without ringing. */
export const room = (dry: Pcm, wet: number, seed: number): Stereo => {
  const noise = steadyNoise(seed);
  const length = dry.length + samples(ROOM_MS);
  const side = (): Pcm => {
    const out = new Float32Array(length);
    for (let n = 0; n < ECHOES; n += 1) {
      const at = FIRST_ECHO_MS + ((noise() + 1) / 2) * (ROOM_MS - FIRST_ECHO_MS);
      const gain = Math.exp((-5 * at) / ROOM_MS) * (noise() > 0 ? 1 : -1);
      const shift = samples(at);
      for (let i = 0; i < dry.length; i += 1) out[shift + i]! += dry[i]! * gain;
    }
    const k = 1 - Math.exp((-2 * Math.PI * ROOM_HZ) / RATE);
    let y = 0;
    return out.map((v) => (y += k * (v - y)));
  };
  const [l, r] = [side(), side()];
  const top = Math.max(peakOf(l), peakOf(r), 1e-9);
  // The tail closes to zero, so the cut does not tick.
  const end = samples(60);
  const join = (echo: Pcm) => echo.map((v, i) => (dry[i] ?? 0) + ((v * wet) / top) * Math.min(1, (length - 1 - i) / end));
  const both = { left: join(l), right: join(r) };
  const peak = Math.max(peakOf(both.left), peakOf(both.right));
  return { left: both.left.map((v) => v / peak), right: both.right.map((v) => v / peak) };
};
