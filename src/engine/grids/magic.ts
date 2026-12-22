/**
 * W10 — magic figures: squares, triangles and stars whose lines all add up
 * to the same total.
 *
 * A figure is a set of positions, the lines through them and the numbers
 * that fill them (each used once). Completion counting fills the empty
 * positions with the unused numbers by backtracking, cutting a branch as
 * soon as a line overshoots its total or a full line misses it. The 3×3
 * square with unknown numbers is handled separately by its three-number
 * description (every 3×3 magic square is c±a, c±b, c±(a+b), c±(a−b)
 * around its centre c, and its total is 3c).
 */
import type { Rng } from '../rng';

export type MagicKind = 'square3' | 'square4' | 'triangle' | 'star';

export interface MagicFigure {
  kind: MagicKind;
  positions: number;
  lines: number[][];
  /** The numbers used, each once (as many as positions). */
  values: number[];
  /** What every line adds up to. */
  total: number;
}

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, k) => a + k);

function squareLines(n: number): number[][] {
  const rows = range(0, n - 1).map((r) => range(0, n - 1).map((c) => r * n + c));
  const cols = range(0, n - 1).map((c) => range(0, n - 1).map((r) => r * n + c));
  return [...rows, ...cols, range(0, n - 1).map((k) => k * n + k), range(0, n - 1).map((k) => k * n + (n - 1 - k))];
}

/** Triangle: corners 0 (top), 1 (bottom left), 2 (bottom right); two circles along each side. */
export const TRIANGLE_LINES = [
  [0, 3, 4, 1],
  [1, 5, 6, 2],
  [2, 7, 8, 0],
];

/**
 * Pentagram: tips 0–4 and inner crossings 5–9. Line k joins tips k and
 * k+2; crossing 5+k is where line k meets line k+1.
 */
export const STAR_LINES = range(0, 4).map((k) => [k, 5 + ((k + 4) % 5), 5 + k, (k + 2) % 5]);

/** The figures, with the sets that fill them. */
export function makeFigure(kind: MagicKind, opts: { offset?: number; total?: number } = {}): MagicFigure {
  if (kind === 'square3') {
    const values = range(1, 9).map((v) => v + (opts.offset ?? 0));
    return { kind, positions: 9, lines: squareLines(3), values, total: values.reduce((a, b) => a + b, 0) / 3 };
  }
  if (kind === 'square4') return { kind, positions: 16, lines: squareLines(4), values: range(1, 16), total: 34 };
  if (kind === 'triangle') return { kind, positions: 9, lines: magicLines('triangle'), values: range(1, 9), total: opts.total ?? 20 };
  // the 5-point star cannot use 1–10; the classic set is 1–12 without 7 and 11, every line 24
  return { kind, positions: 10, lines: magicLines('star'), values: [1, 2, 3, 4, 5, 6, 8, 9, 10, 12], total: 24 };
}

/**
 * Fill the empty positions with the unused values so that every line makes
 * the total; returns up to `limit` completions.
 */
