/**
 * Nurikabe (12.2). Every number belongs to one island of that many cells;
 * islands never share a side; the shaded cells hang together and never fill
 * a 2 × 2 square.
 *
 * `settleIslands` works a board out with certain steps only, the easiest
 * kind first. Each kind has a level, and the hardest one needed is the
 * difficulty of the board:
 *  1. looking at one place: a finished island is surrounded, a cell between
 *     two numbered islands is shaded, an island or a shaded part with a
 *     single way out must take it, three shaded cells of a square leave the
 *     fourth to an island;
 *  2. looking at the whole board: cells no number can reach, and cells
 *     without which the shaded part would fall in two;
 *  3. all ways to finish one island, and what they have in common;
 *  4. a what-if that breaks a rule within a few cells.
 */
import { range } from '../util';

export interface IslandSpec {
  rows: number;
  cols: number;
  /** One per cell; the size of the island the cell belongs to. */
  clues: (number | null)[];
}
export type ShadeMark = 'on' | 'off' | null;
export type IslandLevel = 1 | 2 | 3 | 4;
/** What went wrong: at a cell, or for the island of the number in a cell. */
export type IslandBreak = { at: 'square' | 'cut' | 'joined' | 'big' | 'small' | 'lost'; cell: number };
export interface IslandStep {
  kind: 'full' | 'between' | 'grow' | 'exit' | 'square' | 'far' | 'split' | 'shapes' | 'try' | 'rest';
  level: IslandLevel;
  /** Cells the step looks at: the number, or the cells of the square. */
  at: number[];
  sea: number[];
  land: number[];
  trial?: { cell: number; as: 'sea' | 'land'; after: number; broke: IslandBreak };
}
export interface IslandSolution {
  steps: IslandStep[];
  sea: boolean[];
}

const NONE = 0;
const SEA = 1;
const LAND = 2;
/** Nobody goes through more ways to finish an island than this. */
const MOST_WAYS = 12;
/** A what-if has to break within this many cells. */
export const LONGEST_GUESS = 8;

const nextTo = new Map<string, number[][]>();
/** The cells that share a side with each cell. */
export function neighbours(rows: number, cols: number): number[][] {
  const key = `${rows}x${cols}`;
  let n = nextTo.get(key);
  if (!n) {
    n = range(rows * cols).map((i) => {
      const [r, c] = [Math.floor(i / cols), i % cols];
      return [...(r ? [i - cols] : []), ...(c ? [i - 1] : []), ...(c < cols - 1 ? [i + 1] : []), ...(r < rows - 1 ? [i + cols] : [])];
    });
    nextTo.set(key, n);
  }
  return n;
}
const boxesOf = new Map<string, number[][]>();
/** All 2 × 2 squares. */
export function squares(rows: number, cols: number): number[][] {
  const key = `${rows}x${cols}`;
  let b = boxesOf.get(key);
  if (!b) {
    b = range(rows - 1).flatMap((r) => range(cols - 1).map((c) => [r * cols + c, r * cols + c + 1, (r + 1) * cols + c, (r + 1) * cols + c + 1]));
    boxesOf.set(key, b);
  }
  return b;
}

/** Groups of joined cells for which `is` holds. */
export function groups(near: readonly number[][], is: (i: number) => boolean): { of: Int16Array; list: number[][] } {
  const of = new Int16Array(near.length).fill(-1);
  const list: number[][] = [];
  for (let i = 0; i < near.length; i++) {
    if (of[i] >= 0 || !is(i)) continue;
    const g = [i];
    of[i] = list.length;
    for (let k = 0; k < g.length; k++)
      for (const j of near[g[k]])
        if (of[j] < 0 && is(j)) {
          of[j] = list.length;
          g.push(j);
        }
    list.push(g);
  }
  return { of, list };
}

