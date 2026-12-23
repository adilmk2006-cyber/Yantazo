/**
 * Independent ground truth for W19 (`wing.coins`). Weighings are read from
 * the pictures and judged with this file's own weights; guarantees come from
 * a bottom-up table over coin kinds (not the engine's top-down search), and
 * every failing first weighing is also checked against the counting bound
 * where it applies.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle, ScaleVisual } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(12, Math.round(Number(process.env.MV_SEEDS ?? 40) / 3));
const NUMS: Record<string, number> = {};

/** table[k] = set of states "u,h,l,g" that k weighings always solve, for totals up to `N`. */
function buildTable(N: number, G: number, K: number): Set<string>[] {
  const states: [number, number, number, number][] = [];
  for (let u = 0; u <= N; u++) for (let h = 0; h <= N - u; h++) for (let l = 0; l <= N - u - h; l++) states.push([u, h, l, N + G - u - h - l]);
  const table: Set<string>[] = [];
  table[0] = new Set(states.filter(([u, h, l]) => 2 * u + h + l <= 1).map((s) => s.join(',')));
  for (let k = 1; k <= K; k++) {
    const prev = table[k - 1];
    const done = new Set(prev);
    for (const [u, h, l, g] of states) {
      const key = [u, h, l, g].join(',');
      if (done.has(key)) continue;
      let ok = false;
      // every pan composition: a from u, b from h, c from l, d from g on the left; e, f, m, n on the right
      outer: for (let a = 0; a <= u; a++)
        for (let b = 0; b <= h; b++)
          for (let c = 0; c <= l; c++)
            for (let d = 0; d <= g; d++)
              for (let e = 0; e + a <= u; e++)
                for (let f = 0; f + b <= h; f++)
                  for (let m = 0; m + c <= l; m++) {
                    const n = a + b + c + d - e - f - m;
                    if (n < 0 || n + d > g || a + b + c + d === 0) continue;
                    const T = u + h + l + g;
                    const down1 = [0, a + b, e + m, 0];
                    down1[3] = T - down1[1] - down1[2];
                    const down2 = [0, e + f, a + c, 0];
                    down2[3] = T - down2[1] - down2[2];
                    const lev = [u - a - e, h - b - f, l - c - m, 0];
                    lev[3] = T - lev[0] - lev[1] - lev[2];
                    if (prev.has(down1.join(',')) && prev.has(down2.join(',')) && prev.has(lev.join(','))) {
                      ok = true;
                      break outer;
                    }
                  }
      if (ok) done.add(key);
    }
    table[k] = done;
  }
  return table;
}
const tables = new Map<string, Set<string>[]>();
const tableFor = (N: number, G: number) => {
  const key = `${N},${G}`;
  if (!tables.has(key)) tables.set(key, buildTable(N, G, 4));
  return tables.get(key)!;
};
void NUMS;

function check(p: Puzzle) {
  const N = Number(/numbered 1 to (\d+)/.exec(p.prompt)![1]);
  const known: 'heavy' | 'light' | undefined = /it is heavier than the others/.test(p.prompt) ? 'heavy' : /it is lighter than the others/.test(p.prompt) ? 'light' : undefined;
  if (p.answer.type === 'number') {
    // fewest weighings. Direction known: the classic bound, the smallest k with 3^k ≥ N (three groups each time).
    if (known) {
      let k = 0;
      while (3 ** k < N) k++;
      expect(p.answer.value).toBe(k);
      return;
    }
    // direction unknown: the smallest k the bottom-up table solves from the start
    const t = tableFor(N, 0);
    const k = [0, 1, 2, 3, 4].find((x) => t[x].has([N, 0, 0, 0].join(',')));
    expect(p.answer.value).toBe(k ?? Infinity);
    return;
  }
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  const correct = p.answer.correct;
  if (/Which first weighing/.test(p.prompt)) {
    const G = /one extra coin that you know is genuine/.test(p.prompt) ? 1 : 0;
    const t = tableFor(N, G);
    for (const c of p.interaction.choices) {
      const m = /^(\d+) coins?(?: and the genuine coin)? against (\d+) coins?( and the genuine coin)?$/.exec(c.text!)!;
      const a = Number(m[1]);
      const b = Number(m[2]);
      const gR = m[3] ? 1 : 0;
      expect(a).toBe(b + gR);
      const T = N + G;
      const tilt = [0, a, b, T - a - b].join(',');
      const lev = [N - a - b, 0, 0, T - (N - a - b)].join(',');
      const ok = t[2].has(tilt) && t[2].has(lev);
      expect(ok, c.text!).toBe(c.id === correct);
      if (!ok) {
        const reason = p.explanation.alternatives.find((x) => x.choiceId === c.id)!.reason;
        const n = Number(/, (\d+) possibilities remain/.exec(reason)![1]);
        expect([a + b, 2 * (N - a - b)]).toContain(n);
        if (n > 9) expect(reason).toMatch(/at most 9/);
      }
    }
    return;
  }
  // results: read every weighing from its picture, test every possibility with weights
  const ws = p.display.blocks.filter((b) => b.type === 'visual').map((b) => (b as { visual: ScaleVisual }).visual);
  expect(ws.length).toBeGreaterThanOrEqual(2);
  const fits: string[] = [];
  for (let coin = 1; coin <= N; coin++)
    for (const heavy of [true, false]) {
      if (known && heavy !== (known === 'heavy')) continue;
      const w = (x: number) => (x === coin ? (heavy ? 1.1 : 0.9) : 1);
      const ok = ws.every((v) => {
        expect(v.left.length).toBe(v.right.length);
        const d = v.left.reduce((s, x) => s + w(x), 0) - v.right.reduce((s, x) => s + w(x), 0);
        return (Math.abs(d) < 1e-9 ? 'level' : d > 0 ? 'left' : 'right') === v.tilt;
      });
      if (ok) fits.push(known ? `Coin ${coin}` : `Coin ${coin}, ${heavy ? 'heavier' : 'lighter'}`);
    }
  expect(fits.length).toBe(1);
  expect(p.interaction.choices.find((c) => c.id === correct)!.text).toBe(fits[0]);
  expect(p.explanation.sandbox?.coins).toBe(N);
}

describe('wing.coins — independent check', () => {
  const puzzles = samplePuzzles('wing.coins', PER_TIER, 'ind-coin');
  it('samples every tier and mode', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    for (const re of [/These weighings were made/, /Which first weighing/, /fewest number of weighings/, /one extra coin that you know is genuine/])
      expect(
        puzzles.some((p) => re.test(p.prompt)),
        String(re),
      ).toBe(true);
  });
  for (const p of puzzles) it(`${p.id}: the answer is right`, () => check(p));
});
