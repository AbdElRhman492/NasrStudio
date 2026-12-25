import { expect, it } from 'vitest';
import { momentsOf } from '../core/flow/storyboard';
import { film, scenario } from './fixtures';

const labels = (change?: Parameters<typeof scenario>[0]) => {
  const s = scenario(change);
  return momentsOf(s, film({ scenario: s })).map((m) => `${m.scene}: ${m.label}`);
};

it('draws the title, every press with what it brought, every form once it is filled in, the proof and the ending', () => {
  expect(labels()).toEqual([
    'question: Title', 'open: Scene 1 of 4, press', 'open: Scene 1 of 4, after', 'name: Scene 2 of 4', 'type: Scene 3 of 4', 'save: Scene 4 of 4, press', 'proof: Proof', 'outro: Ending',
  ]);
});

it('finds the press after a list in the same scene, although a list is pressed twice', () => {
  const change = (s: any) => { delete s.steps[3].caption; s.steps[3].joins = true; };
  const s = scenario(change);
  const t = film({ scenario: s });
  expect(labels(change).filter((l) => l.startsWith('type'))).toEqual(['type: Scene 3 of 3, press']);
  const [choose, save] = t.clicks.slice(-2);
  const { frame } = momentsOf(s, t).find((m) => m.scene === 'type')!;
  expect(frame).toBeGreaterThan(choose!.frame);
  expect(frame).toBeLessThan(save!.frame);
});

it('keeps every picture inside its own scene', () => {
  const s = scenario();
  const t = film({ scenario: s });
  momentsOf(s, t).forEach((m) => {
    const { from, duration } = t.scenes.find((x) => x.id === m.scene)!;
    expect(m.frame).toBeGreaterThanOrEqual(from);
    expect(m.frame).toBeLessThan(from + duration);
  });
});
