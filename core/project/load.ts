import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import type { Adapter } from '../capture/adapter';
import { PROJECTS, ROOT, listDirs, parseJson, projectDir, readJson, readScenario } from '../files';
import { flatten } from '../labels';
import { lastLines, runProgram, type ProgramError } from '../program';
import type { Dictionary } from '../schema';
import { DEFAULT_STRINGS, type ProjectLook } from '../video/project';
import { ProjectFileSchema, directionOf, type ProjectFile } from './schema';
import { STUDIO_FONTS, ThemeFileSchema, resolveTheme } from './theme';

const git = promisify(execFile);

export type Project = ProjectFile & {
  folder: string;
  repoDir: string;
  direction: 'ltr' | 'rtl';
  look: ProjectLook;
  adapter: Adapter;
};

export const listProjects = (): string[] => listDirs(PROJECTS).filter((id) => existsSync(join(projectDir(id), 'project.json')));

export const loadProject = async (id: string): Promise<Project> => {
  const folder = projectDir(id);
  if (!existsSync(join(folder, 'project.json'))) {
    throw new Error(`There is no project called ${id}. Yours: ${listProjects().join(', ') || 'none yet'}\nMake one with: pnpm studio init ${id} --repo <path to the app> --url <its address>`);
  }
  const file = readJson(join(folder, 'project.json'), ProjectFileSchema);
  if (file.id !== id) throw new Error(`projects/${id}/project.json calls itself ${file.id}. The folder and the id have to match`);
  const direction = directionOf(file);
  const theme = resolveTheme(readJson(join(folder, 'theme.json'), ThemeFileSchema), direction);
  const absent = [theme.logo?.file, theme.mark?.file, ...theme.fonts.files.map((f) => f.file)].filter((f) => f !== undefined && !f.startsWith(STUDIO_FONTS) && !existsSync(join(folder, f)));
  if (absent.length > 0) throw new Error(`theme.json names files that are not in projects/${id}: ${absent.join(', ')}`);
  const code = join(folder, 'adapter.ts');
  const adapter = existsSync(code) ? ((await import(pathToFileURL(code).href)) as { default?: Adapter }).default : {};
  if (!adapter) throw new Error(`projects/${id}/adapter.ts has no default export. End it with: export default defineAdapter({ ... })`);
  return {
    ...file, folder, direction, adapter,
    repoDir: isAbsolute(file.repo) ? file.repo : resolve(ROOT, file.repo),
    look: { name: file.name, language: file.language, strings: { ...DEFAULT_STRINGS, ...file.strings }, theme },
  };
};

/** The project an episode belongs to. The script itself says which one. */
export const projectOfEpisode = (id: string): Promise<Project> => loadProject(readScenario(id).project);

/** The examples that come with the studio. */
const EXAMPLES = ['demo', 'demo-ar'];

/** Your projects. As long as there are none, the examples stand in for them. */
export const ownProjects = (): string[] => {
  const all = listProjects();
  const yours = all.filter((p) => !EXAMPLES.includes(p));
  return yours.length > 0 ? yours : all;
};

/** With a single project there is nothing to choose, and without any it is the first example. */
export const pickProject = (asked: string | undefined): string => {
  if (asked) return asked;
  const yours = ownProjects();
  if (yours.length === 0 || EXAMPLES.includes(yours[0]!)) return 'demo';
  if (yours.length > 1) throw new Error(`Say which project: ${yours.join(', ')}`);
  return yours[0]!;
};

/** The app's own words, read only. */
export const loadLabels = async (p: Project): Promise<Dictionary> => {
  const files = (p.labels?.files ?? []).map((f) => {
    const path = join(p.repoDir, f);
    if (!existsSync(path)) throw new Error(`Dictionary not found: ${path}. Fix \`labels.files\` in projects/${p.id}/project.json`);
    return flatten(parseJson(readFileSync(path, 'utf8')));
  });
  return Object.assign({}, ...files, (await p.adapter.labels?.()) ?? {}) as Dictionary;
};

/** The commit being filmed, or `undefined` when the app is not in git. */
export const revisionOf = async (p: Project): Promise<string | undefined> =>
  git('git', ['-C', p.repoDir, 'rev-parse', 'HEAD']).then((r) => r.stdout.trim(), () => undefined);

/** Puts the test data back. Does nothing when the project has no way to. */
export const resetData = async (p: Project): Promise<void> => {
  if (p.reset) {
    const [program, ...args] = p.reset.run;
    await runProgram(program!, args, p.reset.in === 'repo' ? p.repoDir : p.folder).catch((err: ProgramError) => {
      throw new Error(err.code === 'ENOENT' ? `The reset command needs a program called ${program}, and it is not installed` : `The reset command failed: ${lastLines(err, 5)}`);
    });
  }
  await p.adapter.reset?.();
};
