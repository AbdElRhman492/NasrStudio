import type { Cut } from '../files';
import type { Timeline } from '../schema';
import { MAX_TRUE_PEAK, TARGET_LUFS, type Loudness } from '../sound/loudness';
import { HEIGHT, STAGE, WIDTH } from '../video/layout';
import { cursorAt, viewAt } from '../video/lib/camera';
import { attentionEffects } from '../video/lib/effects';
import { contains, containsPoint, viewRect } from '../video/lib/geometry';
import { idleSpans } from '../video/lib/stillness';
import { AUDIO_TAIL_MS, CAMERA_REST_MS, framesToMs, msToFrames, readingMs } from '../video/lib/timing';
import type { Span, VideoInfo } from './ffmpeg';

export type Check = { name: string; ok: boolean; detail: string };

const check = (name: string, problems: string[], good: string): Check => ({ name, ok: problems.length === 0, detail: problems.length === 0 ? good : problems.join(', ') });
const expectValue = (name: string, actual: unknown, wanted: unknown): Check =>
  check(name, actual === wanted ? [] : [`${String(actual)} instead of ${String(wanted)}`], String(actual));

export const videoStreamChecks = (v: VideoInfo, frames: number, cut: Cut): Check[] => [
  expectValue('Size', `${v.width}x${v.height}`, `${WIDTH}x${HEIGHT}`),
  expectValue('Frame rate', v.fps, '30/1'),
  expectValue('Video codec', v.codec, 'h264'),
  expectValue('Pixel format', v.pixFmt, 'yuv420p'),
  expectValue('Colors', [...new Set(v.colors)].join('/'), 'bt709'),
  check('Starts before it is fully downloaded', v.fastStart ? [] : ['moov comes after mdat'], 'moov is at the start'),
  expectValue('As long as its timeline', v.frames, frames),
  cut === 'silent'
    ? check('No sound', v.audio ? ['the silent cut has an audio track'] : [], 'silent')
    : expectValue('Sound is AAC stereo 48kHz', v.audio ? `${v.audio.codec} ${v.audio.channels} ${v.audio.rate}` : 'no sound', 'aac 2 48000'),
];

/** Measured limits. A calm 1.5x move is 24 and 3.9. A version that people called robotic was 51 and 12.3. */
const MAX_CAMERA_SPEED = 40;
const MAX_CAMERA_JUMP = 6;

/** How fast the edge of the picture moves, in pixels a frame. */
const cameraSpeeds = (t: Timeline): number[] => {
  const perCssPx = STAGE.w / t.viewport.width;
  return Array.from({ length: t.durationInFrames }, (_, f) => {
    const [a, b] = [viewAt(t, f), viewAt(t, f + 1)];
    return Math.hypot(b.cx - a.cx, b.cy - a.cy) * b.zoom * perCssPx + (Math.abs(Math.log(b.zoom / a.zoom)) * STAGE.w) / 2;
  });
};

/** A word may be said while the hand is still on its way, but not for longer than this. */
const MAX_LATE_MS = 900;
/** Any longer and the film feels as if it stops between one move and the next. */
const MAX_IDLE_MS = 600;

export const effectChecks = (t: Timeline): Check[] => {
  const miss = t.clicks.filter((c) => !containsPoint(c.rect, cursorAt(t, c.frame)));
  const hidden = t.clicks.filter((c) => !contains(viewRect(viewAt(t, c.frame), t.viewport), c.rect));
  const rushed = t.camera.filter((m, i) => {
    const prev = t.camera[i - 1];
    return prev && m.from - (prev.from + prev.duration) < msToFrames(CAMERA_REST_MS);
  });
  // Every move happens with its words: not before them, and not much after them.
  const apart = t.cues.filter((c) => c.acted < c.from || c.acted > Math.max(c.to, c.from + msToFrames(MAX_LATE_MS)));
  const speeds = cameraSpeeds(t);
  const fastest = Math.max(0, ...speeds);
  const jump = Math.max(0, ...speeds.slice(1).map((s, i) => Math.abs(s - speeds[i]!)));
  const measured = `top speed ${fastest.toFixed(1)} and biggest jerk ${jump.toFixed(1)} pixels a frame`;
  const crowded = Array.from({ length: t.durationInFrames }, (_, f) => f).filter((f) => attentionEffects(t, f).length > 2);
  const idle = idleSpans(t).map((s) => ({ ...s, ms: framesToMs(s.duration) }));
  const longestIdle = Math.max(0, ...idle.map((s) => s.ms));
  return [
    check('The cursor is on the element at every press', miss.map((c) => `${c.sceneId} at frame ${c.frame}`), `${t.clicks.length} presses`),
    check('Every press is inside the picture', hidden.map((c) => c.sceneId), 'all of them'),
    check(`The camera rests ${CAMERA_REST_MS / 1000}s between moves`, rushed.map((m) => `frame ${m.from}`), `${t.camera.length} moves`),
    check('The camera is smooth', fastest > MAX_CAMERA_SPEED || jump > MAX_CAMERA_JUMP ? [measured] : [], measured),
    check('No stop without a reason', idle.filter((s) => s.ms > MAX_IDLE_MS).map((s) => `${(s.ms / 1000).toFixed(1)}s at ${(s.from / t.fps).toFixed(1)}s`), `the longest is ${(longestIdle / 1000).toFixed(2)}s`),
    check('Every move happens with its words', apart.map((c) => `${c.stepId} ${((c.acted - c.from) / t.fps).toFixed(1)}s after its words begin`), `${t.cues.length} moves are tied to words`),
    check('Two effects at a time at most', crowded.length > 0 ? [`${crowded.length} frames, the first is ${crowded[0]}`] : [], 'never crowded'),
  ];
};

