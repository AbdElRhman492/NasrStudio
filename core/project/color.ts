/** Just enough color math to grow a whole theme out of one brand color. OKLCH keeps the steps even to the eye. */
type Lch = { l: number; c: number; h: number };

const HEX = /^#([0-9a-f]{6})$/i;
const channels = (hex: string): [number, number, number] => {
  const m = HEX.exec(hex);
  if (!m) throw new Error(`Write colors as #RRGGBB, not ${hex}`);
  const n = Number.parseInt(m[1]!, 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fromLinear = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

export const toLch = (hex: string): Lch => {
  const [r, g, b] = channels(hex).map(toLinear) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(A, B), h: Math.atan2(B, A) };
};

const linearRgb = ({ l, c, h }: Lch): [number, number, number] => {
  const [A, B] = [c * Math.cos(h), c * Math.sin(h)];
  const L = (l + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const M = (l - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const S = (l - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
};

/** A color the screen cannot show loses strength until it can, and keeps its hue. */
export const fromLch = (color: Lch): string => {
  let c = color.c;
  const fits = () => linearRgb({ ...color, c }).every((v) => v >= -0.0005 && v <= 1.0005);
  while (c > 0 && !fits()) c = Math.max(0, c - 0.004);
  const hex = linearRgb({ ...color, c }).map((v) => Math.round(Math.min(1, Math.max(0, fromLinear(Math.max(0, v)))) * 255).toString(16).padStart(2, '0'));
  return `#${hex.join('')}`.toUpperCase();
};

const luminance = (hex: string): number => {
  const [r, g, b] = channels(hex).map(toLinear) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG contrast, from 1 to 21. */
export const contrast = (a: string, b: string): number => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
