import { describe, expect, it } from 'vitest';
import type { Timeline } from '../core/schema';
import { captionChecks, effectChecks, pictureChecks, plannedStillSpans, soundChecks, unexpectedFreezes, videoStreamChecks, type SoundFacts } from '../core/qa/checks';
import { parseBlack, parseFreezes } from '../core/qa/ffmpeg';
import { film } from './fixtures';

const timeline = (patch: Partial<Timeline> = {}): Timeline => ({
  schemaVersion: 1, episodeId: 'x', projectId: 'p', dir: 'ltr', draft: false, inputsHash: 'h', fps: 30, width: 1920, height: 1080,
  durationInFrames: 300, viewport: { width: 1440, height: 810 }, screen: { kind: 'placeholder', id: 'p' },
  scenes: [{ id: 'intro', kind: 'intro', from: 0, duration: 60 }, { id: 'a', kind: 'step', from: 60, duration: 240, index: 1, total: 1 }],
  segments: [{ from: 60, duration: 60, srcMs: 0, rate: 1 }, { from: 120, duration: 180, srcMs: 2000, rate: 0 }],
  captions: [{ sceneId: 'a', from: 60, duration: 240, text: 'A long sentence that is read while the picture waits for you. '.repeat(3), litAt: [] }],
  cursor: [{ from: 70, duration: 20, fromX: 0, fromY: 0, toX: 110, toY: 60 }],
  clicks: [{ sceneId: 'a', frame: 100, x: 110, y: 60, rect: { x: 100, y: 50, w: 40, h: 20 }, ripple: true }],
  chapters: [], typing: [], cues: [], narration: [], camera: [], spotlights: [], selects: [], callouts: [], ...patch,
});
const move = (from: number, duration: number, zoom = 1, cx = 720, cy = 405) => ({ from, duration, trigger: 'action' as const, view: { zoom, cx, cy } });
const failed = (rows: { ok: boolean; name: string }[]) => rows.filter((r) => !r.ok).map((r) => r.name);

describe('movement', () => {
  it('passes a clean film, and the films the studio makes', () => {
    expect(failed(effectChecks(timeline()))).toEqual([]);
    expect(failed(effectChecks(film()))).toEqual([]);
  });
  it.each<[string, Partial<Timeline>, string]>([
    ['a press beside its button', { clicks: [{ ...timeline().clicks[0]!, rect: { x: 300, y: 50, w: 40, h: 20 } }] }, 'The cursor is on the element at every press'],
    ['a press before the cursor arrives', { cursor: [{ ...timeline().cursor[0]!, duration: 60 }] }, 'The cursor is on the element at every press'],
    ['a press outside the picture', { camera: [move(0, 72, 2, 1080, 607)] }, 'Every press is inside the picture'],
    ['words ahead of the hand', { cues: [{ stepId: 'size', from: 90, to: 100, acted: 175 }] }, 'Every move happens with its words'],
    ['a hand ahead of its words', { cues: [{ stepId: 'size', from: 90, to: 150, acted: 84 }] }, 'Every move happens with its words'],
    ['two camera moves without a rest', { camera: [move(110, 21), move(150, 21)] }, 'The camera rests 1.5s between moves'],
    ['a camera move too quick for its size', { camera: [move(110, 18, 1.5, 480, 270)] }, 'The camera is smooth'],
    ['a picture that stops with nothing to read', { captions: [{ ...timeline().captions[0]!, text: 'A' }] }, 'No stop without a reason'],
    ['three effects at once', { camera: [move(100, 21)], callouts: [{ from: 100, duration: 60, rect: { x: 0, y: 0, w: 1, h: 1 }, target: { x: 0, y: 0, w: 1, h: 1 }, text: 'A' }] }, 'Two effects at a time at most'],
  ])('catches %s', (_, patch, name) => expect(failed(effectChecks(timeline(patch)))).toEqual([name]));
});

it('catches captions that overlap or leave too quickly', () => {
  const c = (from: number, duration: number) => ({ from, duration, text: 'Press the new item button at the top' });
  expect(failed(captionChecks([c(60, 120), c(180, 120)]))).toEqual([]);
  expect(failed(captionChecks([c(60, 130), c(180, 120)]))).toEqual(['Captions never overlap']);
  expect(failed(captionChecks([c(60, 20)]))).toEqual(['Enough time to read each caption']);
});

