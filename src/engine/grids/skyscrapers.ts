/**
 * Skyscrapers engine: an N×N Latin square of heights 1..N (N = 4 or 5) with
 * edge clues — a clue is how many buildings can be seen from that side,
 * taller buildings hiding shorter ones behind them.
 *
 * Two solvers live here, both used during generation:
 * - `skyLogicSolve`: a human-style solver that only uses named techniques and
 *   narrates every step. Puzzles are graded by the techniques they NEED:
 *     edge   — a clue of 1 puts the tallest next to it; a clue of N means 1..N in order;
 *     range  — a clue of c caps the k-th building from that side at N − c + 1 + k;
 *     naked / hidden — Latin singles in rows and columns;
 *     line   — the orders of a clued line that still fit rule out heights;
 *     probe  — "if this cell were h, a line would break" (a short what-if).
 * - `countSkySolutions`: propagation with every non-probe technique plus
 *   most-constrained-cell branching, to keep removing clues while unique.
 *
 * The verifier uses a third, differently written brute force over Latin
 * squares (`grids/skyscrapersCheck.ts`).
 *
 * Cells are indexed row * N + column; 0 is an empty cell.
 */
import type { Rng } from '../rng';

export type SkyTech = 'edge' | 'range' | 'naked' | 'hidden' | 'line' | 'probe';

/** Clues per side (0 = no clue): top/bottom by column, left/right by row. */
export interface SkyClues {
  top: number[];
  bottom: number[];
  left: number[];
  right: number[];
}

export interface SkyLine {
  kind: 'row' | 'column';
  index: number;
  /** Cells in order from the start side (left or top). */
  cells: number[];
  /** Clue seen from the start side and from the end side (0 = none). */
  start: number;
  end: number;
}

/** How many buildings are visible looking along `heights` from its first entry. */
export function visibleCount(heights: readonly number[]): number {
  let max = 0;
  let seen = 0;
  for (const h of heights)
    if (h > max) {
      max = h;
      seen++;
    }
  return seen;
}

export function lines(n: number, clues: SkyClues): SkyLine[] {
  const out: SkyLine[] = [];
  for (let r = 0; r < n; r++) out.push({ kind: 'row', index: r, cells: Array.from({ length: n }, (_, c) => r * n + c), start: clues.left[r], end: clues.right[r] });
  for (let c = 0; c < n; c++) out.push({ kind: 'column', index: c, cells: Array.from({ length: n }, (_, r) => r * n + c), start: clues.top[c], end: clues.bottom[c] });
  return out;
}

/** Every clue of a finished grid. */
export function allClues(grid: readonly number[], n: number): SkyClues {
  const row = (r: number) => grid.slice(r * n, r * n + n);
  const col = (c: number) => Array.from({ length: n }, (_, r) => grid[r * n + c]);
  return {
    top: Array.from({ length: n }, (_, c) => visibleCount(col(c))),
    bottom: Array.from({ length: n }, (_, c) => visibleCount(col(c).reverse())),
    left: Array.from({ length: n }, (_, r) => visibleCount(row(r))),
    right: Array.from({ length: n }, (_, r) => visibleCount(row(r).reverse())),
  };
}

/** A random Latin square of size n (values 1..n). */
export function randomLatin(n: number, rng: Rng): number[] {
  const grid = new Array<number>(n * n).fill(0);
  const fill = (i: number): boolean => {
    if (i === n * n) return true;
    const r = Math.floor(i / n);
    const c = i % n;
    for (const v of rng.shuffle(Array.from({ length: n }, (_, k) => k + 1))) {
      let clash = false;
      for (let k = 0; k < n && !clash; k++) clash = grid[r * n + k] === v || grid[k * n + c] === v;
      if (clash) continue;
      grid[i] = v;
      if (fill(i + 1)) return true;
      grid[i] = 0;
    }
    return false;
  };
  fill(0);
  return grid;
}

const PERMS = new Map<number, number[][]>();
function perms(n: number): number[][] {
  const hit = PERMS.get(n);
  if (hit) return hit;
  const out: number[][] = [];
  const go = (acc: number[], left: number[]) => {
    if (!left.length) out.push(acc.slice());
    for (const v of left) go([...acc, v], left.filter((x) => x !== v));
  };
  go([], Array.from({ length: n }, (_, k) => k + 1));
  PERMS.set(n, out);
  return out;
}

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
const values = (m: number, n: number) => Array.from({ length: n }, (_, k) => k + 1).filter((v) => has(m, v));

