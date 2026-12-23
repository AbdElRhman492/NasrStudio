import {
  isAction, plainText, resolveText, sceneGroups, scenarioKeys,
  type ActionEvent, type EventsDoc, type Rect, type Scenario, type Step, type StudioEvent, type Timeline, type View,
} from '../../schema';
import { FULL_VIEW, center, contains, fitView, placeCallout, restPoint, selectMenuLayout, union, viewRect, type Page } from './geometry';
import { viewAt } from './camera';
import { saidAt, tokensOf, wordStarts } from './words';
import { cameraMoveMs, cursorMoveMs } from './motion';
import {
  AUDIO_TAIL_MS, CAMERA_REST_MS, CAMERA_WANTS_REST_MS, CURSOR_PAUSE_MS, FPS, LONG_ACTION_MS, LONG_ACTION_RATE, MAX_RATE, WAIT_SHOWN_MS, PRESS_MS, RIPPLE_MS, SELECT_OPEN_MS, SETTLE_MS,
  framesToMs, msToFrames, readingMs, sceneDurationMs,
} from './timing';

const INTRO_MS = 1800;
/** Without a voice, words appear one after another at this distance. */
const SILENT_WORD_FRAMES = 3;
const QUESTION_MIN_MS = 2400;
const PROOF_MIN_MS = 3000;
const OUTRO_MS = 2400;
const PROOF_HOLD_MS = 1200;
/** A smaller zoom than this does not make the text noticeably bigger, and it cuts the edges of the screen. */
const PROOF_MIN_ZOOM = 1.25;
const MENU_LOOK_MS = 300;
/** The light gets there a little before the cursor, so the eye arrives first. */
const POINT_LIGHT_LEAD_MS = 250;
/** What is pointed at stays lit long enough to be read. */
const POINT_LIGHT_MS = 1000;
/** When the words are longer than the movement, a menu stays open up to this much longer. */
const MENU_EXTRA_LOOK_MS = 400;
/** And if there is still time left, the hand slows down by this share at most. Slower than that looks unsure. */
const CALM_HAND = 0.5;
const CALLOUT_SIZE = { charWidth: 13, padding: 40, height: 56 };
/** The cursor sets off while the camera is still moving. Two separate moves look like commands in a queue. */
const CURSOR_JOINS_CAMERA_AT = 0.3;
/** The hand reaches a field this long after its words begin, so the name is being said as it arrives. */
const SAID_BEFORE_PRESS_MS = 500;
/** The cut is a little before the first letter, so a soft one is not swallowed. */
const BEFORE_WORD_MS = 40;
/** When the screen first appears, the eye needs a moment to find its place before anything moves. */
const FIRST_LOOK_MS = 400;

export type BuildInput = {
  scenario: Scenario;
  events: EventsDoc;
  projectId: string;
  inputsHash: string;
  dir: 'ltr' | 'rtl';
  /** What the film says at the proof when the script does not. */
  doneText: string;
  /** How long the voice takes for each scene, by its id, plus `question`, `proof` and `outro`. Empty without a voice. */
  audioMs?: Record<string, number>;
  /** Where each part of a scene's sentence starts in its audio. Empty when the pauses are not clear. */
  phrasesMs?: Record<string, number[]>;
};

type Point = { x: number; y: number };
/** A piece of a scene's sentence, and how many steps happen with it. `frames` is its length on screen. */
type Words = { startMs: number; durationMs?: number; frames: number; steps: number };
/** The part of the sentence that belongs to one step, counted from the start of the sentence. */
type Phrase = { startMs: number; endMs: number };
/** A step's place in its scene. `part` is its number inside its piece of words, from zero. `split` means the words are cut up and wait for the hand. */
type InScene = {
  id: string; index: number; caption: string; first: boolean; last: boolean; words: Words; part: number;
  split: boolean; phrase?: Phrase; rect?: Rect;
};
type Result = Extract<StudioEvent, { type: 'result' }>;
type Proof = Extract<StudioEvent, { type: 'proof' }>;

/** Everything a step has to show: the element and its label, and the whole menu if one is going to open. */
const placeOf = (a: ActionEvent, page: Page): Rect | undefined =>
  a.rect && union(union(a.rect, a.labelRect), a.select && selectMenuLayout(a.rect, a.select.options.length, page).menu);
