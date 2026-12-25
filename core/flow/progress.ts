import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { episodeDir, readJson, writeJson } from '../files';

const at = z.iso.datetime();
/** Approving is a person's job. A name that belongs to a program is refused. */
export const ReviewerSchema = z.string().min(1).refine((v) => !/\b(claude|codex|chatgpt|gpt|gemini|copilot|cursor|ai|bot|agent|assistant)\b/i.test(v), 'A person has to approve, with their own name');
const Approval = { by: ReviewerSchema, words: z.string().min(1), at };

/**
 * What is finished in one episode, each with a fingerprint of what it was made from.
 * When the source changes the fingerprint no longer matches, and that stage is open again by itself.
 */
export const ProgressSchema = z.strictObject({
  schemaVersion: z.literal(1),
  rehearsal: z.strictObject({ script: z.string(), pictures: z.array(z.string()), revision: z.string().optional(), at }).optional(),
  /** What the pictures were drawn from: the script and the look, and the rehearsal they show. */
  storyboard: z.strictObject({ script: z.string(), rehearsal: at, sheet: z.string(), at }).optional(),
  cost: z.strictObject({ script: z.string(), credits: z.number().int().min(0) }).optional(),
  scriptApproval: z.strictObject({ script: z.string(), maxCredits: z.number().int().min(0), /** The pictures the person saw. Missing in episodes from before there were storyboards. */ storyboard: z.string().optional(), ...Approval }).optional(),
  recording: z.strictObject({ steps: z.string(), at }).optional(),
  film: z.strictObject({ inputs: z.string(), video: z.string(), seconds: z.number().positive(), at }).optional(),
  checks: z.strictObject({ video: z.string(), failed: z.array(z.string()), at }).optional(),
  filmApproval: z.strictObject({ video: z.string(), ...Approval }).optional(),
  release: z.strictObject({ video: z.string(), at }).optional(),
  /** Why the last run stopped. It is removed as soon as that stage works. */
  stopped: z.strictObject({ stage: z.string(), reason: z.string(), at }).optional(),
});
export type Progress = z.infer<typeof ProgressSchema>;

const progressFile = (id: string) => join(episodeDir(id), 'progress.json');

export const readProgress = (id: string): Progress => (existsSync(progressFile(id)) ? readJson(progressFile(id), ProgressSchema) : { schemaVersion: 1 });

/** A value of `undefined` clears the field. */
export const saveProgress = (id: string, patch: Partial<Progress>): Progress => {
  const next = ProgressSchema.parse({ ...readProgress(id), ...patch });
  writeJson(progressFile(id), next);
  return next;
};
