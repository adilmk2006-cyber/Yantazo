/**
 * Independent ground truth for W3 KenKen.
 *
 * Reads each generated puzzle the way the player sees it — the rules list and
 * the cage labels ("7+", "2−", "6×", "3÷", "4", or a bare target when the
 * operations are hidden) — and re-solves it with code written here
 * (cell-by-cell search in column-major order, a cage checked when it fills),
 * never touching `hidden`. It also checks what each tier promises.
 */
import { describe, expect, it } from 'vitest';
import type { GridEntryInteraction, Puzzle } from '../../types';
import { listItems, samplePuzzles } from './helpers';

interface Cage {
  cells: number[];
  target: number;
  op: '+' | '−' | '×' | '÷' | 'value' | 'any';
}

function read(p: Puzzle): { n: number; cages: Cage[]; hiddenOps: boolean } {
  const it = p.interaction as GridEntryInteraction;
  const hiddenOps = listItems(p).some((r) => r.includes('shows only a target'));
  const cages = it.cages!.map((c) => {
    const m = c.label.match(/^(\d+)([+−×÷]?)$/);
    if (!m) throw new Error(`${p.id}: unreadable label ${c.label}`);
    const op = (m[2] || (c.cells.length === 1 ? 'value' : 'any')) as Cage['op'];
    return { cells: c.cells, target: Number(m[1]), op };
  });
  return { n: it.rows, cages, hiddenOps };
}

function holds(vals: number[], op: Cage['op'], target: number): boolean {
  const sum = vals.reduce((a, b) => a + b, 0);
  const prod = vals.reduce((a, b) => a * b, 1);
  const two = vals.length === 2;
  const diff = two ? Math.abs(vals[0] - vals[1]) : -1;
  const quo = two ? Math.max(...vals) / Math.min(...vals) : -1;
  switch (op) {
    case 'value':
      return vals[0] === target;
    case '+':
      return sum === target;
    case '×':
      return prod === target;
    case '−':
      return diff === target;
    case '÷':
      return quo === target;
    case 'any':
      return sum === target || prod === target || diff === target || quo === target;
  }
}

function solveAll(n: number, cages: Cage[], limit = 2): number[][] {
  const owner = new Array<number>(n * n).fill(-1);
  cages.forEach((c, k) => c.cells.forEach((i) => (owner[i] = k)));
  const order: number[] = [];
  for (let c = 0; c < n; c++) for (let r = 0; r < n; r++) order.push(r * n + c);
  const g = new Array<number>(n * n).fill(0);
  const out: number[][] = [];
  const go = (k: number) => {
    if (out.length >= limit) return;
    if (k === order.length) return void out.push(g.slice());
    const i = order[k];
    const r = Math.floor(i / n);
    const c = i % n;
    for (let v = 1; v <= n; v++) {
      let clash = false;
      for (let x = 0; x < n && !clash; x++) clash = g[r * n + x] === v || g[x * n + c] === v;
      if (clash) continue;
      g[i] = v;
      const cage = cages[owner[i]];
      const vals = cage.cells.map((j) => g[j]);
      if (vals.every(Boolean) ? holds(vals, cage.op, cage.target) : true) go(k + 1);
      g[i] = 0;
    }
  };
  go(0);
  return out;
}

/** Cage combinations + Latin singles only (no other technique); returns whether every cell gets fixed. */
function cagesAndSingles(n: number, cages: Cage[]): boolean {
  const opts = Array.from({ length: n * n }, () => new Set(Array.from({ length: n }, (_, k) => k + 1)));
  const combos = cages.map((cage) => {
    const out: number[][] = [];
    const walk = (acc: number[]) => {
      if (acc.length === cage.cells.length) return void (holds(acc, cage.op, cage.target) && out.push(acc.slice()));
      for (let v = 1; v <= n; v++) {
        const i = cage.cells[acc.length];
        const sharesLine = acc.some((w, j) => w === v && (Math.floor(cage.cells[j] / n) === Math.floor(i / n) || cage.cells[j] % n === i % n));
        if (!sharesLine) walk([...acc, v]);
      }
    };
    walk([]);
    return out;
  });
  const lines = [...Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => r * n + c)), ...Array.from({ length: n }, (_, c) => Array.from({ length: n }, (_, r) => r * n + c))];
  for (let changed = true; changed; ) {
    changed = false;
    cages.forEach((cage, k) => {
      combos[k] = combos[k].filter((t) => t.every((v, j) => opts[cage.cells[j]].has(v)));
      cage.cells.forEach((i, j) => {
        for (const v of [...opts[i]])
          if (!combos[k].some((t) => t[j] === v)) {
            opts[i].delete(v);
            changed = true;
          }
      });
    });
    for (const l of lines) {
      for (const i of l)
        if (opts[i].size === 1) {
          const v = [...opts[i]][0];
          for (const j of l) if (j !== i && opts[j].delete(v)) changed = true;
        }
      for (let v = 1; v <= n; v++) {
        const at = l.filter((i) => opts[i].has(v));
        if (at.length === 1 && opts[at[0]].size > 1) {
          opts[at[0]] = new Set([v]);
          changed = true;
        }
      }
    }
    if (opts.some((o) => o.size === 0)) return false;
  }
  return opts.every((o) => o.size === 1);
}