/** The target is visible and not stuck to the edge, so the camera has no reason to move. */
const roomy = (r: Rect): Rect => ({ x: r.x - 20, y: r.y - 20, w: r.w + 40, h: r.h + 40 });

const sameView = (a: View, b: View): boolean => Math.abs(a.zoom - b.zoom) < 0.02 && Math.hypot(a.cx - b.cx, a.cy - b.cy) < 40;

const readEvents = ({ scenario, events }: BuildInput) => {
  const actions = events.events.filter(isAction);
  const pairs = scenario.steps.map((step, i) => {
    const action = actions[i];
    const result = events.events.find((e): e is Result => e.type === 'result' && e.stepId === step.id);
    if (action?.stepId !== step.id || !result) throw new Error(`Step ${step.id} is not in the recording at this point. Record the episode again`);
    if (action.type !== step.action) throw new Error(`Step ${step.id} was recorded as ${action.type}, and the script says ${step.action}`);
    return { step, action, result };
  });
  if (actions.length !== pairs.length) throw new Error('The recording has steps the script does not');
  const proof = events.events.find((e): e is Proof => e.type === 'proof');
  if (!proof?.passed) throw new Error('The proof did not pass, so there is no film');
  const missing = scenarioKeys(scenario).filter((k) => events.labels[k] === undefined);
  if (missing.length > 0) throw new Error(`Dictionary keys missing from the recording: ${missing.join(', ')}`);
  return { pairs, proof };
};

/**
 * Turns a script and a recording into frames. A pure function: the same input always gives the same film.
 *
 * Every step runs like this: cursor and camera together, press, the screen answers, and straight on to the next one.
 * When the words are longer than the movement, the movement gets the extra time first. The picture only holds for what is left.
 */
