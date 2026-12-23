import { hasRtl, splitBidi } from './bidi';

/**
 * The sentence, cut where a speaker pauses. A dot inside a number is not an ending, and a label is never cut.
 * \u060C \u061B \u061F are the Arabic comma, semicolon and question mark.
 */
export const phrasesOf = (text: string): string[] =>
  text.trim().split(/(?<=[,;:.!?\u2026\u060C\u061B\u061F\u3001\u3002\uFF01\uFF1F])\s+(?![^[]*\]\])/u).filter(Boolean);

/** A word, or a whole [[label]] with the marks that stick to it, like a comma after it. */
export type Token = { before: string; label?: string; after: string; words: string[] };

/** Words without punctuation, label marks, or the small vowel marks of Arabic and Hebrew. */
const plain = (s: string): string[] =>
  s.split(/\s+/).map((w) => w.normalize('NFC').replace(/[\u0591-\u05C7\u064B-\u0652\u0670]/g, '').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu, '')).filter(Boolean);

/** Cuts at spaces, except inside a label. In a right-to-left sentence, Latin words in a row also stay in one piece. */
export const tokensOf = (text: string): Token[] => {
  const kept = new Set<number>();
  if (hasRtl(text)) {
    let at = 0;
    for (const part of splitBidi(text)) {
      if (part.ltr) for (let i = 0; i < part.text.length; i += 1) kept.add(at + i);
      at += part.text.length;
    }
  }
  const raw: string[] = [''];
  let inLabel = false;
  for (let i = 0; i < text.length; i += 1) {
    if (text.startsWith('[[', i)) inLabel = true;
    if (text.startsWith(']]', i)) inLabel = false;
    if (/\s/.test(text[i]!) && !inLabel && !kept.has(i)) raw.push('');
    else raw[raw.length - 1] += text[i]!;
  }
  return raw.filter(Boolean).map((r) => {
    const m = /^(.*?)\[\[(.+?)\]\](.*)$/s.exec(r);
    return m ? { before: m[1]!, label: m[2]!, after: m[3]!, words: plain(r) } : { before: r, after: '', words: plain(r) };
  });
};

/** The average pause at a comma, and the silence left before the first letter and after the last one. */
const COMMA_MS = 220;
const HEAD_MS = 40;
const TAIL_MS = 90;
/** A digit is one sign on the page and a whole word in the mouth. So is a letter inside a code. */
const LETTERS_PER_SIGN = 4;

const weight = (word: string): number => {
  const digits = word.match(/\d/g)?.length ?? 0;
  const letters = word.match(/\p{L}/gu)?.length ?? 0;
  return digits > 0 ? (digits + letters) * LETTERS_PER_SIGN : letters;
};

/** When each word starts, in milliseconds. Where the parts begin is known from the pauses. Inside a part, time is shared out by letters. */
export const wordStarts = (text: string, phraseStarts: number[], durationMs: number): number[] => {
  const split = phrasesOf(text).map(plain).filter((p) => p.length > 0);
  const known = split.length === phraseStarts.length;
  const parts = known ? split : [split.flat()];
  const starts = known ? phraseStarts : [0];
  return parts.flatMap((words, i) => {
    const from = starts[i]! + (i === 0 ? HEAD_MS : 0);
    const to = Math.max(from, i + 1 < starts.length ? starts[i + 1]! - COMMA_MS : durationMs - TAIL_MS);
    const weights = words.map(weight);
    const all = weights.reduce((a, b) => a + b, 0) || 1;
    let done = 0;
    return weights.map((w) => {
      const start = from + ((to - from) * done) / all;
      done += w;
      return start;
    });
  });
};

/**
 * When each written piece is said. If the caption and the narration are the same words, every word has its time.
 * If the caption is shorter, only the button names have one, and the rest come back `undefined`.
 */
export const saidAt = (shown: string, said: string, starts: number[]): (number | undefined)[] => {
  const tokens = tokensOf(shown);
  const spoken = tokensOf(said);
  const firstWord = (list: Token[]) => {
    let n = 0;
    return list.map((t) => { const at = n; n += t.words.length; return at; });
  };
  const words = (list: Token[]) => list.flatMap((t) => t.words).join(' ');
  if (words(tokens) === words(spoken)) return firstWord(tokens).map((n) => starts[Math.min(n, starts.length - 1)]);
  const at = firstWord(spoken);
  const used = new Set<number>();
  return tokens.map((t) => {
    const i = t.label === undefined ? -1 : spoken.findIndex((s, n) => s.label === t.label && !used.has(n));
    if (i === -1) return undefined;
    used.add(i);
    return starts[at[i]!];
  });
};
