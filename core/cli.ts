import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { capture, lookAt, rehearse } from './capture/capture';
import { doctor, setup } from './doctor';
import { CUTS, HOME, ROOT, episodeDir, listDirs, outputFile, readEvents, readScenario, scenarioFile, sheetFile, shown, type Cut } from './files';
import { BOARD, refreshBoard, updateBoard } from './flow/board';
import { saveProgress } from './flow/progress';
import { REDO, approve, makeStoryboard, redo, runEpisode, type Run } from './flow/run';
import { STAGES, rehearsalHash, releaseFile, stepsHash, type EpisodeState } from './flow/stages';
import { onFreshData, studioWork, voiceOf } from './flow/work';
import { pickLabels } from './labels';
import { assertRoomToWork } from './preflight';
import { preview } from './preview';
import { initProject } from './project/init';
import { listProjects, loadLabels, loadProject, pickProject, projectOfEpisode, type Project } from './project/load';
import { scenarioKeys } from './schema';
import { checkPlan, checkStudy, featuresOf } from './study/check';
import { staleReport } from './study/stale';
import { writeTimeline } from './timeline-files';
import { episodeLines, narrate, type NarrationRun } from './voice/narration';
import { connect, listCloudVoices } from './voice/providers/elevenlabs';
import { quote } from './voice/takes';
import { listVoices, readVoice, saveVoice } from './voice/voices';

export type Flags = {
  silent: boolean; effects: boolean; voiced: boolean;
  project?: string; voice?: string; spend?: string; by?: string; words?: string; redo?: string; repo?: string; url?: string; name?: string; language?: string; as?: string; open?: string[];
};
/**
 * Git Bash on Windows, where many agents run their commands, turns `/orders` into `C:/Program Files/Git/orders` before the studio sees it.
 * `orders` arrives as it was written.
 */
export const pagePath = (typed: string): string => {
  if (/^[a-z]:[\\/]/i.test(typed)) throw new Error(`Your terminal changed the path into ${typed}. Write it without the first slash, like: pnpm studio look orders. For the first page: pnpm studio look .`);
  return /^(\/|[a-z]+:\/\/)/i.test(typed) ? typed : `/${typed}`;
};

export type CliInput = { command: string | undefined; args: string[]; flags: Flags };

const HELP = `Start here
  pnpm studio setup                      install the browsers the studio needs, once
  pnpm studio doctor                     check this computer
  pnpm studio init <project> --repo <path> --url <address> [--name "My App"] [--language en]

Learn the app
  pnpm studio check                      open the app, sign in, and take a picture
  pnpm studio look <path> [--as <role>]  list every name on one page, and take a picture
                                         --open "New order" presses that first, to see inside a dialog
  pnpm studio study                      check the study against the app's real code
  pnpm studio theme                      check the colors, and draw the look of the films
  pnpm studio plan                       check that every feature has an episode or a reason

Make episodes
  pnpm studio rehearse <episode>         run every step for real, without filming
  pnpm studio storyboard <episode>       draw the film as pictures, before anything is recorded
  pnpm studio episode <episode>          take an episode from where it stopped to the next yes
                                         --redo rehearsal, recording or film does that part again
  pnpm studio approve <episode> script|film --by "Name" --words "What they said" [--spend <credits>]
  pnpm studio status                     update status/index.html
  pnpm studio stale                      find films that no longer match the app

One part at a time
  pnpm studio capture <episode>
  pnpm studio timeline <episode>
  pnpm studio render <episode> --silent | --effects | --voiced [--voice <name>] [--spend <credits>]
  pnpm studio qa <episode> [--silent | --effects | --voiced]
  pnpm studio preview <episode>          open Remotion Studio

Voices
  pnpm studio voice <episode> [--voice <name>] [--spend <credits>]
  pnpm studio voice:cost <episode>       what the speech would cost. Reads only
  pnpm studio voice:list                 the voices in your ElevenLabs account. Reads only
  pnpm studio voice:add <voice id> --as <name>

Add --project <name> when you have more than one project.`;

const need = (value: string | undefined, what: string): string => {
  if (!value) throw new Error(`${what} is missing. Run \`pnpm studio\` to see every command`);
  return value;
};
const needEpisode = (id: string | undefined): string => {
  const episode = need(id, 'The name of the episode');
  if (existsSync(scenarioFile(episode))) return episode;
  const have = listDirs(join(ROOT, 'episodes')).filter((e) => existsSync(scenarioFile(e)));
  throw new Error(`There is no episodes/${episode}/scenario.json. Yours: ${have.join(', ') || 'none yet'}`);
};

