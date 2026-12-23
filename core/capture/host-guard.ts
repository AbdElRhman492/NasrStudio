import type { Page } from 'playwright';

/**
 * A recording presses real buttons and saves real data, so it must never reach a live system. Names for this computer are always fine.
 * Anything else has to be listed, in full, under `testHosts` in the project file. There are no wildcards and no flag that turns this off.
 */
export const isAllowedHost = (url: string, testHosts: string[] = []): boolean => {
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== 'http:' && protocol !== 'https:') return false;
    const host = hostname.toLowerCase();
    return ['localhost', '127.0.0.1', '[::1]'].includes(host) || /\.(localhost|test)$/.test(host) || testHosts.some((h) => h.toLowerCase() === host);
  } catch {
    return false;
  }
};

export const assertAllowedHost = (url: string, testHosts: string[] = []): void => {
  if (isAllowedHost(url, testHosts)) return;
  throw new Error(`The studio will not open ${url}. It only works on this computer (localhost, *.localhost, *.test) or on a host listed under \`testHosts\` in project.json. Only list a copy with made-up data, never the live system`);
};

/** If a link on the page leads somewhere else, the very next step stops. */
export const guardNavigation = (page: Page, testHosts: string[]): { assertStillAllowed: () => void } => {
  let escaped: string | undefined;
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame() && frame.url() !== 'about:blank' && !isAllowedHost(frame.url(), testHosts)) escaped ??= frame.url();
  });
  return { assertStillAllowed: () => { if (escaped) assertAllowedHost(escaped, testHosts); } };
};
