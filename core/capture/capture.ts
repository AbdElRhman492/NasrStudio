import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from 'playwright';
import { assertReplaceable, emptyDir, remove, replaceFile, shown, writeJson, writeText } from '../files';
import { pickLabels } from '../labels';
import { loadLabels, revisionOf, type Project } from '../project/load';
import { EventsSchema, namedStep, scenarioKeys, type Dictionary, type EventsDoc, type Scenario } from '../schema';
import { goQuietly, openApp, type OpenApp } from './open';
import { exactlyOne, findTarget, firstLine } from './page-tools';
import { outputSize, startRecording, type Recording } from './recorder';
import { FILM, REHEARSAL, checkProof, listenToPointer, runSteps, type Pointer } from './steps';

const SETTLE_MS = 500;
const OPEN_MS = 45_000;
/** A storyboard zooms in on these pictures, and at their normal size the words would turn soft. */
const MOMENT_SCALE = 2;

export type CaptureResult = { events: EventsDoc; recording: Recording };
export type Rehearsal = { pictures: string[]; labels: Dictionary; revision?: string };

const picture = (page: Page, file: string) => page.screenshot({ path: file, scale: 'css' }).then(() => true, () => false);

/** Everything a take has in common with a rehearsal, up to the moment the first step can begin. */
const enter = async (o: { scenario: Scenario; project: Project; dir: string; args?: string[]; sharpness?: number }) => {
  const { scenario, project, dir } = o;
  const closed = project.adapter.closed?.();
  if (closed) throw new Error(`Filming is closed for this project: ${closed}`);
  mkdirSync(dir, { recursive: true });
  const failure = join(dir, 'failure.png');
  remove(failure);
  const labels = pickLabels(await loadLabels(project), scenarioKeys(scenario), scenario.values);
  let pointer: Pointer | undefined;
  const app = await openApp({ project, viewport: scenario.viewport, as: scenario.as, browserArgs: o.args, sharpness: o.sharpness, beforePages: async (page) => { pointer = await listenToPointer(page); } });
  const explain = async (err: unknown): Promise<Error> => {
    const saved = await picture(app.page, failure);
    return new Error(`${err instanceof Error ? err.message : String(err)}${saved ? `\nWhat the screen looked like: ${shown(failure)}` : ''}`);
  };
  try {
    await goQuietly(app, scenario.startPath);
    const first = namedStep(scenario.steps[0]!, labels);
    // The app's own loading sign stays out of the film.
    if ('target' in first) await findTarget(app.page, first.target, OPEN_MS);
    return { app, labels, pointer: pointer!, explain };
  } catch (err) {
    const why = await explain(new Error(`The first page is not ready: ${firstLine(err)}`));
    await app.close();
    throw why;
  }
};

/** The result has to survive a fresh page load, which proves the app saved it and did not only draw it. */
const checkSaved = async (app: OpenApp, scenario: Scenario, project: Project, labels: Dictionary) => {
  if (!scenario.proof.afterReload) return;
  await app.page.reload({ waitUntil: 'load' });
  const again = await checkProof(app.page, scenario, labels, project.adapter.proofs ?? {});
  if (!again.passed) throw new Error(`The result was gone after reloading the page. Found ${JSON.stringify(again.actual)}`);
};

/** Records an episode into `dir`. If anything goes wrong, the old recording stays exactly where it was. */
export const capture = async (o: { scenario: Scenario; project: Project; dir: string }): Promise<CaptureResult> => {
  const { scenario, project, dir } = o;
  const { width, height } = scenario.viewport;
  const out = outputSize(scenario.viewport);
  const raw = join(dir, 'raw');
  const file = join(raw, 'screen.mp4');
  assertReplaceable(file);
  // This flag sets the scale. `deviceScaleFactor` records at 1080 even when 4K is asked for.
  const { app, labels, pointer, explain } = await enter({ scenario, project, dir: raw, args: [`--force-device-scale-factor=${out.scale}`, '--hide-scrollbars'] });
  try {
    await app.page.waitForTimeout(SETTLE_MS);
    const recorder = await startRecording(app.page, { dir: raw, width: out.width, height: out.height });
    const temp = join(raw, 'screen.new.mp4');
    try {
      const events = await runSteps(scenario, {
        page: app.page, viewport: { width, height }, labels, pace: FILM, pointer, toVideoMs: recorder.toVideoMs, checkHost: app.assertStillAllowed, proofs: project.adapter.proofs ?? {},
      });
      const recording = await recorder.finish(temp);
      await checkSaved(app, scenario, project, labels);
      const revision = await revisionOf(project);
      const doc = EventsSchema.parse({
        schemaVersion: 1, episodeId: scenario.id, source: 'capture', viewport: scenario.viewport,
        screen: { kind: 'video', file: 'raw/screen.mp4', durationMs: recording.durationMs },
        capturedAt: new Date().toISOString(), ...(revision ? { revision } : {}), labels, events,
      });
      await replaceFile(temp, file);
      writeJson(join(dir, 'events.json'), doc);
      return { events: doc, recording: { ...recording, file } };
    } catch (err) {
      const why = await explain(err);
      await recorder.discard();
      remove(temp);
      throw why;
    }
  } finally {
    await app.close();
  }
};

