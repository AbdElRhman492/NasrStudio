/**
 * How a script names things on screen.
 *
 *   {{orders.new}}   a key from the app's own dictionary. It turns into whatever the app shows today.
 *   [[New order]]    the same thing for an app without a dictionary: the exact words on the button.
 *
 * Both are drawn as a button in the caption, and both are checked against the running app while it is filmed.
 */
const KEY = /\{\{\s*([\w.:/-]+)\s*\}\}/g;
const LABEL = /\[\[(.+?)\]\]/g;

export type Dictionary = Record<string, string>;

export const keysInText = (text: string): string[] => [...text.matchAll(KEY)].map((m) => m[1]!);
export const labelsIn = (text: string): string[] => [...text.matchAll(LABEL)].map((m) => m[1]!);

const lookUp = (dict: Dictionary, key: string): string => {
  const value = dict[key];
  // A missing key stops the work. Letting it through would put a wrong button name in the film, silently.
  if (value === undefined) throw new Error(`This key is not in the app's dictionary: ${key}`);
  return value;
};

/** For names the browser searches for: the plain words, without any marks. */
export const resolveName = (text: string, dict: Dictionary): string => text.replace(KEY, (_, key: string) => lookUp(dict, key)).replace(LABEL, '$1');

/** For captions and narration: every dictionary word comes back marked as a [[label]]. */
export const resolveText = (text: string, dict: Dictionary): string =>
  text.replace(/\[\[\s*(\{\{.+?\}\})\s*\]\]/g, '$1').replace(KEY, (_, key: string) => `[[${lookUp(dict, key)}]]`);

/** For subtitle files: labels in quotes, because a subtitle cannot draw a button. */
export const quoted = (text: string): string => text.replace(LABEL, '“$1”');
/** For a voice, and for counting letters: the words only. */
export const plainText = (text: string): string => text.replace(LABEL, '$1');