const joinWith = (word: string) => (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${word} ${xs[xs.length - 1]}`);
const joinAnd = joinWith('and');
const joinOr = joinWith('or');

export function skyCellName(i: number, n: number): string {
  return `R${Math.floor(i / n) + 1}C${(i % n) + 1}`;
}

/** Spoken name of a line with its clues: "row 2 (3 visible from the left, 2 from the right)". */
export function lineLabel(l: SkyLine, noun = 'building'): string {
  const [a, b] = l.kind === 'row' ? ['left', 'right'] : ['top', 'bottom'];
  const plural = (k: number) => `${k} ${noun}${k === 1 ? '' : 's'}`;
  const text = l.start && l.end ? `${plural(l.start)} seen from the ${a}, ${l.end} from the ${b}` : l.start ? `${plural(l.start)} seen from the ${a}` : l.end ? `${plural(l.end)} seen from the ${b}` : '';
  return `${l.kind} ${l.index + 1}${text ? ` (${text})` : ''}`;
}

/* ------------------------------------------------------------------ */
/* Propagation shared by the logic solver and the counter               */
/* ------------------------------------------------------------------ */

interface State {
  n: number;
  grid: number[];
  cand: number[];
}

export interface SkyStep {
  tech: SkyTech;
  text: string;
  placed: number[];
  wave: number;
  /** Edge steps: which rule ('clue-1' or 'clue-n'). */
  detail?: string;
}

/** Orders of a line that fit its candidates and clues. */
function fitting(l: SkyLine, s: State): number[][] {
  return perms(s.n).filter((p) => {
    for (let k = 0; k < p.length; k++) if (!has(s.cand[l.cells[k]], p[k])) return false;
    if (l.start && visibleCount(p) !== l.start) return false;
    if (l.end && visibleCount(p.slice().reverse()) !== l.end) return false;
    return true;
  });
}

class Contradiction extends Error {
  constructor(readonly why: string) {
    super(why);
  }
}

interface Ctx {
  s: State;
  ls: SkyLine[];
  allowed: ReadonlySet<SkyTech>;
  steps: SkyStep[] | null;
  used: Set<SkyTech>;
  wave: number;
  noun: string;
}

function place(ctx: Ctx, i: number, v: number) {
  const { s } = ctx;
  if (s.grid[i] === v) return;
  if (s.grid[i] || !has(s.cand[i], v)) throw new Contradiction(`${skyCellName(i, s.n)} could not be ${v}`);
  s.grid[i] = v;
  s.cand[i] = bit(v);
  const r = Math.floor(i / s.n);
  const c = i % s.n;
  for (let k = 0; k < s.n; k++) {
    for (const j of [r * s.n + k, k * s.n + c]) {
      if (j === i) continue;
      if (s.grid[j] === v) throw new Contradiction(`${skyCellName(j, s.n)} would repeat ${v}`);
      s.cand[j] &= ~bit(v);
      if (!s.cand[j]) throw new Contradiction(`${skyCellName(j, s.n)} could hold no height`);
    }
  }
}

function say(ctx: Ctx, tech: SkyTech, text: string, placed: number[] = [], detail?: string) {
  ctx.used.add(tech);
  ctx.steps?.push({ tech, text, placed, wave: ctx.wave, ...(detail ? { detail } : {}) });
}

/** Static clue rules: edge placements and range caps. Returns false when nothing changed. */
function applyClueRules(ctx: Ctx) {
  const { s, ls, allowed, noun } = ctx;
  const n = s.n;
  for (const l of ls)
    for (const [clue, order, side] of [
      [l.start, l.cells, l.kind === 'row' ? 'left' : 'top'],
      [l.end, l.cells.slice().reverse(), l.kind === 'row' ? 'right' : 'bottom'],
    ] as const) {
      if (!clue) continue;
      const where = `the ${side} of ${l.kind} ${l.index + 1}`;
      if (allowed.has('edge') && clue === 1 && !s.grid[order[0]]) {
        place(ctx, order[0], n);
        say(ctx, 'edge', `Only 1 ${noun} is seen from ${where}, so the tallest (${n}) stands first: ${skyCellName(order[0], n)} is ${n}.`, [order[0]], 'clue-1');
      } else if (allowed.has('edge') && clue === n && order.some((i) => !s.grid[i])) {
        const placed = order.filter((i) => !s.grid[i]);
        order.forEach((i, k) => place(ctx, i, k + 1));
        say(ctx, 'edge', `All ${n} ${noun}s are seen from ${where}, so it rises 1, 2, …, ${n} from that side.`, placed, 'clue-n');
      } else if (allowed.has('range') && clue > 1 && clue < n) {
        const capped: string[] = [];
        order.forEach((i, k) => {
          const cap = n - clue + 1 + k;
          if (cap >= n || s.grid[i]) return;
          const before = s.cand[i];
          for (let v = cap + 1; v <= n; v++) s.cand[i] &= ~bit(v);
          if (!s.cand[i]) throw new Contradiction(`${skyCellName(i, n)} could hold no height`);
          if (s.cand[i] !== before) capped.push(`${skyCellName(i, n)} at most ${cap}`);
        });
        if (capped.length) say(ctx, 'range', `${clue} ${noun}s are seen from ${where}, so each needs taller ones visible behind it: ${capped.join(', ')}.`);
      }
    }
}

/** One round of the dynamic techniques, cheapest first. Returns whether anything changed. */
function round(ctx: Ctx): boolean {
  const { s, ls, allowed, noun } = ctx;
  const n = s.n;
  ctx.wave++;
  // naked singles
  if (allowed.has('naked')) {
    let any = false;
    for (let i = 0; i < n * n; i++)
      if (!s.grid[i] && popcount(s.cand[i]) === 1) {
        const v = values(s.cand[i], n)[0];
        place(ctx, i, v);
        say(ctx, 'naked', `${skyCellName(i, n)} must be ${v}: every other height is already used in its row or column, or ruled out.`, [i]);
        any = true;
      }
    if (any) return true;
  }
  // hidden singles
  if (allowed.has('hidden'))
    for (const l of ls)
      for (let v = 1; v <= n; v++) {
        if (l.cells.some((i) => s.grid[i] === v)) continue;
        const spots = l.cells.filter((i) => !s.grid[i] && has(s.cand[i], v));
        if (spots.length === 0) throw new Contradiction(`${l.kind} ${l.index + 1} would have nowhere for ${v}`);
        if (spots.length === 1) {
          place(ctx, spots[0], v);
          say(ctx, 'hidden', `In ${l.kind} ${l.index + 1}, ${v} can only go in ${skyCellName(spots[0], n)}.`, spots);
          return true;
        }
      }
  // line reasoning: the orders that still fit a clued line
  if (allowed.has('line'))
    for (const l of ls) {
      if (!l.start && !l.end) continue; // unclued lines are plain Latin reasoning, left to singles
      if (l.cells.every((i) => s.grid[i])) continue;
      const fits = fitting(l, s);
      if (!fits.length) throw new Contradiction(`${lineLabel(l, noun)} would have no order that fits`);
      const union = l.cells.map((_, k) => fits.reduce((m, p) => m | bit(p[k]), 0));
      const changed = l.cells.filter((i, k) => !s.grid[i] && (s.cand[i] & union[k]) !== s.cand[i]);
      if (!changed.length) continue;
      const placedNow: number[] = [];
      const gone = new Map<number, number[]>();
      for (const [k, i] of l.cells.entries()) {
        if (s.grid[i]) continue;
        const lost = values(s.cand[i] & ~union[k], n);
        s.cand[i] &= union[k];
        if (popcount(s.cand[i]) === 1) placedNow.push(i);
        else if (lost.length) gone.set(i, lost);
      }
      const placedValues = placedNow.map((i) => values(s.cand[i], n)[0]);
      for (const [k, i] of placedNow.entries()) place(ctx, i, placedValues[k]);
      // eliminations that merely repeat this step's placements go unsaid
      const ruledBy = new Map<string, string[]>();
      for (const [i, lost] of gone) {
        const left = lost.filter((v) => !placedValues.includes(v));
        if (!left.length) continue;
        const key = left.join(' or ');
        ruledBy.set(key, [...(ruledBy.get(key) ?? []), skyCellName(i, n)]);
      }
      const facts = [
        ...placedNow.map((i, k) => `${skyCellName(i, n)} is ${placedValues[k]}`),
        ...[...ruledBy.entries()].map(([vals, cells]) => `${joinAnd(cells)} ${cells.length === 1 ? 'is' : 'are'} not ${vals}`),
      ];
      const text =
        fits.length <= 3
          ? `Along ${lineLabel(l, noun)}, only ${joinOr(fits.map((p) => p.join('-')))} still fit${fits.length === 1 ? 's' : ''}, so ${joinAnd(facts)}.`
          : `Along ${lineLabel(l, noun)}, checking the ${fits.length} orders that still fit shows ${joinAnd(facts)}.`;
      say(ctx, 'line', text, placedNow, l.start && l.end ? 'two-clue' : 'one-clue');
      return true;
    }
  return false;
}

function settle(ctx: Ctx) {
  while (round(ctx)) {
    /* keep going */
  }
}

/** A short what-if: a value that breaks a line or a cell when tried is ruled out. */
function probe(ctx: Ctx): boolean {
  const { s } = ctx;
  const n = s.n;
  const inner = new Set<SkyTech>([...ctx.allowed].filter((t) => t !== 'probe'));
  const order = Array.from({ length: n * n }, (_, i) => i).filter((i) => !s.grid[i]).sort((a, b) => popcount(s.cand[a]) - popcount(s.cand[b]) || a - b);
  for (const i of order)
    for (const v of values(s.cand[i], n)) {
      const trial: Ctx = { ...ctx, s: { n, grid: s.grid.slice(), cand: s.cand.slice() }, allowed: inner, steps: null, used: new Set(), wave: 0 };
      try {
        place(trial, i, v);
        settle(trial);
      } catch (e) {
        if (!(e instanceof Contradiction)) throw e;
        ctx.wave++;
        s.cand[i] &= ~bit(v);
        if (!s.cand[i]) throw new Contradiction(`${skyCellName(i, n)} could hold no height`);
        say(ctx, 'probe', `Suppose ${skyCellName(i, n)} were ${v}: then ${e.why}. So ${skyCellName(i, n)} is not ${v}.`);
        return true;
      }
    }
  return false;
}

export interface SkyLogicResult {
  solved: boolean;
  grid: number[];
  steps: SkyStep[];
  used: Set<SkyTech>;
  waves: number;
}

/** Solves with the allowed techniques only, narrating each step. */
export function skyLogicSolve(n: number, clues: SkyClues, givens: readonly number[], allowed: ReadonlySet<SkyTech>, noun = 'building'): SkyLogicResult {
  const ctx: Ctx = { s: { n, grid: new Array(n * n).fill(0), cand: new Array(n * n).fill(((1 << (n + 1)) - 1) & ~1) }, ls: lines(n, clues), allowed, steps: [], used: new Set(), wave: 0, noun };
  try {
    givens.forEach((v, i) => v && place(ctx, i, v));
    applyClueRules(ctx);
    for (;;) {
      settle(ctx);
      if (ctx.s.grid.every(Boolean)) break;
      if (!allowed.has('probe') || !probe(ctx)) break;
    }
  } catch (e) {
    if (!(e instanceof Contradiction)) throw e;
    return { solved: false, grid: ctx.s.grid, steps: ctx.steps!, used: ctx.used, waves: ctx.wave };
  }
  // a finished grid must also satisfy every clue (line reasoning may be off)
  const ok = ctx.s.grid.every(Boolean) && ctx.ls.every((l) => (!l.start || visibleCount(l.cells.map((i) => ctx.s.grid[i])) === l.start) && (!l.end || visibleCount(l.cells.map((i) => ctx.s.grid[i]).reverse()) === l.end));
  return { solved: ok, grid: ctx.s.grid, steps: ctx.steps!, used: ctx.used, waves: ctx.wave };
}

/** Counts solutions up to `limit`: full propagation, then most-constrained-cell branching. */
export function countSkySolutions(n: number, clues: SkyClues, givens: readonly number[], limit = 2): number {
  const all = new Set<SkyTech>(['edge', 'range', 'naked', 'hidden', 'line']);
  const ls = lines(n, clues);
  let count = 0;
  const go = (s: State) => {
    if (count >= limit) return;
    const ctx: Ctx = { s, ls, allowed: all, steps: null, used: new Set(), wave: 0, noun: 'building' };
    try {
      settle(ctx);
    } catch (e) {
      if (e instanceof Contradiction) return;
      throw e;
    }
    const open = s.grid.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
    if (!open.length) {
      if (ls.every((l) => (!l.start || visibleCount(l.cells.map((i) => s.grid[i])) === l.start) && (!l.end || visibleCount(l.cells.map((i) => s.grid[i]).reverse()) === l.end))) count++;
      return;
    }
    const i = open.reduce((a, b) => (popcount(s.cand[b]) < popcount(s.cand[a]) ? b : a));
    for (const v of values(s.cand[i], n)) {
      const next: State = { n, grid: s.grid.slice(), cand: s.cand.slice() };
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
  const start: State = { n, grid: new Array(n * n).fill(0), cand: new Array(n * n).fill(((1 << (n + 1)) - 1) & ~1) };
  const ctx0: Ctx = { s: start, ls, allowed: all, steps: null, used: new Set(), wave: 0, noun: 'building' };
  try {
    givens.forEach((v, i) => v && place(ctx0, i, v));
    applyClueRules(ctx0);
  } catch (e) {
    if (e instanceof Contradiction) return 0;
    throw e;
  }
  go(start);
  return count;
}

export const SKY_TIER_TECHS: Record<1 | 2 | 3 | 4, SkyTech[]> = {
  1: ['edge', 'naked', 'hidden'],
  2: ['edge', 'range', 'naked', 'hidden'],
  3: ['edge', 'range', 'naked', 'hidden', 'line'],
  4: ['edge', 'range', 'naked', 'hidden', 'line', 'probe'],
};
