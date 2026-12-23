/**
 * Independent ground truth for G4 (`game.truel`): the game is read from the
 * rules text (names, hit chances, order), and the chances are found by
 * simulating the stated strategies exactly — summing the probability of
 * every play-out up to a long horizon (at least 1 − 1e-12 of the mass).
 * The answer must be the questioned player's best response.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(10, Math.round(Number(process.env.MV_SEEDS ?? 40) / 4));
const ORD = ['first', 'second', 'third'];

function playOut(p: number[], order: number[], chooser: number, choice: number | 'air'): number[] {
  // distribution over (alive mask, turn position) evolved step by step
  let dist = new Map<string, number>([['7|0', 1]]);
  const win = [0, 0, 0];
  for (let step = 0; step < 3000 && dist.size; step++) {
    const next = new Map<string, number>();
    const add = (k: string, v: number) => next.set(k, (next.get(k) ?? 0) + v);
    for (const [k, m] of dist) {
      const [mask, pos] = k.split('|').map(Number);
      const alive = [0, 1, 2].filter((i) => (mask >> i) & 1);
      const sh = order[pos];
      if (!alive.includes(sh)) {
        add(`${mask}|${(pos + 1) % 3}`, m);
        continue;
      }
      const others = alive.filter((x) => x !== sh);
      let aim: number | 'air' = others.length === 1 ? others[0] : sh === chooser ? choice : others.reduce((a, b) => (p[b] > p[a] ? b : a));
      const ph = aim === 'air' ? 0 : p[sh];
      add(`${mask}|${(pos + 1) % 3}`, m * (1 - ph));
      if (aim !== 'air') {
        const left = mask & ~(1 << aim);
        const rest = [0, 1, 2].filter((i) => (left >> i) & 1);
        if (rest.length === 1) win[rest[0]] += m * ph;
        else add(`${left}|${(pos + 1) % 3}`, m * ph);
      }
    }
    dist = next;
  }
  return win;
}

function check(pz: Puzzle) {
  const items = (pz.display.blocks[1] as { items: string[] }).items;
  const people = items.slice(0, 3).map((t) => {
    const m = /^(\w+) hits (?:every time|(\d+)\/(\d+) of the time) and goes (first|second|third)\.$/.exec(t)!;
    return { name: m[1], p: m[2] ? Number(m[2]) / Number(m[3]) : 1, place: ORD.indexOf(m[4]) };
  });
  const p = people.map((x) => x.p);
  const order = [0, 1, 2].sort((a, b) => people[a].place - people[b].place);
  const chooserName = /it is (\w+)'s turn|(\w+) plays as well as possible/.exec(pz.prompt)!.slice(1).find(Boolean)!;
  const chooser = people.findIndex((x) => x.name === chooserName);
  const aims: (number | 'air')[] = [...[0, 1, 2].filter((x) => x !== chooser), 'air'];
  const res = aims.map((a) => ({ a, w: playOut(p, order, chooser, a) }));
  const best = res.reduce((x, y) => (y.w[chooser] > x.w[chooser] ? y : x));
  for (const r of res) if (r !== best) expect(best.w[chooser] - r.w[chooser]).toBeGreaterThan(1e-9);
  if (pz.interaction.type !== 'choice' || pz.answer.type !== 'choice') throw new Error('unexpected');
  const correct = pz.interaction.choices.find((c) => c.id === (pz.answer as { correct: string }).correct)!.text!;
  if (/What should/.test(pz.prompt))
    expect(correct).toBe(best.a === 'air' ? 'Fire into the air' : `Aim at ${people[best.a].name} (${people[best.a].p === 1 ? 'never misses' : `hits ${/hits (\d+\/\d+)/.exec(items[best.a])![1]}`})`);
  else if (/most likely to win/.test(pz.prompt)) expect(correct).toBe(people[[0, 1, 2].reduce((a, b) => (best.w[b] > best.w[a] ? b : a))].name);
  else {
    const [n, d] = correct.split('/').map(Number);
    expect(n / d).toBeCloseTo(best.w[chooser], 9);
  }
}

describe('game.truel — independent check', () => {
  const puzzles = samplePuzzles('game.truel', PER_TIER, 'ind-tru');
  it('samples every tier and question', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    for (const re of [/What should/, /most likely to win/, /chance of winning\?/])
      expect(
        puzzles.some((p) => re.test(p.prompt)),
        String(re),
      ).toBe(true);
  });
  for (const p of puzzles) it(`${p.id}: the answer is right`, () => check(p));
});
