/**
 * A second counter for 10.1, written without the first: it deals out one
 * ballot paper per voter and works on the pile, striking names off the
 * papers. verify() uses it to answer each question again from the drawing.
 */
import type { BallotsVisual } from '../types';

export type Paper = string[];

export function papers(v: BallotsVisual): Paper[] {
  const pile: Paper[] = [];
  for (const b of v.blocs ?? []) for (let i = 0; i < b.n; i++) pile.push(b.rank.map((c) => v.names[c]));
  return pile;
}

const tally = (names: readonly string[], pile: readonly Paper[]) => {
  const t = new Map(names.map((n) => [n, 0]));
  for (const p of pile) t.set(p[0], t.get(p[0])! + 1);
  return t;
};
const strike = (pile: readonly Paper[], gone: readonly string[]) => pile.map((p) => p.filter((n) => !gone.includes(n)));
/** Highest first; level names keep the order given. */
const ranked = (t: Map<string, number>) => [...t].sort((a, b) => b[1] - a[1]).map(([n]) => n);

/** The winner's name, or null when level votes decide something and `names` is not to be used as the tie-break. */
export function elect(method: string, names: readonly string[], pile: readonly Paper[], alphabetical = false): string | null {
  const level = (t: Map<string, number>, hi: string, lo: string) => !alphabetical && t.get(hi) === t.get(lo);
  if (method === 'borda') {
    const t = new Map(names.map((n) => [n, 0]));
    for (const p of pile) for (let i = 0; i < p.length; i++) t.set(p[i], t.get(p[i])! + (p.length - i - 1));
    const [a, b] = ranked(t);
    return b !== undefined && level(t, a, b) ? null : a;
  }
  const t = tally(names, pile);
  const o = ranked(t);
  if (o.length === 1) return o[0];
  if (method === 'plurality') return level(t, o[0], o[1]) ? null : o[0];
  if (t.get(o[0])! > pile.length / 2) return o[0];
  const stay = method === 'runoff' && o.length > 2 ? 2 : o.length - 1;
  if (level(t, o[stay - 1], o[stay])) return null;
  const gone = o.slice(stay);
  return elect(
    method,
    names.filter((n) => !gone.includes(n)),
    strike(pile, gone),
    alphabetical,
  );
}

/** +1 when `a` beats `b` head-to-head, −1 when it loses, 0 when level. */
export function duel(pile: readonly Paper[], a: string, b: string): number {
  let d = 0;
  for (const p of pile)
    for (const n of p)
      if (n === a || n === b) {
        d += n === a ? 1 : -1;
        break;
      }
  return Math.sign(d);
}

export const without = (names: readonly string[], pile: readonly Paper[], gone: string) => ({ names: names.filter((n) => n !== gone), pile: strike(pile, [gone]) });

export function everyOrder(names: readonly string[]): Paper[] {
  if (names.length < 2) return [[...names]];
  return names.flatMap((n) => everyOrder(names.filter((x) => x !== n)).map((r) => [n, ...r]));
}

/** What electing with bloc `k`'s papers replaced by `rank` gives, ties going to the earlier name. */
export function electWith(method: string, v: BallotsVisual, k: number, rank: Paper): string {
  const pile: Paper[] = [];
  v.blocs!.forEach((b, i) => {
    for (let j = 0; j < b.n; j++) pile.push(i === k ? rank : b.rank.map((c) => v.names[c]));
  });
  return elect(method, [...v.names].sort(), pile, true)!;
}