export interface IslandJudgement {
  done: boolean;
  shaded: number;
  /** How many cells have to be shaded: all that the numbers leave over. */
  target: number;
  parts: number;
  /** 2 × 2 squares that are shaded completely. */
  pools: number[][];
  /** Numbers whose island, as it stands (all unshaded cells), is not right. */
  wrong: number[];
}
/** Judges a shading by the rules alone; crosses do not count. */
export function judgeIslands(s: IslandSpec, marks: readonly ShadeMark[]): IslandJudgement {
  const near = neighbours(s.rows, s.cols);
  const on = (i: number) => marks[i] === 'on';
  const sea = groups(near, on);
  const land = groups(near, (i) => !on(i));
  const pools = squares(s.rows, s.cols).filter((q) => q.every(on));
  const wrong = s.clues.flatMap((k, i) => {
    if (k === null) return [];
    if (on(i)) return [i];
    const isle = land.list[land.of[i]];
    return isle.length === k && isle.filter((j) => s.clues[j] !== null).length === 1 ? [] : [i];
  });
  const lost = land.list.some((isle) => isle.every((i) => s.clues[i] === null));
  return {
    done: sea.list.length === 1 && !pools.length && !wrong.length && !lost,
    shaded: marks.filter((m) => m === 'on').length,
    target: s.clues.length - s.clues.reduce<number>((a, k) => a + (k ?? 0), 0),
    parts: sea.list.length,
    pools,
    wrong,
  };
}

interface Work {
  s: IslandSpec;
  near: number[][];
  boxes: number[][];
  m: Uint8Array;
  target: number;
}
type Found = Omit<IslandStep, 'level'>;

/** The groups of known land, with the numbers in them. */
function lands(w: Work) {
  const g = groups(w.near, (i) => w.m[i] === LAND);
  const clue = g.list.map((cells) => cells.filter((i) => w.s.clues[i] !== null));
  return { ...g, clue };
}

/** Is a rule broken already? */
function broken(w: Work): IslandBreak | null {
  const { s, near, m } = w;
  for (const q of w.boxes) if (q.every((i) => m[i] === SEA)) return { at: 'square', cell: q[0] };
  const L = lands(w);
  for (const [k, cells] of L.list.entries()) {
    const own = L.clue[k];
    if (own.length > 1) return { at: 'joined', cell: own[0] };
    const open = cells.some((i) => near[i].some((j) => m[j] === NONE));
    if (!own.length) {
      if (!open) return { at: 'lost', cell: cells[0] };
      continue;
    }
    const size = s.clues[own[0]]!;
    if (cells.length > size) return { at: 'big', cell: own[0] };
    if (cells.length < size) {
      // is there room for the rest?
      const room = groups(near, (i) => m[i] !== SEA);
      if (room.list[room.of[own[0]]].length < size) return { at: 'small', cell: own[0] };
    }
  }
  // the shaded part must be able to hang together
  const room = groups(near, (i) => m[i] !== LAND);
  const parts = room.list.filter((g) => g.some((i) => m[i] === SEA));
  if (parts.length > 1) return { at: 'cut', cell: parts.sort((a, b) => a.length - b.length)[0].find((i) => m[i] === SEA)! };
  return null;
}

/** Level 1, one place at a time. */
function* local(w: Work): Generator<Found> {
  const { s, near, m } = w;
  const L = lands(w);
  const free = (cells: readonly number[]) => {
    const out: number[] = [];
    for (const i of cells) for (const j of near[i]) if (m[j] === NONE && !out.includes(j)) out.push(j);
    return out;
  };
  // finished islands
  for (const [k, cells] of L.list.entries()) {
    const c = L.clue[k][0];
    if (c === undefined || cells.length !== s.clues[c]) continue;
    const sea = free(cells);
    if (sea.length) yield { kind: 'full', at: [c], sea, land: [] };
  }
  // a cell between two numbered islands
  for (let x = 0; x < m.length; x++) {
    if (m[x] !== NONE) continue;
    const own: number[] = [];
    for (const j of near[x]) {
      const c = m[j] === LAND ? L.clue[L.of[j]][0] : undefined;
      if (c !== undefined && !own.includes(c)) own.push(c);
    }
    if (own.length > 1) yield { kind: 'between', at: own.slice(0, 2), sea: [x], land: [] };
  }
  // three shaded cells of a square
  for (const q of w.boxes) {
    let sea = 0;
    let last = -1;
    for (const i of q)
      if (m[i] === SEA) sea++;
      else last = i;
    if (sea === 3 && m[last] === NONE) yield { kind: 'square', at: q.filter((i) => i !== last), sea: [], land: [last] };
  }
  // an island with one way to grow
  for (const [k, cells] of L.list.entries()) {
    const c = L.clue[k][0];
    if (c !== undefined && cells.length >= s.clues[c]!) continue;
    const out = free(cells);
    if (out.length === 1) yield { kind: 'grow', at: [c ?? cells[0]], sea: [], land: out };
  }
  // a shaded part with one way out
  const sea = groups(near, (i) => m[i] === SEA);
  const shaded = sea.list.reduce((a, g) => a + g.length, 0);
  if (shaded < w.target)
    for (const g of sea.list) {
      const out = free(g);
      if (out.length === 1) yield { kind: 'exit', at: [g[0]], sea: out, land: [] };
    }
}

