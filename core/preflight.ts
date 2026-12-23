import { execFileSync } from 'node:child_process';
import { statfsSync } from 'node:fs';
import { cpus } from 'node:os';
import { ROOT } from './files';

export const MIN_DISK_GB = 3;
export const MIN_FREE_MEMORY = 10;

export const freeDiskGb = (): number => {
  const s = statfsSync(ROOT);
  return (s.bavail * s.bsize) / 1e9;
};

/** `os.freemem()` is always low on a Mac, so the system's own number is used there. Elsewhere it is not checked. */
export const freeMemoryPercent = (): number | null => {
  if (process.platform !== 'darwin') return null;
  const match = /free percentage:\s*(\d+)%/.exec(execFileSync('/usr/bin/memory_pressure', ['-Q'], { encoding: 'utf8' }));
  return match ? Number(match[1]) : null;
};

/** Stops before heavy work, instead of taking something else on the computer down. */
export const assertRoomToWork = () => {
  const disk = freeDiskGb();
  if (disk < MIN_DISK_GB) throw new Error(`Only ${disk.toFixed(1)}GB of disk space left. A recording needs at least ${MIN_DISK_GB}GB`);
  const memory = freeMemoryPercent();
  if (memory !== null && memory < MIN_FREE_MEMORY) throw new Error(`Only ${memory}% of memory is free. Close something heavy, then try again`);
};

/** Browser tabs that draw frames at the same time. Each one decodes a 4K recording, so more is not always faster. */
export const renderTabs = (): number => {
  const asked = Number(process.env.STUDIO_RENDER_TABS);
  return Number.isInteger(asked) && asked > 0 ? asked : Math.max(1, Math.min(3, Math.floor(cpus().length / 4)));
};
