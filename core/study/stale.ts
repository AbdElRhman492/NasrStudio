import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { ROOT, episodeDir, listDirs, readEvents, readScenario, scenarioFile } from '../files';
import { pickLabels } from '../labels';
import { loadLabels, type Project } from '../project/load';
import { scenarioKeys, type Dictionary } from '../schema';
import { filesBehind, hasStudy, readStudy } from './check';

const run = promisify(execFile);

export const episodesIn = (projectId: string): string[] =>
  listDirs(join(ROOT, 'episodes')).filter((id) => existsSync(scenarioFile(id)) && readScenario(id).project === projectId);

/** Files that differ from the commit that was filmed, including changes that are not committed yet. `null` when git does not know that commit. */
const changedSince = (repo: string, revision: string, files: string[]): Promise<string[] | null> =>
  files.length === 0
    ? Promise.resolve([])
    : run('git', ['-C', repo, 'diff', '--name-only', '--relative', revision, '--', ...files]).then((r) => r.stdout.split('\n').filter(Boolean), () => null);

export const changedLabels = (then: Dictionary, now: Dictionary): string[] =>
  Object.entries(then).filter(([k, v]) => now[k] !== v).map(([k, v]) => `"${v}" is now "${now[k] ?? 'gone'}" (${k})`);

export type StaleRow = { id: string; reasons: string[]; filmed: boolean };

/** Which films no longer match the app: a button was renamed, or the code behind a step changed. */
export const staleReport = async (p: Project): Promise<StaleRow[]> => {
  const all = await loadLabels(p);
  const study = hasStudy(p) ? readStudy(p) : null;
  const rows: StaleRow[] = [];
  for (const id of episodesIn(p.id)) {
    if (!existsSync(join(episodeDir(id), 'events.json'))) {
      rows.push({ id, reasons: [], filmed: false });
      continue;
    }
    const scenario = readScenario(id);
    const events = readEvents(id);
    const reasons: string[] = [];
    try {
      reasons.push(...changedLabels(events.labels, pickLabels(all, scenarioKeys(scenario), scenario.values)));
    } catch (err) {
      reasons.push(err instanceof Error ? err.message : String(err));
    }
    if (events.revision && study) {
      const changed = await changedSince(p.repoDir, events.revision, filesBehind(study, scenario.features));
      if (changed === null) reasons.push(`the filmed commit ${events.revision.slice(0, 7)} is not in the app's history any more`);
      else if (changed.length > 0) reasons.push(`the code behind it changed: ${changed.join(', ')}`);
    }
    rows.push({ id, reasons, filmed: true });
  }
  return rows;
};
