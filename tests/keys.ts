import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flatten, pickLabels } from '../core/labels';
import { ScenarioSchema, scenarioKeys } from '../core/schema';

/** The part of the app's dictionary that one episode was filmed with. */
export const keys = (dictionary: unknown, episode: string, root: string) =>
  pickLabels(flatten(dictionary), scenarioKeys(ScenarioSchema.parse(JSON.parse(readFileSync(join(root, 'episodes', episode, 'scenario.json'), 'utf8')))));