export function magicCompletions(fig: MagicFigure, given: readonly (number | null)[], limit = 2, rng?: Rng): number[][] {
  const grid = given.slice();
  const used = new Set(given.filter((v): v is number => v !== null));
  const free = fig.values.filter((v) => !used.has(v));
  if (free.length !== grid.filter((v) => v === null).length) return [];
  const linesAt = Array.from({ length: fig.positions }, () => [] as number[][]);
  for (const line of fig.lines) for (const p of line) linesAt[p].push(line);
  // fill the positions on the most lines first
  const order = grid
    .map((v, i) => (v === null ? i : -1))
    .filter((i) => i >= 0)
    .sort((a, b) => linesAt[b].length - linesAt[a].length || a - b);
  const out: number[][] = [];
  const lo = Math.min(...fig.values);
  const hi = Math.max(...fig.values);
  // a line with empty places must still be able to reach its total (0 may be in the set)
  const lineOK = (line: number[]) => {
    let sum = 0;
    let empty = 0;
    for (const p of line) {
      const v = grid[p];
      if (v === null) empty++;
      else sum += v;
    }
    return empty ? sum + empty * lo <= fig.total && sum + empty * hi >= fig.total : sum === fig.total;
  };
  const go = (k: number) => {
    if (out.length >= limit) return;
    if (k === order.length) {
      out.push(grid.slice() as number[]);
      return;
    }
    const p = order[k];
    const choices = rng ? rng.shuffle(free.filter((v) => !used.has(v))) : free.filter((v) => !used.has(v));
    for (const v of choices) {
      grid[p] = v;
      used.add(v);
      if (linesAt[p].every(lineOK)) go(k + 1);
      used.delete(v);
      grid[p] = null;
      if (out.length >= limit) return;
    }
  };
  if (fig.lines.every((l) => l.every((p) => grid[p] === null) || lineOK(l))) go(0);
  return out;
}

/** A random complete arrangement of the figure, or null if none exists. */
export function randomMagic(fig: MagicFigure, rng: Rng): number[] | null {
  const all = magicCompletions(fig, new Array(fig.positions).fill(null), 1, rng);
  return all[0] ?? null;
}

/**
 * Take numbers away (in random order) while the arrangement stays the only
 * completion, keeping at least `keep` numbers; returns the givens.
 */
export function pareGivens(fig: MagicFigure, full: readonly number[], rng: Rng, keep: number): (number | null)[] {
  const given: (number | null)[] = full.slice();
  for (const p of rng.shuffle(range(0, fig.positions - 1))) {
    if (given.filter((v) => v !== null).length <= keep) break;
    const v = given[p];
    given[p] = null;
    if (magicCompletions(fig, given, 2).length !== 1) given[p] = v;
  }
  return given;
}

// ---------- 3×3 squares of any numbers ----------

/** The square with centre c and offsets a, b (positions in reading order); its total is 3c. */
export function square3From(c: number, a: number, b: number): number[] {
  return [c - b, c + a + b, c - a, c - a + b, c, c + a - b, c + a, c - a - b, c + b];
}

/**
 * Every 3×3 magic square of different positive whole numbers up to `max`
 * that agrees with the shown cells, by running through centres and offsets.
 */
export function squares3Matching(given: readonly (number | null)[], max: number): number[][] {
  const out: number[][] = [];
  for (let c = 1; c <= max; c++)
    for (let a = -max; a <= max; a++)
      for (let b = -max; b <= max; b++) {
        const sq = square3From(c, a, b);
        if (sq.some((v) => v < 1 || v > max)) continue;
        if (new Set(sq).size !== 9) continue;
        if (given.some((g, i) => g !== null && sq[i] !== g)) continue;
        out.push(sq);
      }
  return out;
}

export interface MagicStep {
  pos: number;
  value: number;
  /** 'line': the last gap of a line; 'only': the one remaining number that still lets every line reach its total. */
  why: 'line' | 'only';
  line?: number[];
}

/**
 * A human order of deductions: fill the last gap of any line; when no line
 * has a single gap, place a number only where exactly one of the remaining
 * numbers still leaves the figure completable. Stops when stuck.
 */
