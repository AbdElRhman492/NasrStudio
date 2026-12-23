import { execFile } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { promisify } from 'node:util';
import { FPS } from '../video/lib/timing';

const run = promisify(execFile);

export const RATE = 48_000;
export const SAMPLES_PER_FRAME = RATE / FPS;
export type Pcm = Float32Array;
/** Left and right, always the same length. */
export type Stereo = { left: Pcm; right: Pcm };

export const dbToGain = (db: number): number => 10 ** (db / 20);
export const gainToDb = (gain: number): number => 20 * Math.log10(Math.max(gain, 1e-9));
export const peakOf = (pcm: Pcm): number => pcm.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
export const samples = (ms: number): number => Math.round((ms / 1000) * RATE);
export const toMs = (count: number): number => (count / RATE) * 1000;

const CUT_FADE_MS = 5;
/** A piece of a recording with soft edges, so the cut does not tick. */
export const cut = (pcm: Pcm, startMs: number, durationMs: number): Pcm => {
  const fade = samples(CUT_FADE_MS);
  return pcm.slice(samples(startMs), samples(startMs + durationMs)).map((v, i, all) => v * Math.min(1, i / fade, (all.length - 1 - i) / fade));
};

/** `filters` are ffmpeg filters applied while reading. The result is one channel, and stereo is summed. */
export const readPcm = async (file: string, filters: string[] = []): Promise<Pcm> => {
  const { stdout } = await run('ffmpeg', ['-v', 'error', '-i', file, '-vn', ...(filters.length === 0 ? [] : ['-af', filters.join(',')]), '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], {
    encoding: 'buffer', maxBuffer: 1024 ** 3,
  });
  return new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.byteLength - (stdout.byteLength % 4)));
};

const interleave = ({ left, right }: Stereo): Pcm => {
  const both = new Float32Array(left.length * 2);
  left.forEach((v, i) => { both[i * 2] = v; both[i * 2 + 1] = right[i]!; });
  return both;
};

/** WAV with floating-point samples, so nothing clips or gets lost between steps. */
export const writeWav = (file: string, sound: Pcm | Stereo): void => {
  const channels = sound instanceof Float32Array ? 1 : 2;
  const pcm = sound instanceof Float32Array ? sound : interleave(sound);
  const head = Buffer.alloc(44);
  const bytes = pcm.length * 4;
  head.write('RIFF', 0); head.writeUInt32LE(36 + bytes, 4); head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(3, 20); head.writeUInt16LE(channels, 22);
  head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 4 * channels, 28); head.writeUInt16LE(4 * channels, 32); head.writeUInt16LE(32, 34);
  head.write('data', 36); head.writeUInt32LE(bytes, 40);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.concat([head, Buffer.from(pcm.buffer, pcm.byteOffset, bytes)]));
};
