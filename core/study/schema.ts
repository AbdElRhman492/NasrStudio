import { z } from 'zod';
import { FilePathSchema, IdSchema } from '../schema/common';

/** Where in the app's code something was read. The quote is copied from the file, and the studio checks that it is really there. */
export const EvidenceSchema = z.strictObject({
  /** From the app's folder, like `src/orders/NewOrder.tsx`. */
  file: FilePathSchema,
  /** A piece of that file, copied exactly. Spaces and line breaks do not matter. */
  quote: z.string().min(8),
});
export type Evidence = z.infer<typeof EvidenceSchema>;
const Proven = z.array(EvidenceSchema).min(1);

export const FeatureIdSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*\.[a-z0-9]+(-[a-z0-9]+)*$/, 'Write it as module.feature, like "orders.create"');

export const AppStudySchema = z.strictObject({
  $schema: z.string().optional(),
  schemaVersion: z.literal(1),
  /** What the app is for, in two or three sentences a customer would understand. */
  summary: z.string().min(1),
  /** Who the episodes are for. */
  audience: z.string().min(1),
  roles: z.array(z.strictObject({ id: IdSchema, name: z.string().min(1), can: z.string().min(1), evidence: Proven })).default([]),
  /** Every part of the app, in the order a new user meets them. Each one has a file in `study/modules/`. */
  modules: z.array(z.strictObject({ id: IdSchema, name: z.string().min(1), why: z.string().min(1) })).min(1),
  /** Files that match `study.routes` and are not part of any episode, each with a reason. */
  leftOut: z.array(z.strictObject({ file: FilePathSchema, reason: z.string().min(1) })).default([]),
});
export type AppStudy = z.infer<typeof AppStudySchema>;

export const FeatureSchema = z.strictObject({
  id: FeatureIdSchema,
  name: z.string().min(1),
  /** What the user gets from it. */
  does: z.string().min(1),
  roles: z.array(IdSchema).default([]),
  /** Where it starts, like `/orders`. */
  path: z.string().startsWith('/').optional(),
  /** What a person really does, one action each. Buttons are written as [[New order]] or {{orders.new}}. */
  steps: z.array(z.strictObject({ do: z.string().min(1), see: z.string().min(1), evidence: Proven })).min(1),
  /** Limits and conditions the code enforces, like "a paid order cannot be edited". */
  rules: z.array(z.strictObject({ text: z.string().min(1), evidence: Proven })).default([]),
  /** Anything the code did not answer. An open question is better than a guess. */
  questions: z.array(z.string().min(1)).default([]),
});
export type Feature = z.infer<typeof FeatureSchema>;

export const ModuleStudySchema = z.strictObject({
  $schema: z.string().optional(),
  schemaVersion: z.literal(1),
  id: IdSchema,
  name: z.string().min(1),
  purpose: z.string().min(1),
  screens: z.array(z.strictObject({ path: z.string().startsWith('/'), title: z.string().min(1), evidence: Proven })).default([]),
  features: z.array(FeatureSchema).min(1),
});
export type ModuleStudy = z.infer<typeof ModuleStudySchema>;

export const PlanSchema = z.strictObject({
  $schema: z.string().optional(),
  schemaVersion: z.literal(1),
  /** In the order people should watch them. */
  series: z.array(z.strictObject({
    id: IdSchema,
    title: z.string().min(1),
    episodes: z.array(z.strictObject({
      id: IdSchema,
      /** The question this episode answers. One episode, one question. */
      title: z.string().min(1),
      result: z.string().min(1),
      features: z.array(FeatureIdSchema).min(1),
      /** Episodes to watch first. */
      after: z.array(IdSchema).default([]),
    })).min(1),
  })).min(1),
  /** Features without an episode, each with a reason. */
  leftOut: z.array(z.strictObject({ feature: FeatureIdSchema, reason: z.string().min(1) })).default([]),
});
export type Plan = z.infer<typeof PlanSchema>;
