/**
 * KenKen engine: an N×N Latin square (N = 3..6) split into cages; each cage
 * shows a target and an operation (+, −, ×, ÷; one-cell cages show their
 * value). With hidden operators only the target is shown. As in standard
 * KenKen, a cage may repeat a number as long as the repeats are in different
 * rows and columns.
 *
 * Two solvers live here, both used during generation:
 * - `kenLogicSolve`: a human-style solver that only uses named techniques and
 *   narrates every step:
 *     single — a one-cell cage is its own value;
 *     cage   — only some combinations reach a cage's target;
 *     naked / hidden — Latin singles in rows and columns;
 *     must   — a number every option of a cage puts in one line is ruled out
 *              of that line's other cells;
 *     pair   — two cells of a line that share the same two numbers;
 *     probe  — a cell with two options: one of them would break a cage or line.
 * - `countKenSolutions`: cage filtering + singles + most-constrained-cell
 *   branching, to check uniqueness while generating.
 *
 * The verifier uses a third, differently written solver that works cage by
 * cage over whole combinations (`grids/kenkenCheck.ts`).
 */
import type { Rng } from '../rng';

export type KenOp = '+' | '-' | '×' | '÷' | '=' | '?';

export interface KenCage {
  cells: number[];
  target: number;
  /** '=' one-cell cage; '?' hidden operator (any of + − × ÷ that fits). */
  op: KenOp;
}

export type KenTech = 'single' | 'cage' | 'naked' | 'hidden' | 'must' | 'pair' | 'probe';

export const KEN_OP_TEXT: Record<KenOp, string> = { '+': '+', '-': '−', '×': '×', '÷': '÷', '=': '', '?': '' };

/** What the player sees in the cage's corner: "7+", "2−", "6×", "3÷", "4"; hidden operators show the target only. */
export function cageLabel(c: KenCage): string {
  return `${c.target}${KEN_OP_TEXT[c.op]}`;
}

/** Does this value list reach the target with this operation? */
export function reaches(values: readonly number[], op: KenOp, target: number): boolean {
  switch (op) {
    case '=':
      return values.length === 1 && values[0] === target;
    case '+':
      return values.reduce((a, b) => a + b, 0) === target;
    case '×':
      return values.reduce((a, b) => a * b, 1) === target;
    case '-':
      return values.length === 2 && Math.abs(values[0] - values[1]) === target;
    case '÷': {
      if (values.length !== 2) return false;
      const [hi, lo] = values[0] >= values[1] ? values : [values[1], values[0]];
      return hi === lo * target;
    }
    case '?':
      return values.length === 1 ? values[0] === target : (['+', '×', '-', '÷'] as KenOp[]).some((o) => reaches(values, o, target));
  }
}

/** Every value tuple (aligned with `cage.cells`) that reaches the target with no repeat in a shared row or column. */
export function cageTuples(cage: KenCage, n: number): number[][] {
  const { cells } = cage;
  const out: number[][] = [];
  const acc: number[] = [];
  const clash = (k: number, v: number) => {
    const r = Math.floor(cells[k] / n);
    const c = cells[k] % n;
    for (let j = 0; j < k; j++) if (acc[j] === v && (Math.floor(cells[j] / n) === r || cells[j] % n === c)) return true;
    return false;
  };
  const go = (k: number) => {
    if (k === cells.length) {
      if (reaches(acc, cage.op, cage.target)) out.push(acc.slice());
      return;
    }
    for (let v = 1; v <= n; v++) {
      if (clash(k, v)) continue;
      acc.push(v);
      go(k + 1);
      acc.pop();
    }
  };
  go(0);
  return out;
}

/* ------------------------------------------------------------------ */
/* Puzzle construction helpers                                          */
/* ------------------------------------------------------------------ */

/**
 * A random partition of the n×n grid into connected cages with sizes drawn
 * from `sizes` (weights by size 1..4). A cell that was meant to grow but got
 * boxed in joins a neighbouring cage that has room, so one-cell cages are
 * (almost) only the ones drawn on purpose.
 */