export const buildTimeline = (input: BuildInput): { timeline: Timeline; warnings: string[] } => {
  const { scenario, events, audioMs = {}, phrasesMs = {} } = input;
  const { pairs, proof } = readEvents(input);
  const page = { width: events.viewport.width, height: events.viewport.height };
  const text = (s: string) => resolveText(s, events.labels);
  const warnings: string[] = [];

  const scenes: Timeline['scenes'] = [];
  const segments: Timeline['segments'] = [];
  const captions: Timeline['captions'] = [];
  const cursor: Timeline['cursor'] = [];
  const clicks: Timeline['clicks'] = [];
  const typing: Timeline['typing'] = [];
  const narration: Timeline['narration'] = [];
  const cues: Timeline['cues'] = [];
  const camera: Timeline['camera'] = [];
  const spotlights: Timeline['spotlights'] = [];
  const selects: Timeline['selects'] = [];
  const callouts: Timeline['callouts'] = [];
  const groups = sceneGroups(scenario);

  let t = 0;
  /** The first frame of the piece of words being said now. */
  let saidFrom = 0;
  let src = Math.max(0, pairs[0]!.action.atMs - 500);
  let pos = { x: page.width / 2, y: page.height * 0.7 };
  let view: View = FULL_VIEW(page);
  let cameraStopped = Number.NEGATIVE_INFINITY;
  let dialog: Rect | undefined;

  const pause = msToFrames(CURSOR_PAUSE_MS);
  const justBefore = (ms: number) => Math.max(0, ms - framesToMs(1));

  const hold = (frames: number, srcMs: number) => {
    if (frames <= 0) return;
    segments.push({ from: t, duration: frames, srcMs, rate: 0 });
    t += frames;
  };
  const speak = (sceneId: string, from: number) => {
    const durationMs = audioMs[sceneId];
    if (durationMs !== undefined) narration.push({ sceneId, from, startMs: 0, durationMs });
  };
  const playFrames = (fromMs: number, toMs: number, inFull = false) => {
    const ms = Math.max(0, toMs - fromMs);
    const rate = ms > LONG_ACTION_MS && !inFull ? LONG_ACTION_RATE : 1;
    return { rate, frames: msToFrames(ms / rate) };
  };
  const playAt = ({ rate, frames }: { rate: number; frames: number }, fromMs: number, toMs: number) => {
    if (frames > 0) segments.push({ from: t, duration: frames, srcMs: fromMs, rate });
    t += frames;
    src = Math.max(src, toMs);
  };
  const play = (fromMs: number, toMs: number, inFull = false) => playAt(playFrames(fromMs, toMs, inFull), fromMs, toMs);
  /** From the last action until the screen has answered and settled. A quick answer plays at its own speed, a slow one is sped up. */
  const answerParts = (actedMs: number, resultMs: number, settledMs: number) => {
    const waitMs = resultMs - actedMs;
    if (waitMs <= WAIT_SHOWN_MS) return [{ fromMs: actedMs, toMs: settledMs, ...playFrames(actedMs, settledMs) }];
    const rate = Math.min(MAX_RATE, waitMs / WAIT_SHOWN_MS);
    return [
      { fromMs: actedMs, toMs: resultMs, rate, frames: msToFrames(waitMs / rate) },
      { fromMs: resultMs, toMs: settledMs, ...playFrames(resultMs, settledMs) },
    ];
  };
  const moveCamera = (from: number, next: View, trigger: 'action' | 'result'): number => {
    const duration = msToFrames(cameraMoveMs(view, next, page));
    camera.push({ from, duration, view: next, trigger });
    view = next;
    cameraStopped = from + duration;
    return duration;
  };
  /** Rounding to the nearest frame could cut into the 300ms after a sentence, so sound is rounded up. */
  const soundFrames = (d: { audioMs?: number; readingMs: number; minMs: number }) =>
    Math.max(msToFrames(sceneDurationMs(d)), d.audioMs === undefined ? 0 : Math.ceil(((d.audioMs + AUDIO_TAIL_MS) / 1000) * FPS - 1e-6));
  const keyFrames = (action: ActionEvent, pressAt: number, rate: number) => {
    const first = action.typingFromMs ?? action.atMs;
    const n = [...action.text!].length;
    return Array.from({ length: n }, (_, i) => pressAt + msToFrames((first - action.atMs + (i * (action.endMs! - first)) / n) / rate));
  };
  const cameraRested = (ms: number) => cameraStopped + msToFrames(ms);
  const cursorFrames = (from: Point, to: Point, target: Rect) =>
    msToFrames(cursorMoveMs(Math.hypot(to.x - from.x, to.y - from.y), Math.min(target.w, target.h)));
  const moveCursor = (from: number, duration: number, to: Point) => {
    cursor.push({ from, duration, fromX: pos.x, fromY: pos.y, toX: to.x, toY: to.y });
    pos = to;
  };
  /** If the camera has not rested long enough, the scene before gets longer. Better than two moves back to back. */
  const stretchPreviousScene = (frames: number) => {
    const scene = scenes.at(-1);
    if (frames <= 0 || !scene || scene.kind !== 'step') return;
    const lit = spotlights.at(-1);
    if (lit && lit.from + lit.duration === t) lit.duration += frames;
    hold(frames, segments.at(-1)!.rate === 0 ? segments.at(-1)!.srcMs : src);
    scene.duration += frames;
    captions.at(-1)!.duration += frames;
    const callout = callouts.at(-1);
    if (callout && callout.from >= scene.from) callout.duration += frames;
  };
  const showTarget = (rect: Rect): boolean => {
    if (contains(viewRect(view, page), rect)) return false;
    stretchPreviousScene(cameraRested(CAMERA_REST_MS) - t);
    return true;
  };
  /** The last moment of the recording a scene can stop on without giving away the next step. */
  const settleAt = (resultMs: number, nextMs: number) => Math.max(resultMs, Math.min(resultMs + SETTLE_MS, justBefore(nextMs)));

  scenes.push({ id: 'intro', kind: 'intro', from: 0, duration: msToFrames(INTRO_MS) });
  t = msToFrames(INTRO_MS);

  const title = text(scenario.title);
  const result = scenario.result && text(scenario.result);
  const question = soundFrames({ audioMs: audioMs.question, readingMs: readingMs(`${title}${result ?? ''}`), minMs: QUESTION_MIN_MS });
  speak('question', t);
  scenes.push({ id: 'question', kind: 'question', from: t, duration: question, title, ...(result ? { result } : {}), litAt: [] });
  t += question;

  const addStep = (step: Step, action: ActionEvent, result: Result, scene: InScene, nextMs: number, next?: ActionEvent) => {
    const reframe = action.rect ? showTarget(action.rect) : false;
    const from = t;
    if (scene.part === 0) saidFrom = from;
    // One piece of words is shared out evenly over its steps. Otherwise the steps rush by and the picture waits at the end.
    const dueIn = () => saidFrom + Math.ceil((scene.words.frames * (scene.part + 1)) / scene.words.steps) - from;
    // The step opened another page: the shot goes to where the next step is, and the old page no longer matters.
    const arrives = step.camera.focus === 'result' && !result.rect && 'path' in step.waitFor ? next : undefined;
    const focus = arrives?.rect ?? (step.camera.focus === 'result' ? (result.rect ?? action.rect) : step.camera.focus === 'scene' ? (scene.rect ?? action.rect) : action.rect);
    const keep = focus && union(union(focus, result.rect), placeOf(action, page));
    const fitted =
      focus && keep && step.camera.focus !== 'full'
        ? fitView({ focus, keep, ...(dialog && contains(dialog, focus) ? { within: dialog } : { area: (arrives ?? action).area }), zoom: step.camera.zoom, viewport: page })
        : FULL_VIEW(page);
    const wanted = (step.camera.focus === 'scene' || step.camera.focus === 'target') && keep && Math.abs(fitted.zoom - view.zoom) < 0.02 && contains(viewRect(view, page), roomy(keep)) ? view : fitted;
    // If the coming shot already holds the target, go straight there in one move instead of pulling out and in again.
    const direct = (step.camera.focus === 'target' || step.camera.focus === 'scene') && action.rect !== undefined && contains(viewRect(wanted, page), action.rect);
    const reframing = reframe ? moveCamera(from, direct ? wanted : FULL_VIEW(page), 'result') : 0;

    const pre = justBefore(action.atMs);
    const gap = playFrames(src, pre).frames;
    // The words of the next field are waiting, so the hand leaves as soon as the screen answers.
    const hurry = scene.split && !scene.last && (action.type === 'fill' || action.type === 'click');
    const settled = hurry && action.type === 'fill' ? result.atMs : settleAt(result.atMs, nextMs);
    const acted = action.type === 'fill' ? action.endMs! : action.atMs;
    const typed = playFrames(action.atMs, acted);
    const parts = answerParts(acted, result.atMs, settled);
    const target = action.rect && (action.point ?? center(action.rect));
    const menu = action.type === 'select' && action.rect && action.select && action.endMs !== undefined
      ? { ...action.select, rect: action.rect, doneMs: action.endMs, row: selectMenuLayout(action.rect, action.select.options.length, page).rows[action.select.chosenIndex]! }
      : undefined;
    const pointing = action.type === 'point';

    const travel = target && action.rect ? cursorFrames(pos, target, action.rect) : 0;
    const rowTravel = menu && target ? cursorFrames(target, restPoint(menu.row), menu.row) : 0;
    const menuOpen = Math.max(msToFrames(SELECT_OPEN_MS), msToFrames(Math.max(MENU_LOOK_MS, RIPPLE_MS)) + rowTravel + pause);
    const press = action.type === 'click' ? msToFrames(PRESS_MS) : 0;
    const answer = menu
      ? menuOpen + playFrames(menu.doneMs, settled).frames
      : press + typed.frames + parts.reduce((sum, p) => sum + p.frames, 0);

    const spotlit = !pointing && step.effects.includes('spotlight') && view.zoom === 1;
    const cameraFirst = Math.ceil(reframing * (spotlit ? 1 : CURSOR_JOINS_CAMERA_AT));
    const firstLook = scene.index === 1 && scene.first ? msToFrames(FIRST_LOOK_MS) : 0;
    // The first move of a scene can have its words in the middle of the sentence: "Not in the list? Press this one."
    const waits = scene.phrase && scene.phrase.startMs > scene.words.startMs ? msToFrames(scene.phrase.startMs - scene.words.startMs + SAID_BEFORE_PRESS_MS) : 0;
    const beforeHand = (hand: number) => Math.max(cameraFirst, firstLook, scene.part === 0 ? waits - hand - pause : 0, action.rectBeforeScroll ? gap : gap - hand - pause, 0);

    const calloutText = step.callout && step.effects.includes('callout') ? plainText(text(step.callout)) : undefined;
    const minHold = Math.max(hurry ? 0 : step.minHoldMs, pointing ? POINT_LIGHT_MS : 0, calloutText ? readingMs(calloutText) : 0);
    const spare = Math.max(0, dueIn() - (beforeHand(travel) + travel + pause + answer + msToFrames(minHold)));
    const extraLook = menu ? Math.min(spare, msToFrames(MENU_EXTRA_LOOK_MS)) : 0;
    const hand = travel + (scene.phrase ? 0 : Math.min(spare - extraLook, Math.floor(travel * CALM_HAND)));

    const mustShowResult = result.rect !== undefined && !contains(viewRect(view, page), result.rect);
    let pressAt = from + beforeHand(hand) + hand + pause;
    if (mustShowResult) pressAt = Math.max(pressAt, cameraRested(CAMERA_REST_MS));
    // The press waits until the moving camera shows the whole place.
    while (action.rect && pressAt < cameraStopped && !contains(viewRect(viewAt({ camera, viewport: page }, pressAt), page), action.rect)) pressAt += 1;

    if (scene.part === 0) {
      const { words, phrase } = scene;
      // The words are what waits: the first piece ends as the hand arrives, and the next ones start with the hand on its way.
      const early = scene.first && words.steps === 1 && phrase ? phrase.endMs - words.startMs : SAID_BEFORE_PRESS_MS;
      if (phrase) saidFrom = Math.max(from, pressAt - msToFrames(early));
      if (words.durationMs !== undefined) narration.push({ sceneId: scene.id, from: saidFrom, startMs: words.startMs, durationMs: words.durationMs });
    }
    const due = dueIn();
    if (scene.phrase) {
      const at = (ms: number) => saidFrom + msToFrames(ms - scene.words.startMs);
      cues.push({ stepId: step.id, from: at(scene.phrase.startMs), to: at(scene.phrase.endMs), acted: pressAt });
    }
    if (scene.split && action.type === 'fill') {
      const room = from + due - pressAt - parts.reduce((sum, p) => sum + p.frames, 0);
      typed.rate = Math.max(typed.rate, Math.min(LONG_ACTION_RATE, (acted - action.atMs) / framesToMs(Math.max(room, 1))));
      typed.frames = msToFrames((acted - action.atMs) / typed.rate);
    }

    play(src, pre);
    hold(pressAt - t, pre);

    const handFrom = pressAt - pause - hand;
    if (action.rect && target) {
      moveCursor(handFrom, hand, target);
      if (spotlit) {
        spotlights.push({ from: handFrom, duration: pressAt - handFrom, rect: union(action.rect, action.labelRect) });
      }
      if (!pointing) clicks.push({ sceneId: scene.id, frame: pressAt, ...target, rect: action.rect, ripple: step.effects.includes('ripple') });
    }

    // A pointing step has to be read, so the camera comes in as soon as it can instead of taking its long rest.
    const wantsRest = cameraRested(pointing ? CAMERA_REST_MS : CAMERA_WANTS_REST_MS);
    // The camera comes in with the hand if the pressed place stays visible, and with the press itself if it is heading elsewhere.
    const withHand = !spotlit && action.rect !== undefined && contains(viewRect(wanted, page), action.rect);
    if (mustShowResult) moveCamera(withHand ? Math.max(handFrom, cameraRested(CAMERA_REST_MS)) : pressAt, wanted, 'action');
    else if (!sameView(wanted, view) && pressAt >= wantsRest) moveCamera(withHand ? Math.max(handFrom, wantsRest) : pressAt, wanted, 'action');

    if (menu) {
      const to = restPoint(menu.row);
      const open = menuOpen + extraLook;
      selects.push({ from: pressAt, duration: open + 4, chooseFrame: pressAt + open, rect: menu.rect, options: menu.options, chosenIndex: menu.chosenIndex });
      moveCursor(pressAt + open - pause - rowTravel, rowTravel, to);
      hold(open, pre);
      clicks.push({ sceneId: scene.id, frame: t, ...to, rect: menu.row, ripple: step.effects.includes('ripple') });
      src = menu.doneMs;
      play(menu.doneMs, settled);
    } else {
      if (action.type === 'fill' && action.text) typing.push({ sceneId: scene.id, frames: keyFrames(action, pressAt, typed.rate) });
      hold(press, pre);
      playAt(typed, action.atMs, acted);
      parts.forEach((p) => playAt(p, p.fromMs, p.toMs));
    }

    const lastMove = camera.at(-1);
    const moved = Math.max(t, lastMove ? lastMove.from + lastMove.duration : 0);
    const length = Math.max(due, moved - from + msToFrames(minHold));
    if (calloutText && action.rect) {
      const size = { w: calloutText.length * CALLOUT_SIZE.charWidth + CALLOUT_SIZE.padding, h: CALLOUT_SIZE.height };
      const spot = placeCallout({ target: action.rect, size, visible: viewRect(view, page), avoid: action.avoid ?? [] });
      if (spot) callouts.push({ from: moved, duration: from + length - moved, rect: spot, target: action.rect, text: calloutText });
      else warnings.push(`The callout of ${step.id} was left out: every free spot would cover a button or a number`);
    }
    hold(from + length - t, settled);
    if (pointing && action.rect) {
      const lit = Math.max(pressAt - msToFrames(POINT_LIGHT_LEAD_MS), Math.min(cameraStopped, t - 1));
      spotlights.push({ from: lit, duration: t - lit, rect: union(action.rect, action.labelRect) });
    }
    if (scene.first) {
      scenes.push({ id: scene.id, kind: 'step', from, duration: t - from, index: scene.index, total: groups.length });
      captions.push({ sceneId: scene.id, from, duration: t - from, text: scene.caption, litAt: [] });
    } else {
      scenes.at(-1)!.duration += t - from;
      captions.at(-1)!.duration += t - from;
    }
    if ('dialog' in step.waitFor) dialog = result.rect;
    if ('dialogClosed' in step.waitFor) dialog = undefined;
  };

  /** Each step and its part of the sentence. `undefined` when the scene has no parts, or the pauses are not clear in the audio. */
  const phrasesFor = (sceneId: string, steps: Step[]): Phrase[] | undefined => {
    const durationMs = audioMs[sceneId];
    if (durationMs === undefined || steps.every((s) => s.phrase === undefined)) return undefined;
    const starts = phrasesMs[sceneId] ?? [];
    if (starts.length === 0) {
      warnings.push(`No clear pauses in the voice of ${sceneId}, so the movement is not tied to the words. Listen to it, and split the scene if the voice runs ahead`);
      return undefined;
    }
    let current = 1;
    return steps.map((s) => {
      current = s.phrase ?? current;
      if (current > starts.length) throw new Error(`${s.id} is tied to part ${current}, and the sentence only has ${starts.length}`);
      return { startMs: Math.max(0, starts[current - 1]! - (current > 1 ? BEFORE_WORD_MS : 0)), endMs: current < starts.length ? starts[current]! - BEFORE_WORD_MS : durationMs };
    });
  };
  /** The sentence is cut at every step that has a new part. Without parts it stays in one piece for all the steps. */
  const splitWords = (sceneId: string, steps: Step[], phrases: Phrase[] | undefined, readMs: number): Words[] => {
    const heads = steps.map((_, i) => i).filter((i) => i === 0 || (phrases && phrases[i]!.startMs > phrases[i - 1]!.startMs));
    let shown = 0;
    return heads.map((at, i) => {
      const next = heads[i + 1];
      const startMs = i === 0 ? 0 : phrases![at]!.startMs;
      const durationMs = audioMs[sceneId] === undefined ? undefined : (next === undefined ? audioMs[sceneId]! : phrases![next]!.startMs) - startMs;
      const frames = next === undefined
        ? soundFrames({ audioMs: durationMs, readingMs: Math.max(0, readMs - framesToMs(shown)), minMs: 0 })
        : Math.ceil((durationMs! / 1000) * FPS - 1e-6);
      shown += frames;
      return { startMs, ...(durationMs === undefined ? {} : { durationMs }), frames, steps: (next ?? steps.length) - at };
    });
  };

  let done = 0;
  groups.forEach(({ head, steps }, g) => {
    const caption = text(head.caption);
    const phrases = phrasesFor(head.id, steps);
    const pieces = splitWords(head.id, steps, phrases, readingMs(caption));
    const rect = pairs.slice(done, done + steps.length)
      .flatMap(({ action: a }) => placeOf(a, page) ?? [])
      .reduce<Rect | undefined>((all, r) => union(r, all), undefined);
    pieces.forEach((words, w) => {
      for (let part = 0; part < words.steps; part += 1) {
        const { step, action, result } = pairs[done++]!;
        const nth = steps.indexOf(step);
        const scene = {
          id: head.id, index: g + 1, caption, first: w === 0 && part === 0, last: nth === steps.length - 1,
          words, part, split: pieces.length > 1, phrase: phrases?.[nth], rect,
        };
        addStep(step, action, result, scene, pairs[done]?.action.atMs ?? proof.atMs + framesToMs(1), pairs[done]?.action);
      }
    });
  });

  const proofCaption = text(scenario.proof.caption ?? input.doneText);
  const proofWords = { audioMs: audioMs.proof, readingMs: readingMs(proofCaption) };
  // When the words are long, the screens play at their own speed instead of rushing and then holding still.
  const inFull = soundFrames({ ...proofWords, minMs: 0 }) >= playFrames(src, proof.atMs, true).frames + msToFrames(PROOF_HOLD_MS);
  const arrives = playFrames(src, proof.atMs, inFull).frames;
  const close = proof.rect && fitView({ focus: proof.rect, zoom: 1.5, viewport: page });
  const wanted = close && close.zoom >= PROOF_MIN_ZOOM ? close : FULL_VIEW(page);
  const moves = !sameView(wanted, view);
  if (moves) stretchPreviousScene(cameraRested(CAMERA_REST_MS) - (t + arrives));
  const proofFrom = t;
  play(src, proof.atMs, inFull);
  const proofMove = moves ? framesToMs(moveCamera(t, wanted, 'result')) : 0;
  const proofLength = soundFrames({
    ...proofWords,
    minMs: Math.max(PROOF_MIN_MS, framesToMs(t - proofFrom) + proofMove + PROOF_HOLD_MS),
  });
  hold(proofFrom + proofLength - t, proof.atMs);
  scenes.push({ id: 'proof', kind: 'proof', from: proofFrom, duration: proofLength });
  captions.push({ sceneId: 'proof', from: proofFrom, duration: proofLength, text: proofCaption, litAt: [] });
  speak('proof', proofFrom);

  const summary = scenario.summary && text(scenario.summary);
  const nextUp = scenario.next && text(scenario.next);
  const outro = soundFrames({ audioMs: audioMs.outro, readingMs: readingMs(`${summary ?? ''}${nextUp ?? ''}`), minMs: OUTRO_MS });
  speak('outro', t);
  scenes.push({
    id: 'outro', kind: 'outro', from: t, duration: outro,
    ...(summary ? { summary } : {}), ...(nextUp ? { next: nextUp } : {}), litAt: [],
  });
  t += outro;

  /** A written word lights up on the frame it is said, even when the sentence is cut up and waiting for the hand. */
  const litFrames = (sceneId: string, from: number, shown: string, said: string): number[] => {
    const durationMs = audioMs[sceneId];
    if (durationMs === undefined) return [];
    const pieces = narration.filter((n) => n.sceneId === sceneId);
    return saidAt(shown, said, wordStarts(said, phrasesMs[sceneId] ?? [], durationMs)).map((ms) => {
      if (ms === undefined) return from;
      const piece = pieces.findLast((p) => p.startMs <= ms + 1) ?? pieces[0]!;
      return Math.max(from, piece.from + msToFrames(ms - piece.startMs));
    });
  };
  const oneByOne = (from: number, shown: string) => tokensOf(shown).map((_, i) => from + i * SILENT_WORD_FRAMES);
  const saidBy = new Map(groups.map(({ head }) => [head.id, text(head.narration ?? head.caption)]));
  captions.forEach((c) => { c.litAt = litFrames(c.sceneId, c.from, c.text, saidBy.get(c.sceneId) ?? c.text); });
  scenes.forEach((s) => {
    if (s.kind !== 'question' && s.kind !== 'outro') return;
    const shown = s.kind === 'question' ? `${s.title} ${s.result ?? ''}` : (s.summary ?? '');
    s.litAt = audioMs[s.id] === undefined ? oneByOne(s.from, shown) : litFrames(s.id, s.from, shown, shown);
  });

  const heads = groups.flatMap(({ head }) => (head.chapter ? [{ title: plainText(text(head.chapter)), from: scenes.find((s) => s.id === head.id)!.from }] : []));
  const bodyEnd = proofFrom + proofLength;
  const chapters = heads.map((h, i) => ({ ...h, duration: (heads[i + 1]?.from ?? bodyEnd) - h.from }));

  return {
    warnings,
    timeline: {
      schemaVersion: 1, episodeId: scenario.id, projectId: input.projectId, dir: input.dir, draft: events.source === 'synthetic',
      inputsHash: input.inputsHash, fps: FPS, width: 1920, height: 1080, durationInFrames: t, viewport: page,
      screen: events.screen, scenes, chapters, segments, captions, cursor, clicks, typing, narration, cues, camera, spotlights, selects, callouts,
    },
  };
};
