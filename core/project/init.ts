import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { HOME, ROOT, projectDir, writeJson, writeText } from '../files';
import { assertAllowedHost } from '../capture/host-guard';
import { IdSchema } from '../schema';
import { ProjectFileSchema } from './schema';

/** Makes the folder of a new project. Nothing in the app's own folder is touched. */
export const initProject = (id: string, o: { repo?: string; url?: string; name?: string; language?: string }): string => {
  IdSchema.parse(id);
  const dir = projectDir(id);
  if (existsSync(dir)) throw new Error(`projects/${id} is already there`);
  if (!o.repo || !o.url) throw new Error(`Write both: pnpm studio init ${id} --repo <path to the app> --url <its address on this computer>`);
  const repoDir = resolve(ROOT, o.repo);
  if (!existsSync(repoDir)) throw new Error(`There is no folder at ${repoDir}`);
  const language = o.language ?? 'en';
  const file = ProjectFileSchema.parse({ schemaVersion: 1, id, name: o.name ?? id, repo: relative(ROOT, repoDir) || '.', url: o.url, language });
  assertAllowedHost(o.url);
  mkdirSync(dir, { recursive: true });
  cpSync(join(HOME, 'templates/project'), dir, { recursive: true });
  const { schemaVersion, name, repo, url } = file;
  writeJson(join(dir, 'project.json'), { $schema: '../../schemas/project.schema.json', schemaVersion, id, name, repo, url, language, sound: 'silent' });
  for (const folder of ['brand', 'fonts', 'voice', 'study/modules']) writeText(join(dir, folder, '.gitkeep'), '');
  return dir;
};
