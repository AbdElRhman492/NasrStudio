import type { Locator, Page } from 'playwright';
import type { Target } from '../schema';
import type { ProofResult } from './adapter';
import { findTarget, plainValue, rectOf } from './page-tools';

const LOOK_MS = 10_000;
const MISSING = '(not on the page)';

/** The whole value, not a piece of a longer one: `2` does not pass because the page says `12` or `2.50`. */
export const holds = (text: string, value: string): boolean => {
  const wanted = plainValue(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}]|\\d[.,])${wanted}(?![\\p{L}\\p{N}]|[.,]\\d)`, 'iu').test(plainValue(text));
};

/** Everything readable inside an element. What people typed into fields counts too, and `innerText` leaves that out. */
const textOf = (locator: Locator): Promise<string> =>
  locator.evaluate((el) => {
    const fields = [...el.querySelectorAll('input, textarea, select')].filter((f) => f.checkVisibility() && (f as HTMLInputElement).type !== 'password');
    const typed = fields.map((f) => (f instanceof HTMLSelectElement ? (f.selectedOptions[0]?.label ?? '') : (f as HTMLInputElement).value));
    return [(el as HTMLElement).innerText ?? '', ...typed].join(' \n ');
  });

/** Goes down the page for as long as one child still holds every value, which ends at the smallest part that proves the result. */
const smallest = async (start: Locator, values: string[]): Promise<Locator> => {
  let at = start;
  for (let depth = 0; depth < 60; depth += 1) {
    const children = at.locator(':scope > *').filter({ visible: true });
    let next: Locator | undefined;
    for (let i = 0; i < (await children.count()) && !next; i += 1) {
      const child = children.nth(i);
      const text = await textOf(child);
      if (values.every((v) => holds(text, v))) next = child;
    }
    if (!next) return at;
    at = next;
  }
  return at;
};

/** The built-in proof: every expected value can be read on the page, together in one place. */
export const shows = async (page: Page, expect: Record<string, string>, where?: Target): Promise<ProofResult> => {
  const values = Object.values(expect);
  const deadline = Date.now() + LOOK_MS;
  for (;;) {
    const scope = where ? (await findTarget(page, where, LOOK_MS)).locator : page.locator('body');
    const text = await textOf(scope);
    const actual = Object.fromEntries(Object.entries(expect).map(([k, v]) => [k, holds(text, v) ? v : MISSING]));
    if (values.every((v) => holds(text, v))) {
      const found = where ? scope : await smallest(scope, values);
      await found.scrollIntoViewIfNeeded();
      return { passed: true, actual, rect: await rectOf(found) };
    }
    if (Date.now() > deadline) return { passed: false, actual };
    await page.waitForTimeout(150);
  }
};
