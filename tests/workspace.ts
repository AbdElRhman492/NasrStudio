import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** The studio reads its work folder when it loads, so a test file calls this inside `vi.hoisted`. It never writes in the real one. */
export const workspace = (name: string): string => {
  // Windows can answer with a short form of the path, and macOS with a link to it.
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), `studio-${name}-`)));
  process.env.STUDIO_ROOT = root;
  return root;
};
export const REAL = join(import.meta.dirname, '..');

export const put = (file: string, content: string | object): void => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
};
export const edit = (file: string, change: (doc: any) => void): void => {
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  change(doc);
  writeFileSync(file, JSON.stringify(doc));
};
export const copy = (from: string, to: string): void => cpSync(from, to, { recursive: true, filter: (f) => !/[\\/](rehearsal|raw|exports|audio)$/.test(f) });
export const remove = (dir: string): void => rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
