import { copyFileSync, cpSync, existsSync, linkSync } from 'node:fs';
import { join } from 'node:path';
import { bundle } from '@remotion/bundler';
import { CACHE, HOME, emptyDir, episodeDir, remove, writeText } from './files';
import type { Project } from './project/load';
import { STUDIO_FONTS } from './project/theme';
import type { Timeline } from './schema';

/** A fresh folder with only what this film needs: fonts, logos, and one recording or the pictures of a rehearsal. Everything in it ends up inside the bundle. */
export const stagePublic = (name: string, project: Project, timeline: Timeline): string => {
  const dir = join(CACHE, 'public', name);
  emptyDir(dir);
  cpSync(join(HOME, 'core/fonts'), join(dir, STUDIO_FONTS), { recursive: true });
  for (const d of ['fonts', 'brand']) if (existsSync(join(project.folder, d))) cpSync(join(project.folder, d), join(dir, d), { recursive: true, dereference: true });
  if (timeline.screen.kind === 'video') {
    const screen = join(episodeDir(timeline.episodeId), timeline.screen.file);
    if (!existsSync(screen)) throw new Error(`The recording is missing: ${screen}. Record it again with: pnpm studio capture ${timeline.episodeId}`);
    try {
      linkSync(screen, join(dir, 'screen.mp4'));
    } catch {
      copyFileSync(screen, join(dir, 'screen.mp4'));
    }
  }
  if (timeline.screen.kind === 'pictures') {
    for (const { file } of timeline.screen.pictures) {
      const picture = join(episodeDir(timeline.episodeId), file);
      if (!existsSync(picture)) throw new Error(`A picture of the rehearsal is missing: ${picture}. Rehearse again with: pnpm studio rehearse ${timeline.episodeId}`);
      cpSync(picture, join(dir, file));
    }
  }
  return dir;
};

/** The start file of a project's films, written here so nobody keeps a list of projects. It loads `video.tsx` when the project has one. */
export const entryFile = (project: Project): string => {
  const own = join(project.folder, 'video.tsx');
  const has = existsSync(own);
  const file = join(CACHE, 'entries', `${project.id}.tsx`);
  writeText(file, [
    "import { registerRoot } from 'remotion';",
    `import { createRoot } from ${JSON.stringify(join(HOME, 'core/video/Root'))};`,
    ...(has ? [`import parts from ${JSON.stringify(own)};`] : []),
    `registerRoot(createRoot(${has ? 'parts' : ''}));`, '',
  ].join('\n'));
  return file;
};

export const prepareBundle = (name: string, project: Project, timeline: Timeline): Promise<string> => {
  const outDir = join(CACHE, 'bundle', name);
  // The last bundle holds a link to the public folder, and Remotion stops if it finds one there.
  remove(outDir);
  return bundle({
    // On Windows, Remotion copies the folder instead of linking it.
    entryPoint: entryFile(project), publicDir: stagePublic(name, project, timeline), symlinkPublicDir: true, outDir,
    // The cache saves a few seconds per film, and grows by a hundred megabytes or more each time.
    enableCaching: false,
    webpackOverride: (config) => ({ ...config, resolve: { ...config.resolve, modules: [join(HOME, 'node_modules'), 'node_modules'] } }),
  });
};
