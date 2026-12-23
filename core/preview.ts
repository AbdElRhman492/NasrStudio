import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { entryFile, stagePublic } from './bundle';
import { CACHE, HOME, readTimeline, timelineFile, writeJson, writeText, type Cut } from './files';
import { existsSync } from 'node:fs';
import type { Project } from './project/load';
import { writeTimeline } from './timeline-files';
import { EPISODE_ID } from './video/ids';

const PORT = 3210;

/** Remotion Studio on this computer only. It reads the same files a render reads. */
export const preview = async (id: string, project: Project, cut: Cut): Promise<void> => {
  const timeline = cut === 'voiced' && existsSync(timelineFile(id, cut)) ? readTimeline(id, cut) : writeTimeline(id, project);
  const props = join(CACHE, 'preview-props.json');
  writeJson(props, { look: project.look, timeline });
  // Remotion Studio puts everything in `.env` inside the page, and that file holds passwords. It gets an empty one instead.
  const noSecrets = join(CACHE, 'preview.env');
  writeText(noSecrets, '');
  const cli = join(dirname(createRequire(import.meta.url).resolve('@remotion/cli/package.json')), 'remotion-cli.js');
  console.log(`http://localhost:${PORT}/${EPISODE_ID}\nCtrl+C stops it. The sound is not in here: it is added after the render.`);
  const child = spawn(
    process.execPath,
    ['--require', join(HOME, 'core/local-only.cjs'), cli, 'studio', entryFile(project), `--props=${props}`, `--public-dir=${stagePublic(`${id}-preview`, project, timeline)}`, `--port=${PORT}`, `--env-file=${noSecrets}`],
    { cwd: HOME, stdio: 'inherit' },
  );
  await new Promise<void>((done, fail) => { child.on('exit', () => done()); child.on('error', fail); });
};