/** Every cell shaded, or every island complete: the rest follows. */
function rest(w: Work): Found | null {
  const open = range(w.m.length).filter((i) => w.m[i] === NONE);
  if (!open.length) return null;
  const n = (v: number) => w.m.reduce((a, x) => a + (x === v ? 1 : 0), 0);
  if (n(SEA) === w.target) return { kind: 'rest', at: [], sea: [], land: open };
  if (n(LAND) === w.m.length - w.target) return { kind: 'rest', at: [], sea: open, land: [] };
  return null;
}

/** Level 2, the whole board. */
function wide(w: Work): Found | null {
  const { s, near, m } = w;
  const L = lands(w);
  // which cells can some number reach?
  const reach = new Uint8Array(m.length);
  const beside = (x: number, k: number) => near[x].some((j) => m[j] === LAND && L.of[j] !== k && L.clue[L.of[j]].length > 0);
  for (const [k, cells] of L.list.entries()) {
    const c = L.clue[k][0];
    if (c === undefined) continue;
    let left = s.clues[c]! - cells.length;
    let edge = cells;
    const seen = new Set(cells);
    while (left-- > 0) {
      const next: number[] = [];
      for (const i of edge)
        for (const j of near[i])
          if (!seen.has(j) && m[j] !== SEA && !beside(j, k)) {
            seen.add(j);
            next.push(j);
          }
      edge = next;
    }
    seen.forEach((i) => (reach[i] = 1));
  }
  const far = range(m.length).filter((i) => m[i] === NONE && !reach[i]);
  if (far.length) return { kind: 'far', at: [], sea: far, land: [] };
  // a cell that joins two shaded parts whichever way they run
  const start = m.indexOf(SEA);
  let shaded = 0;
  for (const x of m) if (x === SEA) shaded++;
  if (shaded > 1)
    for (let x = 0; x < m.length; x++) {
      // only a cell between other open or shaded cells can hold them together
      if (m[x] !== NONE || near[x].filter((j) => m[j] !== LAND).length < 2) continue;
      const seen = new Uint8Array(m.length);
      const list = [start];
      seen[start] = seen[x] = 1;
      let got = 1;
      for (let k = 0; k < list.length && got < shaded; k++)
        for (const j of near[list[k]])
          if (!seen[j] && m[j] !== LAND) {
            seen[j] = 1;
            if (m[j] === SEA) got++;
            list.push(j);
          }
      if (got < shaded) return { kind: 'split', at: [], sea: [x], land: [] };
    }
  return null;
}

/** All shapes the island of the number in `c` can still take; gives up after more than `most`. */
export function shapesOf(s: IslandSpec, m: ArrayLike<number>, c: number, most: number): number[][] {
  const near = neighbours(s.rows, s.cols);
  const size = s.clues[c]!;
  const allowed = (x: number) => m[x] !== SEA && (x === c || s.clues[x] === null) && near[x].every((j) => j === c || s.clues[j] === null);
  const out: number[][] = [];
  const cells = [c];
  const seen = new Uint8Array(m.length);
  seen[c] = 1;
  // every connected set exactly once: extend by cells from the edge, in order, never by one that was passed over
  const grow = (edge: number[]) => {
    if (out.length > most) return;
    if (cells.length === size) {
      // known land next to the shape would make the island bigger
      if (cells.every((i) => near[i].every((j) => m[j] !== LAND || cells.includes(j)))) out.push(cells.slice().sort((a, b) => a - b));
      return;
    }
    const passed: number[] = [];
    for (let k = 0; k < edge.length; k++) {
      const x = edge[k];
      cells.push(x);
      const more = near[x].filter((j) => !seen[j] && allowed(j));
      more.forEach((j) => (seen[j] = 1));
      grow([...edge.slice(k + 1), ...more]);
      more.forEach((j) => (seen[j] = 0));
      cells.pop();
      passed.push(x);
    }
  };
  const first = near[c].filter(allowed);
  first.forEach((j) => (seen[j] = 1));
  grow(first);
  return out;
}

