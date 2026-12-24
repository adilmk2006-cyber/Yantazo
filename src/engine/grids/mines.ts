/**
 * No-guess Minesweeper (10.5): the rules, the replay of a player's moves, and
 * a solver that only takes steps that follow for certain.
 *
 * The solver knows four techniques, and a board's tier is the hardest one it
 * needs: single numbers (1), pairs of numbers (2), every arrangement along a
 * connected front (3), and the total number of mines (4).
 */
import { range } from '../util';

export interface MinesSpec {
  rows: number;
  cols: number;
  /** How many mines there are; the player is told. */
  total: number;
  /** The cells that are open at the start. */
  open: number[];
}

const NEAR = new Map<string, number[][]>();
/** The up to eight cells around each cell. */
export function around(rows: number, cols: number): number[][] {
  const key = `${rows}x${cols}`;
  let near = NEAR.get(key);
  if (!near) {
    near = range(rows * cols).map((i) => {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const out: number[] = [];
      for (let y = Math.max(0, r - 1); y <= Math.min(rows - 1, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(cols - 1, c + 1); x++) if (y !== r || x !== c) out.push(y * cols + x);
      return out;
    });
    NEAR.set(key, near);
  }
  return near;
}
/** The number under every cell; −1 for a mine. */
export function countMines(rows: number, cols: number, mines: readonly number[]): number[] {
  const near = around(rows, cols);
  const mine = new Set(mines);
  return near.map((ns, i) => (mine.has(i) ? -1 : ns.reduce((n, x) => n + (mine.has(x) ? 1 : 0), 0)));
}
/** Opens a safe cell, and everything next to a cell with no mines around it. */
export function openFrom(near: number[][], numbers: readonly number[], shown: boolean[], start: number): number[] {
  const out: number[] = [];
  const queue = [start];
  while (queue.length) {
    const i = queue.pop()!;
    if (shown[i] || numbers[i] < 0) continue;
    shown[i] = true;
    out.push(i);
    if (numbers[i] === 0) queue.push(...near[i]);
  }
  return out;
}

/* ---------------- the solver ---------------- */

export type Level = 1 | 2 | 3 | 4;
export interface Deduction {
  level: Level;
  safe: number[];
  mines: number[];
  /** The open numbers it follows from (none for a step that only counts mines). */
  from: number[];
  /** Level 1: how many mines the number still needs. Level 2: the two needs. Level 3 and 4: how many arrangements there are. */
  n: number[];
}
export interface Known {
  /** The number shown in each open cell, or null. */
  seen: (number | null)[];
  mine: boolean[];
}

interface Need {
  at: number;
  need: number;
  cells: number[];
}
function needs(near: number[][], k: Known): Need[] {
  const out: Need[] = [];
  k.seen.forEach((n, at) => {
    if (!n) return;
    let need = n;
    const cells: number[] = [];
    for (const x of near[at])
      if (k.mine[x]) need--;
      else if (k.seen[x] === null) cells.push(x);
    if (cells.length) out.push({ at, need, cells });
  });
  return out;
}

function single(list: Need[]): Deduction[] {
  const out: Deduction[] = [];
  for (const { at, need, cells } of list)
    if (need === 0) out.push({ level: 1, safe: cells, mines: [], from: [at], n: [0] });
    else if (need === cells.length) out.push({ level: 1, safe: [], mines: cells, from: [at], n: [need] });
  return out;
}

/** Two numbers with cells in common: if one needs as many more mines as it has cells of its own, those are mines and the other's own cells are safe. */
function pair(list: Need[]): Deduction | null {
  let best: Deduction | null = null;
  for (const a of list)
    for (const b of list) {
      if (a === b || !a.cells.some((x) => b.cells.includes(x))) continue;
      const own = a.cells.filter((x) => !b.cells.includes(x));
      if (a.need - b.need !== own.length) continue;
      const others = b.cells.filter((x) => !a.cells.includes(x));
      if (!own.length && !others.length) continue;
      const d: Deduction = { level: 2, safe: others, mines: own, from: [a.at, b.at], n: [a.need, b.need] };
      if (!best || d.safe.length > best.safe.length) best = d;
    }
  return best;
}

/** Cells that touch exactly the same numbers are interchangeable: only how many of them are mines matters. */
interface Front {
  boxes: { cells: number[]; needs: number[] }[];
  needs: Need[];
}
function fronts(list: Need[]): Front[] {
  const touch = new Map<number, number[]>();
  list.forEach((n, i) => n.cells.forEach((c) => touch.set(c, [...(touch.get(c) ?? []), i])));
  const boxes = new Map<string, { cells: number[]; needs: number[] }>();
  for (const [c, ns] of touch) {
    const k = ns.join();
    if (!boxes.has(k)) boxes.set(k, { cells: [], needs: ns });
    boxes.get(k)!.cells.push(c);
  }
  const rest = new Set(boxes.values());
  const out: Front[] = [];
  while (rest.size) {
    const [first] = rest;
    rest.delete(first);
    const mine = [first];
    const nums = new Set(first.needs);
    for (let i = 0; i < mine.length; i++)
      for (const b of rest)
        if (b.needs.some((n) => mine[i].needs.includes(n))) {
          rest.delete(b);
          mine.push(b);
          b.needs.forEach((n) => nums.add(n));
        }
    const idx = [...nums];
    out.push({ boxes: mine.map((b) => ({ cells: b.cells, needs: b.needs.map((n) => idx.indexOf(n)) })), needs: idx.map((n) => list[n]) });
  }
  return out;
}

/** What the arrangements along one front allow, for each number of mines in it. */
interface Listing {
  ways: number;
  byCount: Map<number, { someMine: boolean[]; someSafe: boolean[] }>;
}
const MOST_STEPS = 60_000;
function listAll(f: Front): Listing | null {
  const need = f.needs.map((n) => n.need);
  const room = f.needs.map((n) => n.cells.length);
  const put = f.boxes.map(() => 0);
  const out: Listing = { ways: 0, byCount: new Map() };
  let steps = 0;
  const go = (i: number, used: number): boolean => {
    if (++steps > MOST_STEPS) return false;
    if (i === f.boxes.length) {
      out.ways++;
      let e = out.byCount.get(used);
      if (!e) out.byCount.set(used, (e = { someMine: put.map(() => false), someSafe: put.map(() => false) }));
      put.forEach((m, b) => {
        if (m) e.someMine[b] = true;
        if (m < f.boxes[b].cells.length) e.someSafe[b] = true;
      });
      return true;
    }
    const { cells, needs: ns } = f.boxes[i];
    const size = cells.length;
    const most = Math.min(size, ...ns.map((n) => need[n]));
    const least = Math.max(0, ...ns.map((n) => need[n] - (room[n] - size)));
    for (const n of ns) room[n] -= size;
    let fine = true;
    for (let m = least; m <= most && fine; m++) {
      put[i] = m;
      for (const n of ns) need[n] -= m;
      fine = go(i + 1, used + m);
      for (const n of ns) need[n] += m;
    }
    for (const n of ns) room[n] += size;
    return fine;
  };
  return go(0, 0) ? out : null;
}

function sure(f: Front, l: Listing, allowed: (count: number) => boolean): { safe: number[]; mines: number[] } {
  const safe: number[] = [];
  const mines: number[] = [];
  const kept = [...l.byCount].filter(([c]) => allowed(c)).map(([, e]) => e);
  f.boxes.forEach((b, i) => {
    if (kept.every((e) => !e.someMine[i])) safe.push(...b.cells);
    else if (kept.every((e) => !e.someSafe[i])) mines.push(...b.cells);
  });
  return { safe, mines };
}

/** The next certain step, by the easiest technique that gives one; null when only a guess is left (or the board is finished). */
export function nextStep(rows: number, cols: number, total: number, k: Known, upTo: Level = 4): Deduction | null {
  const near = around(rows, cols);
  const list = needs(near, k);
  const easy = single(list);
  if (easy.length) return easy[0];
  if (upTo < 2) return null;
  const two = pair(list);
  if (two) return two;
  if (upTo < 3) return null;
  const fs = fronts(list);
  const ls: Listing[] = [];
  let best: Deduction | null = null;
  for (const f of fs) {
    const l = listAll(f);
    if (!l) return null;
    ls.push(l);
    const { safe, mines } = sure(f, l, () => true);
    if ((safe.length || mines.length) && (!best || f.boxes.length < best.n[1])) best = { level: 3, safe, mines, from: f.needs.map((n) => n.at), n: [l.ways, f.boxes.length] };
  }
  if (best) return best;
  if (upTo < 4) return null;
  // the total: the fronts and the untouched cells have to share the mines that are left
  const left = total - k.mine.filter(Boolean).length;
  const edge = new Set(list.flatMap((n) => n.cells));
  const sea = range(rows * cols).filter((i) => k.seen[i] === null && !k.mine[i] && !edge.has(i));
  const counts = ls.map((l) => [...l.byCount.keys()]);
  const sums = (skip: number) => counts.reduce((acc, cs, i) => (i === skip ? acc : new Set([...acc].flatMap((a) => cs.map((c) => a + c)))), new Set([0]));
  const fits = (n: number) => n <= left && left - n <= sea.length;
  const safe: number[] = [];
  const mines: number[] = [];
  fs.forEach((f, i) => {
    const others = [...sums(i)];
    const s = sure(f, ls[i], (c) => others.some((o) => fits(o + c)));
    safe.push(...s.safe);
    mines.push(...s.mines);
  });
  const whole = [...sums(-1)].filter(fits);
  if (sea.length && whole.every((n) => n === left)) safe.push(...sea);
  else if (sea.length && whole.every((n) => left - n === sea.length)) mines.push(...sea);
  if (!safe.length && !mines.length) return null;
  return { level: 4, safe, mines, from: list.map((n) => n.at), n: [left, sea.length] };
}

export function startKnown(spec: MinesSpec, numbers: readonly number[]): Known {
  const k: Known = { seen: numbers.map(() => null), mine: numbers.map(() => false) };
  for (const i of spec.open) k.seen[i] = numbers[i];
  return k;
}
/** Adds a step to what is known; safe cells are opened, and spread from empty cells. */
export function takeStep(near: number[][], numbers: readonly number[], k: Known, d: Deduction): number[] {
  const shown = k.seen.map((n) => n !== null);
  const opened = d.safe.flatMap((i) => openFrom(near, numbers, shown, i));
  for (const i of opened) k.seen[i] = numbers[i];
  for (const i of d.mines) k.mine[i] = true;
  return opened;
}
/** Every step from the opening to the end, or null when logic gets stuck. */
export function solveMines(spec: MinesSpec, numbers: readonly number[], upTo: Level = 4): Deduction[] | null {
  const near = around(spec.rows, spec.cols);
  const k = startKnown(spec, numbers);
  let toOpen = numbers.filter((n, i) => n >= 0 && k.seen[i] === null).length;
  const steps: Deduction[] = [];
  while (toOpen) {
    const d = nextStep(spec.rows, spec.cols, spec.total, k, upTo);
    if (!d) return null;
    toOpen -= takeStep(near, numbers, k, d).length;
    steps.push(d);
  }
  return steps;
}

/* ---------------- playing ---------------- */

/** One thing the player did: pressed a cell (0) or put a flag on it or took it off (1). */
export type MinePress = [number, 0 | 1];
export interface MinesGame {
  shown: boolean[];
  flags: boolean[];
  /** The mine that was opened. */
  boom: number | null;
  won: boolean;
  /** The attempt has ended, one way or the other. */
  over: boolean;
  /** False when a move was impossible: outside the field, or after the end. */
  legal: boolean;
  /** What was open just before the last press. */
  before: boolean[];
}
/** Can a press on this open number open its neighbours: as many flags around it as it says, and something left to open? */
export const satisfied = (near: number[][], numbers: readonly number[], g: Pick<MinesGame, 'shown' | 'flags'>, i: number) =>
  g.shown[i] && near[i].filter((x) => g.flags[x]).length === numbers[i] && near[i].some((x) => !g.shown[x] && !g.flags[x]);

/** Replays the player's moves. A press opens a closed cell, or the neighbours of a satisfied number; a flagged cell cannot be pressed. */
export function playMines(spec: MinesSpec, mines: readonly number[], moves: readonly (readonly number[])[]): MinesGame {
  const { rows, cols } = spec;
  const near = around(rows, cols);
  const numbers = countMines(rows, cols, mines);
  const shown = numbers.map(() => false);
  for (const i of spec.open) shown[i] = true;
  const g: MinesGame = { shown, flags: numbers.map(() => false), boom: null, won: false, over: false, legal: true, before: shown.slice() };
  let toOpen = numbers.filter((n, i) => n >= 0 && !shown[i]).length;
  const open = (i: number) => {
    if (numbers[i] < 0) g.boom ??= i;
    else {
      const more = openFrom(near, numbers, shown, i);
      // opening an empty area takes the flags off it
      for (const x of more) g.flags[x] = false;
      toOpen -= more.length;
    }
  };
  for (const [i, kind] of moves) {
    if (g.over || !Number.isInteger(i) || i < 0 || i >= numbers.length || (kind !== 0 && kind !== 1)) {
      g.legal = false;
      break;
    }
    if (kind === 1) {
      if (!shown[i]) g.flags[i] = !g.flags[i];
      continue;
    }
    if (g.flags[i]) continue;
    g.before = shown.slice();
    if (!shown[i]) open(i);
    else if (satisfied(near, numbers, g, i)) for (const x of near[i]) if (!shown[x] && !g.flags[x]) open(x);
    g.won = g.boom === null && toOpen === 0;
    g.over = g.won || g.boom !== null;
  }
  return g;
}

/** The certain steps that were there to take, up to the first that opens a cell. */
export function pathFrom(spec: MinesSpec, numbers: readonly number[], shown: readonly boolean[]): Deduction[] {
  const k: Known = { seen: numbers.map((n, i) => (shown[i] ? n : null)), mine: numbers.map(() => false) };
  const near = around(spec.rows, spec.cols);
  const out: Deduction[] = [];
  for (;;) {
    const d = nextStep(spec.rows, spec.cols, spec.total, k);
    if (!d) return out;
    out.push(d);
    if (d.safe.length) {
      if (d.level === 4) return out;
      // working back, keep only the steps whose mines a later one relies on
      const used = new Set<number>();
      return out
        .reverse()
        .filter((s) => {
          if (s !== d && !s.mines.some((m) => used.has(m))) return false;
          for (const i of s.from) near[i].forEach((x) => used.add(x));
          return true;
        })
        .reverse();
    }
    takeStep(near, numbers, k, d);
  }
}

/** Presses that open every safe cell, in reading order. */
export function safePresses(spec: MinesSpec, mines: readonly number[]): MinePress[] {
  const numbers = countMines(spec.rows, spec.cols, mines);
  const near = around(spec.rows, spec.cols);
  const shown = numbers.map((_, i) => spec.open.includes(i));
  const out: MinePress[] = [];
  numbers.forEach((n, i) => {
    if (n < 0 || shown[i]) return;
    out.push([i, 0]);
    openFrom(near, numbers, shown, i);
  });
  return out;
}
