import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const root = await vi.hoisted(async () => (await import('./workspace')).workspace('voice'));
const { put, remove } = await import('./workspace');
const { rawEvents, rawScenario } = await import('./fixtures');
const { RATE, samples, writeWav } = await import('../core/sound/pcm');
const { episodeLines, narrate, pronounce } = await import('../core/voice/narration');
const { phraseStarts } = await import('../core/voice/phrases');
const { longestPauseMs, speechProblems, trimSpeech } = await import('../core/voice/speech');
const { quote, speak, takeFile } = await import('../core/voice/takes');
const { IMPORT, VoiceSchema } = await import('../core/voice/voices');
const { ScenarioSchema } = await import('../core/schema');
type Project = import('../core/project/load').Project;
type CloudVoice = import('../core/voice/voices').CloudVoice;
type CommandVoice = import('../core/voice/voices').CommandVoice;

const folder = join(root, 'projects/p');
const project = { id: 'p', folder, look: { strings: { done: 'Done.' } } } as unknown as Project;
const cloud = VoiceSchema.parse({ schemaVersion: 1, id: 'anna', name: 'Anna', provider: 'elevenlabs', voiceId: 'abcdefghij0123456789' }) as CloudVoice;
const lines = [{ id: 'one', text: 'Press save now' }, { id: 'two', text: 'Choose the type' }];
const both = lines[0]!.text.length + lines[1]!.text.length;

/** Positive numbers are speech and negative ones are quiet, in milliseconds. */
const speech = (...parts: number[]) => {
  const pcm = new Float32Array(samples(parts.reduce((sum, p) => sum + Math.abs(p), 0)));
  let at = 0;
  for (const p of parts) {
    const n = samples(Math.abs(p));
    if (p > 0) for (let i = 0; i < n; i += 1) pcm[at + i] = 0.4 * Math.sin((2 * Math.PI * 180 * i) / RATE);
    at += n;
  }
  return pcm;
};

beforeEach(() => { remove(join(root, 'projects')); remove(join(root, 'episodes')); vi.spyOn(console, 'log').mockImplementation(() => undefined); });
afterAll(() => remove(root));

describe('a sentence', () => {
  it('is split where the speaker comes back after a comma', () => {
    const starts = phraseStarts(speech(800, -320, 2500, -300, 1500), 'Write the color, and the size as it is on the box, and how many came.')!;
    [0, 1120, 3920].forEach((ms, i) => expect(Math.abs(starts[i]! - ms)).toBeLessThanOrEqual(60));
    expect(phraseStarts(speech(3000), 'Write the color, and the size.')).toBeNull();
  });
  it('is trimmed to the speech itself', () => expect(trimSpeech(speech(-700, 2000, -900)).length / RATE).toBeCloseTo(2.13, 1));
  it('is doubted when it is cut short or stops half way', () => {
    expect(speechProblems(speech(2000), 'Press the save button now')).toEqual([]);
    expect(speechProblems(speech(300), 'Press the save button now').join()).toMatch(/cut short/);
    expect(longestPauseMs(speech(500, -1500, 500))).toBeGreaterThan(1400);
  });
  it('is spelled the way it should be said, one whole word at a time', () =>
    expect(pronounce('Open SKU list, not SKUs. Go to SQL.', { SKU: 'skew', 'SKU list': 'skew list', SQL: 'sequel' })).toBe('Open skew list, not SKUs. Go to sequel.'));
});

