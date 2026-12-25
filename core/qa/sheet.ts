import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launchBrowser } from '../browser';
import { CACHE, emptyDir } from '../files';
import type { Timeline } from '../schema';
import { extractFrame } from './ffmpeg';

export type Shot = { frame: number; label: string };

const KIND = { intro: 'Intro', question: 'Question', step: 'Step', proof: 'Proof', outro: 'Ending' } as const;
const THUMB_WIDTH = 760;
/** Pictures taken out of the film at the same time. */
const AT_ONCE = 4;

/** Every moment where something could look wrong: each press, each open menu, and the middle and end of every scene. */
export const shotsOf = (t: Timeline): Shot[] =>
  t.scenes.flatMap((s) => {
    const name = s.kind === 'step' ? `${KIND.step} ${s.index} of ${s.total}` : KIND[s.kind];
    const inside = (f: number) => f >= s.from && f < s.from + s.duration;
    const shots = [
      { frame: s.from + Math.floor(s.duration / 2), label: `${name}, middle` },
      ...t.clicks.filter((c) => inside(c.frame)).map((c) => ({ frame: c.frame, label: `${name}, press` })),
      ...t.selects.filter((x) => inside(x.from)).map((x) => ({ frame: x.chooseFrame - 2, label: `${name}, menu open` })),
      ...(s.kind === 'intro' || s.kind === 'question' ? [] : [{ frame: s.from + s.duration - 12, label: `${name}, end` }]),
    ];
    return shots.sort((a, b) => a.frame - b.frame);
  });

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export type Picture = { file: string; label: string };

/** All the pictures on one page, so a person or an agent can look at the whole film at once. */
export const pictureSheet = async (o: { pictures: Picture[]; title: string; out: string; columns?: number; /** The way the pictures are read. */ dir?: 'ltr' | 'rtl' }): Promise<void> => {
  const columns = Math.min(o.columns ?? 3, o.pictures.length);
  const cells = o.pictures.map(({ file, label }) => {
    const type = file.endsWith('.png') ? 'png' : 'jpeg';
    return `<figure><img src="data:image/${type};base64,${readFileSync(file, 'base64')}"><figcaption><bdi>${escape(label)}</bdi></figcaption></figure>`;
  });
  const html = `<!doctype html><html lang="en" dir="${o.dir ?? 'ltr'}"><meta charset="utf-8"><style>
    body{margin:24px;font:18px system-ui;background:#fff;color:#111}h1{font-size:26px;margin:0 0 16px}
    main{display:grid;grid-template-columns:repeat(${columns},${THUMB_WIDTH}px);gap:18px}figure{margin:0}
    img{width:100%;display:block;border:1px solid #bbb}figcaption{padding:6px 2px}</style>
    <h1>${escape(o.title)}</h1><main>${cells.join('')}</main></html>`;
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: columns * (THUMB_WIDTH + 18) + 30, height: 900 } });
    await page.setContent(html, { waitUntil: 'load' });
    await page.screenshot({ path: o.out, type: 'jpeg', quality: 88, fullPage: true });
  } finally {
    await browser.close();
  }
};

export const contactSheet = async (o: { video: string; shots: Shot[]; title: string; fps: number; out: string }): Promise<void> => {
  const dir = join(CACHE, 'sheet');
  emptyDir(dir);
  const pictures = o.shots.map((shot, i): Picture & { frame: number } => ({
    file: join(dir, `${i}.jpg`), frame: shot.frame, label: `${shot.label} (${(shot.frame / o.fps).toFixed(1)}s, frame ${shot.frame})`,
  }));
  const waiting = [...pictures];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) await extractFrame(o.video, next.frame, o.fps, next.file, THUMB_WIDTH);
  }));
  await pictureSheet({ pictures, title: `${o.title}: ${pictures.length} moments`, out: o.out });
};
