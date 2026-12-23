import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { shown, writeJson } from '../files';
import type { Project } from '../project/load';
import { readPcm } from '../sound/pcm';
import { hashOf } from './hash';
import { speakWithCommand } from './providers/command';
import { connect, readAccount, type Account, type Connect } from './providers/elevenlabs';
import { speechProblems, trimSpeech } from './speech';
import type { CloudVoice, Voice } from './voices';

export type Line = { id: string; text: string };
export type Take = { raw: string; cached: boolean };
type Home = Pick<Project, 'folder'>;

/** Everything that changes how a sentence sounds. Change one sentence and one sentence is made again. */
const recipe = (voice: Voice): object => {
  if (voice.provider === 'command') return { run: voice.run };
  const { voiceId, model, language, stability, similarity, seed } = voice;
  return { voiceId, model, language, stability, similarity, seed };
};

/** Takes live with the project, and they belong in git: each paid one costs money again if it is lost. */
export const takeFile = (p: Home, voice: Voice, text: string): string =>
  join(p.folder, 'voice/takes', voice.id, `${hashOf({ ...recipe(voice), text })}.${voice.provider === 'command' ? voice.ext : 'mp3'}`);

/** Written before a request and removed after the answer. If it is still there, the request went out and nobody knows if it was paid for. */
const askedFile = (raw: string): string => raw.replace(/\.mp3$/, '.asked');
/** A 4xx answer means the request was refused and nothing was charged. Anything else (a timeout, a lost connection, a 5xx) is not certain. */
const refused = (err: unknown): boolean => {
  const status = (err as { statusCode?: unknown } | null)?.statusCode;
  return typeof status === 'number' && status >= 400 && status < 500 && status !== 408;
};

type Planned = Line & { raw: string };
const plan = (p: Home, voice: Voice, lines: Line[]): { all: Planned[]; missing: Planned[] } => {
  const all = lines.map((l) => ({ ...l, raw: takeFile(p, voice, l.text) }));
  return { all, missing: [...new Map(all.filter((l) => !existsSync(l.raw)).map((l) => [l.raw, l])).values()] };
};

/** The most it can cost, not what it will. Some models charge less than the API says, so the limit you set is never passed. */
const creditsFor = (characters: number, account: Account): number => Math.ceil(characters * account.creditsPerChar);
const total = (lines: Line[], account: Account): number => lines.reduce((sum, l) => sum + creditsFor(l.text.length, account), 0);

export type Quote = { account: Account; ready: number; missing: { id: string; credits: number }[]; credits: number };

/** What it would cost, before anything is paid. Read only. */
export const quote = async (p: Home, voice: CloudVoice, lines: Line[], open: Connect = connect): Promise<Quote> => {
  const account = await readAccount(await open(), voice);
  const { missing } = plan(p, voice, lines);
  return { account, ready: lines.length - missing.length, missing: missing.map((l) => ({ id: l.id, credits: creditsFor(l.text.length, account) })), credits: total(missing, account) };
};

const listen = async (line: Planned): Promise<string> => {
  const problems = speechProblems(trimSpeech(await readPcm(line.raw)), line.text);
  return problems.length > 0 ? ` Listen to this one: ${problems.join(', ')}` : '';
};

/**
 * Sentences that were made before come back as they are, without a network. A paid voice makes nothing new without a written limit.
 * Each sentence is asked for once. There is no automatic retry, because a retry is charged again.
 */
export const speak = async (o: { project: Home; voice: Voice; lines: Line[]; maxCredits?: number; open?: Connect }): Promise<Record<string, Take>> => {
  const { project, voice, lines, maxCredits, open = connect } = o;
  const { all, missing } = plan(project, voice, lines);
  if (missing.length > 0 && voice.provider === 'elevenlabs') await buy(voice, missing, maxCredits, open);
  if (voice.provider === 'command') {
    for (const [i, line] of missing.entries()) {
      await speakWithCommand(voice, line.text, line.raw);
      console.log(`voice ${i + 1}/${missing.length} ${line.id}.${await listen(line)}`);
    }
  }
  return Object.fromEntries(all.map((l) => [l.id, { raw: l.raw, cached: !missing.some((m) => m.raw === l.raw) }]));
};

const buy = async (voice: CloudVoice, missing: Planned[], maxCredits: number | undefined, open: Connect): Promise<void> => {
  const unsure = missing.filter((l) => existsSync(askedFile(l.raw)));
  if (unsure.length > 0) {
    throw new Error(`These sentences were asked for before and the answer never arrived, so they may already be paid for: ${unsure.map((l) => l.id).join(', ')}.\nLook in your ElevenLabs history. If a sentence is there, download it and save it as the missing .mp3. If it is not, delete its .asked file:\n${unsure.map((l) => shown(askedFile(l.raw))).join('\n')}`);
  }
  const client = await open();
  const account = await readAccount(client, voice);
  const credits = total(missing, account);
  const need = `${missing.length} sentences are not made yet with ${voice.name}. They cost ${credits} credits at most, and the account has ${account.left}`;
  if (maxCredits === undefined) throw new Error(`${need}.\nTo go ahead, add: --spend ${credits}\nFor a film without speech: --silent or --effects`);
  if (credits > maxCredits) throw new Error(`${need}. The limit you gave is ${maxCredits}`);
  if (credits > account.left) throw new Error(`${need}. That is not enough`);

  let spent = 0;
  for (const line of missing) {
    if (spent + creditsFor(line.text.length, account) > maxCredits) throw new Error(`Stopped before ${line.id}: ${spent} credits counted so far, more than expected. What is done is saved`);
    mkdirSync(dirname(line.raw), { recursive: true });
    writeFileSync(askedFile(line.raw), line.text);
    const { data, rawResponse } = await client.textToSpeech
      .convert(
        voice.voiceId,
        {
          text: line.text, modelId: voice.model, languageCode: voice.language, seed: voice.seed, outputFormat: 'mp3_44100_128',
          voiceSettings: { stability: voice.stability, similarityBoost: voice.similarity },
        },
        { maxRetries: 0 },
      )
      .withRawResponse()
      .catch((err: unknown) => {
        if (refused(err)) rmSync(askedFile(line.raw), { force: true });
        throw err;
      });
    const sound = Buffer.from(await new Response(data).arrayBuffer());
    if (sound.length === 0) throw new Error(`${line.id}: ElevenLabs sent back an empty file`);
    const characters = Number(rawResponse.headers.get('x-character-count')) || line.text.length;
    spent += creditsFor(characters, account);
    writeFileSync(`${line.raw}.part`, sound);
    renameSync(`${line.raw}.part`, line.raw);
    rmSync(askedFile(line.raw), { force: true });
    writeJson(line.raw.replace(/\.mp3$/, '.json'), { text: line.text, characters });
    // It is paid for, so it is kept even when the measurement has doubts, and a person is asked to listen.
    console.log(`${line.id}: ${characters} characters.${await listen(line)}`);
  }
  console.log(`${spent} credits at most. The real balance updates after a minute: pnpm studio voice:cost <episode>`);
};
