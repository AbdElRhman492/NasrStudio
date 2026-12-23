import { z } from 'zod';
import { CUTS } from '../files';
import { DEFAULT_VIEWPORT, FilePathSchema, IdSchema, ViewportSchema } from '../schema/common';
import { WaitForSchema } from '../schema/scenario';

const EnvName = z.string().regex(/^[A-Z][A-Z0-9_]*$/, 'Write the name of a variable in .env, like STUDIO_PASSWORD. Never the password itself');
const Command = z.strictObject({
  /** The program and its arguments, one per item. It runs without a shell. */
  run: z.array(z.string().min(1)).min(1),
  /** `repo` runs it in the app's folder, `project` in this project's folder. */
  in: z.enum(['repo', 'project']).default('repo'),
});

export const ProjectFileSchema = z.strictObject({
  $schema: z.string().optional(),
  schemaVersion: z.literal(1),
  id: IdSchema,
  /** The app's name, as customers know it. */
  name: z.string().min(1),
  /** The app's code, from the studio folder: `../my-app`. An absolute path works too. */
  repo: FilePathSchema,
  /** Where the running app answers. Leave it out only if the adapter starts the app itself. */
  url: z.url({ protocol: /^https?$/ }).optional(),
  /** Test hosts that are not on this computer. Each one is written in full. A production host never belongs here. */
  testHosts: z.array(z.string().regex(/^[a-z0-9.-]+$/i, 'Only the host name, without https:// or a path')).default([]),
  /** The language of the app and the films, like `en`, `ar-EG` or `pt-BR`. */
  language: z.string().min(2).default('en'),
  dir: z.enum(['ltr', 'rtl']).optional(),
  timezone: z.string().min(1).default('UTC'),
  viewport: ViewportSchema.default(DEFAULT_VIEWPORT),
  /** JSON dictionaries of the app, from its repo. Nested keys are joined with dots. */
  labels: z.strictObject({ files: z.array(FilePathSchema).min(1) }).optional(),
  signIn: z.strictObject({
    path: z.string().startsWith('/'),
    /** The labels of the two fields and the name of the button, exactly as they are on the page. */
    user: z.string().min(1), password: z.string().min(1), submit: z.string().min(1),
    /** What is visible once you are in. */
    done: WaitForSchema,
    accounts: z.record(z.string().min(1), z.strictObject({ user: EnvName, password: EnvName })).refine((a) => Object.keys(a).length > 0, 'Add at least one account'),
  }).optional(),
  /** Things that show up by themselves and are not part of the lesson: cookie bars, chat bubbles, developer badges. */
  hide: z.array(z.string().min(1)).default([]),
  /** Browser storage set before the first page opens, for example to mark a welcome tour as seen. */
  storage: z.strictObject({ local: z.record(z.string(), z.string()).default({}), session: z.record(z.string(), z.string()).default({}) }).default({ local: {}, session: {} }),
  /** Puts the test data back, so every take starts from the same place. Runs before and after each recording. */
  reset: Command.optional(),
  /** What `pnpm studio episode` makes. */
  sound: z.enum(CUTS).default('silent'),
  /** For `voiced`: a file name in `voice/`, or `import` for your own recordings. */
  voice: IdSchema.optional(),
  /** Stop twice for a person: before filming, and before the finished file. `false` runs straight through. Paid voices always need a written limit. */
  approvals: z.boolean().default(true),
  strings: z.strictObject({ next: z.string().min(1), done: z.string().min(1), step: z.string().min(1), draft: z.string().min(1) }).partial().default({}),
  study: z.strictObject({
    /** Files that each stand for a page or a route. Every one of them has to be claimed by a module or left out with a reason. */
    routes: z.array(z.string().min(1)).default([]),
  }).default({ routes: [] }),
});
export type ProjectFile = z.infer<typeof ProjectFileSchema>;

const RTL = new Set(['ar', 'arc', 'ckb', 'dv', 'fa', 'he', 'ps', 'sd', 'ug', 'ur', 'yi']);
export const directionOf = (p: Pick<ProjectFile, 'dir' | 'language'>): 'ltr' | 'rtl' => p.dir ?? (RTL.has(p.language.split('-')[0]!.toLowerCase()) ? 'rtl' : 'ltr');
