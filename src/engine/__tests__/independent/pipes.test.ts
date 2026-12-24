/**
 * 10.7 independent check. The board is read from its descriptions in words.
 * A flood fill of its own confirms that every tile is reached and nothing
 * leaks. The number of solutions comes from sweeping the board cell by cell
 * and remembering only the cut edge: which pipes cross it and which of them
 * already belong together. That counts every network at once, without
 * building a single one.
 */
import { describe, expect, it } from 'vitest';
import { checkResponse, correctResponse, wrongResponse } from '../../answers';
import { describePipes } from '../../grids/describe';
import type { GridRotateInteraction, PipesVisual, Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const all = samplePuzzles('wing.pipes');

type Side = 'up' | 'down' | 'left' | 'right';
const STEP: Record<Side, [number, number]> = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
const FACING: Record<Side, Side> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const CLOCKWISE: Side[] = ['up', 'right', 'down', 'left'];
/** Openings of the tiles before they are turned, as docs/INTERACTIONS.md gives them. */
const LIE: Record<string, Side[]> = { end: ['up'], straight: ['up', 'down'], corner: ['up', 'right'], tee: ['up', 'right', 'down'], cross: ['up', 'right', 'down', 'left'], blocked: [] };
const turned = (kind: string, quarters: number): Side[] => LIE[kind].map((s) => CLOCKWISE[(CLOCKWISE.indexOf(s) + quarters) % 4]);

/** The answer as the picture's description gives it. */
function readAnswer(p: Puzzle, it: GridRotateInteraction): { sides: Side[][]; source: number; locked: number[] } {
  const text = describePipes(p.explanation.answerVisual as PipesVisual);
  const src = /source at row (\d+), column (\d+)\./.exec(text)!;
  const cells = [...text.matchAll(/Row \d+: ([^.]+)\./g)].flatMap((m) => m[1].split('; '));
  expect(cells).toHaveLength(it.rows * it.cols);
  return {
    sides: cells.map((c) => (c === 'blocked' ? [] : (/pointing (.+?)(?: \(locked\))?$/.exec(c)![1].split(/, | and /) as Side[]))),
    source: (Number(src[1]) - 1) * it.cols + Number(src[2]) - 1,
    locked: cells.flatMap((c, i) => (c.endsWith('(locked)') ? [i] : [])),
  };
}

/** Flood fill from the source; also counts the open ends. */
function flood(rows: number, cols: number, sides: Side[][], source: number): { reached: number; leaks: number } {
  const next = (i: number, s: Side) => {
    const r = Math.floor(i / cols) + STEP[s][0];
    const c = (i % cols) + STEP[s][1];
    return r >= 0 && r < rows && c >= 0 && c < cols ? r * cols + c : null;
  };
  let leaks = 0;
  sides.forEach((list, i) => {
    for (const s of list) {
      const to = next(i, s);
      if (to === null || !sides[to].includes(FACING[s])) leaks++;
    }
  });
  const wet = new Set<number>();
  const pour = (i: number) => {
    if (wet.has(i)) return;
    wet.add(i);
    for (const s of sides[i]) {
      const to = next(i, s);
      if (to !== null && sides[to].includes(FACING[s])) pour(to);
    }
  };
  pour(source);
  return { reached: wet.size, leaks };
}

/** All ways to lay the tiles so that they form one network without a leak. */
function countBySweep(rows: number, cols: number, ways: Side[][][]): number {
  // the cut: for every column the pipe going down (0 = none, otherwise its group), then the pipe going right
  let cuts = new Map<string, number>([[new Array(cols + 1).fill(0).join(), 1]]);
  const used = ways.map((w) => w[0].length > 0);
  const last = used.lastIndexOf(true);
  const renumber = (cut: number[]) => {
    const names = new Map<number, number>();
    return cut.map((g) => {
      if (!g) return 0;
      if (!names.has(g)) names.set(g, names.size + 1);
      return names.get(g)!;
    });
  };
  let whole = 0;
  for (let i = 0; i < rows * cols; i++) {
    const c = i % cols;
    const after = new Map<string, number>();
    for (const [key, n] of cuts) {
      const cut = key.split(',').map(Number);
      if (c === 0 && cut[cols] !== 0) continue; // a pipe ran into the right wall
      const above = cut[c];
      const left = cut[cols];
      for (const way of ways[i]) {
        if (way.includes('up') !== above > 0 || way.includes('left') !== left > 0) continue;
        const now = cut.slice();
        now[c] = 0;
        now[cols] = 0;
        if (above && above === left) continue; // would close a ring, which leaves some tile out
        const group = above || left || 99;
        const down = way.includes('down');
        const right = way.includes('right');
        if (above && left) for (let k = 0; k <= cols; k++) if (now[k] === left) now[k] = group;
        if (down) now[c] = group;
        if (right) now[cols] = group;
        if (way.length && !now.includes(group)) {
          // this group is finished: fine only when it is everything
          if (i === last && now.every((g) => g === 0)) whole += n;
          continue;
        }
        const k = renumber(now).join();
        after.set(k, (after.get(k) ?? 0) + n);
      }
    }
    cuts = after;
  }
  return whole;
}

describe('one network, no leaks, one solution', () => {
  it.each(all.map((p) => [p.id, p] as const))('%s', (_, p) => {
    const it = p.interaction as GridRotateInteraction;
    const { rows, cols, tiles } = it;
    const a = readAnswer(p, it);
    expect(a.source).toBe(it.source);
    const free = tiles.filter((t) => t.kind !== 'blocked').length;
    expect(flood(rows, cols, a.sides, a.source)).toEqual({ reached: free, leaks: 0 });

    // each tile can be turned from its start to its place in the answer, and locked tiles are there already
    const same = (x: Side[], y: Side[]) => x.length === y.length && x.every((s) => y.includes(s));
    const start = tiles.map((t) => turned(t.kind, t.rot));
    tiles.forEach((t, i) => {
      expect([0, 1, 2, 3].some((q) => same(turned(t.kind, q), a.sides[i]))).toBe(true);
      if (t.fixed) expect(same(start[i], a.sides[i])).toBe(true);
      expect(a.locked.includes(i)).toBe(!!t.fixed && t.kind !== 'blocked');
    });
    expect(flood(rows, cols, start, it.source).leaks).toBeGreaterThan(0);
    // most tiles start out wrong
    const movable = tiles.flatMap((t, i) => (t.fixed ? [] : [i]));
    expect(movable.filter((i) => !same(start[i], a.sides[i])).length).toBeGreaterThanOrEqual(movable.length * 0.6);

    // every way of lying that differs in its connections
    const ways = tiles.map((t) => {
      const seen = new Map<string, Side[]>();
      for (const q of t.fixed ? [t.rot] : [0, 1, 2, 3]) {
        const w = turned(t.kind, q);
        seen.set([...w].sort().join(), w);
      }
      return [...seen.values()];
    });
    expect(countBySweep(rows, cols, ways)).toBe(1);

    // sizes, locked tiles and blocked cells for each tier
    expect(rows).toBe(p.difficulty + 3);
    expect(cols).toBe(rows);
    const locked = tiles.filter((t) => t.fixed && t.kind !== 'blocked').length;
    if (p.difficulty <= 2) expect([locked, rows * cols - free]).toEqual([0, 0]);
    else {
      expect(locked).toBeGreaterThanOrEqual(2);
      expect(rows * cols - free).toBeGreaterThanOrEqual(2);
    }

    // the checker: the answer, the same network with straight pipes turned halfway, the start, one tile off, a turned locked tile
    expect(checkResponse(p, correctResponse(p)!).correct).toBe(true);
    expect(checkResponse(p, wrongResponse(p)!).correct).toBe(false);
    const r = correctResponse(p)!;
    if (r.type !== 'grid-rotate') throw new Error('wrong response');
    const halfway = r.rotations.map((q, i) => (tiles[i].kind === 'straight' && !tiles[i].fixed ? (q + 2) % 4 : q));
    expect(checkResponse(p, { type: 'grid-rotate', rotations: halfway }).correct).toBe(true);
    const one = movable.find((i) => tiles[i].kind !== 'cross')!;
    expect(checkResponse(p, { type: 'grid-rotate', rotations: r.rotations.map((q, i) => (i === one ? (q + 1) % 4 : q)) }).correct).toBe(false);
    const straight = tiles.findIndex((t) => t.fixed && t.kind === 'straight');
    if (straight >= 0) expect(checkResponse(p, { type: 'grid-rotate', rotations: r.rotations.map((q, i) => (i === straight ? (q + 2) % 4 : q)) }).correct).toBe(false);

    // the third hint tells the truth
    const h = /^The .+ at R(\d+)C(\d+) points (.+)\. \(/.exec(p.hints[2])!;
    expect(same(a.sides[(Number(h[1]) - 1) * cols + Number(h[2]) - 1], h[3].split(/, | and /) as Side[])).toBe(true);
  });

  it('every step that settles a tile says how it lies in the answer', () => {
    for (const p of all) {
      const it = p.interaction as GridRotateInteraction;
      const a = readAnswer(p, it);
      for (const s of p.explanation.steps) {
        const m = /(?:^The|^If the) .+? at R(\d+)C(\d+) .*[Ss]o it points (.+)\.$/.exec(s);
        if (m) expect([...a.sides[(Number(m[1]) - 1) * it.cols + Number(m[2]) - 1]].sort(), `${p.id}: ${s}`).toEqual(m[3].split(/, | and /).sort());
      }
    }
  });
});

describe('the sweep itself', () => {
  const ways = (kinds: string[]) =>
    kinds.map((k) => {
      const seen = new Map<string, Side[]>();
      for (const q of [0, 1, 2, 3]) seen.set([...turned(k, q)].sort().join(), turned(k, q));
      return [...seen.values()];
    });
  it('counts small boards that can be checked by hand', () => {
    expect(countBySweep(1, 2, ways(['end', 'end']))).toBe(1);
    expect(countBySweep(2, 2, ways(['corner', 'corner', 'end', 'end']))).toBe(1);
    // four ends in a square: two pairs, never one network; four corners: a ring
    expect(countBySweep(2, 2, ways(['end', 'end', 'end', 'end']))).toBe(0);
    expect(countBySweep(2, 2, ways(['corner', 'corner', 'corner', 'corner']))).toBe(0);
    // a cross in the middle of 3 × 3 with ends in two opposite corners: two mirror images
    expect(countBySweep(3, 3, ways(['end', 'corner', 'end', 'corner', 'cross', 'corner', 'end', 'corner', 'end']))).toBe(2);
  });
});
