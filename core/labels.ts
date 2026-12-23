import type { Dictionary } from './schema';

/** `{name}` in most formats, `{{name}}` in i18next. */
const SLOT = /\{\{?\s*(\w+)\s*\}?\}/g;

/** Nested JSON to `a.b.c` keys, which is how the app's own code asks for them. */
export const flatten = (value: unknown, prefix = ''): Dictionary => {
  if (typeof value === 'string') return { [prefix]: value };
  if (typeof value !== 'object' || value === null) return {};
  return Object.assign({}, ...Object.entries(value).map(([k, v]) => flatten(v, prefix ? `${prefix}.${k}` : k))) as Dictionary;
};

/**
 * Only the keys an episode needs, with their slots filled in from `values`.
 * A missing key or an empty slot stops the work by name, instead of sending the browser to look for a button that is called something else.
 */
export const pickLabels = (all: Dictionary, keys: string[], values: Record<string, string> = {}): Dictionary => {
  const missing = keys.filter((k) => all[k] === undefined);
  if (missing.length > 0) throw new Error(`These keys are not in the app's dictionary: ${missing.join(', ')}`);
  return Object.fromEntries(keys.map((k) => [k, all[k]!.replace(SLOT, (_, slot: string) => {
    const value = values[slot];
    if (value === undefined) throw new Error(`${k} has a slot called {${slot}}. Give it a value under \`values\` in the script`);
    return value;
  })]));
};
