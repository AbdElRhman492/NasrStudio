import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Timeline } from '../core/schema';
import { makeBed } from '../core/sound/bed';
import { soundCues } from '../core/sound/cues';
import { soundBank, type SoundBank } from '../core/sound/effects';
import { EFFECTS_GAIN_DB, MAX_TRUE_PEAK, TARGET_LUFS, levelTo, master, parseLoudness } from '../core/sound/loudness';
import { VOICE_LUFS, mixTimeline } from '../core/sound/mix';
import { RATE, SAMPLES_PER_FRAME, cut, gainToDb, peakOf, readPcm, samples, type Pcm, type Stereo } from '../core/sound/pcm';
import { shiftMs } from '../core/sound/shift';
import { film } from './fixtures';

const dir = mkdtempSync(join(tmpdir(), 'studio-sound-'));
let bank: SoundBank;
beforeAll(async () => { bank = await soundBank(); });
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const base = film();
const quiet = (patch: Partial<Timeline> = {}): Timeline => ({ ...base, clicks: [], typing: [], spotlights: [], callouts: [], camera: [], scenes: [], chapters: [], ...patch });
const clickAt = (frame: number, x = 1): Timeline['clicks'][number] => ({ sceneId: 'save', frame, x, y: 1, rect: { x: 0, y: 0, w: 2, h: 2 }, ripple: true });
const silence = () => new Float32Array(base.durationInFrames * SAMPLES_PER_FRAME);
const mixOf = (t: Timeline, voices: Parameters<typeof mixTimeline>[2] = []): Stereo => mixTimeline(t, bank, voices, { left: silence(), right: silence() }).mix;
const loudest = ({ left, right }: Stereo) => Math.max(peakOf(left), peakOf(right));
const firstSound = (pcm: Pcm) => pcm.findIndex((v) => Math.abs(v) > 1e-5);
/** Beats like syllables, with peaks far above their average. */
const fakeSpeech = (ms: number): Pcm =>
  Float32Array.from({ length: samples(ms) }, (_, i) => Math.sin((2 * Math.PI * 180 * i) / RATE) * Math.max(0, Math.sin((2 * Math.PI * 4 * i) / RATE)) ** 6 * 0.5);

describe('the effects', () => {
  it('start at once, end in silence, and are the same every time', async () => {
    for (const [kind, variants] of Object.entries(bank)) for (const { left, right } of variants) for (const pcm of [left, right]) {
      expect(firstSound(pcm), kind).toBeLessThan(samples(5));
      expect(Math.abs(pcm.at(-1)!), kind).toBeLessThan(0.001);
    }
    expect(await soundBank()).toEqual(bank);
  });
  it('sit on the frame of what they belong to', () => {
    const frames = (kind: string) => soundCues(base).filter((c) => c.kind === kind).map((c) => c.frame);
    expect(frames('click')).toEqual(base.clicks.map((c) => c.frame).sort((a, b) => a - b));
    expect(frames('highlight')).toHaveLength(base.spotlights.length + base.callouts.length);
    expect([frames('success').length, frames('focus').length]).toEqual([1, 1]);
  });
  it('land on the first sample of the frame, on the side of the screen where they happen', () => {
    const at = firstSound(mixOf(quiet({ clicks: [clickAt(100)] })).left) - 100 * SAMPLES_PER_FRAME;
    expect(at).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThan(samples(1));
    const balance = (x: number) => { const s = mixOf(quiet({ clicks: [clickAt(100, x)] })); return gainToDb(peakOf(s.right)) - gainToDb(peakOf(s.left)); };
    expect(balance(0)).toBeLessThan(-3);
    expect(balance(base.viewport.width)).toBeGreaterThan(3);
  });
  it('step back while someone is speaking, and always stay under the voice', async () => {
    const clicks = quiet({ clicks: [clickAt(100)] });
    const [alone, under] = [mixOf(clicks), mixOf(clicks, [{ from: 90, pcm: new Float32Array(samples(1000)) }])];
    expect(gainToDb(loudest(under)) - gainToDb(loudest(alone))).toBeCloseTo(-5, 3);
    const voice = await levelTo(fakeSpeech(3000), VOICE_LUFS, join(dir, 'v.wav'));
    expect(gainToDb(loudest(alone))).toBeLessThan(gainToDb(peakOf(voice)) - 6);
  });
});

it('keeps the background more than 20dB under the voice, and starts and ends it in silence', () => {
  const { left } = makeBed(base);
  expect(10 * Math.log10(left.reduce((sum, v) => sum + v * v, 0) / left.length)).toBeLessThan(VOICE_LUFS - 20);
  expect(Math.max(Math.abs(left[0]!), Math.abs(left.at(-1)!))).toBeLessThan(1e-5);
});

it('cuts a sentence into pieces that lose nothing, with soft edges', () => {
  const tone = new Float32Array(samples(1000)).fill(0.5);
  const pieces = [cut(tone, 0, 400), cut(tone, 400, 600)];
  expect(pieces[0]!.length + pieces[1]!.length).toBe(tone.length);
  for (const p of pieces) expect([p[0], p[samples(100)], p.at(-1)]).toEqual([0, 0.5, 0]);
});

describe('the final level', () => {
  it('is read from the summary of ffmpeg, not from its running numbers', () =>
    expect(parseLoudness('I: -9.0 LUFS\nSummary:\n  Integrated loudness:\n    I:         -16.1 LUFS\n  True peak:\n    Peak:       -1.7 dBFS')).toEqual({ lufs: -16.1, truePeak: -1.7 }));
  it('is right even for peaky speech, and nothing moves on the way', async () => {
    const speech = await levelTo(fakeSpeech(6000), -30, join(dir, 'v.wav'));
    const now = await master(speech, join(dir, 'master.wav'));
    expect(Math.abs(now.lufs - TARGET_LUFS)).toBeLessThanOrEqual(0.5);
    expect(now.truePeak).toBeLessThanOrEqual(MAX_TRUE_PEAK);
    expect(Math.abs((await readPcm(join(dir, 'master.wav'))).length - speech.length)).toBeLessThanOrEqual(samples(1));
  });
  it('leaves a film without speech quiet, so the room under the clicks is not raised to a roar', async () => {
    await master(mixTimeline(base, bank, []).mix, join(dir, 'effects.wav'), EFFECTS_GAIN_DB);
    const pcm = await readPcm(join(dir, 'effects.wav'));
    const windows = Array.from({ length: Math.floor(pcm.length / 4800) }, (_, i) => pcm.subarray(i * 4800, (i + 1) * 4800));
    const levels = windows.map((w) => 10 * Math.log10(w.reduce((sum, v) => sum + v * v, 0) / w.length + 1e-12)).sort((a, b) => a - b);
    expect(levels[Math.floor(levels.length / 4)]!).toBeLessThan(-40);
    expect(gainToDb(peakOf(pcm))).toBeGreaterThan(-20);
  });
  it('is measured for delay too', () => {
    const { left: click } = mixOf(quiet({ clicks: [clickAt(60), clickAt(95)] }));
    const late = new Float32Array(click.length);
    late.set(click.subarray(0, click.length - 480), 480);
    expect([shiftMs(click, click), Math.round(shiftMs(click, late))]).toEqual([0, 10]);
  });
});
