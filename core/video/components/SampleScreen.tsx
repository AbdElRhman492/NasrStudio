import React from 'react';
import type { Timeline } from '../../schema';
import { SAMPLE_AT, SAMPLE_ROW_STEP, samplePlace, sampleWords, type Place } from '../sample';
import { useTheme } from '../theme';

/** Draws the made-up page at one moment of its recording. */
export const SampleScreen: React.FC<{ timeline: Timeline; srcMs: number }> = ({ timeline, srcMs }) => {
  const { colors, fonts, radius } = useTheme();
  const { dir } = timeline;
  const t = sampleWords(dir);
  const open = srcMs >= SAMPLE_AT.open + 60 && srcMs < SAMPLE_AT.save + 60;
  const saved = srcMs >= SAMPLE_AT.save + 60;
  const typed = Math.round(t.value.length * Math.min(1, Math.max(0, (srcMs - SAMPLE_AT.typeFrom) / (SAMPLE_AT.typeTo - SAMPLE_AT.typeFrom))));
  const at = (name: Place): React.CSSProperties => {
    const r = samplePlace(name, dir);
    return { position: 'absolute', left: r.x, top: r.y, width: r.w, height: r.h, boxSizing: 'border-box' };
  };
  const button: React.CSSProperties = { display: 'grid', placeItems: 'center', background: colors.accent, color: colors.onAccent, borderRadius: Math.min(radius, 22), fontWeight: 600, fontSize: 16 };
  const rows = saved ? [t.value, ...t.rows] : t.rows;
  return (
    <div dir={dir} style={{ position: 'absolute', inset: 0, background: colors.canvas, color: colors.text, fontFamily: fonts.main, fontSize: 16 }}>
      <div style={{ ...at('menu'), background: colors.surface, borderInlineEnd: `1px solid ${colors.border}`, padding: '34px 16px' }}>
        {t.menu.map((m, i) => (
          <div key={m} style={{ padding: '11px 14px', marginBottom: 6, borderRadius: Math.min(radius, 12), background: i === 1 ? colors.accentWash : undefined, color: i === 1 ? colors.accentInk : colors.textSecondary, fontWeight: i === 1 ? 600 : 500 }}>{m}</div>
        ))}
      </div>
      <div style={{ ...at('main'), padding: '32px 40px' }}><div style={{ fontSize: 28, fontWeight: 600, lineHeight: '44px' }}>{t.page}</div></div>
      <div style={{ ...at('add'), ...button }}>{t.add}</div>
      {rows.map((name, i) => (
        <div key={name} style={{ ...at('row'), top: samplePlace('row', dir).y + i * SAMPLE_ROW_STEP, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 20px', background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: radius }}>
          <span style={{ fontWeight: 600 }}>{name}</span>
          <span style={{ fontSize: 14, padding: '3px 11px', borderRadius: 20, background: colors.successWash, color: colors.successInk }}>{t.status}</span>
        </div>
      ))}
      {open ? (
        <>
          <div style={{ position: 'absolute', inset: 0, background: `color-mix(in srgb, ${colors.accentInk} 30%, transparent)` }} />
          <div style={{ ...at('dialog'), background: colors.surface, borderRadius: radius + 4, padding: 28, boxShadow: '0 24px 60px rgba(0,0,0,.25)' }}>
            <div style={{ fontSize: 21, fontWeight: 600 }}>{t.dialog}</div>
            <div style={{ marginTop: 20, fontSize: 15, color: colors.textSecondary }}>{t.name}</div>
          </div>
          <div style={{ ...at('name'), display: 'flex', alignItems: 'center', padding: '0 14px', border: `2px solid ${srcMs >= SAMPLE_AT.typeFrom - 300 ? colors.accent : colors.border}`, borderRadius: Math.min(radius, 12) }}>{t.value.slice(0, typed)}</div>
          <div style={{ ...at('save'), ...button }}>{t.save}</div>
        </>
      ) : null}
    </div>
  );
};
