import { z } from 'zod';
import { IdSchema, RectSchema } from './common';
import { ScreenSchema } from './events';

const frame = z.number().int().min(0);
const span = { from: frame, duration: z.number().int().positive() };
const point = { x: z.number(), y: z.number() };

/** The frame each written piece lights up at, in `tokensOf` order. Empty means everything is lit from the start. */
const litAt = z.array(frame).default([]);

const SceneSchema = z.discriminatedUnion('kind', [
  z.strictObject({ id: IdSchema, kind: z.literal('intro'), ...span }),
  z.strictObject({ id: IdSchema, kind: z.literal('question'), ...span, title: z.string(), result: z.string().optional(), litAt }),
  z.strictObject({ id: IdSchema, kind: z.literal('step'), ...span, index: z.number().int().min(1), total: z.number().int().min(1) }),
  z.strictObject({ id: IdSchema, kind: z.literal('proof'), ...span }),
  z.strictObject({ id: IdSchema, kind: z.literal('outro'), ...span, summary: z.string().optional(), next: z.string().optional(), litAt }),
]);
export type Scene = z.infer<typeof SceneSchema>;

/** A piece of the recording. `rate: 0` holds the picture at `srcMs`. Above 2 is only for waiting on the server. */
const SegmentSchema = z.strictObject({ ...span, srcMs: z.number().min(0), rate: z.number().min(0).max(8) });
export type Segment = z.infer<typeof SegmentSchema>;

const ViewSchema = z.strictObject({ zoom: z.number().min(1).max(2), cx: z.number(), cy: z.number() });
export type View = z.infer<typeof ViewSchema>;

/** Every position is in CSS pixels of the page, and every time is in frames of the film. */
export const TimelineSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    episodeId: IdSchema,
    projectId: IdSchema,
    /** Reading direction. It decides which side the words and the screen stand on. */
    dir: z.enum(['ltr', 'rtl']),
    draft: z.boolean(),
    inputsHash: z.string().min(1),
    fps: z.literal(30),
    width: z.literal(1920),
    height: z.literal(1080),
    durationInFrames: z.number().int().positive(),
    viewport: z.strictObject({ width: z.number().positive(), height: z.number().positive() }),
    screen: ScreenSchema,
    scenes: z.array(SceneSchema).min(1),
    /** Empty when the script has no chapters. */
    chapters: z.array(z.strictObject({ title: z.string().min(1), ...span })).default([]),
    segments: z.array(SegmentSchema).min(1),
    captions: z.array(z.strictObject({ sceneId: IdSchema, ...span, text: z.string().min(1), litAt })),
    cursor: z.array(z.strictObject({ ...span, fromX: z.number(), fromY: z.number(), toX: z.number(), toY: z.number() })),
    clicks: z.array(z.strictObject({ sceneId: IdSchema, frame, ...point, rect: RectSchema, ripple: z.boolean() })),
    /** The frame of every letter typed, so the key sound lands exactly on it. */
    typing: z.array(z.strictObject({ sceneId: IdSchema, frames: z.array(frame).min(1) })).default([]),
    /** The speech. Empty without a voice. One sentence can be several pieces, and `startMs` is where a piece starts in its file. */
    narration: z.array(z.strictObject({ sceneId: IdSchema, from: frame, startMs: z.number().min(0).default(0), durationMs: z.number().positive() })).default([]),
    /** Steps tied to part of a sentence: when that part is said, and when the hand acted. QA compares the two. */
    cues: z.array(z.strictObject({ stepId: IdSchema, from: frame, to: frame, acted: frame })).default([]),
    camera: z.array(z.strictObject({ ...span, view: ViewSchema, trigger: z.enum(['action', 'result']) })),
    spotlights: z.array(z.strictObject({ ...span, rect: RectSchema })),
    selects: z.array(
      z.strictObject({ ...span, chooseFrame: frame, rect: RectSchema, options: z.array(z.string()).min(1), chosenIndex: z.number().int().min(0) }),
    ),
    callouts: z.array(z.strictObject({ ...span, rect: RectSchema, target: RectSchema, text: z.string().min(1) })),
  })
  .superRefine((t, ctx) => {
    const fail = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
    let next = 0;
    t.scenes.forEach((s, i) => {
      if (s.from !== next) fail(['scenes', i], `The scene should start at ${next}`);
      next = s.from + s.duration;
    });
    if (next !== t.durationInFrames) fail(['durationInFrames'], `The scenes add up to ${next}`);

    const body = t.scenes.filter((s) => s.kind === 'step' || s.kind === 'proof');
    let seg = body[0]?.from ?? 0;
    t.segments.forEach((s, i) => {
      if (s.from !== seg) fail(['segments', i], `The segment should start at ${seg}`);
      seg = s.from + s.duration;
    });
    const last = body.at(-1);
    if (last && seg !== last.from + last.duration) fail(['segments'], 'The segments do not cover every scene');

    t.captions.forEach((c, i) => {
      const prev = t.captions[i - 1];
      if (prev && c.from < prev.from + prev.duration) fail(['captions', i], 'Two captions overlap');
    });
    t.narration.forEach((n, i) => {
      const scene = t.scenes.find((s) => s.id === n.sceneId);
      const endMs = scene ? ((scene.from + scene.duration - n.from) / t.fps) * 1000 : 0;
      if (!scene || n.from < scene.from || n.durationMs > endMs) fail(['narration', i], `The words of ${n.sceneId} spill out of their scene`);
    });
  });
export type Timeline = z.infer<typeof TimelineSchema>;