const cutOf = (flags: Flags, fallback?: Cut): Cut => {
  const asked = CUTS.filter((c) => flags[c]);
  if (asked.length === 1) return asked[0]!;
  if (asked.length === 0 && fallback) return fallback;
  throw new Error('Choose one: --silent, --effects or --voiced');
};

const creditLimit = (spend: string | undefined): number | undefined => {
  if (spend === undefined) return undefined;
  if (!/^[1-9]\d*$/.test(spend)) throw new Error('--spend takes a whole number, like: --spend 500');
  return Number(spend);
};

const seconds = (s: number) => `${s.toFixed(1)} seconds`;
const list = (title: string, items: string[]) => { if (items.length > 0) console.log(`\n${title}\n${items.map((i) => `  ${i}`).join('\n')}`); };

const showCheck = async (project: Project, flags: Flags): Promise<void> => {
  const { outline, picture } = await lookAt({ project, path: '/', as: flags.as, dir: join(ROOT, 'status/pages', project.id) });
  console.log(`✓ ${project.name} is open${project.signIn ? `, signed in as ${flags.as ?? Object.keys(project.signIn.accounts)[0]}` : ''}`);
  console.log(`✓ The page has ${outline.split('\n').length} named things on it`);
  console.log(`${existsSync(project.repoDir) ? '✓' : '✗'} The code is at ${project.repoDir}`);
  const words = Object.keys(await loadLabels(project)).length;
  console.log(words > 0 ? `✓ The dictionary has ${words} texts` : '  No dictionary. Button names are written as [[Name]]');
  console.log(`\nLook at the picture: ${shown(picture)}`);
};

const showStudy = async (project: Project): Promise<void> => {
  const { study, problems, missingModules, questions, routes } = await checkStudy(project);
  study.modules.forEach((m) => console.log(`${m.name}: ${m.features.length} features, ${m.features.reduce((n, f) => n + f.steps.length, 0)} steps`));
  if (routes.total > 0) console.log(`\n${routes.total - routes.open.length} of ${routes.total} pages are accounted for`);
  list('Modules without a study yet:', missingModules);
  list('Pages nobody mentioned. Study them, or give a reason under `leftOut` in app.json:', routes.open);
  list('Open questions for you:', questions);
  list('Problems:', problems);
  const open = problems.length + missingModules.length + routes.open.length;
  if (open > 0) throw new Error(`The study is not finished: ${problems.length} problems, ${missingModules.length} modules to study, ${routes.open.length} pages without a home`);
  console.log(`\n✓ ${featuresOf(study).length} features, and every claim points at code that is really there`);
};

const showLookOf = async (project: Project): Promise<void> => {
  const { showLook } = await import('./project/look');
  const { contrast, sheet } = await showLook(project);
  contrast.forEach((c) => console.log(`${c.ok ? '✓' : '✗'} ${c.name}: ${c.ratio.toFixed(1)} to 1, needs ${c.needs}`));
  console.log(`\nLook at it: ${sheet}`);
  if (contrast.some((c) => !c.ok)) throw new Error('Some words would be hard to read. Set those colors yourself under `colors` or `stageColors` in theme.json');
};

const showPlan = (project: Project): void => {
  const { plan, problems, written, waiting } = checkPlan(project);
  plan.series.forEach((s) => console.log(`${s.title}\n${s.episodes.map((e, i) => `  ${i + 1}. ${e.title}${written.includes(e.id) ? '' : ' (no script yet)'}`).join('\n')}\n`));
  list('Problems:', problems);
  if (problems.length > 0) throw new Error(`The plan has ${problems.length} problems`);
  console.log(`✓ Every feature is covered. ${written.length} scripts written, ${waiting.length} to go`);
};

const showStale = async (project: Project): Promise<void> => {
  const rows = await staleReport(project);
  if (rows.length === 0) console.log('No episodes yet');
  rows.forEach((r) => console.log(`${r.reasons.length > 0 ? '✗' : r.filmed ? '✓' : ' '} ${r.id}${r.filmed ? '' : ': not filmed yet'}${r.reasons.map((x) => `\n    ${x}`).join('')}`));
  if (rows.some((r) => r.reasons.length > 0)) process.exitCode = 1;
};

const SAID = '--by "Their name" --words "What they said"';

