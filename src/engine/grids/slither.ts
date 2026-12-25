/**
 * Slitherlink (12.2): draw one closed loop along the grid lines. A number says
 * how many of the four sides of its cell the loop uses.
 *
 * Edges are numbered: first the horizontal ones row by row (above row 0, …,
 * below the last row), then the vertical ones row by row. Dots are the
 * corners of the cells, (rows + 1) × (cols + 1) of them.
 *
 * `settleLoop` works the way a person does and only takes certain steps:
 *   1 — counting: the sides of a number, and the lines at a dot (none or two);
 *   2 — one number together with its corners, and no loop closed too early;
 *   3 — two numbers that touch, taken together;
 *   4 — a what-if: try a line, and count until something breaks.
 * A board it finishes has exactly one solution.
 */
import { range } from '../util';

export interface SlitherSpec {
  rows: number;
  cols: number;
  clues: (number | null)[];
}
/** 'on' = part of the loop, 'off' = crossed out, null = undecided. */
export type EdgeMark = 'on' | 'off' | null;

export interface Shape {
  edges: number;
  dots: number;
  /** Top, right, bottom, left edge of every cell. */
  sides: number[][];
  /** The two dots of every edge. */
  ends: [number, number][];
  /** The edges at every dot (2 to 4). */
  at: number[][];
  /** The cells on both sides of every edge (1 or 2). */
  cells: number[][];
}
const shapes = new Map<string, Shape>();
export function shapeOf(rows: number, cols: number): Shape {
  const key = `${rows}x${cols}`;
  const known = shapes.get(key);
  if (known) return known;
  const H = (rows + 1) * cols;
  const h = (r: number, c: number) => r * cols + c;
  const v = (r: number, c: number) => H + r * (cols + 1) + c;
  const dot = (r: number, c: number) => r * (cols + 1) + c;
  const edges = H + rows * (cols + 1);
  const dots = (rows + 1) * (cols + 1);
  const ends: [number, number][] = [];
  for (let r = 0; r <= rows; r++) for (let c = 0; c < cols; c++) ends[h(r, c)] = [dot(r, c), dot(r, c + 1)];
  for (let r = 0; r < rows; r++) for (let c = 0; c <= cols; c++) ends[v(r, c)] = [dot(r, c), dot(r + 1, c)];
  const at: number[][] = range(dots).map(() => []);
  ends.forEach((d, e) => d.forEach((x) => at[x].push(e)));
  const sides = range(rows * cols).map((i) => {
    const [r, c] = [Math.floor(i / cols), i % cols];
    return [h(r, c), v(r, c + 1), h(r + 1, c), v(r, c)];
  });
  const cells: number[][] = range(edges).map(() => []);
  sides.forEach((s, i) => s.forEach((e) => cells[e].push(i)));
  const shape = { edges, dots, sides, ends, at, cells };
  shapes.set(key, shape);
  return shape;
}
/** The dots at the corners of a cell: top left, top right, bottom right, bottom left. */
export const cornersOf = (cols: number, i: number): number[] => {
  const tl = Math.floor(i / cols) * (cols + 1) + (i % cols);
  return [tl, tl + 1, tl + cols + 2, tl + cols + 1];
};

/* ---------------- judging a drawing ---------------- */

export interface LoopState {
  lines: number;
  /** Numbers that do not have exactly their number of lines. */
  wrong: number[];
  /** Dots where a line ends or lines branch. */
  loose: number[];
  /** Closed loops, whatever else is drawn. */
  loops: number;
  done: boolean;
}
export function judgeLoop(s: SlitherSpec, marks: readonly EdgeMark[]): LoopState {
  const g = shapeOf(s.rows, s.cols);
  const on = marks.map((m) => m === 'on');
  const lines = on.filter(Boolean).length;
  const wrong = range(s.clues.length).filter((i) => s.clues[i] !== null && g.sides[i].filter((e) => on[e]).length !== s.clues[i]);
  const loose = range(g.dots).filter((d) => ![0, 2].includes(g.at[d].filter((e) => on[e]).length));
  const seen = new Set<number>();
  let loops = 0;
  for (let e = 0; e < g.edges; e++) {
    if (!on[e] || seen.has(e)) continue;
    const part = [e];
    seen.add(e);
    let closed = true;
    for (const x of part)
      for (const d of g.ends[x]) {
        const next = g.at[d].filter((y) => on[y]);
        if (next.length !== 2) closed = false;
        for (const y of next)
          if (!seen.has(y)) {
            seen.add(y);
            part.push(y);
          }
      }
    if (closed) loops++;
  }
  return { lines, wrong, loose, loops, done: marks.length === g.edges && !wrong.length && !loose.length && loops === 1 };
}

