import { z } from 'zod';
import { DEFAULT_VIEWPORT, IdSchema, ViewportSchema } from './common';
import { keysInText, resolveName, type Dictionary } from './text';

/** Words as the app shows them: plain text, or a {{key}} from the app's dictionary. */
const Name = z.string().min(1);

/**
 * Every shape here is strict. A loose schema drops unknown fields without a word, so made-up coordinates
 * or a misspelled option would slip through and nobody would know.
 */
export const TargetSchema = z.union([
  z.strictObject({
    role: z.enum([
      'button', 'link', 'textbox', 'searchbox', 'combobox', 'spinbutton', 'checkbox', 'radio', 'switch', 'slider',
      'tab', 'menuitem', 'option', 'heading', 'dialog', 'region', 'row', 'listitem', 'img',
    ]),
    /** The full accessible name, exactly as the app has it. */
    name: Name,
    /** When the same name appears twice on the page, look inside this dialog only. */
    inDialog: Name.optional(),
    /** One of several equal elements, on purpose. `of` is how many there should be; any other number stops the recording. */
    row: z.strictObject({ at: z.number().int().min(1), of: z.number().int().min(2) }).refine((r) => r.at <= r.of, '`at` is larger than `of`').optional(),
  }),
  /** For content the account itself typed, like a customer card: any element of this role that contains the text. */
  z.strictObject({ role: z.enum(['button', 'link', 'row', 'listitem', 'option', 'article']), contains: Name }),
  z.strictObject({ testId: z.string().min(1) }),
  /** The last resort: a CSS selector. */
  z.strictObject({ css: z.string().min(1) }),
]);
export type Target = z.infer<typeof TargetSchema>;

const PathSchema = z.string().startsWith('/');

export const WaitForSchema = z.union([
  z.strictObject({ dialog: Name }),
  z.strictObject({ dialogClosed: Name }),
  z.strictObject({ text: Name }),
  z.strictObject({ target: TargetSchema }),
  /** The opposite: this element is no longer on the page. For a list that closes once something is chosen. */
  z.strictObject({ gone: TargetSchema }),
  /** `*` stands for one part of the path: `/orders/*`. */
  z.strictObject({ path: PathSchema }),
  /** For typing and choosing: the field now holds the value from this step. */
  z.strictObject({ fieldUpdated: z.literal(true) }),
]);
export type WaitFor = z.infer<typeof WaitForSchema>;

const base = {
  id: IdSchema,
  /** What must be visible before the step counts as done. A fixed pause is not an answer. */
  waitFor: WaitForSchema,
  /** Carries on the scene of the step before it: same caption, same sentence, same number. For several fields in a row. */
  joins: z.boolean().default(false),
  /**
   * Which part of the scene's sentence this step happens with. Parts end at punctuation, and the first one is 1.
   * The words wait for the hand, so a field is never named before the cursor gets there.
   */
  phrase: z.number().int().min(1).optional(),
  /** What the viewer reads. Required on the first step of a scene, not allowed on a step that joins. */
  caption: z.string().min(1).optional(),
  /** What the voice says, when it should say more than the caption shows. */
  narration: z.string().min(1).optional(),
  /** Set it on the first step of a new chapter. It stays beside the caption until the next one. */
  chapter: z.string().min(1).max(26).optional(),
  callout: z.string().min(1).max(60).optional(),
  /**
   * `target`: close in on this step. `scene`: one shot that holds every step of the scene.
   * `result`: what appeared after the step. `full`: the whole page.
   */
  camera: z
    .strictObject({ zoom: z.number().min(1).max(2), focus: z.enum(['target', 'scene', 'result', 'full']) })
    .default({ zoom: 1, focus: 'full' }),
  effects: z.array(z.enum(['cursor', 'ripple', 'spotlight', 'callout'])).default(['cursor', 'ripple']),
  minHoldMs: z.number().int().min(0).default(250),
};

export const StepSchema = z.discriminatedUnion('action', [
  z.strictObject({ ...base, action: z.literal('click'), target: TargetSchema }),
  z.strictObject({ ...base, action: z.literal('fill'), target: TargetSchema, value: z.string().min(1) }),
  z.strictObject({ ...base, action: z.literal('select'), target: TargetSchema, option: Name }),
  z.strictObject({ ...base, action: z.literal('press'), target: TargetSchema, key: z.string().min(1) }),
  z.strictObject({ ...base, action: z.literal('goto'), path: PathSchema }),
  /** The cursor points and the rest dims. Nothing is pressed. `upTo` lights everything from the target to another element. */
  z.strictObject({ ...base, action: z.literal('point'), target: TargetSchema, upTo: TargetSchema.optional(), waitFor: z.strictObject({ shown: z.literal(true) }).default({ shown: true }) }),
]);
export type Step = z.infer<typeof StepSchema>;

export const ProofSchema = z.strictObject({
  /** `shows` is built in. Any other name is a proof written in the project's adapter. */
  type: IdSchema.default('shows'),
  /** Where to look. Without it, the smallest thing on the page that holds every value. */
  in: TargetSchema.optional(),
  expect: z.record(z.string(), z.string().min(1)).refine((e) => Object.keys(e).length > 0, 'A proof has to expect something'),
  /** After filming, open the page again and look a second time. It proves the app saved the result. */
  afterReload: z.boolean().default(false),
  caption: z.string().min(1).optional(),
});

