import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOT, outputFile, withSlashes, writeText } from '../files';
import { loadProject, ownProjects, type Project } from '../project/load';
import { checkPlan, featuresOf, hasPlan, hasStudy, readStudy } from '../study/check';
import { episodesIn } from '../study/stale';
import { boardPage, type BoardEpisode, type BoardProject } from './board-page';
import { STAGES, readEpisode, releaseFile, type EpisodeState } from './stages';

export const BOARD = join(ROOT, 'status', 'index.html');
const link = (file: string) => withSlashes(relative(join(ROOT, 'status'), file));

const nowText = ({ next, scriptProblem, progress }: EpisodeState): string => {
  if (next === null) return 'Finished';
  if (next === 'script') return `Script: ${scriptProblem}`;
  if (next === 'scriptApproval') return 'Waiting for you to approve the storyboard';
  if (next === 'filmApproval') return 'Waiting for you to watch it and approve';
  return progress.stopped?.stage === next ? `Stopped at: ${STAGES[next]}` : `Next: ${STAGES[next]}`;
};

const entryOf = (s: EpisodeState, title: string): BoardEpisode => {
  const film = s.done.release ? releaseFile(s.id) : s.done.film ? outputFile(s.id, s.cut) : undefined;
  return {
    id: s.id, title: s.title ?? title, now: nowText(s),
    stages: s.stages.map((x) => ({ name: STAGES[x], state: s.done[x] ? 'done' : x === s.next ? 'now' : 'later' })),
    needsYou: s.next === 'scriptApproval' ? 'script' : s.next === 'filmApproval' ? 'film' : undefined,
    script: s.script, credits: s.paidVoice && s.progress.cost?.script === s.scriptHash ? s.progress.cost?.credits : undefined,
    stopped: s.progress.stopped?.stage === s.next ? s.progress.stopped?.reason : undefined,
    film: film && existsSync(film) ? link(film) : undefined, seconds: s.progress.film?.seconds,
    storyboard: s.done.storyboard && !s.done.film && s.progress.storyboard && existsSync(join(ROOT, s.progress.storyboard.sheet)) ? link(join(ROOT, s.progress.storyboard.sheet)) : undefined,
    pictures: s.done.rehearsal && !s.done.film ? (s.progress.rehearsal?.pictures ?? []).map((f) => join(ROOT, f)).filter(existsSync).map(link) : [],
  };
};

const projectOf = async (p: Project): Promise<BoardProject> => {
  const plan = hasPlan(p) && hasStudy(p) ? checkPlan(p).plan : null;
  const planned = plan?.series.flatMap((s) => s.episodes.map((e) => ({ ...e, series: s.title }))) ?? [];
  const extra = episodesIn(p.id).filter((id) => !planned.some((e) => e.id === id)).map((id) => ({ id, title: id, series: plan ? 'Not in the plan' : 'Episodes' }));
  const series = new Map<string, BoardEpisode[]>();
  for (const e of [...planned, ...extra]) series.set(e.series, [...(series.get(e.series) ?? []), entryOf(await readEpisode(e.id, p), e.title)]);
  const study = hasStudy(p) ? readStudy(p) : null;
  return {
    id: p.id, name: p.name, language: p.language, dir: p.direction,
    modules: study ? { studied: study.modules.length, total: study.app.modules.length, features: featuresOf(study).length } : null,
    series: [...series].map(([title, episodes]) => ({ title, episodes })),
  };
};

export const updateBoard = async (): Promise<string> => {
  const projects: BoardProject[] = [];
  for (const id of ownProjects()) projects.push(await projectOf(await loadProject(id)));
  writeText(BOARD, boardPage(projects));
  return BOARD;
};

/** The page is a view of the work, never the work itself. If it cannot be written, the episode still goes on. */
export const refreshBoard = async (): Promise<void> => {
  await updateBoard().catch((err: unknown) => console.warn(`Note: the status page was not updated: ${err instanceof Error ? err.message : String(err)}`));
};