export function randomCages(n: number, rng: Rng, sizes: readonly number[]): number[][] {
  const owner = new Array<number>(n * n).fill(-1);
  const cages: number[][] = [];
  const wanted: number[] = [];
  for (const start of rng.shuffle(Array.from({ length: n * n }, (_, i) => i))) {
    if (owner[start] >= 0) continue;
    const want = rng.weighted([1, 2, 3, 4], sizes);
    wanted.push(want);
    const cells = [start];
    owner[start] = cages.length;
    for (let tries = 0; tries < 12 && cells.length < want; tries++) {
      const from = rng.pick(cells);
      const r = Math.floor(from / n);
      const c = from % n;
      const next = rng.pick([
        [r - 1, c],
        [r + 1, c],
        [r, c - 1],
        [r, c + 1],
      ]);
      if (next[0] < 0 || next[1] < 0 || next[0] >= n || next[1] >= n) continue;
      const j = next[0] * n + next[1];
      if (owner[j] >= 0) continue;
      owner[j] = cages.length;
      cells.push(j);
    }
    cages.push(cells.sort((a, b) => a - b));
  }
  // boxed-in cells join a neighbour with room
  for (let k = 0; k < cages.length; k++) {
    if (cages[k].length !== 1 || wanted[k] === 1) continue;
    const i = cages[k][0];
    const r = Math.floor(i / n);
    const c = i % n;
    const near = [
      [r - 1, c],
      [r + 1, c],
      [r, c - 1],
      [r, c + 1],
    ]
      .filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n)
      .map(([a, b]) => owner[a * n + b])
      .filter((o) => o !== k && cages[o].length > 0 && cages[o].length < 4);
    if (!near.length) continue;
    const into = rng.pick([...new Set(near)].sort((x, y) => x - y));
    cages[into] = [...cages[into], i].sort((a, b) => a - b);
    owner[i] = into;
    cages[k] = [];
  }
  return cages.filter((cg) => cg.length > 0);
}

/* ------------------------------------------------------------------ */
/* Propagation                                                          */
/* ------------------------------------------------------------------ */