describe('a picture that stands still', () => {
  it('is fine where the timeline planned it, and for a second anywhere', () => {
    const planned = plannedStillSpans(timeline());
    expect(unexpectedFreezes([{ start: 4.2, end: 9.9 }, { start: 2.2, end: 3.1 }], planned)).toEqual([]);
    expect(unexpectedFreezes([{ start: 2.1, end: 3.6 }], planned)).toHaveLength(1);
  });
  it('is read from ffmpeg, with a freeze that lasts to the end and one that is split in two', () => {
    expect(parseFreezes('freeze_start: 1\nfreeze_end: 1.9\nfreeze_start: 1.9\nfreeze_end: 2.8\nfreeze_start: 8', 10)).toEqual([{ start: 1, end: 2.8 }, { start: 8, end: 10 }]);
    const black = parseBlack('[blackdetect @ 0x1] black_start:0 black_end:0.5 black_duration:0.5');
    expect(failed(pictureChecks({ black, freezes: [] }, []))).toEqual(['No black picture']);
  });
});

describe('the file', () => {
  const aac = { codec: 'aac', rate: 48000, channels: 2, seconds: 10 };
  const stream = { codec: 'h264', width: 1920, height: 1080, fps: '30/1', pixFmt: 'yuv420p', colors: ['bt709', 'bt709', 'bt709'], frames: 300, audio: null, fastStart: true };
  it('is accepted with the right settings, with and without sound', () => {
    expect(failed(videoStreamChecks(stream, 300, 'silent'))).toEqual([]);
    expect(failed(videoStreamChecks({ ...stream, audio: aac }, 300, 'voiced'))).toEqual([]);
  });
  it.each([
    [{ height: 720 }, 'Size'], [{ fps: '25/1' }, 'Frame rate'], [{ pixFmt: 'yuvj420p' }, 'Pixel format'], [{ colors: ['bt709', 'unknown'] }, 'Colors'],
    [{ fastStart: false }, 'Starts before it is fully downloaded'], [{ frames: 290 }, 'As long as its timeline'], [{ audio: aac }, 'No sound'], [{ codec: 'hevc' }, 'Video codec'],
  ])('is refused with %o', (patch, name) => expect(failed(videoStreamChecks({ ...stream, ...patch }, 300, 'silent'))).toEqual([name]));
});

describe('the sound', () => {
  const spoken = (durationMs: number) => timeline({ narration: [{ sceneId: 'a', from: 60, startMs: 0, durationMs }] });
  const facts = (patch: Partial<SoundFacts> = {}): SoundFacts => ({ loudness: { lufs: -16.2, truePeak: -1.8 }, shiftMs: 0, seconds: 10.01, spokenScenes: ['a'], ...patch });
  it('passes when it is clean', () => expect(failed(soundChecks(spoken(7000), facts()))).toEqual([]));
  it('may be quiet when nobody speaks, but not silent', () => {
    const effects = (truePeak: number) => failed(soundChecks(timeline({ narration: [] }), facts({ spokenScenes: [], loudness: { lufs: -38, truePeak } })));
    expect([effects(-12), effects(-40), effects(-1)]).toEqual([[], ['Loudness'], ['Loudness']]);
  });
  it.each<[string, number, Partial<SoundFacts>, string]>([
    ['too quiet', 7000, { loudness: { lufs: -19, truePeak: -5 } }, 'Loudness'],
    ['too high a peak', 7000, { loudness: { lufs: -16, truePeak: -1.2 } }, 'Loudness'],
    ['late', 7000, { shiftMs: 21 }, 'Sound is still in place after compression'],
    ['shorter than the picture', 7000, { seconds: 9.5 }, 'Sound is as long as the picture'],
    ['missing a scene', 7000, { spokenScenes: ['a', 'b'] }, 'Every scene is spoken'],
    ['cut close at the end', 7750, {}, '300ms of quiet after each sentence'],
  ])('is caught when it is %s', (_, ms, patch, name) => expect(failed(soundChecks(spoken(ms), facts(patch)))).toEqual([name]));
});