const showEpisode = (s: EpisodeState): void => {
  console.log(`\n${s.id}`);
  s.stages.forEach((x) => console.log(`${s.done[x] ? '✓' : x === s.next ? '→' : ' '} ${STAGES[x]}`));
  if (s.next === 'script') console.log(`\nScript: ${s.scriptProblem}`);
  if (s.next === 'scriptApproval') {
    s.script!.forEach((l) => console.log(`\n${l.scene}\n  on screen: ${l.shown}${l.said === undefined ? '' : `\n  said:      ${l.said}`}`));
    const price = s.paidVoice ? `The voice costs ${s.progress.cost!.credits} credits at most. ` : '';
    const spend = s.paidVoice && s.progress.cost!.credits > 0 ? ` --spend ${s.progress.cost!.credits}` : '';
    console.log(`\n${s.progress.storyboard ? `The storyboard: ${s.progress.storyboard.sheet}\n\n` : ''}${price}A person looks at the storyboard, reads this, and says yes before anything is filmed. Then:\n  pnpm studio approve ${s.id} script${spend} ${SAID}`);
  }
  if (s.next === 'filmApproval') console.log(`\nWatch the film:    ${shown(outputFile(s.id, s.cut))}\nEvery moment:      ${shown(sheetFile(s.id, s.cut))}\nOn the status page: ${shown(BOARD)}\n\nA person says yes before the finished file is made. Then:\n  pnpm studio approve ${s.id} film ${SAID}`);
  if (s.next === null) console.log(`\nFinished: ${shown(releaseFile(s.id))}, with its subtitles beside it\nEvery moment: ${shown(sheetFile(s.id, s.cut))}`);
};

const runVoice = async (id: string, project: Project, flags: Flags): Promise<NarrationRun> => {
  const run = await narrate({ id, project, voiceId: voiceOf(project, flags.voice), maxCredits: creditLimit(flags.spend) });
  run.narration.lines.forEach((l) => console.log(`${l.sceneId}: ${seconds(l.durationMs / 1000)}`));
  console.log(`Voice ${run.narration.voice}: ${run.made} new sentences, ${run.reused} made before`);
  return run;
};

const showCost = async (id: string, project: Project, flags: Flags): Promise<void> => {
  const name = voiceOf(project, flags.voice);
  const voice = name === 'import' ? null : readVoice(project, name);
  if (voice?.provider !== 'elevenlabs') return console.log(`${name} is free`);
  const scenario = readScenario(id);
  const labels = existsSync(join(episodeDir(id), 'events.json')) ? readEvents(id).labels : pickLabels(await loadLabels(project), scenarioKeys(scenario), scenario.values);
  const { account, ready, missing, credits } = await quote(project, voice, episodeLines(project, scenario, labels));
  console.log(`${voice.name}, ${voice.model}\nYour balance: ${account.left} of ${account.limit} credits`);
  missing.forEach((l) => console.log(`${l.id}: ${l.credits}`));
  console.log(`${ready} sentences are ready. ${missing.length} are missing and cost ${credits} credits at most`);
};

const addVoice = async (voiceId: string, project: Project, flags: Flags): Promise<void> => {
  const id = need(flags.as, 'A short name for the voice (--as anna)');
  const found = await (await connect()).voices.get(voiceId);
  const language = project.language.split('-')[0]!;
  const file = saveVoice(project, { schemaVersion: 1, id, name: found.name ?? voiceId, provider: 'elevenlabs', voiceId, language });
  console.log(`Saved ${shown(file)}. Nothing was bought.\nTo use it: "sound": "voiced" and "voice": "${id}" in projects/${project.id}/project.json`);
};

const followEpisode = async (command: 'episode' | 'approve', id: string, part: string | undefined, flags: Flags): Promise<void> => {
  const project = await projectOfEpisode(id);
  const run: Run = { id, project, work: studioWork(project), maxCredits: creditLimit(flags.spend), onChange: refreshBoard };
  if (command === 'approve') {
    if (part !== 'script' && part !== 'film') throw new Error('Say what was approved: script or film');
    if (!flags.by || !flags.words) throw new Error('Write who approved it with --by, and what they said with --words');
    return showEpisode(await approve(run, part, { by: flags.by, words: flags.words }));
  }
  if (flags.redo !== undefined) {
    const stage = REDO.find((s) => s === flags.redo);
    if (!stage) throw new Error(`--redo takes one of: ${REDO.join(', ')}`);
    redo(id, stage);
  }
  showEpisode(await runEpisode(run));
};

