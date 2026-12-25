/**
 * Star Battle (12.2): a square board divided into as many regions as it has
 * rows. Every row, every column and every region has exactly one star, and
 * stars never touch, not even at a corner.
 *
 * `settleStars` works a board out with certain steps only, the easiest kind
 * first. A cell is a place left until a star or a step rules it out. Each
 * kind of step has a level, and the hardest one needed is the difficulty of
 * the board:
 *  1. a row, column or region with one place left (a star rules out its row,
 *     column and region and the cells around it);
 *  2. a region whose places are all in one row or column, or the other way
 *     round; a cell that every place left in some region, row or column
 *     rules out;
 *  3. two regions that share two rows or columns, or the other way round;
 *  4. three of them that share three, or a what-if that leaves a region, row or column without a place within a
 *     few steps.
 */
import { range } from '../util';

export interface StarSpec {
  size: number;
  /** Region of every cell; regions are numbered in the order they appear in reading order. */
  regions: number[];
}
export type StarLevel = 1 | 2 | 3 | 4;
export interface Unit {
  kind: 'row' | 'col' | 'region';
  at: number;
}
export interface StarStep {
  kind: 'star' | 'within' | 'common' | 'sets' | 'try';
  level: StarLevel;
  /** The units it looks at: the one with one place left, the one whose places are given in `left`, or the set. */
  of: Unit[];
  /** within, sets: the units that are taken by them. */
  take?: Unit[];
  /** Places left in `of` when the step is taken. */
  left: number[];
  star?: number;
  /** Cells ruled out by the step (not listed for a star). */
  out: number[];
  trial?: { cell: number; after: number; broke: Unit };
}
export interface StarSolution {
  steps: StarStep[];
  stars: number[];
}
/** A what-if has to break within this many further stars. */
export const LONGEST_RUN = 3;

interface Board {
  size: number;
  regions: readonly number[];
  units: { unit: Unit; cells: number[] }[];
  /** For every cell the units it is in: row, column, region (indices into `units`). */
  of: number[][];
}

interface Lines {
  cells: number[];
  units: Board['units'];
  /** For every cell the cells in its row and column and around it, as a list and as a table. */
  near: number[][];
  table: Uint8Array;
}
/** What does not depend on the regions, once per size. */
const LINES = new Map<number, Lines>();
function linesOf(n: number): Lines {
  const known = LINES.get(n);
  if (known) return known;
  const cells = range(n * n);
  const row = (i: number) => Math.floor(i / n);
  const touch = (a: number, b: number) => Math.abs(row(a) - row(b)) <= 1 && Math.abs((a % n) - (b % n)) <= 1;
  const near = cells.map((i) => cells.filter((k) => k !== i && (row(k) === row(i) || k % n === i % n || touch(i, k))));
  const table = new Uint8Array(n ** 4);
  near.forEach((ks, i) => ks.forEach((k) => (table[i * n * n + k] = 1)));
  const units = [
    ...range(n).map((at) => ({ unit: { kind: 'row', at } as Unit, cells: cells.filter((i) => row(i) === at) })),
    ...range(n).map((at) => ({ unit: { kind: 'col', at } as Unit, cells: cells.filter((i) => i % n === at) })),
  ];
  const made = { cells, units, near, table };
  LINES.set(n, made);
  return made;
}

function boardOf({ size: n, regions }: StarSpec): Board {
  const mine: number[][] = range(n).map(() => []);
  regions.forEach((r, i) => mine[r].push(i));
  return {
    size: n,
    regions,
    units: [...linesOf(n).units, ...mine.map((cells, at) => ({ unit: { kind: 'region', at } as Unit, cells }))],
    of: regions.map((r, i) => [Math.floor(i / n), n + (i % n), 2 * n + r]),
  };
}
/** Would a star in one cell rule out the other? */
const sees = (b: Board, i: number, k: number) => i !== k && (b.regions[i] === b.regions[k] || linesOf(b.size).table[i * b.size * b.size + k] === 1);

export type StarMark = 'on' | 'off' | null;
/** What the stars on the board say: how many, which of them get in each other's way, and whether the board is solved. */
export function judgeStars(s: StarSpec, marks: readonly StarMark[]) {
  const b = boardOf(s);
  const stars = marks.flatMap((m, i) => (m === 'on' ? [i] : []));
  const clash = stars.filter((i) => stars.some((k) => sees(b, i, k)));
  return { stars: stars.length, clash, done: stars.length === s.size && !clash.length };
}

interface Work {
  b: Board;
  open: Uint8Array;
  /** Does the unit have its star? */
  has: Uint8Array;
  stars: number[];
}

function place(w: Work, cell: number) {
  w.stars.push(cell);
  w.open[cell] = 0;
  for (const k of linesOf(w.b.size).near[cell]) w.open[k] = 0;
  for (const k of w.b.units[w.b.of[cell][2]].cells) w.open[k] = 0;
  for (const u of w.b.of[cell]) w.has[u] = 1;
}
const left = (w: Work, u: number) => w.b.units[u].cells.filter((i) => w.open[i]);

/** Level 1: a unit with one place left; regions first, since they are the easiest to see. */
function single(w: Work): { step?: StarStep; broke?: Unit } {
  const { b, open, has } = w;
  let [one, star] = [-1, -1];
  for (let k = 0; k < has.length; k++) {
    const u = (k + 2 * b.size) % has.length;
    if (has[u]) continue;
    let [count, last] = [0, -1];
    for (const i of b.units[u].cells)
      if (open[i]) {
        last = i;
        if (++count > 1) break;
      }
    if (!count) return { broke: b.units[u].unit };
    if (count === 1 && one < 0) [one, star] = [u, last];
  }
  return one < 0 ? {} : { step: { kind: 'star', level: 1, of: [b.units[one].unit], left: [star], star, out: [] } };
}

