import { execFile } from 'node:child_process';
import { closeSync, openSync, readSync, statSync } from 'node:fs';
import { promisify } from 'node:util';

const run = promisify(execFile);
const MAX_LOG = 64 * 1024 * 1024;

export type Span = { start: number; end: number };
export type VideoInfo = {
  codec: string; width: number; height: number; fps: string; pixFmt: string; colors: string[]; frames: number; audio: AudioInfo | null; fastStart: boolean;
};
export type AudioInfo = { codec: string; rate: number; channels: number; seconds: number };

/** `moov` before `mdat` means the film starts playing before all of it has been downloaded. */
export const isFastStart = (file: string): boolean => {
  const fd = openSync(file, 'r');
  try {
    const head = Buffer.alloc(16);
    for (let pos = 0; pos < statSync(file).size; ) {
      readSync(fd, head, 0, 16, pos);
      const type = head.toString('latin1', 4, 8);
      if (type === 'moov') return true;
      if (type === 'mdat') return false;
      const size = head.readUInt32BE(0);
      pos += size === 1 ? Number(head.readBigUInt64BE(8)) : size;
      if (size === 0) return false;
    }
    return false;
  } finally {
    closeSync(fd);
  }
};

type ProbeStream = Record<string, string | number | undefined>;

export const probe = async (file: string): Promise<VideoInfo> => {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file]);
  const { streams } = JSON.parse(stdout) as { streams: ProbeStream[] };
  const v = streams.find((s) => s.codec_type === 'video');
  if (!v) throw new Error(`There is no picture in ${file}`);
  const a = streams.find((s) => s.codec_type === 'audio');
  return {
    codec: String(v.codec_name), width: Number(v.width), height: Number(v.height), fps: String(v.avg_frame_rate), pixFmt: String(v.pix_fmt),
    colors: [v.color_primaries, v.color_transfer, v.color_space].map((c) => String(c ?? 'unknown')),
    frames: Number(v.nb_frames), audio: a ? { codec: String(a.codec_name), rate: Number(a.sample_rate), channels: Number(a.channels), seconds: Number(a.duration) } : null, fastStart: isFastStart(file),
  };
};

export const parseBlack = (log: string): Span[] =>
  [...log.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => ({ start: Number(m[1]), end: Number(m[2]) }));

const TOUCHING_S = 0.05;
/** One letter typed on a wide screen changes 0.0001 of the picture. Any higher and typing would look like a freeze. */
const STILL_NOISE = 0.00005;

export const parseFreezes = (log: string, duration: number): Span[] => {
  const ends = [...log.matchAll(/freeze_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const spans = [...log.matchAll(/freeze_start: ([\d.]+)/g)].map((m, i) => ({ start: Number(m[1]), end: ends[i] ?? duration }));
  // Every full frame in the compression cuts one freeze in two, so freezes that touch count as one.
  return spans.reduce<Span[]>((all, s) => {
    const last = all.at(-1);
    if (last && s.start - last.end < TOUCHING_S) last.end = s.end;
    else all.push(s);
    return all;
  }, []);
};

/** One reading of the film finds both black and frozen pictures. */
export const detect = async (file: string, duration: number): Promise<{ black: Span[]; freezes: Span[] }> => {
  const filters = `blackdetect=d=0.1:pix_th=0.10,freezedetect=n=${STILL_NOISE}:d=0.5`;
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', '-threads', '2', '-i', file, '-vf', filters, '-an', '-f', 'null', '-'], { maxBuffer: MAX_LOG });
  return { black: parseBlack(stderr), freezes: parseFreezes(stderr, duration) };
};

/** How much two films of the same length look alike. 1 is the same picture. */
export const likeness = async (a: string, b: string): Promise<number> => {
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', a, '-i', b, '-lavfi', '[0:v][1:v]ssim', '-f', 'null', '-'], { maxBuffer: MAX_LOG });
  const all = /SSIM .*All:([\d.]+)/.exec(stderr)?.[1];
  if (!all) throw new Error(`These two films cannot be compared: ${a} and ${b}`);
  return Number(all);
};

export const extractFrame = (file: string, frame: number, fps: number, out: string, width: number) =>
  run('ffmpeg', ['-v', 'error', '-y', '-ss', String((frame + 0.25) / fps), '-i', file, '-frames:v', '1', '-vf', `scale=${width}:-2`, out]);
