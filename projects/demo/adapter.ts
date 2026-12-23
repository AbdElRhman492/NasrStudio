import { defineAdapter } from '../../core/capture/adapter';
import { startApp } from './app/server.mjs';

let running: Awaited<ReturnType<typeof startApp>> | undefined;

/** Fernhouse is started for each take and keeps its data in memory, so every film begins with the same shelf. */
export default defineAdapter({
  start: async () => {
    running = await startApp({ language: 'en' });
    return running.url;
  },
  stop: async () => {
    await running?.stop();
    running = undefined;
  },
});
