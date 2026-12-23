/** A piece of a right-to-left sentence. `ltr` marks a code, a number or a Latin word, which has to be isolated in a <bdi>. */
export type BidiPart = { text: string; ltr: boolean; numeric: boolean };

const WORD = String.raw`[A-Za-z0-9](?:[A-Za-z0-9.,:/_@+\-]*[A-Za-z0-9])?%?`;
/** Latin words in a row stay in one piece, so their order never flips. */
const LTR_RUN = new RegExp(String.raw`(?<![\w.])[+\-]?${WORD}(?: ${WORD})*`, 'g');

const RTL_LETTER = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;
export const hasRtl = (text: string): boolean => RTL_LETTER.test(text);

export const splitBidi = (text: string): BidiPart[] => {
  const parts: BidiPart[] = [];
  let last = 0;
  for (const m of text.matchAll(LTR_RUN)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index), ltr: false, numeric: false });
    parts.push({ text: m[0], ltr: true, numeric: /\d/.test(m[0]) });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), ltr: false, numeric: false });
  return parts;
};
