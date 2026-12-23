/**
 * E1 — the region-survivor theory of syllogisms, used by `verify()` and to
 * word the explanations. It never enumerates models.
 *
 * "All" and "No" premises only ever rule regions out. Everything that puts
 * someone somewhere — a "Some" premise, or the convention that every group
 * has a member — is an existential source: it needs at least one of its
 * candidate regions occupied, and only candidates no premise rules out (its
 * survivors) can be. So:
 *  - the premises are consistent exactly when every source has a survivor;
 *  - "All S are P" / "No S are P" must hold exactly when every region it
 *    forbids is ruled out (otherwise that region can simply be occupied);
 *  - "Some S are (not) P" must hold exactly when some source has all its
 *    survivors inside the regions that make it true (otherwise each source
 *    can be put outside them, and nothing else needs to be occupied).
 */
import type { Stmt } from './syllogism';

export interface Source {
  premise?: number;
  term?: number;
  candidates: number[];
}

export type Justification = { kind: 'universal'; premises: number[] } | { kind: 'existential'; source: Source; premises: number[] };

export function theory(premises: Stmt[], n: number) {
  const regions = Array.from({ length: 1 << n }, (_, r) => r);
  const has = (r: number, t: number) => ((r >> t) & 1) === 1;
  /** The first universal premise that rules region r out, or -1. */
  const killer = (r: number) => premises.findIndex((p) => (p.q === 'all' && has(r, p.s) && !has(r, p.p)) || (p.q === 'no' && has(r, p.s) && has(r, p.p)));
  const dead = regions.map((r) => killer(r) >= 0);
  const sources: Source[] = [
    ...premises.flatMap((p, k) => (p.q === 'some' || p.q === 'somenot' ? [{ premise: k, candidates: regions.filter((r) => has(r, p.s) && has(r, p.p) === (p.q === 'some')) }] : [])),
    ...Array.from({ length: n }, (_, t) => ({ term: t, candidates: regions.filter((r) => has(r, t)) })),
  ];
  const survivors = (src: Source) => src.candidates.filter((r) => !dead[r]);
  const consistent = sources.every((src) => survivors(src).length > 0);
  /** Regions that make st true (some / some-not) or that st forbids (all / no). */
  const target = (st: Stmt) => regions.filter((r) => has(r, st.s) && has(r, st.p) === (st.q === 'some' || st.q === 'no'));
  const proof = (st: Stmt): Source | undefined => {
    const want = target(st);
    return sources.find((src) => survivors(src).length > 0 && survivors(src).every((r) => want.includes(r)));
  };
  const must = (st: Stmt): boolean => {
    if (!consistent) return false;
    if (st.q === 'all' || st.q === 'no') return target(st).every((r) => dead[r]);
    return proof(st) !== undefined;
  };
  const justify = (st: Stmt): Justification | null => {
    if (!must(st)) return null;
    if (st.q === 'all' || st.q === 'no') return { kind: 'universal', premises: [...new Set(target(st).map(killer))].sort((a, b) => a - b) };
    const src = proof(st)!;
    const want = target(st);
    return { kind: 'existential', source: src, premises: [...new Set(src.candidates.filter((r) => !want.includes(r)).map(killer))].sort((a, b) => a - b) };
  };
  /** A region that can be occupied and makes a some / some-not statement true. */
  const witnessRegion = (st: Stmt): number | null => {
    if (!consistent) return null;
    const r = target(st).find((x) => !dead[x]);
    return r === undefined ? null : r;
  };
  return { consistent, must, justify, witnessRegion, dead, sources, survivors };
}
