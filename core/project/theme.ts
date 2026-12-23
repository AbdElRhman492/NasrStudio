import { z } from 'zod';
import type { FontFile, Theme } from '../video/project';
import { contrast, fromLch, toLch } from './color';
import { IDENTITY } from './identity';

const Color = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Write colors as #RRGGBB');
/** Only these two folders are copied into the film. */
const Asset = z.string().regex(/^(brand|fonts)\/(?!.*\.\.)[\w./-]+$/, 'Put the file in `brand/` or `fonts/` inside the project folder');
const LogoSchema = z.strictObject({
  /** From the project folder, like `brand/logo-white.svg`. */
  file: Asset, width: z.number().positive(), height: z.number().positive(), alt: z.string().default(''),
});
const FontFileSchema = z.strictObject({ family: z.string().min(1), weight: z.string().default('400'), file: Asset });

/** Nothing is required: an empty file has the studio's own look. One `accent` is enough to change all of it, and anything written here wins. */
export const ThemeFileSchema = z.strictObject({
  $schema: z.string().optional(),
  /** The app's main button color. Left out, it is the studio's own blue. */
  accent: Color.default(IDENTITY.blue),
  /** The color behind the app's screen. Left out, it is white with a breath of the accent. A dark color works too: the words on it turn white. */
  stage: Color.optional(),
  /** The app's own corner radius for cards, in CSS pixels. */
  radius: z.number().min(0).max(40).default(12),
  colors: z.strictObject({
    accentWash: Color, accentInk: Color, onAccent: Color, canvas: Color, surface: Color, border: Color, text: Color, textSecondary: Color,
    success: Color, successWash: Color, successInk: Color, warningWash: Color, warningInk: Color,
  }).partial().default({}),
  stageColors: z.strictObject({ top: Color, deep: Color, glow: Color, ink: Color, inkSoft: Color, line: Color }).partial().default({}),
  fonts: z.strictObject({
    /** CSS family names. The files below have to define them. */
    main: z.string().min(1).optional(), latin: z.string().min(1).optional(), code: z.string().min(1).optional(),
    files: z.array(FontFileSchema).default([]),
  }).default({ files: [] }),
  /** Both logos stand on the stage, so use the versions for a white background, or the light ones when `stage` is dark. Without them the app's name is set in type. */
  logo: LogoSchema.optional(),
  mark: LogoSchema.optional(),
  /** The small signs of the opening and the ending: stars, dots, and the dashed way from the question to the screen. They take the color of your frames. */
  signs: z.boolean().default(true),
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

/** Red, orange, yellow and grey do not say "it worked", so a brand in one of these borrows the studio's blue for that moment. */
const saysDone = (accent: string): boolean => {
  const { c, h } = toLch(accent);
  const degrees = ((h * 180) / Math.PI + 360) % 360;
  return c >= 0.05 && degrees > 115 && degrees < 340;
};

export const resolveTheme = (t: ThemeFile, dir: 'ltr' | 'rtl'): Theme => {
  const brand = toLch(t.accent);
  const shade = (l: number, c: number) => fromLch({ l, c: Math.min(brand.c, c), h: brand.h });
  const text = t.colors.text ?? shade(0.2, 0.02);
  const top = t.stageColors.top ?? t.stage ?? shade(0.995, 0.004);
  const light = contrast(text, top) >= contrast('#FFFFFF', top);
  const base = toLch(top);
  // A stage without a color of its own takes the hue of the brand.
  const hue = base.c < 0.02 ? brand : base;
  const field = (l: number, c: number) => fromLch({ l, c: Math.min(Math.max(hue.c, 0.02), c), h: hue.h });
  const accentInk = t.colors.accentInk ?? shade(0.38, 0.14);
  const success = saysDone(t.accent) ? t.accent : IDENTITY.blue;
  const done = toLch(success);
  const doneShade = (l: number, c: number) => fromLch({ l, c: Math.min(done.c, c), h: done.h });
  const latin = t.fonts.latin ?? '"Studio Inter"';
  const main = t.fonts.main ?? (dir === 'rtl' ? '"Studio Plex Arabic"' : latin);
  return {
    colors: {
      accent: t.accent, accentWash: shade(0.96, 0.025), accentInk,
      onAccent: contrast('#FFFFFF', t.accent) >= contrast(text, t.accent) ? '#FFFFFF' : text,
      canvas: shade(0.985, 0.004), surface: '#FFFFFF', border: shade(0.88, 0.01), textSecondary: shade(0.5, 0.02),
      success, successWash: doneShade(0.96, 0.025), successInk: doneShade(0.38, 0.14), warningWash: '#FBF1E3', warningInk: '#8A5200',
      ...t.colors, text,
    },
    stage: {
      light,
      ...(light
        ? {
            deep: field(base.l - 0.04, 0.032), glow: field(base.l - 0.06, 0.055), ink: text, inkSoft: field(0.44, 0.07),
            // A pale brand color disappears on white, so its darker shade draws the frames.
            line: contrast(t.accent, top) >= 3 ? t.accent : accentInk,
          }
        : { deep: field(Math.min(0.21, base.l * 0.62), 0.07), glow: field(Math.min(0.62, base.l + 0.25), 0.15), ink: '#FFFFFF', inkSoft: field(0.86, 0.05), line: '#FFFFFF' }),
      ...t.stageColors, top,
    },
    radius: t.radius, signs: t.signs,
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
    ['button name in a caption', colors.accentInk, stage.light ? colors.accentWash : '#FFFFFF', 4.5],
    ['callout', colors.onAccent, colors.accent, 4.5],
    ['menu text', colors.text, colors.surface, 7],
    ['draft badge', colors.warningInk, colors.warningWash, 4.5],
  ] as const).map(([name, front, back, needs]) => {
    const ratio = contrast(front, back);
    return { name, ratio, needs, ok: ratio >= needs };
  });