export function magicChain(fig: MagicFigure, given: readonly (number | null)[]): { steps: MagicStep[]; grid: (number | null)[]; complete: boolean } {
  const grid = given.slice();
  const steps: MagicStep[] = [];
  const usedVals = () => new Set(grid.filter((v): v is number => v !== null));
  for (let guard = 0; guard < fig.positions; guard++) {
    if (grid.every((v) => v !== null)) break;
    let moved = false;
    for (const line of fig.lines) {
      const gaps = line.filter((p) => grid[p] === null);
      if (gaps.length !== 1) continue;
      const value = fig.total - line.reduce((s, p) => s + (grid[p] ?? 0), 0);
      if (!fig.values.includes(value) || usedVals().has(value)) continue;
      grid[gaps[0]] = value;
      steps.push({ pos: gaps[0], value, why: 'line', line });
      moved = true;
      break;
    }
    if (moved) continue;
    for (let p = 0; p < fig.positions && !moved; p++) {
      if (grid[p] !== null) continue;
      const fits = fig.values.filter((v) => !usedVals().has(v) && magicCompletions(fig, grid.map((x, i) => (i === p ? v : x)), 1).length > 0);
      if (fits.length !== 1) continue;
      grid[p] = fits[0];
      steps.push({ pos: p, value: fits[0], why: 'only' });
      moved = true;
    }
    if (!moved) break;
  }
  return { steps, grid, complete: grid.every((v) => v !== null) };
}

// ---------- geometry for triangles and stars ----------

/** Where each position sits in a 100 × 100 box. */
export function magicPoints(shape: 'triangle' | 'star'): { x: number; y: number }[] {
  if (shape === 'triangle') {
    const A = { x: 50, y: 10 };
    const B = { x: 10, y: 88 };
    const C = { x: 90, y: 88 };
    const at = (p: { x: number; y: number }, q: { x: number; y: number }, t: number) => ({ x: Math.round((p.x + (q.x - p.x) * t) * 10) / 10, y: Math.round((p.y + (q.y - p.y) * t) * 10) / 10 });
    return [A, B, C, at(A, B, 1 / 3), at(A, B, 2 / 3), at(B, C, 1 / 3), at(B, C, 2 / 3), at(C, A, 1 / 3), at(C, A, 2 / 3)];
  }
  const tips = Array.from({ length: 5 }, (_, k) => {
    const a = ((-90 + 72 * k) * Math.PI) / 180;
    return { x: 50 + 44 * Math.cos(a), y: 54 + 44 * Math.sin(a) };
  });
  // crossing 5+k: line k (tip k → tip k+2) meets line k+1 (tip k+1 → tip k+3)
  const cross = (p1: { x: number; y: number }, p2: { x: number; y: number }, p3: { x: number; y: number }, p4: { x: number; y: number }) => {
    const d = (p1.x - p2.x) * (p3.y - p4.y) - (p1.y - p2.y) * (p3.x - p4.x);
    const t = ((p1.x - p3.x) * (p3.y - p4.y) - (p1.y - p3.y) * (p3.x - p4.x)) / d;
    return { x: p1.x + t * (p2.x - p1.x), y: p1.y + t * (p2.y - p1.y) };
  };
  const inner = Array.from({ length: 5 }, (_, k) => cross(tips[k], tips[(k + 2) % 5], tips[(k + 1) % 5], tips[(k + 3) % 5]));
  return [...tips, ...inner].map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }));
}

/** Letters for the positions, in reading order (top to bottom, then left to right). */
export function magicLetters(shape: 'triangle' | 'star'): string[] {
  const pts = magicPoints(shape);
  const order = pts.map((p, i) => ({ p, i })).sort((a, b) => a.p.y - b.p.y || a.p.x - b.p.x);
  const out = new Array<string>(pts.length);
  order.forEach(({ i }, k) => (out[i] = 'ABCDEFGHIJ'[k]));
  return out;
}

/** The lines, each listed in order along the line from one end to the other. */
export function magicLines(shape: 'triangle' | 'star'): number[][] {
  const pts = magicPoints(shape);
  return (shape === 'triangle' ? TRIANGLE_LINES : STAR_LINES).map((line) => {
    const a = pts[line[0]];
    const b = pts[line[line.length - 1]];
    const along = (p: number) => (pts[p].x - a.x) * (b.x - a.x) + (pts[p].y - a.y) * (b.y - a.y);
    return line.slice().sort((p, q) => along(p) - along(q));
  });
}
