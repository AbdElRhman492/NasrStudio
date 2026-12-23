import { defineConfig } from 'vitest/config';

// Some tests open a real browser, and some run ffmpeg. More at once makes a laptop slower, not faster.
export default defineConfig({ test: { include: ['tests/**/*.test.ts'], maxWorkers: 3, maxConcurrency: 3, testTimeout: 60_000, hookTimeout: 60_000 } });