const puzzles = samplePuzzles('wing.kenken', 25);

describe('wing.kenken re-solved from what the player sees', () => {
  it('samples every tier, and hidden operations appear at tier 4', () => {
    expect(new Set(puzzles.map((p) => p.difficulty))).toEqual(new Set([1, 2, 3, 4]));
    expect(puzzles.some((p) => read(p).hiddenOps)).toBe(true);
  });

  it('has exactly one solution, and it is the answer', () => {
    for (const p of puzzles) {
      const { n, cages } = read(p);
      const sols = solveAll(n, cages);
      expect(sols.length, p.id).toBe(1);
      expect(sols[0].map(String), p.id).toEqual(p.answer.type === 'grid-entry' ? p.answer.solution : null);
    }
  });

  it('keeps its tier promises: size, operations, labels and rules', () => {
    for (const p of puzzles) {
      const { n, cages, hiddenOps } = read(p);
      expect(n, p.id).toBe({ 1: 3, 2: 4, 3: 5, 4: 6 }[p.difficulty]);
      const ops = new Set(cages.filter((c) => c.cells.length > 1).map((c) => c.op));
      if (p.difficulty === 1) expect([...ops].every((o) => o === '+' || o === '−'), p.id).toBe(true);
      if (p.difficulty >= 2 && !hiddenOps) expect(ops.has('×') || ops.has('÷'), p.id).toBe(true);
      // − and ÷ only on two cells; bare targets only on one-cell cages unless the rules hide operations
      for (const c of cages) {
        if (c.op === '−' || c.op === '÷') expect(c.cells.length, p.id).toBe(2);
        if (c.op === 'any') expect(hiddenOps, p.id).toBe(true);
      }
      if (hiddenOps) expect(p.difficulty, p.id).toBe(4);
      // every cage is connected and the cages tile the grid
      const covered = cages.flatMap((c) => c.cells).sort((a, b) => a - b);
      expect(covered, p.id).toEqual(Array.from({ length: n * n }, (_, i) => i));
      for (const c of cages) {
        const seen = new Set([c.cells[0]]);
        for (let grow = true; grow; ) {
          grow = false;
          for (const i of c.cells)
            if (!seen.has(i) && [...seen].some((j) => Math.abs(j - i) === n || (Math.abs(j - i) === 1 && Math.floor(j / n) === Math.floor(i / n)))) {
              seen.add(i);
              grow = true;
            }
        }
        expect(seen.size, `${p.id}: cage ${c.cells} connected`).toBe(c.cells.length);
      }
      expect(cages.filter((c) => c.cells.length === 1).length, p.id).toBeLessThanOrEqual(p.difficulty <= 2 ? 2 : 1);
    }
  });

  it('tier 1 falls to cage combinations and singles alone', () => {
    for (const p of puzzles.filter((q) => q.difficulty === 1)) {
      const { n, cages } = read(p);
      expect(cagesAndSingles(n, cages), p.id).toBe(true);
    }
  });

  it('the solution picture shows the answer with the same cages', () => {
    for (const p of puzzles) {
      const it = p.interaction as GridEntryInteraction;
      const v = p.explanation.answerVisual;
      if (v?.kind !== 'numgrid' || p.answer.type !== 'grid-entry') throw new Error('no picture');
      expect(v.values).toEqual(p.answer.solution);
      expect(v.cages).toEqual(it.cages);
    }
  });
});
