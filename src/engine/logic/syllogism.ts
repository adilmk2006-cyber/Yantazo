/**
 * E1 — categorical syllogisms, decided by model enumeration.
 *
 * With n terms (3 or 4) there are 2^n Venn regions: region r holds the
 * things that belong to exactly the terms whose bits are set in r (region 0
 * is outside every group). A model says which regions are non-empty — one
 * bit per region, so 2^(2^n) models (256 for three terms, 65,536 for four).
 * The models of a set of premises are those in which every premise holds and
 * every group mentioned has at least one member (the stated convention).
 * A statement must be true if it holds in every model, cannot be true if it
 * holds in none, and may be true otherwise.
 */
export type Quant = 'all' | 'no' | 'some' | 'somenot';

export interface Stmt {
  q: Quant;
  /** Subject and predicate: term indices. */
  s: number;
  p: number;
}

export type Status = 'must' | 'cannot' | 'may';

const inT = (r: number, t: number) => ((r >> t) & 1) === 1;

/** Bitmask of the regions where the subject is and the predicate is (both = true) or is not (both = false). */
function mask(st: Stmt, n: number, both: boolean): number {
  let m = 0;
  for (let r = 0; r < 1 << n; r++) if (inT(r, st.s) && inT(r, st.p) === both) m |= 1 << r;
  return m;
}

/** Does the statement hold when exactly the regions set in `model` are non-empty? */
export function holds(st: Stmt, model: number, n: number): boolean {
  const both = mask(st, n, true);
  const only = mask(st, n, false);
  if (st.q === 'all') return (model & only) === 0;
  if (st.q === 'no') return (model & both) === 0;
  if (st.q === 'some') return (model & both) !== 0;
  return (model & only) !== 0;
}

const memo = new Map<number, number[]>();
/** Models in which every one of the n groups has at least one member. */
function inhabited(n: number): number[] {
  const hit = memo.get(n);
  if (hit) return hit;
  const R = 1 << n;
  const out: number[] = [];
  for (let m = 0; m < 2 ** R; m++) {
    let ok = true;
    for (let t = 0; t < n && ok; t++) {
      let has = false;
      for (let r = 0; r < R && !has; r++) if ((m >> r) & 1 && inT(r, t)) has = true;
      ok = has;
    }
    if (ok) out.push(m);
  }
  memo.set(n, out);
  return out;
}

export function models(premises: Stmt[], n: number): number[] {
  let ms = inhabited(n);
  for (const p of premises) {
    const both = mask(p, n, true);
    const only = mask(p, n, false);
    ms = ms.filter((m) => (p.q === 'all' ? (m & only) === 0 : p.q === 'no' ? (m & both) === 0 : p.q === 'some' ? (m & both) !== 0 : (m & only) !== 0));
  }
  return ms;
}

export function status(st: Stmt, ms: number[], n: number): Status {
  const both = mask(st, n, true);
  const only = mask(st, n, false);
  const test = (m: number) => (st.q === 'all' ? (m & only) === 0 : st.q === 'no' ? (m & both) === 0 : st.q === 'some' ? (m & both) !== 0 : (m & only) !== 0);
  let yes = 0;
  for (const m of ms) if (test(m)) yes++;
  return yes === ms.length ? 'must' : yes === 0 ? 'cannot' : 'may';
}

/** The statement that is true exactly when `st` is false. */
export const contradictory = (st: Stmt): Stmt => ({ ...st, q: ({ all: 'somenot', somenot: 'all', no: 'some', some: 'no' } as const)[st.q] });

/** Every statement about an ordered pair of different terms. */
export function allStatements(n: number): Stmt[] {
  const out: Stmt[] = [];
  for (let s = 0; s < n; s++) for (let p = 0; p < n; p++) if (s !== p) for (const q of ['all', 'no', 'some', 'somenot'] as Quant[]) out.push({ q, s, p });
  return out;
}

export const stmtKey = (st: Stmt) => `${st.q}:${st.s}:${st.p}`;

/** Regions that are empty in every model (and so drawn shaded). */
export function forcedEmpty(ms: number[], n: number): number[] {
  const out: number[] = [];
  for (let r = 1; r < 1 << n; r++) if (ms.every((m) => !((m >> r) & 1))) out.push(r);
  return out;
}

/** Regions that are non-empty in every model (drawn with a cross). */
export function forcedFull(ms: number[], n: number): number[] {
  const out: number[] = [];
  for (let r = 1; r < 1 << n; r++) if (ms.length && ms.every((m) => (m >> r) & 1)) out.push(r);
  return out;
}

/** A model where `st` is false (for "not forced" explanations), as its set of non-empty regions. */
export function counterModel(st: Stmt, ms: number[], n: number): number[] | null {
  const m = ms.find((x) => !holds(st, x, n));
  if (m === undefined) return null;
  const out: number[] = [];
  for (let r = 0; r < 1 << n; r++) if ((m >> r) & 1) out.push(r);
  return out;
}

/** A model where `st` is true, as its set of non-empty regions. */
export function witnessModel(st: Stmt, ms: number[], n: number): number[] | null {
  const m = ms.find((x) => holds(st, x, n));
  if (m === undefined) return null;
  const out: number[] = [];
  for (let r = 0; r < 1 << n; r++) if ((m >> r) & 1) out.push(r);
  return out;
}