/** Level 2: the places of one unit all lie in another one, or all rule out the same cell. */
function pointing(w: Work): StarStep | null {
  const { b, open } = w;
  let common: StarStep | null = null;
  for (let u = b.units.length - 1; u >= 0; u--) {
    if (w.has[u]) continue;
    const places = left(w, u);
    const mine = Math.floor(u / b.size);
    for (let kind = 0; kind < 3; kind++) {
      const v = b.of[places[0]][kind];
      if (kind === mine || places.some((i) => b.of[i][kind] !== v)) continue;
      const out = b.units[v].cells.filter((i) => open[i] && b.of[i][mine] !== u);
      if (out.length) return { kind: 'within', level: 2, of: [b.units[u].unit], take: [b.units[v].unit], left: places, out };
    }
    // nobody checks this for more than a handful of places
    if (common || places.length > 5) continue;
    const out = linesOf(b.size).cells.filter((i) => open[i] && b.of[i][mine] !== u && places.every((k) => sees(b, k, i)));
    if (out.length) common = { kind: 'common', level: 2, of: [b.units[u].unit], left: places, out };
  }
  return common;
}

/** Two units that take up two of another kind (level 3), or three that take up three (level 4). */
function sets(w: Work, size: 2 | 3): StarStep | null {
  const { b, open, has } = w;
  const n = b.size;
  for (const [mine, theirs] of [
    [2, 0],
    [2, 1],
    [0, 2],
    [1, 2],
  ]) {
    // for every unit without a star, which units of the other kind its places are in, as bits
    const free: { u: number; reach: number }[] = [];
    for (let u = mine * n; u < mine * n + n; u++) {
      if (has[u]) continue;
      let reach = 0;
      for (const i of b.units[u].cells) if (open[i]) reach |= 1 << (b.of[i][theirs] - theirs * n);
      if (bits(reach) <= size) free.push({ u, reach });
    }
    for (const group of size === 2 ? pairs(free) : triples(free)) {
      const all = group.reduce((a, x) => a | x.reach, 0);
      if (bits(all) !== size) continue;
      const chosen = group.map((x) => x.u);
      const taken = range(n).filter((k) => all & (1 << k));
      const out = taken.flatMap((k) => b.units[theirs * n + k].cells.filter((i) => open[i] && !chosen.includes(b.of[i][mine])));
      if (!out.length) continue;
      return {
        kind: 'sets',
        level: size === 2 ? 3 : 4,
        of: chosen.map((u) => b.units[u].unit),
        take: taken.map((k) => b.units[theirs * n + k].unit),
        left: chosen.flatMap((u) => left(w, u)).sort((x, y) => x - y),
        out: out.sort((x, y) => x - y),
      };
    }
  }
  return null;
}
function bits(x: number): number {
  let n = 0;
  for (let y = x; y; y &= y - 1) n++;
  return n;
}
function* pairs<T>(xs: readonly T[]): Generator<T[]> {
  for (let i = 0; i < xs.length; i++) for (let k = i + 1; k < xs.length; k++) yield [xs[i], xs[k]];
}
function* triples<T>(xs: readonly T[]): Generator<T[]> {
  for (let i = 0; i < xs.length; i++) for (let k = i + 1; k < xs.length; k++) for (let m = k + 1; m < xs.length; m++) yield [xs[i], xs[k], xs[m]];
}

/** Level 4: suppose a star in a cell and follow the single places; the shortest way to a contradiction. */
function trial(w: Work): StarStep | null {
  let best: StarStep | null = null;
  for (let i = 0; i < w.open.length; i++) {
    if (!w.open[i]) continue;
    const t: Work = { b: w.b, open: w.open.slice(), has: w.has.slice(), stars: [] };
    place(t, i);
    const most = best ? best.trial!.after - 1 : LONGEST_RUN;
    for (let after = 0; after <= most; after++) {
      const x = single(t);
      if (x.broke) {
        best = { kind: 'try', level: 4, of: [], left: [], out: [i], trial: { cell: i, after, broke: x.broke } };
        break;
      }
      if (!x.step) break;
      place(t, x.step.star!);
    }
    if (best?.trial!.after === 0) break;
  }
  return best;
}

/** How far the certain steps up to a level get; `open` cells are still undecided. */
export function followStars(s: StarSpec, upTo: StarLevel = 4): StarSolution & { open: number; broke: boolean } {
  const w: Work = { b: boardOf(s), open: new Uint8Array(s.size * s.size).fill(1), has: new Uint8Array(3 * s.size), stars: [] };
  const steps: StarStep[] = [];
  while (w.stars.length < s.size) {
    const one = single(w);
    if (one.broke) return { steps, stars: w.stars, open: s.size * s.size, broke: true };
    const step = one.step ?? (upTo >= 2 ? pointing(w) : null) ?? (upTo >= 3 ? sets(w, 2) : null) ?? (upTo >= 4 ? (sets(w, 3) ?? trial(w)) : null);
    if (!step) break;
    steps.push(step);
    if (step.star !== undefined) place(w, step.star);
    for (const i of step.out) w.open[i] = 0;
  }
  return { steps, stars: w.stars.slice().sort((a, b) => a - b), open: w.open.reduce((a, x) => a + x, 0), broke: false };
}

/** The whole way to the solution with steps up to a level, or null when they do not get there. */
export function settleStars(s: StarSpec, upTo: StarLevel = 4): StarSolution | null {
  const x = followStars(s, upTo);
  return x.broke || x.stars.length < s.size ? null : { steps: x.steps, stars: x.stars };
}
