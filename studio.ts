import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { runCli } from './core/cli';
import { ROOT, shown } from './core/files';

const envFile = join(ROOT, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

/** Windows does not let anybody replace a file that is open somewhere, for example a film in a video player. */
const inUse = ({ code, path }: NodeJS.ErrnoException): string | undefined =>
  path && ['EBUSY', 'EPERM', 'EACCES'].includes(code ?? '') ? `${shown(path)} cannot be changed. Close it if it is open in another program, then try again` : undefined;

const fail = (err: unknown) => {
  console.error(`\nStopped: ${err instanceof Error ? (inUse(err) ?? err.message) : String(err)}`);
  process.exit(1);
};

try {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      silent: { type: 'boolean', default: false },
      effects: { type: 'boolean', default: false },
      voiced: { type: 'boolean', default: false },
      project: { type: 'string', short: 'p' },
      voice: { type: 'string' },
      spend: { type: 'string' },
      by: { type: 'string' },
      words: { type: 'string' },
      redo: { type: 'string' },
      repo: { type: 'string' },
      url: { type: 'string' },
      name: { type: 'string' },
      language: { type: 'string' },
      as: { type: 'string' },
      open: { type: 'string', multiple: true },
    },
  });
  runCli({ command: positionals[0], args: positionals.slice(1), flags: values }).catch(fail);
} catch (err) {
  fail(err);
}
