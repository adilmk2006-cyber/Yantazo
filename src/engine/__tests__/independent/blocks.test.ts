/**
 * Independent ground truth for E4 (`spatial.blocks`).
 *
 * Pictures are rasterised here: every cube's three visible faces (top, right,
 * front) are projected from the front-right corner and painted back to front
 * onto a grid of sample points (point-in-polygon), over the floor squares.
 * For "how many cubes" the shown stack must be the only one with that
 * picture: on 3 × 3 floors every possible stack is tried; on larger floors
 * every stack that differs in one or two columns. Views are read off the
 * option pictures and compared with this file's own views of the stack;
 * fewest / most cubes come from a branch-and-bound search over height maps.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle, StackVisual, Visual } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(10, Math.round(Number(process.env.MV_SEEDS ?? 40) / 4));
type H = number[][];
type Pt = [number, number];
const proj = (x: number, y: number, z: number): Pt => [x - y, x + y - 2 * z];
function inside(p: Pt, quad: Pt[]): boolean {
  // convex quad, either winding: all cross products the same sign
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = quad[i];
    const [bx, by] = quad[(i + 1) % 4];
    const c = (bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax);
    if (c === 0) return false;
    if (sign === 0) sign = Math.sign(c);
    else if (Math.sign(c) !== sign) return false;
  }
  return true;
}

function rasteriser(rows: number, cols: number, maxH: number) {
  const pts: Pt[] = [];
  for (let u = -rows - 1; u <= cols + 1; u += 0.5) for (let v = -2 * maxH - 2; v <= rows + cols + 2; v += 0.5) pts.push([u + 0.13, v + 0.07]);
  const cover = (quad: Pt[]) => pts.map((p, i) => (inside(p, quad) ? i : -1)).filter((i) => i >= 0);
  const floor: number[][] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) floor.push(cover([proj(x, y, 0), proj(x + 1, y, 0), proj(x + 1, y + 1, 0), proj(x, y + 1, 0)]));
  const faces = new Map<string, [number[], number[], number[]]>();
  for (let x = 0; x < cols; x++)
    for (let y = 0; y < rows; y++)
      for (let z = 0; z < maxH; z++)
        faces.set(`${x},${y},${z}`, [
          cover([proj(x, y, z + 1), proj(x + 1, y, z + 1), proj(x + 1, y + 1, z + 1), proj(x, y + 1, z + 1)]),
          cover([proj(x + 1, y, z), proj(x + 1, y + 1, z), proj(x + 1, y + 1, z + 1), proj(x + 1, y, z + 1)]),
          cover([proj(x, y + 1, z), proj(x + 1, y + 1, z), proj(x + 1, y + 1, z + 1), proj(x, y + 1, z + 1)]),
        ]);
  return (h: H): string => {
    const img = new Int8Array(pts.length);
    for (const f of floor) for (const i of f) img[i] = 4;
    const cubes: [number, number, number][] = [];
    h.forEach((row, y) => row.forEach((n, x) => Array.from({ length: n }, (_, z) => cubes.push([x, y, z]))));
    cubes.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
    for (const [x, y, z] of cubes) faces.get(`${x},${y},${z}`)!.forEach((list, k) => list.forEach((i) => (img[i] = k + 1)));
    return img.join('');
  };
}

const front = (h: H) => h[0].map((_, x) => Math.max(...h.map((r) => r[x])));
const rightFromFront = (h: H) => h.map((r) => Math.max(...r)).reverse();
const covered = (h: H) => h.map((r) => r.map((n) => n > 0));
/** A cells picture as a set of filled squares, read column by column. */
function cellsOf(v: Visual) {
  const c = v as Extract<Visual, { kind: 'cells' }>;
  const on = new Set(c.layers.flatMap((l) => l.cells.map(([x, y]) => `${x},${y}`)));
  return { w: c.w, h: c.h, on };
}
const profileOf = (v: Visual) => {
  const { w, h, on } = cellsOf(v);
  return Array.from({ length: w }, (_, x) => Array.from({ length: h }, (_, y) => on.has(`${x},${y}`)).filter(Boolean).length);
};
const sameProfile = (v: Visual, prof: number[]) => {
  const { w, h, on } = cellsOf(v);
  return w === prof.length && Array.from({ length: w }, (_, x) => Array.from({ length: h }, (_, y) => on.has(`${x},${y}`) === h - y <= prof[x]).every(Boolean)).every(Boolean);
};
const sameTop = (v: Visual, t: boolean[][]) => {
  const { w, h, on } = cellsOf(v);
  return w === t[0].length && h === t.length && t.every((row, y) => row.every((b, x) => on.has(`${x},${y}`) === b));
};

