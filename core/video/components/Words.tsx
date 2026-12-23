import React from 'react';
import { hasRtl, splitBidi } from '../lib/bidi';
import { useTheme } from '../theme';

/**
 * Text that may mix two directions. In a right-to-left sentence every code, price or Latin word gets a <bdi> of its own,
 * so its order never flips. `inline` keeps a number in the font of the sentence around it.
 */
export const Words: React.FC<{ text: string; inline?: boolean }> = ({ text, inline = false }) => {
  const { fonts } = useTheme();
  if (!hasRtl(text)) return <>{text}</>;
  return (
    <>
      {splitBidi(text).map((part, i) => {
        const coded = part.numeric && !inline;
        return part.ltr ? (
          <bdi key={i} dir="ltr" style={{ fontFamily: coded ? fonts.code : fonts.latin, fontVariantNumeric: 'tabular-nums', fontSize: coded ? '0.92em' : undefined, whiteSpace: 'nowrap' }}>
            {part.text}
          </bdi>
        ) : (
          <React.Fragment key={i}>{part.text}</React.Fragment>
        );
      })}
    </>
  );
};
