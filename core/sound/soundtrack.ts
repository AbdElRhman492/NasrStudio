import { execFile } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { ROOT } from '../files';
import type { Timeline } from '../schema';
import type { NarrationRun } from '../voice/narration';
import type { Cue } from './cues';
import { soundBank } from './effects';
import { EFFECTS_GAIN_DB, master, type Loudness } from './loudness';
import { mixTimeline } from './mix';
import { RATE, cut, readPcm } from './pcm';

const run = promisify(execFile);

export type SoundReport = { voice: string | null; mix: string; loudness: Loudness; cues: Cue[] };

/** Speech and effects in one mix, then onto the film without compressing the picture again. */
export const addSound = async (o: { picture: string; timeline: Timeline; voice: NarrationRun; out: string }): Promise<SoundReport> => {
  const { timeline, voice } = o;
  const files = new Map(voice.narration.lines.map((l) => [l.sceneId, join(ROOT, l.file)]));
  const voices = await Promise.all(
    timeline.narration.map(async (n) => {
      const file = files.get(n.sceneId);
      if (!file) throw new Error(`There is no audio for ${n.sceneId}`);
      return { from: n.from, pcm: cut(await readPcm(file), n.startMs, n.durationMs) };
    }),
  );
  const { mix, cues } = mixTimeline(timeline, await soundBank(), voices);
  const wav = join(voice.dir, 'mix.wav');
  mkdirSync(voice.dir, { recursive: true });
  const loudness = await master(mix, wav, voices.length === 0 ? EFFECTS_GAIN_DB : undefined);
  await run('ffmpeg', [
    '-v', 'error', '-y', '-i', o.picture, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
    '-c:a', 'aac', '-b:a', '192k', '-ar', String(RATE), '-ac', '2', '-movflags', '+faststart', o.out,
  ]);
  return { voice: voice.narration.voice, mix: wav.slice(ROOT.length + 1), loudness, cues };
};
