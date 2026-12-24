/**
 * 10.5 independent check: no guess is ever needed. This file has its own
 * counting and its own way of working: along the open edge it lists every
 * arrangement of mines cell by cell, combines the separate stretches with the
 * total, and opens what is safe in all of them. At every step some cell must
 * be certain, until the field is finished.
 */
import { describe, expect, it } from 'vitest';
import { checkResponse, correctResponse, wrongResponse } from '../../answers';
import type { MinefieldVisual, MinesInteraction, Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const all = samplePuzzles('wing.mines');

interface Field {
  rows: number;
  cols: number;
  total: number;
  mine: boolean[];
}
const name = (f: Field, i: number) => `R${Math.floor(i / f.cols) + 1}C${(i % f.cols) + 1}`;
function neighbours(f: Field, i: number): number[] {
  const out: number[] = [];
  for (const dr of [-1, 0, 1])
    for (const dc of [-1, 0, 1]) {
      const r = Math.floor(i / f.cols) + dr;
      const c = (i % f.cols) + dc;
      if ((dr || dc) && r >= 0 && c >= 0 && r < f.rows && c < f.cols) out.push(r * f.cols + c);
    }
  return out;
}
/** The field as the explanation gives it. */
function read(p: Puzzle): { f: Field; it: MinesInteraction } {
  const it = p.interaction as MinesInteraction;
  const m = /^The (\d+) mines are at (.+)\. Every other cell is safe\.$/.exec(p.explanation.answer)!;
  const mine = Array.from({ length: it.rows * it.cols }, () => false);
  for (const [, r, c] of m[2].matchAll(/R(\d+)C(\d+)/g)) mine[(Number(r) - 1) * it.cols + Number(c) - 1] = true;
  expect(mine.filter(Boolean)).toHaveLength(Number(m[1]));
  return { f: { rows: it.rows, cols: it.cols, total: it.total, mine }, it };
}
const count = (f: Field, i: number) => neighbours(f, i).filter((x) => f.mine[x]).length;

function open(f: Field, shown: Set<number>, start: number) {
  if (shown.has(start)) return;
  expect(f.mine[start]).toBe(false);
  shown.add(start);
  if (count(f, start) === 0) for (const x of neighbours(f, start)) open(f, shown, x);
}

type Tally = { always: boolean[]; never: boolean[] };
/** All arrangements of one stretch of the edge, grouped by how many mines they use. */
const listed = new Map<string, Map<number, Tally>>();
function arrangements(cells: number[], clues: { need: number; cells: number[] }[]): Map<number, Tally> {
  const key = `${cells.join()}|${clues.map((c) => `${c.need}:${c.cells.join()}`).join('/')}`;
  const known = listed.get(key);
  if (known) return known;
  const out = new Map<number, Tally>();
  const put = cells.map(() => false);
  const need = clues.map((c) => c.need);
  const room = clues.map((c) => c.cells.length);
  const touch = cells.map((c) => clues.flatMap((x, k) => (x.cells.includes(c) ? [k] : [])));
  const go = (i: number, used: number) => {
    if (i === cells.length) {
      let t = out.get(used);
      if (!t) out.set(used, (t = { always: cells.map(() => true), never: cells.map(() => true) }));
      put.forEach((m, x) => (m ? (t.never[x] = false) : (t.always[x] = false)));
      return;
    }
    for (const m of [false, true]) {
      put[i] = m;
      for (const k of touch[i]) {
        room[k]--;
        if (m) need[k]--;
      }
      if (touch[i].every((k) => need[k] >= 0 && need[k] <= room[k])) go(i + 1, used + (m ? 1 : 0));
      for (const k of touch[i]) {
        room[k]++;
        if (m) need[k]++;
      }
    }
  };
  go(0, 0);
  listed.set(key, out);
  return out;
}

/** Cells that are certain now; `useTotal` also counts the mines that are left. */
function certain(f: Field, shown: Set<number>, useTotal: boolean): { safe: number[]; mines: number[] } {
  const closed = f.mine.map((_, i) => i).filter((i) => !shown.has(i));
  const clues = [...shown].map((i) => ({ need: count(f, i), cells: neighbours(f, i).filter((x) => !shown.has(x)) })).filter((c) => c.cells.length);
  const edge = new Set(clues.flatMap((c) => c.cells));
  // stretches: cells that share a number belong together; the cells are taken in the order a walk along the edge meets them
  const stretches: { cells: number[]; clues: typeof clues }[] = [];
  const left = new Set(edge);
  while (left.size) {
    const cells = [[...left][0]];
    left.delete(cells[0]);
    const mine = new Set<(typeof clues)[number]>();
    for (let i = 0; i < cells.length; i++)
      for (const c of clues)
        if (c.cells.includes(cells[i])) {
          mine.add(c);
          for (const x of c.cells) if (left.delete(x)) cells.push(x);
        }
    stretches.push({ cells, clues: [...mine] });
  }
  const lists = stretches.map((s) => arrangements(s.cells, s.clues));
  const away = closed.filter((i) => !edge.has(i));
  const totals = (skip: number) => lists.reduce((acc, l, i) => (i === skip ? acc : new Set([...acc].flatMap((a) => [...l.keys()].map((c) => a + c)))), new Set([0]));
  const fits = (n: number) => !useTotal || (n <= f.total && f.total - n <= away.length);
  const safe: number[] = [];
  const mines: number[] = [];
  stretches.forEach((s, i) => {
    const rest = [...totals(i)];
    const kept = [...lists[i]].filter(([n]) => rest.some((o) => fits(o + n))).map(([, t]) => t);
    expect(kept.length).toBeGreaterThan(0);
    s.cells.forEach((c, x) => {
      if (kept.every((t) => t.never[x])) safe.push(c);
      else if (kept.every((t) => t.always[x])) mines.push(c);
    });
  });
  if (useTotal && away.length) {
    const sums = [...totals(-1)].filter(fits);
    if (sums.every((n) => n === f.total)) safe.push(...away);
    else if (sums.every((n) => f.total - n === away.length)) mines.push(...away);
  }
  return { safe, mines };
}
/** Plays only certain cells; true when the field is finished. */
function finish(f: Field, start: number[], useTotal: boolean): boolean {
  const shown = new Set(start);
  const goal = f.mine.filter((m) => !m).length;
  while (shown.size < goal) {
    const { safe, mines } = certain(f, shown, useTotal);
    for (const i of mines) expect(f.mine[i], `${name(f, i)} was called a mine`).toBe(true);
    if (!safe.length) return false;
    for (const i of safe) open(f, shown, i);
  }
  return true;
}
/** One number at a time, and nothing more. */
function byNumbersAlone(f: Field, start: number[]): boolean {
  const shown = new Set(start);
  const found = new Set<number>();
  for (let moved = true; moved; ) {
    moved = false;
    for (const i of [...shown]) {
      const near = neighbours(f, i).filter((x) => !shown.has(x) && !found.has(x));
      if (!near.length) continue;
      const need = count(f, i) - neighbours(f, i).filter((x) => found.has(x)).length;
      if (need === 0) near.forEach((x) => open(f, shown, x));
      else if (need === near.length) near.forEach((x) => found.add(x));
      else continue;
      moved = true;
    }
  }
  return shown.size === f.mine.filter((m) => !m).length;
}

describe('no guess is ever needed', () => {
  it.each(all.map((p) => [p.id, p] as const))('%s', (_, p) => {
    const { f, it: field } = read(p);
    const tier = p.difficulty;
    // the opening is what opens around one empty cell
    const hub = field.open.find((i) => count(f, i) === 0)!;
    const opened = new Set<number>();
    open(f, opened, hub);
    expect([...opened].sort((a, b) => a - b)).toEqual(field.open);
    expect(finish(f, field.open, true)).toBe(true);
    // tiers: single numbers are enough only in tier 1, and the total is needed only in tier 4
    expect(byNumbersAlone(f, field.open)).toBe(tier === 1);
    expect(finish(f, field.open, false)).toBe(tier < 4);
    // the sizes promised for each tier
    expect(p.prompt).toContain(`${f.total} mines`);
    const size = `${f.rows}x${f.cols}`;
    expect({ 1: ['6x6'], 2: ['8x8', '9x8'], 3: ['9x9', '10x8', '10x10'], 4: ['12x12', '16x9'] }[tier]).toContain(size);
    // hints: the last one names a cell that is certain at once or after marking certain mines, never the mines themselves
    const third = /^A safe cell to start with: R(\d+)C(\d+)\.$/.exec(p.hints[2])!;
    const i = (Number(third[1]) - 1) * f.cols + Number(third[2]) - 1;
    expect(f.mine[i]).toBe(false);
    expect(certain(f, new Set(field.open), true).safe).toContain(i);
    // the drawing of the answer
    const v = p.explanation.answerVisual as MinefieldVisual;
    expect([...v.cells]).toEqual(f.mine.map((m, x) => (m ? 'M' : String(count(f, x)))));
    // the checker
    expect(checkResponse(p, correctResponse(p)!).correct).toBe(true);
    expect(checkResponse(p, wrongResponse(p)!).correct).toBe(false);
    const oneShort = correctResponse(p)!;
    if (oneShort.type === 'mines') expect(checkResponse(p, { type: 'mines', moves: oneShort.moves.slice(0, -1) }).correct).toBe(false);
  });

  it('every number in the explanation’s steps is the number in that cell', () => {
    for (const p of all) {
      const { f } = read(p);
      for (const s of p.explanation.steps)
        for (const [, n, r, c] of s.matchAll(/the (\d) at R(\d+)C(\d+)/gi)) expect(count(f, (Number(r) - 1) * f.cols + Number(c) - 1), `${p.id}: ${s}`).toBe(Number(n));
    }
  });
});
