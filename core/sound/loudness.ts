import { execFile } from 'node:child_process';
import { rmSync } from 'node:fs';
import { promisify } from 'node:util';
import { RATE, dbToGain, writeWav, type Pcm, type Stereo } from './pcm';

const run = promisify(execFile);

export const TARGET_LUFS = -16;
export const MAX_TRUE_PEAK = -1.5;
/**
 * A film without speech has nothing to measure loudness by: raising a few clicks to the level of a voice would raise the quiet room to a roar.
 * It gets this fixed lift instead, so a click is as loud as one on your own desk.
 */
export const EFFECTS_GAIN_DB = 8;
/** AAC raises the peaks a little, so there is room left under the limit. */
const LIMIT_DB = MAX_TRUE_PEAK - 1;
const CLOSE_ENOUGH = 0.2;

export type Loudness = { lufs: number; truePeak: number };

export const parseLoudness = (log: string): Loudness => {
  const summary = log.slice(log.lastIndexOf('Summary:'));
  const value = (re: RegExp) => {
    const text = re.exec(summary)?.[1];
    return text === undefined || text === '-inf' ? -Infinity : Number(text);
  };
  const lufs = value(/I:\s+(-?[\d.]+|-inf) LUFS/);
  // -70 is the bottom of the scale, and it is what ffmpeg prints for complete silence.
  return { lufs: lufs <= -70 ? -Infinity : lufs, truePeak: value(/Peak:\s+(-?[\d.]+|-inf) dBFS/) };
};

/** Measures a file the way it is heard: both channels together. */
export const measure = async (file: string): Promise<Loudness> => {
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-ac', '2', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { maxBuffer: 256 * 1024 * 1024 });
  return parseLoudness(stderr);
};

/** Brings the mix to -16 LUFS. Only the highest peaks are held back. The speech itself is not compressed. */
export const master = async (mix: Pcm | Stereo, out: string, fixedGainDb?: number): Promise<Loudness> => {
  const raw = `${out}.raw.wav`;
  writeWav(raw, mix);
  try {
    let gain = fixedGainDb ?? TARGET_LUFS - (await measure(raw)).lufs;
    if (!Number.isFinite(gain)) throw new Error('The mix is completely silent');
    let now: Loudness = { lufs: -Infinity, truePeak: 0 };
    for (let pass = 0; pass < 4; pass += 1) {
      const limiter = `volume=${gain.toFixed(3)}dB,aresample=${RATE * 4},alimiter=level=false:limit=${dbToGain(LIMIT_DB).toFixed(5)}:attack=5:release=60:latency=true,aresample=${RATE}`;
      await run('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-af', limiter, '-c:a', 'pcm_f32le', out]);
      now = await measure(out);
      if (fixedGainDb !== undefined || Math.abs(now.lufs - TARGET_LUFS) <= CLOSE_ENOUGH) break;
      gain += TARGET_LUFS - now.lufs;
    }
    return now;
  } finally {
    rmSync(raw, { force: true });
  }
};

/** Returns the sentence at a fixed level, so none is louder than the one before it. */
export const levelTo = async (pcm: Pcm, lufs: number, scratch: string): Promise<Pcm> => {
  writeWav(scratch, pcm);
  try {
    const now = await measure(scratch);
    if (!Number.isFinite(now.lufs)) throw new Error('The sentence is completely silent');
    const gain = dbToGain(lufs - now.lufs);
    return pcm.map((v) => v * gain);
  } finally {
    rmSync(scratch, { force: true });
  }
};
