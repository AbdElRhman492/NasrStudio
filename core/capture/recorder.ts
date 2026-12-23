import { execFile } from 'node:child_process';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { Page } from 'playwright';
import { FPS, framesToMs } from '../video/lib/timing';

const run = promisify(execFile);
const JPEG_QUALITY = 92;
/** Almost no loss, because the film is compressed once more. */
const RAW_CRF = 16;

const FIRST_FRAME_MS = 5000;

/**
 * The scale has to give a whole number of pixels. Measured on Playwright 1.66.1: `2.6667` on 1440x810 sends no frames at all and
 * no error, and `8/3` sends 3840x2160. So the scale is worked out from the final size.
 */
export const outputSize = (v: { width: number; height: number; scale: number }): { width: number; height: number; scale: number } => {
  const width = Math.round(v.width * v.scale);
  const height = Math.round(v.height * v.scale);
  const scale = width / v.width;
  if (Math.abs(v.height * scale - height) > 1e-6) {
    throw new Error(`A scale of ${v.scale} on ${v.width}x${v.height} does not give whole pixels, and the browser then records nothing`);
  }
  return { width, height, scale };
};

type Frame = { file: string; atMs: number };

/** The size, read from the picture itself. A browser can accept a request for 4K and send 1080 without saying so. */
export const jpegSize = (data: Buffer): { width: number; height: number } => {
  let i = 2;
  while (i < data.length) {
    const marker = data[i + 1]!;
    if (marker >= 0xc0 && marker <= 0xc2) return { width: data.readUInt16BE(i + 7), height: data.readUInt16BE(i + 5) };
    i += 2 + data.readUInt16BE(i + 2);
  }
  throw new Error('A recorded frame is not a valid JPEG');
};

/** Every frame keeps its real length, and ffmpeg then turns them into a steady 30 frames a second. */
export const concatList = (frames: Frame[], endMs: number): string => {
  const lines = frames.map((f, i) => {
    const next = frames[i + 1]?.atMs ?? Math.max(endMs, f.atMs + framesToMs(1));
    return `file '${f.file}'\nduration ${(Math.max(1, next - f.atMs) / 1000).toFixed(6)}`;
  });
  return `ffconcat version 1.0\n${lines.join('\n')}\nfile '${frames.at(-1)!.file}'\n`;
};

export type Recording = { file: string; durationMs: number; frames: number; sizeMb: number; maxGapMs: number };

export const startRecording = async (page: Page, o: { dir: string; width: number; height: number }) => {
  const framesDir = join(o.dir, 'frames');
  rmSync(framesDir, { recursive: true, force: true });
  mkdirSync(framesDir, { recursive: true });

  const frames: Frame[] = [];
  const writes: Promise<void>[] = [];
  let wrongSize: string | undefined;
  await page.screencast.start({
    size: { width: o.width, height: o.height }, quality: JPEG_QUALITY, fps: FPS,
    onFrame: ({ data, timestamp }) => {
      const size = jpegSize(data);
      if (size.width !== o.width || size.height !== o.height) wrongSize ??= `${size.width}x${size.height}`;
      if (timestamp <= (frames.at(-1)?.atMs ?? 0)) return;
      const file = `${String(frames.length).padStart(6, '0')}.jpg`;
      frames.push({ file, atMs: timestamp });
      writes.push(writeFile(join(framesDir, file), data));
    },
  });
  const deadline = Date.now() + FIRST_FRAME_MS;
  while (frames.length === 0) {
    if (Date.now() > deadline) throw new Error('The browser sent no picture after the recording started');
    await page.waitForTimeout(20);
  }
  const startMs = frames[0]!.atMs;

  const discard = async () => {
    await page.screencast.stop().catch(() => undefined);
    await Promise.allSettled(writes);
    rmSync(framesDir, { recursive: true, force: true });
  };

  return {
    /** The page and the frames share one clock, so this is only a subtraction. */
    toVideoMs: (epochMs: number) => Math.max(0, epochMs - startMs),
    discard,
    finish: async (out: string): Promise<Recording> => {
      const endMs = Date.now();
      await page.screencast.stop();
      await Promise.all(writes);
      if (wrongSize) {
        await discard();
        throw new Error(`The browser recorded ${wrongSize} instead of ${o.width}x${o.height}`);
      }
      const list = join(framesDir, 'list.ffconcat');
      writeFileSync(list, concatList(frames, endMs));
      // JPEG uses bt601 and full-range color. Without this conversion the film looks washed out.
      const color = 'scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p';
      await run('ffmpeg', [
        '-v', 'error', '-y', '-f', 'concat', '-i', list, '-vf', `fps=${FPS},${color}`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(RAW_CRF),
        '-threads', '4', '-g', String(FPS), '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', out,
      ]);
      const { stdout } = await run('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=nb_frames', '-of', 'csv=p=0', out]);
      const count = Number.parseInt(stdout, 10);
      if (!(count > 0)) throw new Error('The recording came out empty');
      // The frames are only removed once the video has been opened and counted.
      rmSync(framesDir, { recursive: true, force: true });
      const gaps = frames.slice(1).map((f, i) => f.atMs - frames[i]!.atMs);
      return {
        file: out, durationMs: framesToMs(count), frames: frames.length,
        sizeMb: Math.round((statSync(out).size / 1e6) * 100) / 100, maxGapMs: Math.round(Math.max(0, ...gaps)),
      };
    },
  };
};
export type Recorder = Awaited<ReturnType<typeof startRecording>>;
