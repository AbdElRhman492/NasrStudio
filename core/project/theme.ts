import { z } from 'zod';
import type { FontFile, Theme } from '../video/project';
import { contrast, fromLch, toLch } from './color';

const Color = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Write colors as #RRGGBB');
/** Only these two folders are copied into the film. */
const Asset = z.string().regex(/^(brand|fonts)\/(?!.*\.\.)[\w./-]+$/, 'Put the file in `brand/` or `fonts/` inside the project folder');
const LogoSchema = z.strictObject({
  /** From the project folder, like `brand/logo-white.svg`. */
  file: Asset, width: z.number().positive(), height: z.number().positive(), alt: z.string().default(''),
});
const FontFileSchema = z.strictObject({ family: z.string().min(1), weight: z.string().default('400'), file: Asset });

/** Only `accent` is required. Everything else is worked out from it, and anything written here wins. */
export const ThemeFileSchema = z.strictObject({
  $schema: z.string().optional(),
  /** The app's main button color. */
  accent: Color,
  /** The dark color behind the app's screen. Left out, it is a deep shade of the accent. */
  stage: Color.optional(),
  /** The app's own corner radius for cards, in CSS pixels. */
  radius: z.number().min(0).max(40).default(12),
  colors: z.strictObject({
    accentWash: Color, accentInk: Color, onAccent: Color, canvas: Color, surface: Color, border: Color, text: Color, textSecondary: Color,
    success: Color, successWash: Color, successInk: Color, warningWash: Color, warningInk: Color,
  }).partial().default({}),
  stageColors: z.strictObject({ top: Color, deep: Color, glow: Color, ink: Color, inkSoft: Color }).partial().default({}),
  fonts: z.strictObject({
    /** CSS family names. The files below have to define them. */
    main: z.string().min(1).optional(), latin: z.string().min(1).optional(), code: z.string().min(1).optional(),
    files: z.array(FontFileSchema).default([]),
  }).default({ files: [] }),
  /** Both logos stand on the dark stage, so use the light versions. Without them the app's name is set in type. */
  logo: LogoSchema.optional(),
  mark: LogoSchema.optional(),
});
export type ThemeFile = z.infer<typeof ThemeFileSchema>;

/** Where the built-in fonts are inside a film. */
export const STUDIO_FONTS = 'studio-fonts/';
/** Fonts that come with the studio, all under the SIL Open Font License. The names are ours, so an installed font never replaces one quietly. */
const BUILT_IN: FontFile[] = [
  { family: 'Studio Inter', weight: '100 900', file: `${STUDIO_FONTS}Inter-Latin-Variable.woff2` },
  { family: 'Studio Mono', weight: '100 800', file: `${STUDIO_FONTS}JetBrains-Mono-Latin-Variable.woff2` },
  { family: 'Studio Plex Arabic', weight: '400', file: `${STUDIO_FONTS}IBM-Plex-Sans-Arabic-400.ttf` },
  { family: 'Studio Plex Arabic', weight: '500', file: `${STUDIO_FONTS}IBM-Plex-Sans-Arabic-500.ttf` },
  { family: 'Studio Plex Arabic', weight: '600', file: `${STUDIO_FONTS}IBM-Plex-Sans-Arabic-600.ttf` },
];

export const resolveTheme = (t: ThemeFile, dir: 'ltr' | 'rtl'): Theme => {
  const brand = toLch(t.accent);
  const shade = (l: number, c: number) => fromLch({ l, c: Math.min(brand.c, c), h: brand.h });
  const base = toLch(t.stage ?? shade(0.34, 0.11));
  const field = (l: number, c: number) => fromLch({ l, c: Math.min(Math.max(base.c, 0.02), c), h: base.h });
  const text = t.colors.text ?? shade(0.2, 0.02);
  const latin = t.fonts.latin ?? '"Studio Inter"';
  const main = t.fonts.main ?? (dir === 'rtl' ? '"Studio Plex Arabic"' : latin);
  return {
    colors: {
      accent: t.accent, accentWash: shade(0.96, 0.025), accentInk: shade(0.38, 0.14),
      onAccent: contrast('#FFFFFF', t.accent) >= contrast(text, t.accent) ? '#FFFFFF' : text,
      canvas: shade(0.985, 0.004), surface: '#FFFFFF', border: shade(0.88, 0.01), textSecondary: shade(0.5, 0.02),
      success: '#2BA471', successWash: '#E7F6EF', successInk: '#177049', warningWash: '#FBF1E3', warningInk: '#8A5200',
      ...t.colors, text,
    },
    stage: {
      top: t.stage ?? field(0.34, 0.12), deep: field(Math.min(0.21, base.l * 0.62), 0.07), glow: field(Math.min(0.62, base.l + 0.25), 0.15),
      ink: '#FFFFFF', inkSoft: field(0.86, 0.05), ...t.stageColors,
    },
    radius: t.radius,
    fonts: { main: main === latin ? main : `${main}, ${latin}`, latin, code: t.fonts.code ?? '"Studio Mono"', files: [...BUILT_IN, ...t.fonts.files] },
    ...(t.logo ? { logo: t.logo } : {}), ...(t.mark ? { mark: t.mark } : {}),
  };
};

export type ContrastRow = { name: string; ratio: number; needs: number; ok: boolean };

/** Every pair of colors the film puts text on. Large words need 3 to 1, and the caption gets the stricter limit because it is read quickly. */
export const contrastRows = ({ colors, stage }: Theme): ContrastRow[] =>
  ([
    ['caption on the stage', stage.ink, stage.top, 7],
    ['caption on the bottom of the stage', stage.ink, stage.deep, 7],
    ['secondary words on the stage', stage.inkSoft, stage.top, 4.5],
    ['caption on the brightest glow', stage.ink, stage.glow, 3],
    ['button name in a caption', colors.accentInk, '#FFFFFF', 4.5],
    ['callout', colors.onAccent, colors.accent, 4.5],
    ['menu text', colors.text, colors.surface, 7],
    ['draft badge', colors.warningInk, colors.warningWash, 4.5],
  ] as const).map(([name, front, back, needs]) => {
    const ratio = contrast(front, back);
    return { name, ratio, needs, ok: ratio >= needs };
  });