/** Level 3: what all ways to finish one island have in common. */
function common(w: Work): Found | null {
  const { s, near, m } = w;
  let best: Found | null = null;
  let ways = Infinity;
  for (let c = 0; c < m.length; c++) {
    if (s.clues[c] === null || s.clues[c]! < 2) continue;
    const all = shapesOf(s, m, c, MOST_WAYS);
    if (!all.length || all.length >= ways || all.length > MOST_WAYS) continue;
    const land = all[0].filter((i) => m[i] === NONE && all.every((x) => x.includes(i)));
    const beside = (x: number[], i: number) => !x.includes(i) && near[i].some((j) => x.includes(j));
    const sea = range(m.length).filter((i) => m[i] === NONE && all.every((x) => beside(x, i)));
    if (land.length + sea.length === 0) continue;
    ways = all.length;
    best = { kind: 'shapes', at: [c, all.length], sea, land };
  }
  return best;
}

function put(w: Work, f: { sea: readonly number[]; land: readonly number[] }) {
  f.sea.forEach((i) => (w.m[i] = SEA));
  f.land.forEach((i) => (w.m[i] = LAND));
}

/** Level 4: the what-if that breaks soonest. */
function guess(w: Work): Found | null {
  const { m, near } = w;
  let best: Found | null = null;
  for (let x = 0; x < m.length; x++) {
    if (m[x] !== NONE || near[x].every((j) => m[j] === NONE)) continue;
    for (const as of ['land', 'sea'] as const) {
      const most = best ? best.trial!.after - 1 : LONGEST_GUESS;
      const t: Work = { ...w, m: m.slice() };
      t.m[x] = as === 'sea' ? SEA : LAND;
      let after = 0;
      let broke = broken(t);
      while (!broke) {
        const f = local(t).next().value as Found | undefined;
        if (!f) break;
        after += f.sea.length + f.land.length;
        if (after > most) break;
        put(t, f);
        broke = broken(t);
      }
      if (!broke || after > most) continue;
      best = { kind: 'try', at: [], sea: as === 'land' ? [x] : [], land: as === 'land' ? [] : [x], trial: { cell: x, as, after, broke } };
      if (!after) return best;
    }
  }
  return best;
}

const work = (s: IslandSpec): Work => ({
  s,
  near: neighbours(s.rows, s.cols),
  boxes: squares(s.rows, s.cols),
  m: Uint8Array.from(s.clues, (k) => (k === null ? NONE : LAND)),
  target: s.clues.length - s.clues.reduce<number>((a, k) => a + (k ?? 0), 0),
});
const openCells = (w: Work) => w.m.reduce((a, x) => a + (x === NONE ? 1 : 0), 0);

/**
 * How many cells the certain steps up to level 3 leave open, and how many
 * were open when the level `upTo` was needed for the first time (0: never).
 * The order does not matter for that, so all steps in sight are taken at
 * once. Only for boards that have a solution.
 */
export function openAfter(s: IslandSpec, upTo: 1 | 2 | 3): { open: number; needed: number } {
  const w = work(s);
  let needed = 0;
  for (;;) {
    const all = [...local(w)];
    if (!all.length) {
      const open = openCells(w);
      let f = rest(w);
      if (!f && upTo === 1) return { open, needed: open };
      if (!f && upTo === 2) needed ||= open;
      f ??= upTo >= 2 ? wide(w) : null;
      if (!f && upTo === 3) needed ||= open;
      f ??= upTo >= 3 ? common(w) : null;
      if (!f) return { open, needed };
      all.push(f);
    }
    all.forEach((f) => put(w, f));
  }
}

/** The certain steps that settle every cell, or null when that needs more than `upTo` or the board has no or several solutions. */
export function settleIslands(s: IslandSpec, upTo: IslandLevel = 4): IslandSolution | null {
  const w = work(s);
  const steps: IslandStep[] = [];
  while (openCells(w)) {
    let level: IslandLevel = 1;
    let f: Found | null = rest(w) ?? (local(w).next().value as Found | undefined) ?? null;
    if (!f && upTo >= 2) [f, level] = [wide(w), 2];
    if (!f && upTo >= 3) [f, level] = [common(w), 3];
    if (!f && upTo >= 4) [f, level] = [guess(w), 4];
    if (!f) return null;
    put(w, f);
    steps.push({ ...f, level });
  }
  const sea = [...w.m].map((x) => x === SEA);
  // on a board without a solution the steps can only end in something that breaks a rule
  const marks = sea.map((v): ShadeMark => (v ? 'on' : 'off'));
  return judgeIslands(s, marks).done ? { steps, sea } : null;
}
