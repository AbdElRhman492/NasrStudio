import React from 'react';
import type { Timeline } from '../../schema';
import { cursorAt } from '../lib/camera';
import { containsPoint, selectMenuLayout } from '../lib/geometry';
import { appear, vanish } from '../lib/motion';
import { useTheme } from '../theme';

/**
 * A native <select> list is drawn by the operating system, not by the page, so it never shows up in a recording.
 * It is drawn here from the options that were recorded.
 */
export const SelectMenu: React.FC<{ timeline: Timeline; frame: number }> = ({ timeline, frame }) => {
  const { colors, fonts, radius } = useTheme();
  const s = timeline.selects.find((x) => frame >= x.from && frame < x.from + x.duration);
  if (!s) return null;
  const { menu, rows } = selectMenuLayout(s.rect, s.options.length, timeline.viewport);
  const pointer = cursorAt(timeline, frame);
  const p = appear(frame, s.from, 9);
  const opacity = Math.min(p, vanish(frame, s.from + s.duration, 3));
  return (
    <div
      dir={timeline.dir}
      style={{
        position: 'absolute', left: menu.x, top: menu.y, width: menu.w, height: menu.h, boxSizing: 'border-box',
        background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: Math.min(radius, 12), opacity, translate: `0 ${(p - 1) * 8}px`,
        boxShadow: '0 12px 32px rgba(17,20,26,.18)', fontFamily: fonts.main, fontSize: 15, color: colors.text,
      }}
    >
      {rows.map((row, i) => {
        const chosen = i === s.chosenIndex && frame >= s.chooseFrame;
        const hover = containsPoint(row, pointer);
        return (
          <div
            key={i}
            style={{
              position: 'absolute', left: row.x - menu.x - 1, top: row.y - menu.y - 1, width: row.w, height: row.h,
              boxSizing: 'border-box', display: 'flex', alignItems: 'center', padding: '0 12px', borderRadius: 6,
              background: chosen ? colors.accent : hover ? colors.accentWash : 'transparent',
              color: chosen ? colors.onAccent : hover ? colors.accentInk : colors.text,
            }}
          >
            {s.options[i]}
          </div>
        );
      })}
    </div>
  );
};
