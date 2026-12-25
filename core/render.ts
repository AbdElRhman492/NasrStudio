import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { openBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { prepareBundle } from './bundle';
import { CACHE, assertReplaceable, fileHash, outputFile, remove, shown, timelineFile, writeJson, type Cut } from './files';
import { assertRoomToWork } from './preflight';
import type { Project } from './project/load';
import { likeness } from './qa/ffmpeg';
import type { Timeline } from './schema';
import { addSound, type SoundReport } from './sound/soundtrack';
import { cardSettings, drawFilm, type Draw } from './speed';
import { EPISODE_ID } from './video/ids';
import { noSpeech, type NarrationRun } from './voice/narration';

const CRF = 18;

export type RenderReport = {
  file: string; seconds: number; frames: number; sizeMb: number; videoSeconds: number; crf: number;
  /** The exact timeline this film was made from. */
  timelineHash: string;
  /** Missing in the silent cut. */
  sound?: SoundReport;
};

const reportFile = (video: string) => video.replace(/\.mp4$/, '.render.json');

export const readRenderReport = (video: string): RenderReport | null =>
  existsSync(reportFile(video)) ? (JSON.parse(readFileSync(reportFile(video), 'utf8')) as RenderReport) : null;

/** The picture is rendered without sound, and the mix is laid under it afterwards. Changing the sound never touches the picture. */
export const renderVideo = async (o: { id: string; project: Project; timeline: Timeline; cut: Cut; voice?: NarrationRun }): Promise<RenderReport> => {
  const { id, project, timeline, cut } = o;
  if (cut === 'voiced' && !o.voice) throw new Error('A voiced film needs its speech first');
  assertRoomToWork();
  const file = outputFile(id, cut);
  assertReplaceable(file);
  const started = performance.now();
  const serveUrl = await prepareBundle(id, project, timeline);
  const inputProps = { look: project.look, timeline };
  const composition = await selectComposition({ serveUrl, id: EPISODE_ID, inputProps });
  const picture = cut === 'silent' ? file : join(CACHE, `${id}-picture.mp4`);
  mkdirSync(dirname(file), { recursive: true });

  const draw: Draw = async (way, out, frameRange, onTenth) => {
    let last = -1;
    await renderMedia({
      serveUrl, composition, inputProps, outputLocation: out, ...(frameRange ? { frameRange } : {}),
      codec: 'h264', crf: CRF, pixelFormat: 'yuv420p', colorSpace: 'bt709', imageFormat: 'jpeg', jpegQuality: 95,
      muted: true, concurrency: way.tabs, overwrite: true, ...cardSettings(way),
      onProgress: ({ progress }) => {
        const tenth = Math.floor(progress * 10);
        if (tenth > last) onTenth?.((last = tenth));
      },
    });
  };
  await drawFilm({ draw, out: picture, frames: composition.durationInFrames, likeness, onTenth: (tenth) => console.log(`render ${tenth * 10}%`) });

  let sound: SoundReport | undefined;
  if (cut !== 'silent') {
    sound = await addSound({ picture, timeline, voice: cut === 'voiced' ? o.voice! : noSpeech(id), out: file });
    remove(picture);
  }

  const report: RenderReport = {
    file, seconds: Math.round((performance.now() - started) / 100) / 10, frames: composition.durationInFrames,
    sizeMb: Math.round((statSync(file).size / 1e6) * 100) / 100, videoSeconds: composition.durationInFrames / composition.fps, crf: CRF,
    timelineHash: fileHash(timelineFile(id, cut)), ...(sound ? { sound } : {}),
  };
  writeJson(reportFile(file), { ...report, file: shown(file) });
  return report;
};

/** Single pictures of a film that does not exist yet. */
export const renderPictures = async (o: { name: string; project: Project; timeline: Timeline; shots: { frame: number; file: string }[] }): Promise<void> => {
  const serveUrl = await prepareBundle(o.name, o.project, o.timeline);
  const inputProps = { look: o.project.look, timeline: o.timeline };
  // One browser for all of them. Opening a new one for each picture takes longer than drawing it.
  const browser = await openBrowser('chrome');
  try {
    const composition = await selectComposition({ serveUrl, id: EPISODE_ID, inputProps, puppeteerInstance: browser });
    for (const { frame, file } of o.shots) {
      mkdirSync(dirname(file), { recursive: true });
      await renderStill({ serveUrl, composition, inputProps, frame, output: file, imageFormat: 'png', puppeteerInstance: browser });
    }
  } finally {
    await browser.close({ silent: true });
  }
};
