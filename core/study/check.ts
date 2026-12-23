import { existsSync, globSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { listDirs, readJson, ROOT, withSlashes } from '../files';
import { loadLabels, type Project } from '../project/load';
import { keysInText, labelsIn, type Dictionary } from '../schema';
import { AppStudySchema, ModuleStudySchema, PlanSchema, type AppStudy, type Evidence, type Feature, type ModuleStudy, type Plan } from './schema';

export type Study = { app: AppStudy; modules: ModuleStudy[] };
type Home = Pick<Project, 'folder'>;

const studyDir = (p: Home) => join(p.folder, 'study');
export const planFile = (p: Home) => join(p.folder, 'plan.json');
export const hasStudy = (p: Home): boolean => existsSync(join(studyDir(p), 'app.json'));
export const hasPlan = (p: Home): boolean => existsSync(planFile(p));

const moduleFiles = (p: Home): string[] => {
  const dir = join(studyDir(p), 'modules');
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort() : [];
};

/** Only the modules that have been studied so far. `checkStudy` says which ones are still missing. */
export const readStudy = (p: Home): Study => {
  const app = readJson(join(studyDir(p), 'app.json'), AppStudySchema);
  const ready = new Set(moduleFiles(p));
  return { app, modules: app.modules.filter((m) => ready.has(m.id)).map((m) => readJson(join(studyDir(p), 'modules', `${m.id}.json`), ModuleStudySchema)) };
};
export const readPlan = (p: Home): Plan => readJson(planFile(p), PlanSchema);

export const featuresOf = (s: Study): Feature[] => s.modules.flatMap((m) => m.features);
export const episodesOf = (plan: Plan) => plan.series.flatMap((s) => s.episodes);

const squeeze = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Reads each file once, and never leaves the app's folder. */
const reader = (repoDir: string) => {
  const seen = new Map<string, string | null>();
  return (file: string): string | null => {
    if (!seen.has(file)) {
      const path = resolve(repoDir, file);
      const way = relative(repoDir, path);
      // On Windows the way to another drive is not relative at all.
      const inside = !way.startsWith('..') && !isAbsolute(way);
      seen.set(file, inside && existsSync(path) && statSync(path).isFile() ? squeeze(readFileSync(path, 'utf8')) : null);
    }
    return seen.get(file)!;
  };
};

type Claim = { where: string; evidence: Evidence[] };
const claimsOf = ({ app, modules }: Study): Claim[] => [
  ...app.roles.map((r) => ({ where: `app.json, role ${r.id}`, evidence: r.evidence })),
  ...modules.flatMap((m) => [
    ...m.screens.map((s) => ({ where: `${m.id}, screen ${s.path}`, evidence: s.evidence })),
    ...m.features.flatMap((f) => [
      ...f.steps.map((s, i) => ({ where: `${f.id}, step ${i + 1}`, evidence: s.evidence })),
      ...f.rules.map((r, i) => ({ where: `${f.id}, rule ${i + 1}`, evidence: r.evidence })),
    ]),
  ]),
];

const repeated = (ids: string[]): string[] => [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];

/** The files `study.routes` stands for: every page the app has. */
export const routeFiles = (p: Pick<Project, 'repoDir' | 'study'>): string[] =>
  p.study.routes.length === 0 ? [] : globSync(p.study.routes, { cwd: p.repoDir, exclude: (f) => /(^|[\\/])(node_modules|\.git)([\\/]|$)/.test(String(f)) }).map((f) => withSlashes(f)).sort();

/** Names on buttons have to come from the app: from its dictionary, or from the code that is quoted next to the step. */
const madeUpNames = (study: Study, dict: Dictionary): string[] => {
  const words = new Set(Object.values(dict).map(squeeze));
  return study.modules.flatMap((m) => m.features.flatMap((f) => f.steps.flatMap((s, i) => {
    const text = `${s.do} ${s.see}`;
    const quoted = s.evidence.map((e) => squeeze(e.quote));
    const keys = keysInText(text).filter((k) => dict[k] === undefined).map((k) => `${f.id}, step ${i + 1}: {{${k}}} is not in the app's dictionary`);
    const labels = labelsIn(text).filter((l) => !words.has(squeeze(l)) && !quoted.some((q) => q.includes(squeeze(l)))).map((l) => `${f.id}, step ${i + 1}: [[${l}]] is not in the dictionary and not in the code quoted for this step`);
    return [...keys, ...labels];
  })));
};

export type StudyReport = { study: Study; problems: string[]; missingModules: string[]; questions: string[]; routes: { total: number; open: string[] } };

/** Everything a computer can check about a study: that each claim points at real code, and that no page was forgotten. */
export const checkStudy = async (p: Project): Promise<StudyReport> => {
  if (!hasStudy(p)) throw new Error(`projects/${p.id}/study/app.json is not there yet. Prompt 02 writes it: prompts/02-map.md`);
  if (!existsSync(p.repoDir)) throw new Error(`The app's code is not at ${p.repoDir}. Fix \`repo\` in projects/${p.id}/project.json`);
  const study = readStudy(p);
  const read = reader(p.repoDir);
  const claims = claimsOf(study);
  const problems: string[] = [];

  for (const { where, evidence } of claims) {
    for (const e of evidence) {
      const text = read(e.file);
      if (text === null) problems.push(`${where}: there is no file ${e.file}`);
      else if (!text.includes(squeeze(e.quote))) problems.push(`${where}: this is not in ${e.file}: "${squeeze(e.quote).slice(0, 80)}"`);
    }
  }
  problems.push(...madeUpNames(study, await loadLabels(p)));

  const ids = study.app.modules.map((m) => m.id);
  repeated(ids).forEach((id) => problems.push(`app.json lists the module ${id} twice`));
  moduleFiles(p).filter((id) => !ids.includes(id)).forEach((id) => problems.push(`study/modules/${id}.json is not listed in app.json`));
  study.modules.forEach((m) => m.features.filter((f) => !f.id.startsWith(`${m.id}.`)).forEach((f) => problems.push(`${f.id} is in ${m.id}.json, so its id should start with "${m.id}."`)));
  repeated(featuresOf(study).map((f) => f.id)).forEach((id) => problems.push(`Two features are called ${id}`));
  const roles = new Set(study.app.roles.map((r) => r.id));
  featuresOf(study).forEach((f) => f.roles.filter((r) => !roles.has(r)).forEach((r) => problems.push(`${f.id} names a role that is not in app.json: ${r}`)));

  const cited = new Set([...claims.flatMap((c) => c.evidence.map((e) => e.file.replace(/^\.\//, ''))), ...study.app.leftOut.map((l) => l.file)]);
  const routes = routeFiles(p);
  if (p.study.routes.length > 0 && routes.length === 0) problems.push('`study.routes` matches no file. Fix the patterns in project.json');
  const done = new Set(study.modules.map((m) => m.id));
  return {
    study, problems, missingModules: ids.filter((id) => !done.has(id)),
    questions: featuresOf(study).flatMap((f) => f.questions.map((q) => `${f.id}: ${q}`)),
    routes: { total: routes.length, open: routes.filter((f) => !cited.has(f)) },
  };
};

export type PlanReport = { plan: Plan; problems: string[]; written: string[]; waiting: string[] };

/** No feature disappears without a word: each one is in an episode, or left out with a reason. */
export const checkPlan = (p: Pick<Project, 'folder' | 'id'>): PlanReport => {
  if (!hasPlan(p)) throw new Error(`projects/${p.id}/plan.json is not there yet. Prompt 06 writes it: prompts/06-plan.md`);
  const plan = readPlan(p);
  const known = new Set(featuresOf(readStudy(p)).map((f) => f.id));
  const episodes = episodesOf(plan);
  const planned = new Set(episodes.flatMap((e) => e.features));
  const leftOut = new Set(plan.leftOut.map((l) => l.feature));
  const problems = [
    ...repeated(episodes.map((e) => e.id)).map((id) => `Two episodes are called ${id}`),
    ...[...planned, ...leftOut].filter((f) => !known.has(f)).map((f) => `${f} is not in the study`),
    ...[...known].filter((f) => !planned.has(f) && !leftOut.has(f)).map((f) => `${f} has no episode, and no reason under \`leftOut\``),
    ...[...planned].filter((f) => leftOut.has(f)).map((f) => `${f} has an episode and is also under \`leftOut\``),
    ...episodes.flatMap((e, i) => e.after.filter((a) => !episodes.slice(0, i).some((x) => x.id === a)).map((a) => `${e.id} comes after ${a}, and ${a} is not earlier in the plan`)),
  ];
  const folders = new Set(listDirs(join(ROOT, 'episodes')).filter((id) => existsSync(join(ROOT, 'episodes', id, 'scenario.json'))));
  return { plan, problems, written: episodes.filter((e) => folders.has(e.id)).map((e) => e.id), waiting: episodes.filter((e) => !folders.has(e.id)).map((e) => e.id) };
};

/** The files behind a set of features, for noticing when the code under an episode has moved on. */
export const filesBehind = (s: Study, featureIds: string[]): string[] =>
  [...new Set(featuresOf(s).filter((f) => featureIds.includes(f.id)).flatMap((f) => [...f.steps, ...f.rules].flatMap((x) => x.evidence.map((e) => e.file))))].sort();
