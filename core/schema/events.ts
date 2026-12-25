import { z } from 'zod';
import { IdSchema, RectSchema, ViewportSchema } from './common';

export const ScreenSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('video'), file: z.string().min(1), durationMs: z.number().positive() }),
  z.strictObject({ kind: z.literal('placeholder'), id: IdSchema }),
  /** What a rehearsal saw. Each picture stands until the next one. */
  z.strictObject({ kind: z.literal('pictures'), pictures: z.array(z.strictObject({ file: z.string().min(1), atMs: z.number().min(0) })).min(1) }),
]);
export type Screen = z.infer<typeof ScreenSchema>;

const at = { atMs: z.number().min(0) };

const ActionEventSchema = z.strictObject({
  type: z.enum(['click', 'fill', 'select', 'press', 'goto', 'point']),
  stepId: IdSchema,
  ...at,
  /** When the typing ended, or when the option was chosen. */
  endMs: z.number().min(0).optional(),
  /** Where the element was when it was pressed, after any scrolling. */
  rect: RectSchema.optional(),
  rectBeforeScroll: RectSchema.optional(),
  labelRect: RectSchema.optional(),
  /** The part of the page the work happens in, without the side menu. A close camera stays inside it. */
  area: RectSchema.optional(),
  /** Where the page itself received the press. For `point` and `select`: where the cursor stops. */
  point: z.strictObject({ x: z.number(), y: z.number() }).optional(),
  label: z.string().optional(),
  text: z.string().optional(),
  /** When the first letter was typed. The rest are spread evenly until `endMs`. */
  typingFromMs: z.number().min(0).optional(),
  /** Visible buttons and numbers, so a callout never covers one. */
  avoid: z.array(RectSchema).optional(),
  select: z
    .strictObject({ options: z.array(z.string()).min(1), chosenIndex: z.number().int().min(0) })
    .optional(),
});
export type ActionEvent = z.infer<typeof ActionEventSchema>;

const ResultEventSchema = z.strictObject({
  type: z.literal('result'),
  stepId: IdSchema,
  ...at,
  rect: RectSchema.optional(),
});

const ProofEventSchema = z.strictObject({
  type: z.literal('proof'),
  ...at,
  rect: RectSchema.optional(),
  passed: z.boolean(),
  actual: z.record(z.string(), z.string()),
});

export const EventSchema = z.discriminatedUnion('type', [
  ActionEventSchema,
  ResultEventSchema,
  ProofEventSchema,
]);
export type StudioEvent = z.infer<typeof EventSchema>;

export const isAction = (e: StudioEvent): e is ActionEvent => e.type !== 'result' && e.type !== 'proof';

/** Each kind of events has one kind of screen, so nothing can pass for a recording that is not one. */
const SCREEN_OF = { capture: 'video', rehearsal: 'pictures', synthetic: 'placeholder' } as const satisfies Record<string, Screen['kind']>;

export const EventsSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    episodeId: IdSchema,
    /** `rehearsal` comes from the real app, without a video. `synthetic` events are written by hand to try the look, and prove nothing about the app. */
    source: z.enum(['capture', 'rehearsal', 'synthetic']),
    viewport: ViewportSchema,
    screen: ScreenSchema,
    capturedAt: z.iso.datetime(),
    /** Which commit of the app was filmed. */
    revision: z.string().optional(),
    /** Dictionary values at recording time. Rendering reads them from here, so it never needs the app. */
    labels: z.record(z.string(), z.string()),
    events: z.array(EventSchema).min(1),
  })
  .superRefine((doc, ctx) => {
    const fail = (i: number, message: string) => ctx.addIssue({ code: 'custom', path: ['events', i], message });
    const needs = SCREEN_OF[doc.source];
    if (doc.screen.kind !== needs) ctx.addIssue({ code: 'custom', path: ['source'], message: `Events from ${doc.source} belong to a screen of kind ${needs}, and this one is ${doc.screen.kind}` });
    if (doc.screen.kind === 'pictures' && doc.screen.pictures.some((p, i, all) => i > 0 && p.atMs < all[i - 1]!.atMs)) {
      ctx.addIssue({ code: 'custom', path: ['screen', 'pictures'], message: 'The pictures are not in the order they were taken' });
    }
    const { width, height } = doc.viewport;
    let last = 0;
    doc.events.forEach((e, i) => {
      if (e.atMs < last) fail(i, 'Time goes backwards');
      last = Math.max(e.atMs, isAction(e) ? (e.endMs ?? e.atMs) : e.atMs);
      if (isAction(e) && e.endMs !== undefined && e.endMs < e.atMs) fail(i, 'It ends before it starts');
      if (doc.screen.kind === 'video' && last > doc.screen.durationMs) fail(i, 'It happens after the recording ends');
      if (!isAction(e)) return;

      if (e.type !== 'goto' && !e.rect) fail(i, 'The element has no position');
      const r = e.rect;
      if (r && (r.x < 0 || r.y < 0 || r.x + r.w > width || r.y + r.h > height)) fail(i, 'The element is outside the page');
      if (e.type === 'select') {
        if (!e.select || e.endMs === undefined) fail(i, 'A menu needs its options and the moment of choosing');
        else if (e.select.chosenIndex >= e.select.options.length) fail(i, 'The chosen option is not in the list');
      }
      if (e.type === 'fill' && e.endMs === undefined) fail(i, 'Typing needs an end time');
      const next = doc.events[i + 1];
      if (next?.type !== 'result' || next.stepId !== e.stepId) fail(i, 'The step has no result after it');
    });
  });
export type EventsDoc = z.infer<typeof EventsSchema>;
