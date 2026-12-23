/**
 * Independent ground truth for G2 payoff matrices (`game.matrix`). The game
 * is read from the puzzle's payoff picture; everything else is separate code:
 * stable outcomes by comparing every box with every alternative, dominance
 * and repeated elimination by brute force (any order), the mixing
 * probability by expected payoffs in exact fractions. Options are parsed
 * back into boxes and strategies from their text.
 */
import { describe, expect, it } from 'vitest';
import type { PayoffVisual, Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(12, Math.round(Number(process.env.MV_SEEDS ?? 40) / 3));

const picture = (p: Puzzle): PayoffVisual => {
  const b = p.display.blocks.find((x) => x.type === 'visual');
  if (!b || b.type !== 'visual' || b.visual.kind !== 'payoff') throw new Error('no payoff table');
  return b.visual;
};
const low = (s: string) => s.toLowerCase();

function equilibria(v: PayoffVisual): string[] {
  const out: string[] = [];
  v.rows.forEach((_, r) =>
    v.cols.forEach((__, c) => {
      const rowOk = v.rows.every((___, r2) => v.pay[r2][c][0] <= v.pay[r][c][0]);
      const colOk = v.cols.every((___, c2) => v.pay[r][c2][1] <= v.pay[r][c][1]);
      if (rowOk && colOk) out.push(`${r},${c}`);
    }),
  );
  return out;
}
/** Parse "both high prices" or "Café Rosa: High prices; Café Lune: Low prices" into a box. */
function box(v: PayoffVisual, text: string): string {
  const both = /^both (.+)$/.exec(text);
  if (both) {
    const r = v.rows.findIndex((x) => low(x) === low(both[1]));
    const c = v.cols.findIndex((x) => low(x) === low(both[1]));
    return `${r},${c}`;
  }
  const m = new RegExp(`^${v.rowPlayer.replace(/[()]/g, '\\$&')}: (.+); ${v.colPlayer.replace(/[()]/g, '\\$&')}: (.+)$`).exec(text)!;
  return `${v.rows.findIndex((x) => low(x) === low(m[1]))},${v.cols.findIndex((x) => low(x) === low(m[2]))}`;
}
function dominantOf(v: PayoffVisual, who: 'row' | 'col'): number | null {
  const n = who === 'row' ? v.rows.length : v.cols.length;
  const m = who === 'row' ? v.cols.length : v.rows.length;
  const pay = (mine: number, other: number) => (who === 'row' ? v.pay[mine][other][0] : v.pay[other][mine][1]);
  for (let a = 0; a < n; a++) if ([...Array(n).keys()].every((b) => b === a || [...Array(m).keys()].every((o) => pay(a, o) > pay(b, o)))) return a;
  return null;
}
function survivors(v: PayoffVisual): { rows: number[]; cols: number[] } {
  let rows = v.rows.map((_, i) => i);
  let cols = v.cols.map((_, i) => i);
  let again = true;
  while (again) {
    again = false;
    for (const b of [...rows].reverse())
      if (rows.some((a) => a !== b && cols.every((c) => v.pay[a][c][0] > v.pay[b][c][0]))) {
        rows = rows.filter((x) => x !== b);
        again = true;
      }
    for (const b of [...cols].reverse())
      if (cols.some((a) => a !== b && rows.every((r) => v.pay[r][a][1] > v.pay[r][b][1]))) {
        cols = cols.filter((x) => x !== b);
        again = true;
      }
  }
  return { rows, cols };
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
function mixP(v: PayoffVisual): string {
  // the column player's payoff from each column is linear in p: col0 = p·A + (1−p)·B, col1 = p·X + (1−p)·Y
  const [A, B, X, Y] = [v.pay[0][0][1], v.pay[1][0][1], v.pay[0][1][1], v.pay[1][1][1]];
  let num = Y - B;
  let den = A - B - X + Y;
  if (den < 0) [num, den] = [-num, -den];
  const g = gcd(num, den);
  return den / g === 1 ? `${num / g}` : `${num / g}/${den / g}`;
}

function check(p: Puzzle) {
  const v = picture(p);
  expect(p.prompt).toMatch(/at the same time/);
  expect(p.prompt).toMatch(/know the whole table/);
  const ne = equilibria(v);
  if (p.interaction.type === 'multi') {
    if (p.answer.type !== 'multi') throw new Error('bad answer');
    const want = new Set(ne.length ? ne : ['none']);
    const got = new Set(p.interaction.choices.filter((c) => p.answer.type === 'multi' && p.answer.correct.includes(c.id)).map((c) => (c.text === 'None of them' ? 'none' : box(v, c.text!))));
    expect([...got].sort()).toEqual([...want].sort());
    return;
  }
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  const correct = p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text!;
  if (/dominant strategy/.test(p.prompt)) {
    const who = new RegExp(`Does ${v.rowPlayer.replace(/[()]/g, '\\$&')} have`).test(p.prompt) ? 'row' : 'col';
    const d = dominantOf(v, who);
    const names = who === 'row' ? v.rows : v.cols;
    expect(correct).toBe(d === null ? correct.startsWith('No') && correct : `Yes — ${low(names[d])}`);
    if (d === null) expect(correct).toMatch(/^No/);
    return;
  }
  if (/best for both/.test(p.prompt)) {
    const m = /^Stable: (.+) · Best for both: (.+)$/.exec(correct)!;
    expect(ne).toEqual([box(v, m[1])]);
    const [sr, sc] = ne[0].split(',').map(Number);
    const [br, bc] = box(v, m[2]).split(',').map(Number);
    expect(v.pay[br][bc][0]).toBeGreaterThan(v.pay[sr][sc][0]);
    expect(v.pay[br][bc][1]).toBeGreaterThan(v.pay[sr][sc][1]);
    // and no box is better for both than that one
    v.pay.forEach((row) => row.forEach(([a, b]) => expect(a > v.pay[br][bc][0] && b > v.pay[br][bc][1]).toBe(false)));
    return;
  }
  if (/What remains/.test(p.prompt)) {
    const s = survivors(v);
    const only = /^Only (.+)$/.exec(correct);
    if (only) {
      expect(s.rows.length * s.cols.length).toBe(1);
      expect(box(v, only[1])).toBe(`${s.rows[0]},${s.cols[0]}`);
    } else {
      const m = new RegExp(`^${v.rowPlayer.replace(/[()]/g, '\\$&')}: (.+); ${v.colPlayer.replace(/[()]/g, '\\$&')}: (.+)$`).exec(correct)!;
      expect(
        m[1]
          .split(' or ')
          .map((x) => v.rows.findIndex((y) => low(y) === x))
          .sort(),
      ).toEqual(s.rows);
      expect(
        m[2]
          .split(' or ')
          .map((x) => v.cols.findIndex((y) => low(y) === x))
          .sort(),
      ).toEqual(s.cols);
    }
    return;
  }
  // mixing
  expect(ne).toEqual([]);
  expect(correct).toBe(`${mixP(v)} of the time`);
  const [n, d] = mixP(v).split('/').map(Number);
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(d);
}

describe('game.matrix — independent check', () => {
  const puzzles = samplePuzzles('game.matrix', PER_TIER, 'ind-mat');
  it('samples every tier and every question', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    for (const re of [/dominant strategy/, /best for both/, /stable —/, /What remains/, /How often/])
      expect(
        puzzles.some((p) => re.test(p.prompt)),
        String(re),
      ).toBe(true);
    expect(
      puzzles.some((p) => p.answer.type === 'multi' && p.answer.correct.includes('none')),
      'some games with no stable outcome',
    ).toBe(true);
    expect(
      puzzles.some((p) => p.answer.type === 'multi' && p.answer.correct.length === 2),
      'some games with two',
    ).toBe(true);
  });
  for (const p of puzzles) it(`${p.id}: the answer is right`, () => check(p));
});