describe('ElevenLabs', () => {
  const mp3 = execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=200:duration=1', '-f', 'mp3', '-']);
  const SUBSCRIPTION = {
    tier: 'starter', status: 'active', max_credit_limit_extension: 0, can_extend_character_limit: false, allowed_to_extend_character_limit: false,
    voice_slots_used: 1, professional_voice_slots_used: 0, professional_voice_slots_used_in_workspace: 0, voice_limit: 10, voice_add_edit_counter: 0,
    professional_voice_limit: 0, can_extend_voice_limit: false, can_use_instant_voice_cloning: true, can_use_professional_voice_cloning: false,
    current_overage: { amount: '0', currency: 'usd' }, open_invoices: [], has_open_invoices: false,
  };
  /** The real library, with its requests answered here. Nothing reaches the internet. */
  const account = (o: { left?: number; name?: string; answer?: (nth: number) => Response } = {}) => {
    const bought: Record<string, unknown>[] = [];
    const json = (value: unknown) => new Response(JSON.stringify(value), { status: 200, headers: { 'content-type': 'application/json' } });
    const fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes('/v1/user/subscription')) return json({ ...SUBSCRIPTION, character_count: 1000, character_limit: 1000 + (o.left ?? 5000) });
      if (url.includes('/v1/models')) return json([{ model_id: 'eleven_v4', can_do_text_to_speech: true, languages: [{ language_id: 'en', name: 'English' }], model_rates: { character_cost_multiplier: 1 } }]);
      if (url.includes('/v1/voices/')) return json({ voice_id: cloud.voiceId, name: o.name ?? cloud.name });
      if (!url.includes('/v1/text-to-speech/')) throw new Error(`Not expected: ${url}`);
      bought.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return o.answer?.(bought.length) ?? new Response(mp3, { status: 200, headers: { 'content-type': 'audio/mpeg' } });
    };
    return { bought, open: async () => new ElevenLabsClient({ apiKey: 'test', fetch }) };
  };

  it('tells the price without buying anything', async () => {
    const { open, bought } = account();
    expect(await quote(project, cloud, lines, open)).toMatchObject({ credits: both, ready: 0, account: { left: 5000, limit: 6000 } });
    expect(bought).toEqual([]);
  });

  it.each<[string, Parameters<typeof account>[0], number | undefined, RegExp]>([
    ['no limit was written', {}, undefined, new RegExp(`--spend ${both}`)],
    ['the limit is too low', {}, both - 1, /The limit you gave/],
    ['the balance is too low', { left: both - 1 }, 999, /not enough/],
    ['the voice is not the agreed one', { name: 'Someone else' }, 999, /Someone else/],
  ])('buys nothing when %s', async (_, o, maxCredits, message) => {
    const { open, bought } = account(o);
    await expect(speak({ project, voice: cloud, lines, maxCredits, open })).rejects.toThrow(message);
    expect(bought).toEqual([]);
  });

  it('never pays twice for a sentence, and pays only for the one that changed', async () => {
    const { open, bought } = account();
    await speak({ project, voice: cloud, lines, maxCredits: 100, open });
    const again = await speak({ project, voice: { ...cloud, tempo: 1.1 }, lines, open: () => Promise.reject(new Error('offline')) });
    expect(again.one).toEqual({ raw: takeFile(project, cloud, lines[0]!.text), cached: true });
    await speak({ project, voice: cloud, lines: [lines[0]!, { id: 'two', text: 'Choose the color' }], maxCredits: 100, open });
    expect(bought.map((b) => b.text)).toEqual([lines[0]!.text, lines[1]!.text, 'Choose the color']);
    expect(bought[0]).toMatchObject({ model_id: 'eleven_v4', language_code: 'en', seed: 1 });
  });

  it('never repeats a paid request by itself, and asks you to look when no answer came', async () => {
    const lost = account({ answer: (nth) => { if (nth === 1) return new Response(mp3, { status: 200 }); throw new Error('offline'); } });
    await expect(speak({ project, voice: cloud, lines, maxCredits: 100, open: lost.open })).rejects.toThrow();
    expect(lost.bought).toHaveLength(2);
    expect(existsSync(takeFile(project, cloud, lines[0]!.text))).toBe(true);
    const later = account();
    await expect(speak({ project, voice: cloud, lines, maxCredits: 100, open: later.open })).rejects.toThrow(/may already be paid for: two/);
    expect(later.bought).toEqual([]);
  });

  it('asks again after a request that was refused, because it cost nothing', async () => {
    await expect(speak({ project, voice: cloud, lines, maxCredits: 100, open: account({ answer: () => new Response('{}', { status: 422 }) }).open })).rejects.toThrow();
    const { open, bought } = account();
    await speak({ project, voice: cloud, lines, maxCredits: 100, open });
    expect(bought).toHaveLength(2);
  });

  it('stops before the limit when a sentence costs more than expected', async () => {
    const { open, bought } = account({ answer: () => new Response(mp3, { status: 200, headers: { 'x-character-count': '90' } }) });
    await expect(speak({ project, voice: cloud, lines, maxCredits: 95, open })).rejects.toThrow(/Stopped before two/);
    expect(bought).toHaveLength(1);
  });
});

describe('a voice on this computer', () => {
  const local = (script: string) => VoiceSchema.parse({ schemaVersion: 1, id: 'local', name: 'Local', provider: 'command', run: ['node', '-e', script, '{textFile}', '{out}'] }) as CommandVoice;
  it('gets the words in a file, and is run once for each sentence', async () => {
    const copy = local('const fs=require("fs");fs.copyFileSync(process.argv[1],process.argv[2]);fs.appendFileSync(process.argv[2],"!")');
    const text = 'Press "save"; $(echo no) `now`';
    const raw = takeFile(project, copy, text);
    // The copied text is not a sound, so listening to it fails. By then the file is already in its place.
    await expect(speak({ project, voice: copy, lines: [{ id: 'one', text }] })).rejects.toThrow();
    expect(readFileSync(raw, 'utf8')).toBe(`${text}!`);
    expect((await speak({ project, voice: copy, lines: [{ id: 'one', text }] })).one!.cached).toBe(true);
  });
  it('says so when the program is missing or writes nothing', async () => {
    const absent = VoiceSchema.parse({ ...local('0'), run: ['no-such-voice', '{text}', '{out}'] });
    await expect(speak({ project, voice: absent, lines })).rejects.toThrow(/no-such-voice, and it is not installed/);
    await expect(speak({ project, voice: local('0'), lines })).rejects.toThrow(/without writing any sound/);
  });
});

describe('your own recordings', () => {
  const episode = join(root, 'episodes/sample');
  const record = () => {
    put(join(episode, 'scenario.json'), rawScenario());
    put(join(episode, 'events.json'), rawEvents());
    put(join(episode, 'audio/import/.keep'), '');
    for (const { id } of episodeLines(project, ScenarioSchema.parse(rawScenario()), rawEvents().labels)) writeWav(join(episode, `audio/import/${id}.wav`), speech(-300, 2000, -300));
  };
  const run = () => narrate({ id: 'sample', project, voiceId: IMPORT });

  it('become the narration, one file for each scene', async () => {
    record();
    const { narration } = await run();
    expect(narration.lines.map((l) => l.sceneId)).toEqual(['question', 'open', 'name', 'type', 'save', 'proof', 'outro']);
    expect(narration.lines.find((l) => l.sceneId === 'open')!.text).toBe('Press New item');
    narration.lines.forEach((l) => expect(Math.abs(l.durationMs - 2130)).toBeLessThan(40));
  }, 30_000);
  it('are named when one is missing', async () => {
    record();
    remove(join(episode, 'audio/import/type.wav'));
    await expect(run()).rejects.toThrow(/type\.wav/);
  });
});