/** The clue numbers and the loop round a region of cells. */
export function outline(rows: number, cols: number, inside: ReadonlySet<number>): { clues: number[]; loop: boolean[] } {
  const g = shapeOf(rows, cols);
  const loop = g.cells.map((cs) => cs.filter((i) => inside.has(i)).length === 1);
  return { clues: g.sides.map((s) => s.filter((e) => loop[e]).length), loop };
}

/* ---------------- working it out ---------------- */

export type LoopLevel = 1 | 2 | 3 | 4;
export type Break = { why: 'many' | 'few'; cell: number } | { why: 'fork' | 'end'; dot: number } | { why: 'early' };
export interface LoopStep {
  level: LoopLevel;
  kind: 'cell' | 'dot' | 'rest' | 'around' | 'early' | 'two' | 'try';
  /** The cells or the dot it is about. */
  at: number[];
  /** What it settles. */
  on: number[];
  off: number[];
  /** A what-if: the edge tried, what it was tried as, how many marks followed, and what broke. */
  trial?: { edge: number; as: 'on' | 'off'; after: number; broke: Break };
}

const NONE = 0;
const ON = 1;
const OFF = 2;
type Marks = Uint8Array;

/** Counts the lines and the undecided edges of a list. */
function tally(m: Marks, edges: readonly number[]): [number, number] {
  let on = 0;
  let open = 0;
  for (const e of edges) {
    if (m[e] === ON) on++;
    else if (m[e] === NONE) open++;
  }
  return [on, open];
}

/** Follows the lines from an edge. Returns the number of lines when they close, otherwise 0. */
function closedFrom(g: Shape, m: Marks, e: number): number {
  let dot = g.ends[e][1];
  const start = g.ends[e][0];
  let last = e;
  for (let n = 1; ; n++) {
    if (dot === start) return n;
    let next = -1;
    for (const x of g.at[dot])
      if (x !== last && m[x] === ON) {
        // a branch: no closed line, and following it could go round for ever
        if (next >= 0) return 0;
        next = x;
      }
    if (next < 0) return 0;
    const [a, b] = g.ends[next];
    dot = a === dot ? b : a;
    last = next;
  }
}
/** A loop is closed at `e`; is it the whole answer? */
function complete(s: SlitherSpec, g: Shape, m: Marks, size: number): boolean {
  let lines = 0;
  for (let e = 0; e < m.length; e++) if (m[e] === ON) lines++;
  return lines === size && s.clues.every((k, i) => k === null || tally(m, g.sides[i])[0] === k);
}

/**
 * Counts round the given cells and dots until nothing changes, or until more
 * than `most` marks are made. Returns what broke, or null. `note` gets every
 * step.
 */
function count(s: SlitherSpec, g: Shape, m: Marks, touched: readonly number[], note?: (x: LoopStep) => void, most = Infinity): Break | null {
  let made = 0;
  const queue: number[] = []; // cells as i, dots as −1 − d
  const waiting = new Set<number>();
  const push = (x: number) => {
    if (!waiting.has(x)) {
      waiting.add(x);
      queue.push(x);
    }
  };
  const wake = (e: number) => {
    for (const i of g.cells[e]) if (s.clues[i] !== null) push(i);
    for (const d of g.ends[e]) push(-1 - d);
  };
  for (const e of touched) wake(e);
  if (!touched.length) s.clues.forEach((k, i) => k !== null && push(i));
  for (let q = 0; q < queue.length; q++) {
    const x = queue[q];
    waiting.delete(x);
    const cell = x >= 0;
    const edges = cell ? g.sides[x] : g.at[-1 - x];
    const [on, open] = tally(m, edges);
    let set = NONE;
    if (cell) {
      const k = s.clues[x]!;
      if (on > k) return { why: 'many', cell: x };
      if (on + open < k) return { why: 'few', cell: x };
      if (open) set = on === k ? OFF : on + open === k ? ON : NONE;
    } else {
      if (on > 2) return { why: 'fork', dot: -1 - x };
      if (on === 1 && open === 0) return { why: 'end', dot: -1 - x };
      if (open) set = on === 2 ? OFF : open === 1 ? (on === 1 ? ON : OFF) : NONE;
    }
    if (set === NONE) continue;
    const changed = edges.filter((e) => m[e] === NONE);
    made += changed.length;
    if (made > most) return null;
    for (const e of changed) m[e] = set;
    note?.({ level: 1, kind: cell ? 'cell' : 'dot', at: [cell ? x : -1 - x], on: set === ON ? changed : [], off: set === OFF ? changed : [] });
    if (set === ON)
      for (const e of changed) {
        const size = closedFrom(g, m, e);
        if (size && !complete(s, g, m, size)) return { why: 'early' };
      }
    changed.forEach(wake);
  }
  return null;
}

