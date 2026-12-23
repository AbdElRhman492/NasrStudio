import { join } from 'node:path';
import { z } from 'zod';
import { HOME, writeText } from '../core/files';
import { ProjectFileSchema } from '../core/project/schema';
import { ThemeFileSchema } from '../core/project/theme';
import { ScenarioSchema } from '../core/schema';
import { AppStudySchema, ModuleStudySchema, PlanSchema } from '../core/study/schema';
import { VoiceSchema } from '../core/voice/voices';

/** JSON Schemas for editors and agents, made from the same definitions the studio checks with. */
export const schemaFiles = (): Record<string, string> =>
  Object.fromEntries(
    Object.entries({ project: ProjectFileSchema, theme: ThemeFileSchema, scenario: ScenarioSchema, app: AppStudySchema, module: ModuleStudySchema, plan: PlanSchema, voice: VoiceSchema })
      .map(([name, schema]) => [`${name}.schema.json`, `${JSON.stringify(z.toJSONSchema(schema, { io: 'input' }), null, 2)}\n`]),
  );

if (process.argv[1]?.endsWith('write-schemas.ts')) {
  for (const [name, text] of Object.entries(schemaFiles())) writeText(join(HOME, 'schemas', name), text);
  console.log('schemas/ is up to date');
}
