import type { Check } from './checks';

export const BY_EYE = [
  'Watch it once at normal speed', 'Watch it once on a phone', 'Watch it once without sound', 'Every button name matches the app', 'No real names, prices or emails of real people',
  'No effect hides something important', 'Someone outside the team did the task after watching it',
];

export const qaReport = (o: { id: string; version: string; checks: Check[]; notes: string[]; at: string }): string => {
  const failed = o.checks.filter((c) => !c.ok).length;
  const rows = o.checks.map((c) => `| ${c.ok ? '✓' : '✗'} | ${c.name} | ${c.detail.replaceAll('|', '/')} |`);
  return `# Checks for ${o.id}

Version \`${o.version}\`, checked ${o.at}

## By the computer: ${failed === 0 ? 'passed' : `${failed} failed`}

| | Check | Result |
|---|---|---|
${rows.join('\n')}
${o.notes.map((n) => `\n> ${n}\n`).join('')}
## By a person

The studio cannot tick these. A person watches the film and then approves it.

${BY_EYE.map((b) => `- [ ] ${b}`).join('\n')}
`;
};
