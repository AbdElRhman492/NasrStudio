import { labelsIn, plainText, resolveName, resolveText, sceneGroups, type Dictionary, type Scenario } from '../../schema';
import { phrasesOf } from './words';

const MAX_SECONDS = 90;
const MAX_SCENES = 7;
const MAX_ZOOM = 1.8;
const MAX_ZOOM_LEVELS = 2;
const MAX_CAPTION = 70;

/** Advice, not errors. The film renders without it, only less well. `seconds` is unknown before the film exists. */
export const episodeTips = (s: Scenario, dict: Dictionary, seconds?: number): string[] => {
  const tips: string[] = [];
  const scenes = sceneGroups(s);
  if (seconds !== undefined && seconds > MAX_SECONDS) tips.push(`The film is ${Math.round(seconds)} seconds long. Consider two episodes, one question each`);
  if (scenes.length > MAX_SCENES) tips.push(`${scenes.length} scenes is a lot for one film. ${MAX_SCENES} is a good limit`);
  if (!s.result) tips.push('Write a `result`, so the viewer knows where this ends before it starts');

  const zooms = new Set(s.steps.map((x) => x.camera.zoom).filter((z) => z > 1));
  if (zooms.size > MAX_ZOOM_LEVELS) tips.push(`${zooms.size} different zoom levels. One or two are easier on the eye`);
  const close = s.steps.filter((x) => x.camera.zoom > MAX_ZOOM).map((x) => x.id);
  if (close.length > 0) tips.push(`Very close zoom in ${close.join(', ')}. Above ${MAX_ZOOM} people lose track of where they are on the screen`);

  for (const { head, steps } of scenes) {
    const caption = resolveText(head.caption, dict);
    const said = resolveText(head.narration ?? head.caption, dict);
    // Without the number, the sentence is said in one go and the fields come after it.
    const loose = phrasesOf(said).length > 1 ? steps.slice(1).filter((x) => x.phrase === undefined).map((x) => x.id) : [];
    if (loose.length > 0) tips.push(`${loose.join(', ')} not tied to the words. Set \`phrase\`, so the voice does not run ahead of the picture`);
    if (plainText(caption).length > MAX_CAPTION) tips.push(`The caption of ${head.id} is long. One sentence, one action`);
    if (head.action === 'click' && 'name' in head.target && !labelsIn(caption).includes(resolveName(head.target.name, dict))) {
      tips.push(`The caption of ${head.id} does not name the button. Write [[${resolveName(head.target.name, dict)}]] in it`);
    }
  }
  return tips;
};
