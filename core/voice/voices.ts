import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { readJson, shown, writeJson } from '../files';
import type { Project } from '../project/load';
import { IdSchema } from '../schema';

const base = {
  $schema: z.string().optional(),
  schemaVersion: z.literal(1),
  id: IdSchema,
  /** What the voice is called. For ElevenLabs it is compared with the account before anything is paid for. */
  name: z.string().min(1),
  /** Applied here, after the voice is made, so changing it costs nothing. */
  tempo: z.number().min(0.8).max(1.3).default(1),
};

export const VoiceSchema = z.discriminatedUnion('provider', [
  z.strictObject({
    ...base,
    provider: z.literal('elevenlabs'),
    voiceId: z.string().regex(/^[A-Za-z0-9]{20}$/, 'An ElevenLabs voice id has 20 letters and digits'),
    model: z.string().min(1).default('eleven_v4'),
    /** Two letters, like `en`. */
    language: z.string().regex(/^[a-z]{2,3}$/).default('en'),
    stability: z.number().min(0).max(1).default(0.5),
    similarity: z.number().min(0).max(1).default(0.75),
    seed: z.number().int().min(0).default(1),
  }),
  z.strictObject({
    ...base,
    provider: z.literal('command'),
    /**
     * Any program on this computer that turns text into a sound file, one argument per item and no shell.
     * `{text}` is the sentence, `{textFile}` a file that holds it, and `{out}` where the sound goes.
     * The program also finds the two files in the variables STUDIO_TEXT_FILE and STUDIO_OUT.
     */
    run: z.array(z.string().min(1)).min(2).refine((r) => r.some((a) => /\{out\}|STUDIO_OUT/.test(a)), 'One argument has to contain {out}')
      .refine((r) => r.some((a) => /\{text(File)?\}|STUDIO_TEXT_FILE/.test(a)), 'One argument has to contain {text} or {textFile}'),
    /** What the program writes: `wav`, `aiff`, `mp3`... */
    ext: z.string().regex(/^[a-z0-9]{2,5}$/).default('wav'),
  }),
]);
export type Voice = z.infer<typeof VoiceSchema>;
export type CloudVoice = Extract<Voice, { provider: 'elevenlabs' }>;
export type CommandVoice = Extract<Voice, { provider: 'command' }>;

/** Recordings you made yourself: one file for each scene in `episodes/<id>/audio/import/`. */
export const IMPORT = 'import';

const voicesDir = (p: Pick<Project, 'folder'>) => join(p.folder, 'voice');
const voiceFile = (p: Pick<Project, 'folder'>, id: string) => join(voicesDir(p), `${id}.json`);
export const pronunciationFile = (p: Pick<Project, 'folder'>) => join(voicesDir(p), 'pronunciation.json');

export const listVoices = (p: Pick<Project, 'folder'>): string[] =>
  existsSync(voicesDir(p)) ? readdirSync(voicesDir(p)).filter((f) => f.endsWith('.json') && f !== 'pronunciation.json').map((f) => f.slice(0, -5)).sort() : [];

export const readVoice = (p: Pick<Project, 'folder' | 'id'>, id: string): Voice => {
  if (!existsSync(voiceFile(p, id))) throw new Error(`There is no voice called ${id} in projects/${p.id}/voice. Yours: ${[...listVoices(p), IMPORT].join(', ')}`);
  const voice = readJson(voiceFile(p, id), VoiceSchema);
  if (voice.id !== id) throw new Error(`${shown(voiceFile(p, id))} calls itself ${voice.id}. The file and the id have to match`);
  return voice;
};

export const saveVoice = (p: Pick<Project, 'folder'>, voice: z.input<typeof VoiceSchema>): string => {
  const file = voiceFile(p, voice.id);
  if (existsSync(file)) throw new Error(`${shown(file)} is already there. Choose another name with --as`);
  writeJson(file, VoiceSchema.parse(voice));
  return file;
};
