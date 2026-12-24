/**
 * Pipes (10.7): turn the tiles until every tile is joined to the source and
 * no pipe ends at a wall or at the side of another tile.
 *
 * A tile is a set of openings: 1 up, 2 right, 4 down, 8 left. The finished
 * network is always a tree: the tiles of a tree with n cells have 2(n − 1)
 * openings, so once all n are joined without a leak there is no room for a
 * ring.
 *
 * `settlePipes` works the way a person does and only takes certain steps:
 *   1 — walls and neighbours: a pipe cannot point at something closed;
 *   2 — no group of tiles may close itself off from the rest;
 *   3 — no ring.
 * A board it finishes has exactly one solution; the few it cannot finish are
 * not used.
 */
import type { GridRotateInteraction, PipeKind } from '../types';
import { range } from '../util';

export const UP = 1;
export const RIGHT = 2;
export const DOWN = 4;
export const LEFT = 8;
export const DIRS = [UP, RIGHT, DOWN, LEFT] as const;
export type Dir = (typeof DIRS)[number];
export const opposite = (d: number): Dir => (d === UP ? DOWN : d === DOWN ? UP : d === LEFT ? RIGHT : LEFT);

/** Openings of each kind before it is turned. */
const BASE: Record<PipeKind, number> = { blocked: 0, end: UP, straight: UP | DOWN, corner: UP | RIGHT, tee: UP | RIGHT | DOWN, cross: 15 };

/** The openings of a tile after some quarter turns clockwise. */
export function openings(kind: PipeKind, rot: number): number {
  const b = BASE[kind];
  return ((b << rot) | (b >> (4 - rot))) & 15;
}
export function kindOf(mask: number): PipeKind {
  const n = DIRS.filter((d) => mask & d).length;
  return n === 0 ? 'blocked' : n === 1 ? 'end' : n === 3 ? 'tee' : n === 4 ? 'cross' : mask === (UP | DOWN) || mask === (LEFT | RIGHT) ? 'straight' : 'corner';
}
/** The quarter turns that give these openings (the smallest number when several do). */
export const turnsFor = (mask: number): number => range(4).find((r) => openings(kindOf(mask), r) === mask)!;
/** The different ways a kind can lie. */
export const waysOf = (kind: PipeKind): number[] => [...new Set(range(4).map((r) => openings(kind, r)))];

export interface PipesSpec {
  rows: number;
  cols: number;
  kinds: PipeKind[];
  source: number;
  /** Openings of the locked tiles; missing for the ones that can be turned. */
  locked: Record<number, number>;
}

/** The board of a puzzle as the solver sees it. */
export function specOf(it: GridRotateInteraction): PipesSpec {
  return {
    rows: it.rows,
    cols: it.cols,
    kinds: it.tiles.map((t) => t.kind),
    source: it.source,
    locked: Object.fromEntries(it.tiles.flatMap((t, i) => (t.fixed && t.kind !== 'blocked' ? [[i, openings(t.kind, t.rot)]] : []))),
  };
}
export const masksOf = (it: GridRotateInteraction, rotations: readonly number[]) => it.tiles.map((t, i) => openings(t.kind, rotations[i]));

/** Judges turned tiles; `legal` is false when a locked tile was turned or the list does not fit the board. */
export function judgeTurns(it: GridRotateInteraction, rotations: readonly number[]): PipesState & { legal: boolean } {
  const legal = rotations.length === it.tiles.length && rotations.every((r, i) => Number.isInteger(r) && r >= 0 && r <= 3 && (!it.tiles[i].fixed || r === it.tiles[i].rot));
  const g = judgePipes(it.rows, it.cols, masksOf(it, legal ? rotations : it.tiles.map((t) => t.rot)), it.source);
  return { ...g, done: legal && g.done, legal };
}

/** The cell on one side, or −1 for a wall. */
export function beside(rows: number, cols: number, i: number, d: number): number {
  const r = Math.floor(i / cols);
  const c = i % cols;
  if (d === UP) return r > 0 ? i - cols : -1;
  if (d === DOWN) return r < rows - 1 ? i + cols : -1;
  if (d === LEFT) return c > 0 ? i - 1 : -1;
  return c < cols - 1 ? i + 1 : -1;
}

/* ---------------- judging a board ---------------- */

export interface PipesState {
  /** Tiles joined to the source, the source included. */
  joined: boolean[];
  /** Openings that meet nothing: `[cell, side]`. */
  leaks: [number, number][];
  tiles: number;
  done: boolean;
}

export function judgePipes(rows: number, cols: number, masks: readonly number[], source: number): PipesState {
  const leaks: [number, number][] = [];
  masks.forEach((m, i) => {
    for (const d of DIRS) {
      if (!(m & d)) continue;
      const to = beside(rows, cols, i, d);
      if (to < 0 || !(masks[to] & opposite(d))) leaks.push([i, d]);
    }
  });
  const joined = masks.map(() => false);
  joined[source] = true;
  const queue = [source];
  for (const i of queue)
    for (const d of DIRS) {
      const to = masks[i] & d ? beside(rows, cols, i, d) : -1;
      if (to >= 0 && masks[to] & opposite(d) && !joined[to]) {
        joined[to] = true;
        queue.push(to);
      }
    }
  const tiles = masks.filter(Boolean).length;
  return { joined, leaks, tiles, done: leaks.length === 0 && queue.length === tiles };
}

/* ---------------- working it out ---------------- */

export type PipeLevel = 1 | 2 | 3;
export interface PipeStep {
  level: PipeLevel;
  cell: number;
  /** Ways of turning it that this step rules out. */
  out: number[];
  /** What is left; one entry means the tile is settled. */
  left: number[];
  /** Level 2 and 3: the tiles that would be closed off, or the ones with the ring. */
  group: number[];
}

