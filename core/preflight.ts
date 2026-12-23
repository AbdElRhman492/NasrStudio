import { execFileSync } from 'node:child_process';
import { readFileSync, statfsSync } from 'node:fs';
import { cpus, freemem, totalmem } from 'node:os';
import { ROOT } from './files';

export const MIN_DISK_GB = 3;
export const MIN_FREE_MEMORY = 10;

export const freeDiskGb = (): number => {
  const s = statfsSync(ROOT);
  return (s.bavail * s.bsize) / 1e9;
};

/** What Linux can hand out right now. Its "free" memory leaves out everything it only borrowed for speed, and is always low. */
export const linuxFreePercent = (meminfo: string): number | null => {
  const kb = (name: string) => Number(new RegExp(`^${name}:\\s+(\\d+) kB`, 'm').exec(meminfo)?.[1]);
  const percent = Math.round((kb('MemAvailable') / kb('MemTotal')) * 100);
  return Number.isFinite(percent) ? percent : null;
};

/** Each system counts free memory in its own way. `null` when it does not say. */
export const freeMemoryPercent = (): number | null => {
  try {
    if (process.platform === 'linux') return linuxFreePercent(readFileSync('/proc/meminfo', 'utf8'));
    if (process.platform !== 'darwin') return Math.round((freemem() / totalmem()) * 100);
    // `os.freemem()` is always low on a Mac, so the system's own number is used.
    const match = /free percentage:\s*(\d+)%/.exec(execFileSync('/usr/bin/memory_pressure', ['-Q'], { encoding: 'utf8' }));
    return match ? Number(match[1]) : null;
  } catch {
    return null;
  }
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