/**
 * Runs every step for real, quickly and without filming. It keeps one picture of each scene to look at, and in `rehearsal/events.json`
 * the same facts a recording would have, over pictures instead of a video. The storyboard is drawn from those.
 */
export const rehearse = async (o: { scenario: Scenario; project: Project; dir: string }): Promise<Rehearsal> => {
  const { scenario, project } = o;
  const dir = join(o.dir, 'rehearsal');
  const moments = join(dir, 'moments');
  const facts = join(dir, 'events.json');
  // Pictures and facts belong together, so nothing of an older rehearsal stays when this one stops half way.
  remove(facts);
  emptyDir(moments);
  const { app, labels, pointer, explain } = await enter({ scenario, project, dir, sharpness: MOMENT_SCALE });
  const pictures: string[] = [];
  const screens: { file: string; atMs: number }[] = [];
  const started = Date.now();
  try {
    const events = await runSteps(scenario, {
      page: app.page, viewport: scenario.viewport, labels, pace: REHEARSAL, pointer, toVideoMs: (ms) => ms - started, checkHost: app.assertStillAllowed, proofs: project.adapter.proofs ?? {},
      onScene: async (id) => {
        const file = join(dir, `${String(pictures.length + 1).padStart(2, '0')}-${id}.png`);
        if (await picture(app.page, file)) pictures.push(file);
      },
      onMoment: async (atMs) => {
        const name = `${String(screens.length + 1).padStart(3, '0')}.png`;
        // A dialog that is still fading in would look broken in a picture, so animations are shown at their end.
        await app.page.screenshot({ path: join(moments, name), animations: 'disabled' });
        screens.push({ file: `rehearsal/moments/${name}`, atMs });
      },
    });
    await checkSaved(app, scenario, project, labels);
    const revision = await revisionOf(project);
    writeJson(facts, EventsSchema.parse({
      schemaVersion: 1, episodeId: scenario.id, source: 'rehearsal', viewport: scenario.viewport, screen: { kind: 'pictures', pictures: screens },
      capturedAt: new Date().toISOString(), ...(revision ? { revision } : {}), labels, events,
    }));
    return { pictures, labels, ...(revision ? { revision } : {}) };
  } catch (err) {
    throw await explain(err);
  } finally {
    await app.close();
  }
};

/** Long enough for a dialog or a list to finish opening. */
const OPENS_MS = 600;

/** What is on one page: the names a script may use, and a picture. This is how button names are learned instead of guessed. */
export const lookAt = async (o: { project: Project; path: string; as?: string; /** Buttons to press first, in order, to see what they open. */ open?: string[]; dir: string }): Promise<{ outline: string; picture: string; text: string }> => {
  const app = await openApp({ project: o.project, as: o.as });
  try {
    await goQuietly(app, o.path);
    for (const pressed of o.open ?? []) {
      const roles = ['button', 'link', 'tab', 'combobox', 'menuitem'] as const;
      const any = roles.slice(1).reduce((all, role) => all.or(app.page.getByRole(role, { name: pressed, exact: true })), app.page.getByRole('button', { name: pressed, exact: true }));
      await (await exactlyOne(any, `something to press called "${pressed}"`)).click();
      await app.page.waitForTimeout(OPENS_MS);
      app.assertStillAllowed();
    }
    mkdirSync(o.dir, { recursive: true });
    const name = [o.path, ...(o.open ?? [])].join('-').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home';
    const outline = await app.page.locator('body').ariaSnapshot();
    const [image, text] = [join(o.dir, `${name}.png`), join(o.dir, `${name}.txt`)];
    await app.page.screenshot({ path: image });
    writeText(text, `${outline}\n`);
    return { outline, picture: image, text };
  } finally {
    await app.close();
  }
};