/** Can the marks stay like this at a dot? */
function dotFits(g: Shape, m: Marks, d: number): boolean {
  const [on, open] = tally(m, g.at[d]);
  return on < 3 && (on !== 1 || open > 0);
}

function ones(x: number): number {
  let n = 0;
  for (; x; x &= x - 1) n++;
  return n;
}

/**
 * Lists every way to draw the sides of one or two cells that fits the marks
 * around them, and returns what all of them share.
 */
function together(s: SlitherSpec, g: Shape, m: Marks, cells: readonly number[]): { on: number[]; off: number[] } | null {
  const free = [...new Set(cells.flatMap((i) => g.sides[i]))].filter((e) => m[e] === NONE);
  if (!free.length) return null;
  const dots = [...new Set(cells.flatMap((i) => cornersOf(s.cols, i)))];
  // per cell: which of the free edges are its own, and how many of them it still needs
  const own = cells.map((i) => free.reduce((b, e, k) => (g.sides[i].includes(e) ? b | (1 << k) : b), 0));
  const need = cells.map((i) => s.clues[i]! - tally(m, g.sides[i])[0]);
  const t = m.slice();
  let always = (1 << free.length) - 1;
  let never = always;
  let ways = 0;
  for (let k = 0; k < 1 << free.length; k++) {
    let fits = true;
    for (let j = 0; j < own.length && fits; j++) fits = ones(k & own[j]) === need[j];
    // a way that agrees with everything so far can teach nothing new
    if (!fits || (ways && (always & ~k) === 0 && (never & k) === 0)) continue;
    free.forEach((e, b) => (t[e] = k & (1 << b) ? ON : OFF));
    if (!dots.every((d) => dotFits(g, t, d))) continue;
    let early = false;
    for (let b = 0; b < free.length && !early; b++)
      if (k & (1 << b)) {
        const size = closedFrom(g, t, free[b]);
        early = size > 0 && !complete(s, g, t, size);
      }
    if (early) continue;
    ways++;
    always &= k;
    never &= ~k;
    if (!always && !never) return null;
  }
  if (!ways) return null;
  return { on: free.filter((_, b) => always & (1 << b)), off: free.filter((_, b) => never & (1 << b)) };
}

/** An undecided edge between the two ends of one line: drawing it would close the loop. */
function early(s: SlitherSpec, g: Shape, m: Marks): number {
  const root = range(g.dots);
  const find = (x: number): number => (root[x] === x ? x : (root[x] = find(root[x])));
  for (let e = 0; e < g.edges; e++) if (m[e] === ON) root[find(g.ends[e][0])] = find(g.ends[e][1]);
  for (let e = 0; e < g.edges; e++) {
    if (m[e] !== NONE || find(g.ends[e][0]) !== find(g.ends[e][1])) continue;
    m[e] = ON;
    const size = closedFrom(g, m, e);
    const fine = size > 0 && complete(s, g, m, size);
    m[e] = NONE;
    if (!fine) return e;
  }
  return -1;
}

