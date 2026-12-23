import React from 'react';
import { appear } from '../lib/motion';
import { tokensOf } from '../lib/words';
import { useTheme } from '../theme';
import { Words } from './Words';

const LIGHT_FRAMES = 7;
const FOCUS_FRAMES = 12;
/** A word starts to clear a moment before it is said, so it is already sharp when it is heard. */
const FOCUS_LEAD = 4;

/** The name of a button, drawn like a button. It lights up the moment it is said. */
const Label: React.FC<{ text: string; lit: number }> = ({ text, lit }) => {
  const { stage, colors, radius } = useTheme();
  return (
    <span
      style={{
        display: 'inline-block', padding: '0 .42em', margin: '0 .04em', borderRadius: `${Math.min(radius, 16) / 36}em`, lineHeight: 1.3, whiteSpace: 'nowrap', fontWeight: 600,
        color: `color-mix(in srgb, ${colors.accentInk} ${lit * 100}%, ${stage.ink})`,
        background: `color-mix(in srgb, #fff ${lit * 100}%, rgba(255,255,255,.12))`,
        boxShadow: `inset 0 0 0 2px rgba(255,255,255,${0.34 * (1 - lit)}), 0 6px 22px rgba(0,0,0,${0.3 * lit})`,
        scale: String(1 + 0.05 * Math.sin(Math.PI * lit)),
      }}
    >
      <Words text={text} inline />
    </span>
  );
};

/**
 * Words that keep time with the voice. `follow`: all of them are there from the start and light up as they are said.
 * `focus`: each one comes out of a blur as it is said, like a camera finding its focus. `litAt` is in `tokensOf` order, and a missing one is lit.
 */
export const LitText: React.FC<{ text: string; litAt: number[]; frame: number; mode?: 'follow' | 'focus' }> = ({ text, litAt, frame, mode = 'follow' }) => {
  const { stage } = useTheme();
  return tokensOf(text).map((t, i) => {
    const from = litAt[i];
    const lit = from === undefined ? 1 : appear(frame, from, LIGHT_FRAMES);
    const clear = mode === 'follow' || from === undefined ? 1 : appear(frame, from - FOCUS_LEAD, FOCUS_FRAMES);
    return (
      <React.Fragment key={i}>
        {i > 0 ? ' ' : null}
        <span
          style={{
            // A comma never starts a line on its own, away from its label.
            whiteSpace: t.label === undefined ? undefined : 'nowrap',
            color: mode === 'follow' ? `color-mix(in srgb, ${stage.ink} ${lit * 100}%, ${stage.inkSoft}B0)` : undefined,
            ...(clear < 1 ? { display: 'inline-block', opacity: clear, filter: `blur(${(1 - clear) * 14}px)`, scale: String(1.08 - 0.08 * clear) } : {}),
          }}
        >
          {t.before ? <Words text={t.before} inline /> : null}
          {t.label === undefined ? null : <Label text={t.label} lit={lit} />}
          {t.after}
        </span>
      </React.Fragment>
    );
  });
};