export const runCli = async ({ command, args, flags }: CliInput): Promise<void> => {
  const project = () => loadProject(pickProject(flags.project));
  const now = () => new Date().toISOString();

  switch (command) {
    case undefined:
    case 'help':
      return console.log(HELP);
    case 'version':
      return console.log((JSON.parse(readFileSync(join(HOME, 'package.json'), 'utf8')) as { version: string }).version);
    case 'setup':
      return setup();
    case 'doctor':
      return doctor();
    case 'init': {
      const dir = initProject(need(args[0], 'A short name for the project'), flags);
      return console.log(`Made ${shown(dir)}\nNext: prompts/01-connect.md, or run: pnpm studio check`);
    }
    case 'projects':
      return console.log(listProjects().join('\n'));
    case 'check':
      return showCheck(await project(), flags);
    case 'look': {
      const p = await project();
      const r = await lookAt({ project: p, path: pagePath(need(args[0], 'The path of the page, like orders')), as: flags.as, open: flags.open, dir: join(ROOT, 'status/pages', p.id) });
      return console.log(`${r.outline}\n\n${shown(r.picture)}`);
    }
    case 'theme':
      return showLookOf(await project());
    case 'study':
      return showStudy(await project());
    case 'plan':
      return showPlan(await project());
    case 'stale':
      return showStale(await project());
    case 'status':
      return console.log(shown(await updateBoard()));

    case 'rehearse': {
      const id = needEpisode(args[0]);
      const p = await projectOfEpisode(id);
      const scenario = readScenario(id);
      const { pictures, revision } = await onFreshData(p, () => rehearse({ scenario, project: p, dir: episodeDir(id) }));
      saveProgress(id, { rehearsal: { script: rehearsalHash(scenario), pictures: pictures.map(shown), ...(revision ? { revision } : {}), at: now() } });
      await refreshBoard();
      return console.log(`✓ Every step worked, and the result is on the page\n${pictures.map((f) => `  ${shown(f)}`).join('\n')}`);
    }
    case 'storyboard': {
      const id = needEpisode(args[0]);
      const p = await projectOfEpisode(id);
      return console.log(`✓ Nothing was recorded or rendered. The film as pictures:\n  ${await makeStoryboard({ id, project: p, work: studioWork(p), onChange: refreshBoard })}`);
    }
    case 'episode':
    case 'approve':
      return followEpisode(command, needEpisode(args[0]), args[1], flags);

    case 'capture': {
      const id = needEpisode(args[0]);
      const p = await projectOfEpisode(id);
      assertRoomToWork();
      const scenario = readScenario(id);
      const { recording: r } = await onFreshData(p, () => capture({ scenario, project: p, dir: episodeDir(id) }));
      saveProgress(id, { recording: { steps: stepsHash(scenario), at: now() } });
      const t = writeTimeline(id, p);
      return console.log(`${shown(r.file)}: ${seconds(r.durationMs / 1000)}, ${r.sizeMb}MB\n✓ The proof passed. The film will be ${seconds(t.durationInFrames / t.fps)}`);
    }
    case 'timeline': {
      const id = needEpisode(args[0]);
      const t = writeTimeline(id, await projectOfEpisode(id));
      return console.log(`${t.scenes.length} scenes, ${seconds(t.durationInFrames / t.fps)}`);
    }
    case 'render': {
      const id = needEpisode(args[0]);
      const p = await projectOfEpisode(id);
      const cut = cutOf(flags, p.sound);
      const voice = cut === 'voiced' ? await runVoice(id, p, flags) : undefined;
      const { renderVideo } = await import('./render');
      const r = await renderVideo({ id, project: p, cut, voice, timeline: writeTimeline(id, p, voice?.narration) });
      return console.log(`\n${shown(r.file)}\n${seconds(r.videoSeconds)} of film, made in ${seconds(r.seconds)}, ${r.sizeMb}MB`);
    }
    case 'qa': {
      const id = needEpisode(args[0]);
      const p = await projectOfEpisode(id);
      const { qa } = await import('./qa/run');
      const r = await qa(id, p, cutOf(flags, p.sound));
      r.checks.forEach((c) => console.log(`${c.ok ? '✓' : '✗'} ${c.name}: ${c.detail}`));
      console.log(`\n${shown(r.report)}\n${shown(r.sheet)}`);
      if (!r.ok) throw new Error('Some checks failed');
      return;
    }
    case 'preview': {
      const id = needEpisode(args[0]);
      return preview(id, await projectOfEpisode(id), cutOf(flags, 'silent'));
    }

    case 'voice': {
      const id = needEpisode(args[0]);
      await runVoice(id, await projectOfEpisode(id), flags);
      return;
    }
    case 'voice:cost': {
      const id = needEpisode(args[0]);
      return showCost(id, await projectOfEpisode(id), flags);
    }
    case 'voice:list': {
      const mine = listVoices(await project());
      if (mine.length > 0) console.log(`Ready in this project: ${mine.join(', ')}\n`);
      return (await listCloudVoices()).forEach((v) => console.log(`${v.voiceId}  ${v.name}${v.about ? ` (${v.about})` : ''}${v.preview ? `\n  listen: ${v.preview}` : ''}`));
    }
    case 'voice:add':
      return addVoice(need(args[0], 'The voice id'), await project(), flags);
    default:
      throw new Error(`There is no command called ${command}\n\n${HELP}`);
  }
};
