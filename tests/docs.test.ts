import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { ZodType } from 'zod';
import { ProjectFileSchema } from '../core/project/schema';
import { ThemeFileSchema } from '../core/project/theme';
import { ScenarioSchema, StepSchema } from '../core/schema';
import { AppStudySchema, ModuleStudySchema, PlanSchema } from '../core/study/schema';
import { VoiceSchema } from '../core/voice/voices';
import { rawScenario } from './fixtures';

const DOCS = join(import.meta.dirname, '../docs');
const blocks = readdirSync(DOCS).filter((f) => f.endsWith('.md')).flatMap((file) =>
  [...readFileSync(join(DOCS, file), 'utf8').matchAll(/```json\n([\s\S]*?)```/g)].map((m, i) => ({ name: `${file}, example ${i + 1}`, text: m[1]! })));

/** An agent copies these examples word for word, so an example the studio refuses costs everybody a round. */
const kinds: [key: string, schema: ZodType][] = [
  ['modules', AppStudySchema], ['purpose', ModuleStudySchema], ['series', PlanSchema], ['proof', ScenarioSchema], ['repo', ProjectFileSchema], ['provider', VoiceSchema], ['accent', ThemeFileSchema],
];
const whole = blocks.filter((b) => b.text.startsWith('{\n')).map((b) => ({ ...b, doc: JSON.parse(b.text) as Record<string, unknown> })).filter((b) => 'schemaVersion' in b.doc || 'accent' in b.doc);

it.each(whole)('the studio accepts $name', ({ doc }) => {
  const schema = kinds.find(([key]) => key in doc)?.[1];
  expect(schema).toBeDefined();
  const filled = 'proof' in doc ? { ...doc, steps: rawScenario().steps } : doc;
  expect(schema!.safeParse(filled).error?.issues ?? []).toEqual([]);
});
it('covers every kind of file', () => expect(new Set(whole.map((b) => kinds.findIndex(([key]) => key in b.doc))).size).toBe(kinds.length));

it('has a correct example of a list that takes two clicks', () => {
  const steps = JSON.parse(`[${blocks.find((b) => b.text.includes('"gone"'))!.text}]`) as object[];
  steps.forEach((s) => expect(StepSchema.safeParse(s).error?.issues ?? []).toEqual([]));
});