type Ways = number[][];

/** What is known about one side of a tile: true open, false closed, null not yet. */
function side(ways: Ways, i: number, d: number): boolean | null {
  const own = ways[i];
  if (own.every((m) => m & d)) return true;
  if (own.every((m) => !(m & d))) return false;
  return null;
}
/** What the cell on that side says: a wall, a blocked cell or a neighbour that never points here is closed. */
export function across(s: PipesSpec, ways: Ways, i: number, d: number): boolean | null {
  const to = beside(s.rows, s.cols, i, d);
  return to < 0 ? false : side(ways, to, opposite(d));
}
const fits = (s: PipesSpec, ways: Ways, i: number, m: number) => DIRS.every((d) => across(s, ways, i, d) !== !(m & d));

/** Follows walls and neighbours until nothing changes. Returns the cell that got stuck, or −1. */
function follow(s: PipesSpec, ways: Ways, from: number[], note?: (step: PipeStep) => void): number {
  const queue = from.slice();
  const waiting = new Set(queue);
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    waiting.delete(i);
    if (ways[i].length === 1 && fits(s, ways, i, ways[i][0])) continue;
    const left = ways[i].filter((m) => fits(s, ways, i, m));
    if (left.length === ways[i].length) continue;
    const out = ways[i].filter((m) => !left.includes(m));
    if (!left.length) return i;
    ways[i] = left;
    note?.({ level: 1, cell: i, out, left, group: [] });
    for (const d of DIRS) {
      const to = beside(s.rows, s.cols, i, d);
      if (to >= 0 && s.kinds[to] !== 'blocked' && !waiting.has(to)) {
        waiting.add(to);
        queue.push(to);
      }
    }
  }
  return -1;
}

/** The tiles certainly joined to this one, whether anything can still be added, and whether they hold a ring. */
function groupOf(s: PipesSpec, ways: Ways, start: number): { cells: number[]; open: boolean; ring: boolean } {
  const cells = [start];
  const seen = new Set(cells);
  let joints = 0;
  let open = false;
  for (const i of cells)
    for (const d of DIRS) {
      const to = beside(s.rows, s.cols, i, d);
      if (to < 0) continue;
      const here = side(ways, i, d);
      const there = side(ways, to, opposite(d));
      if (here === true || there === true) {
        joints++;
        if (!seen.has(to)) {
          seen.add(to);
          cells.push(to);
        }
      } else if (here === null && there === null) open = true;
    }
  return { cells, open, ring: joints / 2 >= cells.length };
}

/** Is this way of lying impossible because it closes off a group or makes a ring? */
function shuts(s: PipesSpec, ways: Ways, i: number, m: number, total: number): { level: 2 | 3; group: number[] } | null {
  const trial = ways.slice();
  trial[i] = [m];
  // the tiles it would meet have to answer it, which settles an end or a half-known bend
  for (const d of DIRS) {
    const to = m & d ? beside(s.rows, s.cols, i, d) : -1;
    if (to >= 0) trial[to] = trial[to].filter((x) => x & opposite(d));
  }
  const g = groupOf(s, trial, i);
  if (g.ring) return { level: 3, group: g.cells };
  if (!g.open && g.cells.length < total) return { level: 2, group: g.cells };
  return null;
}

/** One step of kind 2 or 3, or null. */
function groupStep(s: PipesSpec, ways: Ways, total: number, upTo: PipeLevel): PipeStep | null {
  for (const level of [2, 3] as const) {
    if (level > upTo) break;
    for (let i = 0; i < ways.length; i++) {
      if (ways[i].length < 2) continue;
      for (const m of ways[i]) {
        const bad = shuts(s, ways, i, m, total);
        if (bad?.level === level) return { level, cell: i, out: [m], left: ways[i].filter((x) => x !== m), group: bad.group };
      }
    }
  }
  return null;
}

export const startWays = (s: PipesSpec): number[][] => s.kinds.map((k, i) => (i in s.locked ? [s.locked[i]] : waysOf(k)));

/** The certain steps that settle every tile, or null when the board has several solutions, none, or needs more than `upTo`. */
export function settlePipes(s: PipesSpec, upTo: PipeLevel = 3): PipeStep[] | null {
  const ways = startWays(s);
  const cells = range(ways.length).filter((i) => s.kinds[i] !== 'blocked');
  const total = cells.length;
  const steps: PipeStep[] = [];
  const note = (x: PipeStep) => steps.push(x);
  const take = (x: PipeStep): boolean => {
    steps.push(x);
    ways[x.cell] = x.left;
    const next = DIRS.map((d) => beside(s.rows, s.cols, x.cell, d)).filter((to) => to >= 0 && s.kinds[to] !== 'blocked');
    return x.left.length > 0 && follow(s, ways, next, note) < 0;
  };
  if (follow(s, ways, cells, note) >= 0) return null;
  while (cells.some((i) => ways[i].length > 1)) {
    const g = upTo >= 2 ? groupStep(s, ways, total, upTo) : null;
    if (!g || !take(g)) return null;
  }
  return judgePipes(
    s.rows,
    s.cols,
    ways.map((w) => w[0]),
    s.source,
  ).done
    ? steps
    : null;
}

/** The openings of every tile after the steps. */
export function settled(s: PipesSpec, steps: readonly PipeStep[]): number[] {
  const ways = startWays(s);
  for (const x of steps) ways[x.cell] = x.left;
  return ways.map((w) => w[0]);
}
