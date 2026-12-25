import type { Browser, Page } from 'playwright';
import { launchBrowser, openPage } from '../browser';
import type { Project } from '../project/load';
import type { Viewport } from '../schema';
import { assertAllowedHost, guardNavigation } from './host-guard';
import { exactlyOne, firstLine } from './page-tools';
import { waitForResult } from './steps';

const QUIET_MS = 5000;

export type OpenApp = { browser: Browser; page: Page; base: string; assertStillAllowed: () => void; close: () => Promise<void> };

const secret = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is empty. Write it in .env, next to package.json`);
  return value;
};

const field = (page: Page, name: string) => page.getByLabel(name, { exact: true }).or(page.getByPlaceholder(name, { exact: true }));

/** Happens before the recording starts, so a password is never in the picture. Error messages never repeat the values either. */
export const signIn = async (page: Page, project: Project, base: string, as?: string): Promise<void> => {
  const form = project.signIn;
  if (!form) return;
  const who = as ?? Object.keys(form.accounts)[0]!;
  const account = form.accounts[who];
  if (!account) throw new Error(`There is no account called ${who} under \`signIn.accounts\`. Yours: ${Object.keys(form.accounts).join(', ')}`);
  const [user, password] = [secret(account.user), secret(account.password)];
  try {
    await page.goto(new URL(form.path, base).href, { waitUntil: 'load' });
    await (await exactlyOne(field(page, form.user), `the field "${form.user}"`)).fill(user);
    await (await exactlyOne(field(page, form.password), `the field "${form.password}"`)).fill(password);
    await (await exactlyOne(page.getByRole('button', { name: form.submit, exact: true }), `the button "${form.submit}"`)).click();
    await waitForResult(page, form.done);
  } catch (err) {
    throw new Error(`Signing in as ${who} failed: ${firstLine(err).replaceAll(password, '***').replaceAll(user, '***')}`);
  }
};

/** Constructed stylesheets work even on a page with a strict content policy. */
const hideThings = (page: Page, selectors: string[]) =>
  page.addInitScript((css) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }, `${selectors.join(',')}{display:none!important}`);

const setStorage = (page: Page, storage: Project['storage']) =>
  page.addInitScript(({ local, session }) => {
    for (const [k, v] of Object.entries(local)) localStorage.setItem(k, v);
    for (const [k, v] of Object.entries(session)) sessionStorage.setItem(k, v);
  }, storage);

/** Opens the app the way the film will see it: right host, right language, signed in, with the clutter gone. */
export const openApp = async (o: { project: Project; viewport?: Viewport; as?: string; browserArgs?: string[]; /** Pixels for each pixel of the page, in pictures. A recording sets its own scale. */ sharpness?: number; beforePages?: (page: Page) => Promise<void> }): Promise<OpenApp> => {
  const { project, as, viewport = project.viewport } = o;
  const base = (await project.adapter.start?.()) ?? project.url;
  let browser: Browser | undefined;
  const close = async () => {
    await browser?.close();
    await project.adapter.stop?.();
  };
  try {
    if (!base) throw new Error(`projects/${project.id}/project.json has no \`url\`, and its adapter does not start the app`);
    assertAllowedHost(base, project.testHosts);
    browser = await launchBrowser({ args: o.browserArgs ?? [] });
    const { width, height } = viewport;
    const page = await openPage(browser, { viewport: { width, height }, ...(o.sharpness ? { deviceScaleFactor: o.sharpness } : {}), locale: project.language, timezoneId: project.timezone });
    const host = guardNavigation(page, project.testHosts);
    if (project.hide.length > 0) await hideThings(page, project.hide);
    if (Object.keys(project.storage.local).length + Object.keys(project.storage.session).length > 0) await setStorage(page, project.storage);
    await o.beforePages?.(page);
    await signIn(page, project, base, as);
    await project.adapter.prepare?.(page, as);
    return { browser, page, base, assertStillAllowed: host.assertStillAllowed, close };
  } catch (err) {
    await close();
    const refused = /ERR_CONNECTION_REFUSED/.test(String(err));
    throw refused ? new Error(`Nothing answers at ${base}. Start the app first, then try again`) : err;
  }
};

/** A film must not begin on grey boxes that are still loading. If the page never goes quiet, we carry on. */
export const goQuietly = async (app: OpenApp, path: string): Promise<void> => {
  const { page, base } = app;
  const answer = await page.goto(new URL(path, base).href, { waitUntil: 'load' }).catch((err: Error) => {
    throw new Error(/ERR_CONNECTION_REFUSED/.test(err.message) ? `Nothing answers at ${base}. Start the app first, then try again` : firstLine(err));
  });
  if (answer && answer.status() >= 400) throw new Error(`${path} answered with an error (${answer.status()})`);
  await page.waitForLoadState('networkidle', { timeout: QUIET_MS }).catch(() => undefined);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  app.assertStillAllowed();
};