/** Pairs of numbers that share a side or a corner. */
function pairs(s: SlitherSpec): [number, number][] {
  const out: [number, number][] = [];
  s.clues.forEach((k, i) => {
    if (k === null) return;
    const [r, c] = [Math.floor(i / s.cols), i % s.cols];
    for (const [dr, dc] of [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, -1],
    ]) {
      const [R, C] = [r + dr, c + dc];
      if (R < s.rows && C >= 0 && C < s.cols && s.clues[R * s.cols + C] !== null) out.push([i, R * s.cols + C]);
    }
  });
  return out;
}

export interface LoopSolution {
  steps: LoopStep[];
  marks: EdgeMark[];
}

/**
 * The certain steps that settle every edge, or null when the board has
 * several solutions, none, or needs more than `upTo`.
 */
export function settleLoop(s: SlitherSpec, upTo: LoopLevel = 4): LoopSolution | null {
  const g = shapeOf(s.rows, s.cols);
  const m: Marks = new Uint8Array(g.edges);
  const steps: LoopStep[] = [];
  const note = (x: LoopStep) => steps.push(x);
  const numbers = range(s.clues.length).filter((i) => s.clues[i] !== null);
  const touching = upTo >= 3 ? pairs(s) : [];
  const take = (x: LoopStep): boolean => {
    for (const e of x.on) m[e] = ON;
    for (const e of x.off) m[e] = OFF;
    steps.push(x);
    for (const e of x.on) {
      const size = closedFrom(g, m, e);
      if (size && !complete(s, g, m, size)) return false;
    }
    return count(s, g, m, [...x.on, ...x.off], note) === null;
  };
  if (count(s, g, m, [], note)) return null;
  while (m.includes(NONE)) {
    // a finished loop: everything else is crossed out
    const line = m.indexOf(ON);
    const size = line < 0 ? 0 : closedFrom(g, m, line);
    if (size) {
      if (!complete(s, g, m, size)) return null;
      const rest = range(g.edges).filter((e) => m[e] === NONE);
      if (!take({ level: 1, kind: 'rest', at: [], on: [], off: rest })) return null;
      continue;
    }
    let step: LoopStep | null = null;
    if (upTo >= 2) {
      for (const i of numbers) {
        const t = together(s, g, m, [i]);
        if (t && t.on.length + t.off.length) {
          step = { level: 2, kind: 'around', at: [i], ...t };
          break;
        }
      }
      if (!step) {
        const e = early(s, g, m);
        if (e >= 0) step = { level: 2, kind: 'early', at: [], on: [], off: [e] };
      }
    }
    if (!step)
      for (const [a, b] of touching) {
        const t = together(s, g, m, [a, b]);
        if (t && t.on.length + t.off.length) {
          step = { level: 3, kind: 'two', at: [a, b], ...t };
          break;
        }
      }
    if (!step && upTo >= 4) step = whatIf(s, g, m);
    if (!step || !take(step)) return null;
  }
  const marks = [...m].map((x): EdgeMark => (x === ON ? 'on' : 'off'));
  return judgeLoop(s, marks).done ? { steps, marks } : null;
}

/** A what-if has to break within this many marks, so that a person can follow it. */
export const LONGEST_TRY = 12;

/** Tries single marks next to what is known, and returns the opposite of the one that breaks something soonest. */
function whatIf(s: SlitherSpec, g: Shape, m: Marks): LoopStep | null {
  let best: LoopStep | null = null;
  for (let e = 0; e < g.edges; e++) {
    if (m[e] !== NONE) continue;
    // start where something is known: at a line's end or at a number
    if (!g.ends[e].some((d) => tally(m, g.at[d])[0] === 1) && !g.cells[e].some((i) => s.clues[i] !== null)) continue;
    for (const as of [ON, OFF]) {
      const t = m.slice();
      t[e] = as;
      let after = 0;
      let broke = null as Break | null;
      if (as === ON) {
        const size = closedFrom(g, t, e);
        if (size && !complete(s, g, t, size)) broke = { why: 'early' };
      }
      broke ??= count(s, g, t, [e], (x) => (after += x.on.length + x.off.length), best ? best.trial!.after - 1 : LONGEST_TRY);
      if (!broke) continue;
      best = { level: 4, kind: 'try', at: [], on: as === ON ? [] : [e], off: as === ON ? [e] : [], trial: { edge: e, as: as === ON ? 'on' : 'off', after, broke } };
      if (after === 0) return best;
    }
  }
  return best;
}
