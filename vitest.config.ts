import { defineConfig } from 'vitest/config';

// The computers that check pull requests are slower than yours.
const timeout = process.env.CI ? 180_000 : 60_000;

// Some tests open a real browser, and some run ffmpeg. More at once makes a laptop slower, not faster.
export default defineConfig({ test: { include: ['tests/**/*.test.ts'], maxWorkers: 3, maxConcurrency: 3, testTimeout: timeout, hookTimeout: timeout } });