const bit = (v: number) => 1 << v;
const has = (m: number, v: number) => (m & bit(v)) !== 0;
const popcount = (m: number) => {
  let k = 0;
  while (m) {
    m &= m - 1;
    k++;
  }
  return k;
};
const valuesOf = (m: number, n: number) => Array.from({ length: n }, (_, k) => k + 1).filter((v) => has(m, v));
const joinWith = (word: string) => (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${word} ${xs[xs.length - 1]}`);
const joinAnd = joinWith('and');
const joinOr = joinWith('or');

export function kenCellName(i: number, n: number): string {
  return `R${Math.floor(i / n) + 1}C${(i % n) + 1}`;
}

export interface KenStep {
  tech: KenTech;
  text: string;
  placed: number[];
  wave: number;
}

class Contradiction extends Error {
  constructor(readonly why: string) {
    super(why);
  }
}

interface State {
  n: number;
  grid: number[];
  cand: number[];
  /** Remaining tuples per cage. */
  tuples: number[][][];
}

interface Ctx {
  s: State;
  cages: KenCage[];
  cageOf: number[];
  lines: { name: string; cells: number[] }[];
  allowed: ReadonlySet<KenTech>;
  steps: KenStep[] | null;
  used: Set<KenTech>;
  wave: number;
}

function say(ctx: Ctx, tech: KenTech, text: string, placed: number[] = []) {
  ctx.used.add(tech);
  ctx.steps?.push({ tech, text, placed, wave: ctx.wave });
}

function place(ctx: Ctx, i: number, v: number) {
  const { s } = ctx;
  if (s.grid[i] === v) return;
  if (s.grid[i] || !has(s.cand[i], v)) throw new Contradiction(`${kenCellName(i, s.n)} could not be ${v}`);
  s.grid[i] = v;
  s.cand[i] = bit(v);
  const r = Math.floor(i / s.n);
  const c = i % s.n;
  for (let k = 0; k < s.n; k++)
    for (const j of [r * s.n + k, k * s.n + c]) {
      if (j === i) continue;
      if (s.grid[j] === v) throw new Contradiction(`${kenCellName(j, s.n)} would repeat ${v}`);
      s.cand[j] &= ~bit(v);
      if (!s.cand[j]) throw new Contradiction(`${kenCellName(j, s.n)} would have no number left`);
    }
}

/** How a combination reaches the target, for narration ("2 × 3", "5 − 1"). */
export function comboText(values: number[], cage: KenCage): string {
  const sorted = values.slice().sort((a, b) => b - a);
  const ops = cage.op === '?' ? (['+', '×', '-', '÷'] as KenOp[]).filter((o) => reaches(values, o, cage.target)) : [cage.op];
  const show = (o: KenOp) => (o === '+' || o === '×' ? values.slice().sort((a, b) => a - b).join(` ${KEN_OP_TEXT[o]} `) : `${sorted[0]} ${KEN_OP_TEXT[o]} ${sorted[1]}`);
  // one combination that works two ways (hidden operations): "1 + 2 + 3 (also 1 × 2 × 3)"
  return ops.length > 1 ? `${show(ops[0])} (also ${ops.slice(1).map(show).join(', ')})` : show(ops[0]);
}

export function cageName(c: KenCage, n: number): string {
  const where = c.cells.length === 1 ? kenCellName(c.cells[0], n) : `${c.cells.slice(0, -1).map((i) => kenCellName(i, n)).join(', ')} and ${kenCellName(c.cells[c.cells.length - 1], n)}`;
  return c.op === '?' ? `the cage marked ${c.target} on ${where}` : `the ${cageLabel(c)} cage on ${where}`;
}

/** Facts from a change of candidates: placements and grouped eliminations. */
function facts(ctx: Ctx, before: number[], cells: number[]): { text: string[]; placed: number[] } {
  const { s } = ctx;
  const n = s.n;
  const placed: number[] = [];
  const ruled = new Map<string, string[]>();
  for (const i of cells) {
    if (s.grid[i]) continue;
    if (popcount(s.cand[i]) === 1) {
      placed.push(i);
      continue;
    }
    const lost = valuesOf(before[i] & ~s.cand[i], n);
    if (!lost.length) continue;
    const key = joinOr(lost.map(String));
    ruled.set(key, [...(ruled.get(key) ?? []), kenCellName(i, n)]);
  }
  const text = [...placed.map((i) => `${kenCellName(i, n)} is ${valuesOf(s.cand[i], n)[0]}`), ...[...ruled.entries()].map(([vals, cs]) => `${joinAnd(cs)} ${cs.length === 1 ? 'is' : 'are'} not ${vals}`)];
  return { text, placed };
}

/** One round of the dynamic techniques, cheapest first. */
function round(ctx: Ctx): boolean {
  const { s, cages, allowed } = ctx;
  const n = s.n;
  ctx.wave++;
  if (allowed.has('naked')) {
    let any = false;
    for (let i = 0; i < n * n; i++)
      if (!s.grid[i] && popcount(s.cand[i]) === 1) {
        const v = valuesOf(s.cand[i], n)[0];
        place(ctx, i, v);
        say(ctx, 'naked', `${kenCellName(i, n)} must be ${v}: every other number is already used in its row or column, or ruled out.`, [i]);
        any = true;
      }
    if (any) return true;
  }
  if (allowed.has('hidden'))
    for (const l of ctx.lines)
      for (let v = 1; v <= n; v++) {
        if (l.cells.some((i) => s.grid[i] === v)) continue;
        const spots = l.cells.filter((i) => !s.grid[i] && has(s.cand[i], v));
        if (!spots.length) throw new Contradiction(`${l.name} would have nowhere for ${v}`);
        if (spots.length === 1) {
          place(ctx, spots[0], v);
          say(ctx, 'hidden', `In ${l.name}, ${v} can only go in ${kenCellName(spots[0], n)}.`, spots);
          return true;
        }
      }
  // cage combinations: drop tuples that no longer fit, and narrow the cells to what the rest allow
  if (allowed.has('cage'))
    for (const [k, cage] of cages.entries()) {
      if (cage.cells.length === 1 || cage.cells.every((i) => s.grid[i])) continue;
      const fit = s.tuples[k].filter((t) => t.every((v, j) => has(s.cand[cage.cells[j]], v)));
      if (!fit.length) throw new Contradiction(`${cageName(cage, n)} could not be completed`);
      s.tuples[k] = fit;
      const union = cage.cells.map((_, j) => fit.reduce((m, t) => m | bit(t[j]), 0));
      const changed = cage.cells.some((i, j) => !s.grid[i] && (s.cand[i] & union[j]) !== s.cand[i]);
      if (!changed) continue;
      const before = s.cand.slice();
      cage.cells.forEach((i, j) => {
        if (!s.grid[i]) s.cand[i] &= union[j];
      });
      const f = facts(ctx, before, cage.cells);
      const combos = [...new Map(fit.map((t) => [t.slice().sort((a, b) => a - b).join(','), t])).values()];
      const options = combos.length <= 4 ? `can only be ${joinOr(combos.map((t) => comboText(t, cage)))}` : `has ${combos.length} combinations left`;
      for (const i of f.placed) place(ctx, i, valuesOf(s.cand[i], n)[0]);
      say(ctx, 'cage', `${cap(cageName(cage, n))} ${options}, so ${joinAnd(f.text)}.`, f.placed);
      return true;
    }
  // a number every option of a cage puts in one line leaves that line's other cells
  if (allowed.has('must'))
    for (const [k, cage] of cages.entries()) {
      if (cage.cells.length === 1) continue;
      for (const l of ctx.lines) {
        const inside = cage.cells.map((i, j) => (l.cells.includes(i) ? j : -1)).filter((j) => j >= 0);
        if (inside.length < 1 || inside.length === cage.cells.length && inside.every((j) => s.grid[cage.cells[j]])) continue;
        for (let v = 1; v <= n; v++) {
          if (l.cells.some((i) => s.grid[i] === v)) continue;
          if (!s.tuples[k].every((t) => inside.some((j) => t[j] === v))) continue;
          const others = l.cells.filter((i) => !cage.cells.includes(i) && !s.grid[i] && has(s.cand[i], v));
          if (!others.length) continue;
          const before = s.cand.slice();
          for (const i of others) s.cand[i] &= ~bit(v);
          if (others.some((i) => !s.cand[i])) throw new Contradiction(`${l.name} would lose its ${v}`);
          const f = facts(ctx, before, others);
          for (const i of f.placed) place(ctx, i, valuesOf(s.cand[i], n)[0]);
          say(ctx, 'must', `Every option for ${cageName(cage, n)} puts a ${v} in ${l.name}, so ${joinAnd(f.text)}.`, f.placed);
          return true;
        }
      }
    }
  // naked pairs in a line
  if (allowed.has('pair'))
    for (const l of ctx.lines) {
      const open = l.cells.filter((i) => !s.grid[i] && popcount(s.cand[i]) === 2);
      for (let a = 0; a < open.length; a++)
        for (let b = a + 1; b < open.length; b++) {
          if (s.cand[open[a]] !== s.cand[open[b]]) continue;
          const m = s.cand[open[a]];
          const others = l.cells.filter((i) => i !== open[a] && i !== open[b] && !s.grid[i] && (s.cand[i] & m));
          if (!others.length) continue;
          const before = s.cand.slice();
          for (const i of others) s.cand[i] &= ~m;
          if (others.some((i) => !s.cand[i])) throw new Contradiction(`${l.name} would run out of numbers`);
          const f = facts(ctx, before, others);
          for (const i of f.placed) place(ctx, i, valuesOf(s.cand[i], n)[0]);
          const [x, y] = valuesOf(m, n);
          say(ctx, 'pair', `${kenCellName(open[a], n)} and ${kenCellName(open[b], n)} can only be ${x} or ${y}, so the rest of ${l.name} cannot: ${joinAnd(f.text)}.`, f.placed);
          return true;
        }
    }
  return false;
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function settle(ctx: Ctx) {
  while (round(ctx)) {
    /* keep going */
  }
}

/**
 * A what-if on a cell with exactly two options: if one of them breaks a cage
 * or a line once followed through, the cell is the other.
 */
function probe(ctx: Ctx): boolean {
  const { s } = ctx;
  const n = s.n;
  const inner = new Set<KenTech>([...ctx.allowed].filter((t) => t !== 'probe'));
  for (let i = 0; i < n * n; i++) {
    if (s.grid[i] || popcount(s.cand[i]) !== 2) continue;
    const [a, b] = valuesOf(s.cand[i], n);
    for (const [v, other] of [
      [a, b],
      [b, a],
    ]) {
      const trial: Ctx = { ...ctx, s: { n, grid: s.grid.slice(), cand: s.cand.slice(), tuples: s.tuples.map((t) => t.slice()) }, allowed: inner, steps: null, used: new Set(), wave: 0 };
      try {
        place(trial, i, v);
        settle(trial);
      } catch (e) {
        if (!(e instanceof Contradiction)) throw e;
        ctx.wave++;
        place(ctx, i, other);
        say(ctx, 'probe', `${kenCellName(i, n)} can only be ${a} or ${b}. Suppose it were ${v}: then ${e.why}. So ${kenCellName(i, n)} is ${other}.`, [i]);
        return true;
      }
    }
  }
  return false;
}

function makeCtx(n: number, cages: KenCage[], allowed: ReadonlySet<KenTech>, narrate: boolean): Ctx {
  const cageOf = new Array<number>(n * n).fill(-1);
  cages.forEach((c, k) => c.cells.forEach((i) => (cageOf[i] = k)));
  const lines = [
    ...Array.from({ length: n }, (_, r) => ({ name: `row ${r + 1}`, cells: Array.from({ length: n }, (_, c) => r * n + c) })),
    ...Array.from({ length: n }, (_, c) => ({ name: `column ${c + 1}`, cells: Array.from({ length: n }, (_, r) => r * n + c) })),
  ];
  const all = ((1 << (n + 1)) - 1) & ~1;
  return { s: { n, grid: new Array(n * n).fill(0), cand: new Array(n * n).fill(all), tuples: cages.map((c) => cageTuples(c, n)) }, cages, cageOf, lines, allowed, steps: narrate ? [] : null, used: new Set(), wave: 0 };
}

/** One-cell cages first (they are givens in disguise), then the cages' own combinations. */
function opening(ctx: Ctx) {
  const n = ctx.s.n;
  for (const c of ctx.cages)
    if (c.cells.length === 1) {
      place(ctx, c.cells[0], c.target);
      say(ctx, 'single', `${kenCellName(c.cells[0], n)} is a one-cell cage: it is ${c.target}.`, [c.cells[0]]);
    }
}

export interface KenLogicResult {
  solved: boolean;
  grid: number[];
  steps: KenStep[];
  used: Set<KenTech>;
  waves: number;
}

export function kenLogicSolve(n: number, cages: KenCage[], allowed: ReadonlySet<KenTech>): KenLogicResult {
  const ctx = makeCtx(n, cages, allowed, true);
  try {
    opening(ctx);
    for (;;) {
      settle(ctx);
      if (ctx.s.grid.every(Boolean)) break;
      if (!allowed.has('probe') || !probe(ctx)) break;
    }
  } catch (e) {
    if (!(e instanceof Contradiction)) throw e;
    return { solved: false, grid: ctx.s.grid, steps: ctx.steps!, used: ctx.used, waves: ctx.wave };
  }
  const g = ctx.s.grid;
  const ok = g.every(Boolean) && cages.every((c) => reaches(c.cells.map((i) => g[i]), c.op, c.target));
  return { solved: ok, grid: g, steps: ctx.steps!, used: ctx.used, waves: ctx.wave };
}

/** Counts solutions up to `limit`. */
export function countKenSolutions(n: number, cages: KenCage[], limit = 2): number {
  const all = new Set<KenTech>(['single', 'cage', 'naked', 'hidden']);
  const base = makeCtx(n, cages, all, false);
  let count = 0;
  const go = (s: State) => {
    if (count >= limit) return;
    const ctx: Ctx = { ...base, s, used: new Set(), wave: 0 };
    try {
      settle(ctx);
    } catch (e) {
      if (e instanceof Contradiction) return;
      throw e;
    }
    const open = s.grid.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
    if (!open.length) {
      if (cages.every((c) => reaches(c.cells.map((i) => s.grid[i]), c.op, c.target))) count++;
      return;
    }
    const i = open.reduce((a, b) => (popcount(s.cand[b]) < popcount(s.cand[a]) ? b : a));
    for (const v of valuesOf(s.cand[i], n)) {
      const next: State = { n, grid: s.grid.slice(), cand: s.cand.slice(), tuples: s.tuples.map((t) => t.slice()) };
      try {
        place({ ...ctx, s: next }, i, v);
      } catch (e) {
        if (e instanceof Contradiction) continue;
        throw e;
      }
      go(next);
      if (count >= limit) return;
    }
  };
  try {
    opening(base);
  } catch (e) {
    if (e instanceof Contradiction) return 0;
    throw e;
  }
  go(base.s);
  return count;
}

export const KEN_TIER_TECHS: Record<1 | 2 | 3 | 4, KenTech[]> = {
  1: ['single', 'cage', 'naked', 'hidden'],
  2: ['single', 'cage', 'naked', 'hidden', 'must'],
  3: ['single', 'cage', 'naked', 'hidden', 'must', 'pair'],
  4: ['single', 'cage', 'naked', 'hidden', 'must', 'pair', 'probe'],
};
