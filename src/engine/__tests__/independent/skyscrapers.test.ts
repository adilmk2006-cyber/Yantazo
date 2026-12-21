/**
 * Independent ground truth for W2 skyscrapers.
 *
 * Reads each generated puzzle the way the player sees it — the rules list,
 * the edge numbers and the given heights on the interaction — and re-solves
 * it with code written here (cell-by-cell search in column-major order,
 * clues checked on finished lines), never touching `hidden`. It re-grades
 * the tier with its own propagators: edge rules, height caps, line orders
 * and singles, each re-implemented here with sets instead of bitmasks.
 */
import { describe, expect, it } from 'vitest';
import type { GridEntryInteraction, Puzzle } from '../../types';
import { listItems, samplePuzzles } from './helpers';

interface Seen {
  n: number;
  /** Each line in order from its first clue side, with the clue at each end (0 = none). */
  lines: { cells: number[]; front: number; back: number }[];
  givens: number[];
}

function read(p: Puzzle): Seen {
  const it = p.interaction as GridEntryInteraction;
  const n = it.rows;
  const num = (x: string | null) => (x === null ? 0 : Number(x));
  const e = it.edges!;
  const lines: Seen['lines'] = [];
  for (let r = 0; r < n; r++) lines.push({ cells: Array.from({ length: n }, (_, c) => r * n + c), front: num(e.left[r]), back: num(e.right[r]) });
  for (let c = 0; c < n; c++) lines.push({ cells: Array.from({ length: n }, (_, r) => r * n + c), front: num(e.top[c]), back: num(e.bottom[c]) });
  return { n, lines, givens: it.givens.map(num) };
}

const looks = (hs: number[]) => hs.filter((h, i) => hs.slice(0, i).every((x) => x < h)).length;

function solveAll(s: Seen, limit = 2): number[][] {
  const { n } = s;
  const order: number[] = [];
  for (let c = 0; c < n; c++) for (let r = 0; r < n; r++) order.push(r * n + c);
  const g = s.givens.slice();
  const out: number[][] = [];
  const lineOk = (l: Seen['lines'][number]) => {
    const hs = l.cells.map((i) => g[i]);
    if (hs.some((h) => !h)) return true;
    return (!l.front || looks(hs) === l.front) && (!l.back || looks(hs.slice().reverse()) === l.back);
  };
  const go = (k: number) => {
    if (out.length >= limit) return;
    if (k === order.length) {
      if (s.lines.every(lineOk)) out.push(g.slice());
      return;
    }
    const i = order[k];
    if (g[i]) return go(k + 1);
    for (let h = 1; h <= n; h++) {
      if (s.lines.some((l) => l.cells.includes(i) && l.cells.some((j) => g[j] === h))) continue;
      g[i] = h;
      if (s.lines.filter((l) => l.cells.includes(i)).every(lineOk)) go(k + 1);
      g[i] = 0;
    }
  };
  go(0);
  return out;
}

/** Propagates with the chosen rules; returns whether every height gets fixed. */
function propagate(s: Seen, use: { caps: boolean; orders: boolean }): boolean {
  const { n } = s;
  const opts = s.givens.map((h) => new Set(h ? [h] : Array.from({ length: n }, (_, k) => k + 1)));
  const fix = (i: number, h: number) => {
    opts[i] = new Set([h]);
  };
  for (const l of s.lines)
    for (const [clue, cells] of [
      [l.front, l.cells],
      [l.back, l.cells.slice().reverse()],
    ] as const) {
      if (clue === 1) fix(cells[0], n);
      if (clue === n) cells.forEach((i, k) => fix(i, k + 1));
      if (use.caps && clue > 1 && clue < n) cells.forEach((i, k) => opts[i].forEach((h) => h > n - clue + 1 + k && opts[i].delete(h)));
    }
  const orders = (cells: number[]): number[][] => {
    const out: number[][] = [];
    const walk = (acc: number[]) => {
      if (acc.length === cells.length) return void out.push(acc.slice());
      for (const h of opts[cells[acc.length]]) if (!acc.includes(h)) walk([...acc, h]);
    };
    walk([]);
    return out;
  };
  for (let changed = true; changed; ) {
    changed = false;
    for (const l of s.lines) {
      // naked: a fixed height leaves its line
      for (const i of l.cells)
        if (opts[i].size === 1) {
          const h = [...opts[i]][0];
          for (const j of l.cells) if (j !== i && opts[j].delete(h)) changed = true;
        }
      // hidden: a height with one place in the line
      for (let h = 1; h <= n; h++) {
        const at = l.cells.filter((i) => opts[i].has(h));
        if (at.length === 1 && opts[at[0]].size > 1) {
          fix(at[0], h);
          changed = true;
        }
      }
      if (!use.orders || (!l.front && !l.back)) continue;
      const fits = orders(l.cells).filter((o) => (!l.front || looks(o) === l.front) && (!l.back || looks(o.slice().reverse()) === l.back));
      l.cells.forEach((i, k) => {
        for (const h of [...opts[i]])
          if (!fits.some((o) => o[k] === h)) {
            opts[i].delete(h);
            changed = true;
          }
      });
    }
    if (opts.some((o) => o.size === 0)) return false;
  }
  return opts.every((o) => o.size === 1);
}

const puzzles = samplePuzzles('wing.skyscrapers', 25);

describe('wing.skyscrapers re-solved from what the player sees', () => {
  it('samples every tier', () => {
    expect(new Set(puzzles.map((p) => p.difficulty))).toEqual(new Set([1, 2, 3, 4]));
  });

  it('states the rules: heights 1..N once per line, edge numbers count what is visible', () => {
    for (const p of puzzles) {
      const n = (p.interaction as GridEntryInteraction).rows;
      const rules = listItems(p).join(' ');
      expect(rules, p.id).toContain(`from 1 to ${n}`);
      expect(rules, p.id).toMatch(/hides|blocks/);
      expect(rules, p.id).toMatch(/can see/);
    }
  });

  it('has exactly one solution, and it is the answer', () => {
    for (const p of puzzles) {
      const sols = solveAll(read(p));
      expect(sols.length, p.id).toBe(1);
      expect(sols[0].map(String), p.id).toEqual(p.answer.type === 'grid-entry' ? p.answer.solution : null);
    }
  });

  it('needs the technique its tier promises', () => {
    for (const p of puzzles) {
      const s = read(p);
      const plain = propagate(s, { caps: false, orders: false });
      const caps = propagate(s, { caps: true, orders: false });
      const orders = propagate(s, { caps: true, orders: true });
      if (p.difficulty === 1) expect(plain, `${p.id}: edge rules and singles finish tier 1`).toBe(true);
      if (p.difficulty === 2) expect([plain, caps], `${p.id}: tier 2 needs the caps, and they suffice`).toEqual([false, true]);
      if (p.difficulty === 3) expect([caps, orders], `${p.id}: tier 3 needs line orders, and they suffice`).toEqual([false, true]);
      if (p.difficulty === 4) expect(orders, `${p.id}: tier 4 needs more than line orders`).toBe(false);
    }
  });

  it('the solution picture shows the answer with the same edge numbers', () => {
    for (const p of puzzles) {
      const it = p.interaction as GridEntryInteraction;
      const v = p.explanation.answerVisual;
      if (v?.kind !== 'numgrid' || p.answer.type !== 'grid-entry') throw new Error('no picture');
      expect(v.values).toEqual(p.answer.solution);
      expect(v.edges).toEqual(it.edges);
    }
  });
});
