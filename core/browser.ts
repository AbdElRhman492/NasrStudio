import { join } from 'node:path';
import type { Browser, BrowserContextOptions, LaunchOptions, Page } from 'playwright';
import { HOME } from './files';

/** Playwright decides where its browsers are the moment it loads, so the path has to be set before the import. */
const playwright = () => {
  process.env.PLAYWRIGHT_BROWSERS_PATH ??= join(HOME, '.browsers');
  return import('playwright');
};

export const browserPath = async (): Promise<string> => (await playwright()).chromium.executablePath();

export const launchBrowser = async (options: LaunchOptions = {}): Promise<Browser> => {
  const { chromium } = await playwright();
  return chromium.launch({ headless: true, ...options }).catch((err: Error) => {
    throw new Error(/Executable doesn't exist/.test(err.message) ? 'The recording browser is not installed yet. Run: pnpm studio setup' : err.message);
  });
};

export const openPage = async (browser: Browser, options: BrowserContextOptions): Promise<Page> => {
  const page = await (await browser.newContext(options)).newPage();
  // tsx wraps functions in `__name`, which a page has never heard of. Tests do not catch this, because they do not run in tsx.
  await page.addInitScript({ content: 'globalThis.__name ??= (fn) => fn;' });
  return page;
};