export const captionChecks = (captions: Pick<Timeline['captions'][number], 'from' | 'duration' | 'text'>[]): Check[] => {
  const overlaps = captions.filter((c, i) => i > 0 && c.from < captions[i - 1]!.from + captions[i - 1]!.duration);
  const rushed = captions.filter((c) => framesToMs(c.duration + 1) < readingMs(c.text));
  return [
    check('Captions never overlap', overlaps.map((c) => c.text), `${captions.length} captions`),
    check('Enough time to read each caption', rushed.map((c) => c.text), 'all of them'),
  ];
};

const MAX_LOUDNESS_MISS = 1;
/** Without speech there is no loudness to aim for. The clicks only have to be heard. */
const MIN_EFFECTS_PEAK = -24;
/** Far less than a frame, so a click is seen and heard together. */
const MAX_SHIFT_MS = 5;

export type SoundFacts = { loudness: Loudness; shiftMs: number; seconds: number; spokenScenes: string[] };

export const soundChecks = (t: Timeline, f: SoundFacts): Check[] => {
  const sceneEnd = (id: string) => {
    const s = t.scenes.find((x) => x.id === id)!;
    return framesToMs(s.from + s.duration);
  };
  // For a sentence that was cut into parts, only the last part counts. The rest are pauses inside it.
  const tails = t.narration.filter((n, i) => t.narration[i + 1]?.sceneId !== n.sceneId).map((n) => ({ id: n.sceneId, ms: sceneEnd(n.sceneId) - framesToMs(n.from) - n.durationMs }));
  const short = tails.filter((x) => x.ms < AUDIO_TAIL_MS - 0.01);
  const overlaps = t.narration.filter((n, i) => i > 0 && framesToMs(n.from) < framesToMs(t.narration[i - 1]!.from) + t.narration[i - 1]!.durationMs);
  const missing = f.spokenScenes.filter((id) => !t.narration.some((n) => n.sceneId === id));
  const level = `${f.loudness.lufs.toFixed(1)} LUFS, highest peak ${f.loudness.truePeak.toFixed(1)} dBTP`;
  const speech = f.spokenScenes.length > 0;
  const offLevel = speech ? Math.abs(f.loudness.lufs - TARGET_LUFS) > MAX_LOUDNESS_MISS : f.loudness.truePeak < MIN_EFFECTS_PEAK;
  const wanted = speech ? `it should be ${TARGET_LUFS}, with a peak of ${MAX_TRUE_PEAK} at most` : `the peak should be between ${MIN_EFFECTS_PEAK} and ${MAX_TRUE_PEAK}`;
  const seconds = t.durationInFrames / t.fps;
  const common = [
    check('Loudness', offLevel || f.loudness.truePeak > MAX_TRUE_PEAK ? [`${level}, and ${wanted}`] : [], level),
    check('Sound is as long as the picture', Math.abs(f.seconds - seconds) > 1 / t.fps ? [`${f.seconds.toFixed(2)}s instead of ${seconds.toFixed(2)}s`] : [], `${f.seconds.toFixed(2)}s`),
    check('Sound is still in place after compression', Math.abs(f.shiftMs) > MAX_SHIFT_MS ? [`moved by ${f.shiftMs.toFixed(1)}ms`] : [], `off by ${f.shiftMs.toFixed(2)}ms`),
  ];
  if (!speech) return common;
  return [
    ...common,
    check('Every scene is spoken', missing, `${tails.length} sentences`),
    check(`${AUDIO_TAIL_MS}ms of quiet after each sentence`, short.map((x) => `${x.id} ${x.ms.toFixed(0)}ms`), `the shortest is ${Math.min(...tails.map((x) => x.ms)).toFixed(0)}ms`),
    check('Sentences never overlap', overlaps.map((n) => n.sceneId), 'never'),
  ];
};

/** When the picture is supposed to stand still: the words at both ends, and a last frame that is held so people can finish reading. */
export const plannedStillSpans = (t: Timeline): Span[] => {
  const cards = t.scenes.filter((s) => s.kind !== 'step' && s.kind !== 'proof');
  const spans = [...cards, ...t.segments.filter((s) => s.rate === 0)]
    .map((s) => ({ start: s.from / t.fps, end: (s.from + s.duration) / t.fps }))
    .sort((a, b) => a.start - b.start);
  return spans.reduce<Span[]>((merged, s) => {
    const last = merged.at(-1);
    if (last && s.start <= last.end + 0.001) last.end = Math.max(last.end, s.end);
    else merged.push({ ...s });
    return merged;
  }, []);
};

/** A field that waits for a second in the middle of the work is normal. Longer means the recording or the render got stuck. */
const MAX_UNPLANNED_STILL = 1;
const overlap = (a: Span, b: Span) => Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));

export const unexpectedFreezes = (freezes: Span[], planned: Span[]): Span[] =>
  freezes.filter((f) => f.end - f.start - planned.reduce((sum, p) => sum + overlap(f, p), 0) > MAX_UNPLANNED_STILL);

export const pictureChecks = (found: { black: Span[]; freezes: Span[] }, planned: Span[]): Check[] => {
  const show = (s: Span) => `${s.start.toFixed(2)}s to ${s.end.toFixed(2)}s`;
  return [
    check('No black picture', found.black.map(show), 'none'),
    check('The picture never gets stuck', unexpectedFreezes(found.freezes, planned).map(show), `${found.freezes.length} still moments, all planned or under a second`),
  ];
};
