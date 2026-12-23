/**
 * Independent ground truth for W21 (`wing.gears`): the mechanism is read
 * from the picture, and the motion found by counting teeth passing each
 * contact in one minute — across a mesh or belt the same number of teeth
 * pass on both sides (a mesh or crossed belt in the opposite sense), on an
 * axle the same number of turns. A gear reached twice with different counts
 * jams. Nothing here comes from the engine.
 */
import { describe, expect, it } from 'vitest';
import type { GearsVisual, Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(12, Math.round(Number(process.env.MV_SEEDS ?? 40) / 3));
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
type Q = [number, number]; // teeth passed in a minute, as a fraction
const norm = ([n, d]: Q): Q => {
  const g = gcd(n, d) || 1;
  return d < 0 ? [-n / g, -d / g] : [n / g, d / g];
};

function simulate(v: GearsVisual, rpm: number): { jam: boolean; turns: (Q | null)[] } {
  const teeth: (Q | null)[] = v.gears.map(() => null);
  teeth[0] = [rpm * v.gears[0].teeth, 1];
  const order = [0];
  for (let h = 0; h < order.length; h++) {
    const i = order[h];
    for (const l of v.links) {
      if (l.a !== i && l.b !== i) continue;
      const j = l.a === i ? l.b : l.a;
      const [n, d] = teeth[i]!;
      const passed: Q = l.kind === 'axle' ? norm([n * v.gears[j].teeth, d * v.gears[i].teeth]) : l.kind === 'open' ? [n, d] : [-n, d];
      if (teeth[j] === null) {
        teeth[j] = passed;
        order.push(j);
      } else if (teeth[j]![0] * passed[1] !== passed[0] * teeth[j]![1]) return { jam: true, turns: [] };
    }
  }
  return { jam: false, turns: teeth.map((t, i) => (t ? norm([t[0], t[1] * v.gears[i].teeth]) : null)) };
}

function check(p: Puzzle) {
  const b = p.display.blocks.find((x) => x.type === 'visual');
  if (!b || b.type !== 'visual' || b.visual.kind !== 'gears') throw new Error('no gears');
  const v = b.visual as GearsVisual;
  // the list under the picture says the same as the picture
  const listed = (p.display.blocks.find((x) => x.type === 'list') as { items: string[] }).items.join(' ');
  for (const l of v.links) expect(listed).toContain(`${v.gears[l.a].name} `);
  // meshing gears touch; others do not overlap
  for (const l of v.links) {
    const [P, R] = [v.gears[l.a], v.gears[l.b]];
    const d = Math.hypot(P.x - R.x, P.y - R.y);
    if (l.kind === 'mesh') expect(Math.abs(d - P.r - R.r)).toBeLessThan(0.05);
    if (l.kind === 'axle') expect(d).toBeLessThan(0.01);
  }
  const rpmM = /at (\d+) turns a minute/.exec(p.prompt);
  const rpm = rpmM ? Number(rpmM[1]) : 60;
  const sim = simulate(v, rpm);
  const target = (() => {
    const m = /does gear ([A-H])/.exec(p.prompt);
    return m ? v.gears.findIndex((g) => g.name === m[1]) : v.gears.length - 1;
  })();
  if (p.answer.type === 'number') {
    expect(sim.jam).toBe(false);
    const [n, d] = sim.turns[target]!;
    expect(d).toBe(1);
    expect(p.answer.value).toBe(Math.abs(n));
    return;
  }
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  const correct = p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text!;
  if (/What happens\?/.test(p.prompt)) {
    if (sim.jam) expect(correct).toBe('It jams');
    else expect(correct).toBe(`Everything turns; ${v.gears[target].name} turns ${sim.turns[target]![0] > 0 ? 'clockwise' : 'anticlockwise'}`);
    return;
  }
  expect(sim.jam).toBe(false);
  if (/turns fastest/.test(p.prompt)) {
    const speeds = sim.turns.map((t) => Math.abs(t![0] / t![1]));
    expect(correct).toBe(`Gear ${v.gears[speeds.indexOf(Math.max(...speeds))].name}`);
    return;
  }
  expect(correct).toBe(sim.turns[target]![0] > 0 ? 'Clockwise' : 'Anticlockwise');
}

describe('wing.gears — independent check', () => {
  const puzzles = samplePuzzles('wing.gears', PER_TIER, 'ind-gear');
  it('samples every tier and question', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    for (const re of [/Which way does gear/, /How many turns a minute/, /turns fastest/, /What happens\?/])
      expect(
        puzzles.some((p) => re.test(p.prompt)),
        String(re),
      ).toBe(true);
    expect(
      puzzles.some(
        (p) =>
          p.interaction.type === 'choice' &&
          /What happens/.test(p.prompt) &&
          p.answer.type === 'choice' &&
          p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text === 'It jams',
      ),
    ).toBe(true);
  });
  for (const p of puzzles) it(`${p.id}: the answer is right`, () => check(p));
});
