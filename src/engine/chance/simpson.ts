/**
 * W14 — Simpson's paradox. Two options (hospitals, players, delivery firms,
 * weather apps, schools) are compared in two groups — an easy one and a hard
 * one — and overall. All comparisons are exact: whole counts compared by
 * cross-multiplying, never by rounded percentages.
 */
import type { Rng } from '../rng';

/** Successes out of a total. */
export interface Cell {
  s: number;
  n: number;
}

/** Each option's two groups (the easy group first). */
export interface Table {
  x: [Cell, Cell];
  y: [Cell, Cell];
}

export const overall = (r: readonly [Cell, Cell]): Cell => ({ s: r[0].s + r[1].s, n: r[0].n + r[1].n });

/** 1 if a's rate is higher, −1 if lower, 0 if equal — exactly. */
export const compare = (a: Cell, b: Cell) => Math.sign(a.s * b.n - b.s * a.n);

export type Scenario = 'reverse' | 'agree' | 'split';

/** How X compares with Y in each group and overall. */
export function analyse(t: Table) {
  return { g1: compare(t.x[0], t.y[0]), g2: compare(t.x[1], t.y[1]), all: compare(overall(t.x), overall(t.y)) };
}

/** What kind of table this is, from X's point of view (X is the one better in the easy group). */
export function scenarioOf(t: Table): Scenario | null {
  const a = analyse(t);
  if (a.g1 === 0 || a.g2 === 0 || a.all === 0) return null;
  if (a.g1 === a.g2) return a.all === a.g1 ? 'agree' : 'reverse';
  return 'split';
}

export const percentOf = (c: Cell, digits = 0) => `${Number(((100 * c.s) / c.n).toFixed(digits))}%`;

/** A whole count near p·n; with `whole`, only counts that make a whole percentage. */
function countNear(rng: Rng, p: number, n: number, whole: boolean): number {
  const step = whole ? n / gcd(n, 100) : 1;
  const k = Math.max(1, Math.min(Math.floor(n / step) - 1, Math.round((p * n) / step + (rng.next() - 0.5))));
  return k * step;
}
function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}

const NICE = [10, 20, 25, 40, 50, 80, 100, 200];

export interface TableSpec {
  want: Scenario;
  /** Round totals and whole percentages (tiers 1–2). */
  nice: boolean;
  /** At least one group's two rates within this many percentage points (tier 4), else at least this far apart. */
  close?: number;
}

/**
 * A table of the wanted kind. The easy group has the higher rates for both
 * options; for a reversal, X (better in both groups) handles mostly hard
 * cases and Y mostly easy ones.
 */
export function makeTable(rng: Rng, spec: TableSpec): Table | null {
  const easy = 0.62 + rng.next() * 0.3;
  const hard = 0.22 + rng.next() * 0.35;
  const gap = () => (spec.close ? 0.005 + rng.next() * 0.03 : 0.04 + rng.next() * 0.1);
  const g1 = gap();
  const g2 = gap();
  // split: X ahead in the easy group, Y ahead in the hard one
  const px = [easy + g1, spec.want === 'split' ? hard : hard + g2];
  const py = [easy, spec.want === 'split' ? hard + g2 : hard];
  // how the cases split between the groups: lopsided opposite ways for a reversal
  const small = () => (spec.nice ? rng.pick([10, 20, 25, 40]) : rng.int(8, 45));
  const big = () => (spec.nice ? rng.pick([80, 100, 200]) : rng.int(80, 320));
  const any = () => (spec.nice ? rng.pick(NICE) : rng.int(spec.close ? 60 : 20, spec.close ? 400 : 240));
  let nx: [number, number];
  let ny: [number, number];
  if (spec.want === 'reverse') {
    nx = [small(), big()];
    ny = [big(), small()];
  } else if (spec.want === 'agree') {
    // either similar mixes, or X with mostly easy cases (then it wins overall by even more)
    const lopsided = rng.chance(0.4);
    nx = lopsided ? [big(), small()] : [any(), any()];
    ny = lopsided ? [small(), big()] : [any(), any()];
  } else {
    nx = [any(), any()];
    ny = [any(), any()];
  }
  const cell = (p: number, n: number): Cell => ({ s: countNear(rng, Math.min(0.98, p), n, spec.nice), n });
  const t: Table = { x: [cell(px[0], nx[0]), cell(px[1], nx[1])], y: [cell(py[0], ny[0]), cell(py[1], ny[1])] };
  if (t.x.some((c) => c.s <= 0 || c.s >= c.n) || t.y.some((c) => c.s <= 0 || c.s >= c.n)) return null;
  return scenarioOf(t) === spec.want ? t : null;
}