export const ScenarioSchema = z
  .strictObject({
    $schema: z.string().optional(),
    schemaVersion: z.literal(1),
    id: IdSchema,
    /** The folder in `projects/` this episode belongs to. */
    project: IdSchema,
    /** The question this episode answers. */
    title: z.string().min(1),
    /** What the viewer will have at the end. */
    result: z.string().min(1).optional(),
    summary: z.string().min(1).optional(),
    next: z.string().min(1).optional(),
    startPath: PathSchema.default('/'),
    /** Feature ids from the study, like `orders.create`. */
    features: z.array(z.string().min(1)).min(1),
    /** Which account from `signIn.accounts` does the work. The first one if left out. */
    as: z.string().min(1).optional(),
    viewport: ViewportSchema.default(DEFAULT_VIEWPORT),
    /** Values for the slots in dictionary texts: `Add "{name}"` needs `{ "name": "Silver Fern" }`. */
    values: z.record(z.string().regex(/^\w+$/), z.string().min(1)).default({}),
    steps: z.array(StepSchema).min(1),
    proof: ProofSchema,
  })
  .superRefine((s, ctx) => {
    const seen = new Set<string>();
    s.steps.forEach((step, i) => {
      const fail = (field: string, message: string) => ctx.addIssue({ code: 'custom', path: ['steps', i, field], message });
      if (seen.has(step.id)) fail('id', `Two steps are called ${step.id}`);
      seen.add(step.id);
      if (['intro', 'question', 'proof', 'outro'].includes(step.id)) fail('id', `${step.id} is a name the film uses itself`);
      if (step.joins && i === 0) fail('joins', 'The first step has no scene before it to join');
      const before = s.steps.slice(0, i).findLast((x) => x.phrase !== undefined || !x.joins)?.phrase ?? 1;
      if (step.joins && step.phrase !== undefined && step.phrase < before) fail('phrase', `${step.id} goes back to an earlier part of the sentence`);
      if (step.joins && (step.caption || step.narration)) fail('caption', `${step.id} joins the step before it, so its words belong there`);
      if (step.joins && step.chapter) fail('chapter', `${step.id} joins a scene, and a chapter starts with a new one`);
      if (!step.joins && !step.caption) fail('caption', `${step.id} has no caption`);
      if ('fieldUpdated' in step.waitFor && step.action !== 'fill' && step.action !== 'select') fail('waitFor', 'fieldUpdated is only for fill and select');
    });
  });
export type Scenario = z.infer<typeof ScenarioSchema>;
export type ScenarioInput = z.input<typeof ScenarioSchema>;

export type SceneStep = Step & { caption: string };
/** Each scene: the step that carries the words, then the ones that join it, in order. */
export const sceneGroups = (s: Pick<Scenario, 'steps'>): { head: SceneStep; steps: Step[] }[] =>
  s.steps.reduce<{ head: SceneStep; steps: Step[] }[]>((groups, step) => {
    if (step.joins) groups.at(-1)!.steps.push(step);
    else groups.push({ head: step as SceneStep, steps: [step] });
    return groups;
  }, []);

/** Every text the viewer reads or hears. */
export const wordsOf = (s: Scenario): string[] =>
  [s.title, s.result, s.summary, s.next, s.proof.caption, ...s.steps.flatMap((x) => [x.caption, x.narration, x.chapter, x.callout])].filter((t) => t !== undefined);

const namesInTarget = (t: Target): string[] => ('name' in t ? [t.name, ...(t.inDialog ? [t.inDialog] : [])] : 'contains' in t ? [t.contains] : []);
const namesInWait = (w: Step['waitFor']): string[] => {
  if ('dialog' in w) return [w.dialog];
  if ('dialogClosed' in w) return [w.dialogClosed];
  if ('text' in w) return [w.text];
  if ('gone' in w) return namesInTarget(w.gone);
  return 'target' in w ? namesInTarget(w.target) : [];
};

/** Every dictionary key the episode leans on. When one of them changes in the app, the episode is out of date. */
export const scenarioKeys = (s: Scenario): string[] => {
  const names = s.steps.flatMap((step) => [
    ...('target' in step ? namesInTarget(step.target) : []),
    ...(step.action === 'point' && step.upTo ? namesInTarget(step.upTo) : []),
    ...(step.action === 'select' ? [step.option] : []),
    ...namesInWait(step.waitFor),
  ]);
  const proof = s.proof.in ? namesInTarget(s.proof.in) : [];
  return [...new Set([...names, ...proof, ...wordsOf(s)].flatMap(keysInText))].sort();
};

/** The same target with every {{key}} replaced by the word on the screen. */
export const namedTarget = (t: Target, dict: Dictionary): Target => {
  if ('name' in t) return { ...t, name: resolveName(t.name, dict), ...(t.inDialog ? { inDialog: resolveName(t.inDialog, dict) } : {}) };
  return 'contains' in t ? { ...t, contains: resolveName(t.contains, dict) } : t;
};

const namedWait = (w: Step['waitFor'], dict: Dictionary): Step['waitFor'] => {
  if ('dialog' in w) return { dialog: resolveName(w.dialog, dict) };
  if ('dialogClosed' in w) return { dialogClosed: resolveName(w.dialogClosed, dict) };
  if ('text' in w) return { text: resolveName(w.text, dict) };
  if ('gone' in w) return { gone: namedTarget(w.gone, dict) };
  return 'target' in w ? { target: namedTarget(w.target, dict) } : w;
};

/** The step as the browser needs it: names from the screen instead of dictionary keys. */
export const namedStep = (step: Step, dict: Dictionary): Step => ({
  ...step,
  ...('target' in step ? { target: namedTarget(step.target, dict) } : {}),
  ...(step.action === 'point' && step.upTo ? { upTo: namedTarget(step.upTo, dict) } : {}),
  ...(step.action === 'select' ? { option: resolveName(step.option, dict) } : {}),
  waitFor: namedWait(step.waitFor, dict),
}) as Step;
