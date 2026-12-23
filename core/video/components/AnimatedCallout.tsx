import React from 'react';
import type { Timeline } from '../../schema';
import { appear, vanish } from '../lib/motion';
import { useTheme } from '../theme';
import { Words } from './Words';

export const AnimatedCallout: React.FC<{ timeline: Timeline; frame: number }> = ({ timeline, frame }) => {
  const { colors, fonts, radius } = useTheme();
  const c = timeline.callouts.find((x) => frame >= x.from && frame < x.from + x.duration);
  if (!c) return null;
  const p = appear(frame, c.from, 14);
  // It rises from the side of the element it explains, so the eye knows which one it belongs to.
  const side = c.rect.y >= c.target.y ? -1 : 1;
  return (
    <div
      dir={timeline.dir}
      style={{
        position: 'absolute', left: c.rect.x, top: c.rect.y, width: c.rect.w, height: c.rect.h, boxSizing: 'border-box',
        display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: Math.min(radius, 14),
        background: colors.accent, color: colors.onAccent, fontFamily: fonts.main, fontSize: 24, fontWeight: 600,
        opacity: Math.min(p, vanish(frame, c.from + c.duration, 5)), scale: String(0.96 + p * 0.04), translate: `0 ${(1 - p) * 10 * side}px`, whiteSpace: 'nowrap',
      }}
    >
      <span><Words text={c.text} /></span>
    </div>
  );
};