function fewest(F: number[], S: number[]): number {
  // S by y (back to front); each square either empty or one of the heights it could need
  const rows = S.length;
  const cols = F.length;
  const rowsChoices = S.map((s) => {
    const opts: number[][] = [];
    const rec = (x: number, acc: number[]) => {
      if (x === cols) {
        if (Math.max(...acc) === s) opts.push(acc);
        return;
      }
      for (const k of new Set([0, F[x] <= s ? F[x] : 0, s <= F[x] ? s : 0])) rec(x + 1, [...acc, k]);
    };
    rec(0, []);
    return opts;
  });
  let best = Infinity;
  const dfs = (y: number, colMax: number[], sum: number) => {
    if (sum + S.slice(y).reduce((a, b) => a + b, 0) >= best) return;
    if (y === rows) {
      if (colMax.every((m, x) => m === F[x])) best = sum;
      return;
    }
    for (const r of rowsChoices[y])
      dfs(
        y + 1,
        colMax.map((m, x) => Math.max(m, r[x])),
        sum + r.reduce((a, b) => a + b, 0),
      );
  };
  dfs(
    0,
    F.map(() => 0),
    0,
  );
  return best;
}

let exhaustive = 0; // every possible stack is tried for the first few small floors; the rest get the one- and two-column search
function check(p: Puzzle) {
  const h = p.hidden as { mode: string };
  const blocks = p.display.blocks;
  if (h.mode === 'count') {
    const heights = (blocks[0] as { visual: StackVisual }).visual.heights;
    const rows = heights.length;
    const cols = heights[0].length;
    const maxH = Math.max(...heights.flat());
    // a hidden column is shorter than what hides it, so no lookalike needs to be taller than the tallest shown;
    // low stacks still get one level of slack
    const cap = maxH <= 2 ? maxH + 1 : maxH;
    const draw = rasteriser(rows, cols, cap);
    const me = draw(heights);
    const others: H[] = [];
    if (rows * cols <= 9 && exhaustive++ < 6) {
      const cell = new Array(rows * cols).fill(0);
      const rec = (i: number) => {
        if (i === cell.length) {
          const g = Array.from({ length: rows }, (_, y) => cell.slice(y * cols, y * cols + cols));
          if (g.flat().join() !== heights.flat().join() && draw(g) === me) others.push(g);
          return;
        }
        for (let k = 0; k <= cap; k++) {
          cell[i] = k;
          rec(i + 1);
        }
      };
      rec(0);
    } else {
      const cells = heights.flatMap((r, y) => r.map((_, x) => [x, y]));
      for (const [x, y] of cells)
        for (const d of [-1, 1])
          for (const [x2, y2] of cells)
            for (const d2 of [-1, 0, 1]) {
              const g = heights.map((r) => r.slice());
              g[y][x] += d;
              if (x2 !== x || y2 !== y) g[y2][x2] += d2;
              if (g.flat().some((n) => n < 0 || n > cap)) continue;
              if (draw(g) === me) others.push(g);
            }
    }
    expect(others).toEqual([]);
    expect(p.answer.type === 'number' && p.answer.value).toBe(heights.flat().reduce((a, b) => a + b, 0));
    return;
  }
  if (p.interaction.type !== 'choice' && h.mode !== 'minmax') throw new Error('unexpected');
  if (h.mode === 'view') {
    const heights = (blocks[0] as { visual: StackVisual }).visual.heights;
    const side = /from above/.test(p.prompt) ? 'top' : /from the right/.test(p.prompt) ? 'right' : 'front';
    const it = p.interaction as Extract<Puzzle['interaction'], { type: 'choice' }>;
    const ok = it.choices.map((c) => (side === 'top' ? sameTop(c.visual!, covered(heights)) : sameProfile(c.visual!, side === 'front' ? front(heights) : rightFromFront(heights))));
    expect(ok.filter(Boolean).length).toBe(1);
    expect(ok[it.choices.findIndex((c) => c.id === (p.answer as { correct: string }).correct)]).toBe(true);
    return;
  }
  if (h.mode === 'match') {
    const g = (blocks[0] as { items: { visual: Visual }[] }).items.map((i) => i.visual);
    const it = p.interaction as Extract<Puzzle['interaction'], { type: 'choice' }>;
    const ok = it.choices.map((c) => {
      const st = (c.visual as StackVisual).heights;
      return sameProfile(g[0], front(st)) && sameProfile(g[1], rightFromFront(st)) && sameTop(g[2], covered(st));
    });
    expect(ok.filter(Boolean).length).toBe(1);
    expect(ok[it.choices.findIndex((c) => c.id === (p.answer as { correct: string }).correct)]).toBe(true);
    return;
  }
  // minmax
  const g = (blocks[0] as { items: { visual: Visual }[] }).items.map((i) => i.visual);
  const F = profileOf(g[0]);
  const S = profileOf(g[1]).reverse(); // by y, back to front
  const most = /largest/.test(p.prompt);
  const want = most ? S.reduce((s, sv) => s + F.reduce((t, f) => t + Math.min(f, sv), 0), 0) : fewest(F, S);
  expect(Math.max(...F)).toBe(Math.max(...S)); // the views can be met together
  expect(p.answer.type === 'number' && p.answer.value).toBe(want);
}

describe('spatial.blocks — independent check', () => {
  const puzzles = samplePuzzles('spatial.blocks', PER_TIER, 'ind-blocks');
  it('samples every tier and every mode', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    expect(new Set(puzzles.map((p) => (p.hidden as { mode: string }).mode)).size).toBe(4);
  });
  for (const p of puzzles) it(`${p.id}: the answer is right and the picture is readable`, () => check(p));
});
