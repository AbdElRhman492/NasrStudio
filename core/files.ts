import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { EventsSchema, ScenarioSchema, TimelineSchema, type EventsDoc, type Scenario, type Timeline } from './schema';

/** Where the studio's own code lives. */
export const HOME = join(import.meta.dirname, '..');
/** Where `projects/` and `episodes/` live. The tests point it at a temporary folder, so they never write here. */
export const ROOT = process.env.STUDIO_ROOT ?? HOME;
export const CACHE = join(ROOT, '.cache');
export const PROJECTS = join(ROOT, 'projects');
export const projectDir = (id: string) => join(PROJECTS, id);
export const episodeDir = (id: string) => join(ROOT, 'episodes', id);
/** Windows writes paths with a backslash. In files and messages they always have `/`, which works everywhere, so a project can move between computers. */
export const withSlashes = (file: string, separator: string = sep): string => file.split(separator).join('/');
/** A path the way a person reads it: from the studio folder. */
export const shown = (file: string): string => withSlashes(relative(ROOT, file));

/** Windows refuses to delete a file that another program still has open, like a virus scanner. A moment later it works. */
export const removeDir = (dir: string): void => rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
export const emptyDir = (dir: string): void => {
  removeDir(dir);
  mkdirSync(dir, { recursive: true });
};

type Parser<T> = { parse: (v: unknown) => T };

/** Some Windows editors put an invisible mark at the start of a file, and JSON does not allow it. */
export const parseJson = (text: string): unknown => JSON.parse(text.replace(/^\uFEFF/, ''));

export const readJson = <T>(file: string, schema: Parser<T>): T => {
  if (!existsSync(file)) throw new Error(`File not found: ${shown(file)}`);
  try {
    return schema.parse(parseJson(readFileSync(file, 'utf8')));
  } catch (err) {
    throw new Error(`${shown(file)} has a problem:\n${problemsOf(err)}`);
  }
};

type Issue = { path?: PropertyKey[]; message: string };
/** One line for each problem, with its place in the file. Zod's own message is a page of JSON. */
const problemsOf = (err: unknown): string => {
  const issues = (err as { issues?: Issue[] } | null)?.issues;
  if (!issues) return err instanceof Error ? err.message : String(err);
  return issues.map((i) => `  ${i.path?.join('.') || '(top level)'}: ${i.message}`).join('\n');
};

export const listDirs = (dir: string): string[] =>
  existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.')).map((d) => d.name).sort() : [];

export const scenarioFile = (id: string) => join(episodeDir(id), 'scenario.json');
export const readScenario = (id: string): Scenario => {
  const scenario = readJson(scenarioFile(id), ScenarioSchema);
  if (scenario.id !== id) throw new Error(`episodes/${id}/scenario.json calls itself ${scenario.id}. The folder and the id have to match`);
  return scenario;
};
export const readEvents = (id: string): EventsDoc => readJson(join(episodeDir(id), 'events.json'), EventsSchema);

/** `silent`: no sound at all. `effects`: clicks and the quiet air of a room, no speech. `voiced`: all of it. */
export const CUTS = ['silent', 'effects', 'voiced'] as const;
export type Cut = (typeof CUTS)[number];
/** Speech makes scenes longer, so the voiced film has a timeline of its own. The other two share one. */
export const timelineFile = (id: string, cut: Cut) => join(episodeDir(id), cut === 'voiced' ? 'timeline.voiced.json' : 'timeline.json');
export const readTimeline = (id: string, cut: Cut): Timeline => readJson(timelineFile(id, cut), TimelineSchema);
export const captionsFile = (id: string, cut: Cut, ext: 'srt' | 'vtt') => join(episodeDir(id), `captions${cut === 'voiced' ? '.voiced' : ''}.${ext}`);
export const outputFile = (id: string, cut: Cut) => join(episodeDir(id), 'exports', `${id}-${cut}.mp4`);

/** One picture of every moment that matters in a film, on a single sheet. */
export const sheetFile = (id: string, cut: Cut) => join(episodeDir(id), 'exports', `${id}-${cut}-sheet.jpg`);

export const writeText = (file: string, text: string) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};
export const writeJson = (file: string, value: unknown) => writeText(file, `${JSON.stringify(value, null, 2)}\n`);

/** A fingerprint of what the timeline was made from. If the script or the recording changes later, we know. */
export const inputsHash = (id: string): string => {
  const hash = createHash('sha256');
  for (const f of ['scenario.json', 'events.json']) hash.update(readFileSync(join(episodeDir(id), f)));
  return hash.digest('hex').slice(0, 16);
};

export const fileHash = (file: string): string => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16);
