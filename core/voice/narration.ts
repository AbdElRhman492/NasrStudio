import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { ROOT, episodeDir, readEvents, readJson, readScenario, writeJson } from '../files';
import type { Project } from '../project/load';
import { IdSchema, plainText, resolveText, sceneGroups, type Dictionary, type Scenario } from '../schema';
import { levelTo } from '../sound/loudness';
import { VOICE_LUFS } from '../sound/mix';
import { readPcm, toMs, writeWav } from '../sound/pcm';
import { phrasesOf } from '../video/lib/words';
import { phraseStarts } from './phrases';
import type { Connect } from './providers/elevenlabs';
import { trimSpeech } from './speech';
import { speak, type Line } from './takes';
import { IMPORT, pronunciationFile, readVoice } from './voices';

const NarrationSchema = z.strictObject({
  schemaVersion: z.literal(1),
  /** `null` means effects only. */
  voice: z.string().min(1).nullable(),
  lines: z.array(z.strictObject({ sceneId: IdSchema, text: z.string(), file: z.string().min(1), durationMs: z.number().positive(), phrasesMs: z.array(z.number().min(0)) })),
});
export type Narration = z.infer<typeof NarrationSchema>;
export type NarrationRun = { narration: Narration; dir: string; made: number; reused: number };

const audioDir = (id: string) => join(episodeDir(id), 'audio');
export const noSpeech = (id: string): NarrationRun => ({ narration: { schemaVersion: 1, voice: null, lines: [] }, dir: audioDir(id), made: 0, reused: 0 });

/** What is said in each scene. The button names are still marked, so the words on screen can light up with them. */
export const writtenLines = (s: Scenario, doneText: string): { sceneId: string; written: string }[] => [
  { sceneId: 'question', written: [s.title, s.result].filter(Boolean).join(' ') },
  ...sceneGroups(s).map(({ head }) => ({ sceneId: head.id, written: head.narration ?? head.caption })),
  { sceneId: 'proof', written: s.proof.caption ?? doneText },
  ...(s.summary ? [{ sceneId: 'outro', written: s.summary }] : []),
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** One pass, longest first, so the spelling of one word never ends up inside another. */
export const pronounce = (text: string, table: Record<string, string>): string => {
  const words = Object.keys(table).sort((a, b) => b.length - a.length).map(escape);
  if (words.length === 0) return text;
  return text.replace(new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${words.join('|')})(?![\\p{L}\\p{M}\\p{N}])`, 'gu'), (w) => table[w]!);
};

/** The sentences exactly as they go to the voice. */
export const episodeLines = (p: Project, scenario: Scenario, labels: Dictionary): Line[] => {
  const table = existsSync(pronunciationFile(p)) ? readJson(pronunciationFile(p), z.record(z.string().min(1), z.string().min(1))) : {};
  return writtenLines(scenario, p.look.strings.done).map((l) => ({ id: l.sceneId, text: pronounce(plainText(resolveText(l.written, labels)), table).replace(/\s+/g, ' ').trim() }));
};

const SOUND = /\.(wav|m4a|mp3|aac|flac|aiff?|ogg)$/i;
const importDir = (id: string) => join(audioDir(id), IMPORT);

export const importedFiles = (id: string, sceneIds: string[]): Record<string, string> => {
  const dir = importDir(id);
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => SOUND.test(f)) : [];
  const found = Object.fromEntries(files.map((f) => [f.replace(SOUND, ''), join(dir, f)]));
  const missing = sceneIds.filter((w) => !found[w]);
  if (missing.length > 0) throw new Error(`Recordings missing in episodes/${id}/audio/import: ${missing.join(', ')}. Name each file after its scene, like ${missing[0]}.wav`);
  return Object.fromEntries(sceneIds.map((w) => [w, found[w]!]));
};

/** `phrases.json` beside your recordings: where each part of a sentence starts, in ms. For a fast speaker whose pauses are too short to find. */
const importedPhrases = (id: string): Record<string, number[]> => {
  const file = join(importDir(id), 'phrases.json');
  return existsSync(file) ? readJson(file, z.record(IdSchema, z.array(z.number().min(0)))) : {};
};

/** Wrong numbers here cut a word in half, so the work stops instead. */
const checkedPhrases = (sceneId: string, text: string, durationMs: number, starts: number[]): number[] => {
  const wanted = phrasesOf(text).length;
  const inOrder = starts[0] === 0 && starts.every((ms, i) => i === 0 || ms > starts[i - 1]!) && starts.at(-1)! < durationMs;
  if (starts.length !== wanted || !inOrder) throw new Error(`phrases.json: ${sceneId} needs ${wanted} starts in order, from 0 and within ${Math.round(durationMs)}ms. It has ${starts.join(', ') || 'none'}`);
  return starts;
};

/**
 * A light clean-up, like a recording studio does: remove the rumble under the voice, soften sharp S sounds, bring loud and quiet a little
 * closer so words are not lost on a phone speaker, and add a touch of clarity. Nothing here changes the pronunciation.
 */
const VOICE_CHAIN = [
  'highpass=f=75',
  'acompressor=threshold=-22dB:ratio=1.5:attack=15:release=200:knee=6',
  'equalizer=f=250:t=q:w=1:g=-1.2',
  'equalizer=f=2900:t=q:w=1.3:g=1',
  'equalizer=f=7000:t=q:w=0.9:g=-3',
];

/** One sentence ready for the film: no extra silence, and as loud as the others. */
const finishLine = async (raw: string, out: string, tempo: number): Promise<number> => {
  const pcm = await levelTo(trimSpeech(await readPcm(raw, [...(tempo === 1 ? [] : [`atempo=${tempo}`]), ...VOICE_CHAIN])), VOICE_LUFS, `${out}.level.wav`);
  writeWav(out, pcm);
  return toMs(pcm.length);
};

/** Speech for a recorded episode. Needs the recording, because that is where the button names come from. */
export const narrate = async (o: { id: string; project: Project; voiceId: string; maxCredits?: number; open?: Connect }): Promise<NarrationRun> => {
  const { id, project, voiceId } = o;
  const lines = episodeLines(project, readScenario(id), readEvents(id).labels);
  let raw: Record<string, { raw: string; cached: boolean }>;
  let tempo = 1;
  let measured: Record<string, number[]> = {};
  if (voiceId === IMPORT) {
    measured = importedPhrases(id);
    raw = Object.fromEntries(Object.entries(importedFiles(id, lines.map((l) => l.id))).map(([k, file]) => [k, { raw: file, cached: false }]));
  } else {
    const voice = readVoice(project, voiceId);
    tempo = voice.tempo;
    raw = await speak({ project, voice, lines, maxCredits: o.maxCredits, open: o.open });
  }

  const dir = audioDir(id);
  const done: Narration['lines'] = [];
  for (const { id: sceneId, text } of lines) {
    const file = join(dir, `${sceneId}.wav`);
    const durationMs = await finishLine(raw[sceneId]!.raw, file, tempo);
    // Empty when the pauses are not clear. The film then keeps the sentence in one piece and says so.
    const given = measured[sceneId];
    const phrasesMs = given ? checkedPhrases(sceneId, text, durationMs, given) : phraseStarts(await readPcm(file), text) ?? [];
    done.push({ sceneId, text, file: file.slice(ROOT.length + 1), durationMs, phrasesMs });
  }
  const narration = NarrationSchema.parse({ schemaVersion: 1, voice: voiceId, lines: done });
  writeJson(join(dir, 'narration.json'), narration);
  const reused = Object.values(raw).filter((r) => r.cached).length;
  return { narration, dir, made: lines.length - reused, reused };
};
