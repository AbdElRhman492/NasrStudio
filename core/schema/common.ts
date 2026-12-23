import { z } from 'zod';

/** Where an element sits on the page, in CSS pixels. It only ever comes from a recording. Nobody types it. */
export const RectSchema = z.strictObject({
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
});
export type Rect = z.infer<typeof RectSchema>;

export const IdSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, digits and dashes, like "add-a-product"');

/** The path of a file. Written with `\` on Windows, it is kept with `/`, so the same project works on every computer. */
export const FilePathSchema = z.string().min(1).overwrite((file) => file.replaceAll('\\', '/'));

export const ViewportSchema = z.strictObject({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /** Pixels recorded per CSS pixel. 1280x720 at 3 gives a 4K recording, so a close-up stays sharp. */
  scale: z.number().positive(),
});
export type Viewport = z.infer<typeof ViewportSchema>;
export const DEFAULT_VIEWPORT: Viewport = { width: 1280, height: 720, scale: 3 };
