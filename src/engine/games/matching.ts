/**
 * Stable matching (10.3). Two sides of equal size rank each other. One side
 * asks, the other keeps the best offer so far (Gale and Shapley's method). A
 * matching is stable when no two of them would both rather have each other.
 */
import type { Rng } from '../rng';
import { range } from '../util';

/** `prefs[i]` lists the other side's numbers, best first. */
export type Prefs = number[][];
/** `match[i]` is the partner of number i. */
export type Match = number[];

export const flip = (m: readonly number[]): Match => {
  const out: number[] = [];
  m.forEach((j, i) => (out[j] = i));
  return out;
};
/** Whether `who` ranks a above b. */
export const above = (prefs: Prefs, who: number, a: number, b: number) => prefs[who].indexOf(a) < prefs[who].indexOf(b);

export interface Round {
  asks: { from: number; to: number }[];
  /** Who holds whom after the round: asked side → asking side, or −1. */
  held: number[];
  refused: { from: number; by: number; for: number }[];
}

/** The askers' matching, round by round. */
export function propose(ask: Prefs, answer: Prefs): { match: Match; rounds: Round[] } {
  const n = ask.length;
  const next = range(n).map(() => 0);
  const held = range(n).map(() => -1);
  const rounds: Round[] = [];
  let free = range(n);
  while (free.length) {
    const asks = free.map((from) => ({ from, to: ask[from][next[from]++] }));
    const refused: Round['refused'] = [];
    const out: number[] = [];
    for (const to of range(n)) {
      const offers = asks.filter((a) => a.to === to).map((a) => a.from);
      if (!offers.length) continue;
      const all = held[to] >= 0 ? [held[to], ...offers] : offers;
      const best = all.reduce((x, y) => (above(answer, to, y, x) ? y : x));
      for (const x of all) if (x !== best) refused.push({ from: x, by: to, for: best });
      out.push(...all.filter((x) => x !== best));
      held[to] = best;
    }
    rounds.push({ asks, held: [...held], refused });
    free = out.sort((a, b) => a - b);
  }
  return { match: flip(held), rounds };
}

/** Pairs [left, right] that would both leave their partners for each other. */
export function restless(left: Prefs, right: Prefs, m: Match): [number, number][] {
  const back = flip(m);
  return m.flatMap((mine, i) =>
    left[i]
      .slice(0, left[i].indexOf(mine))
      .filter((j) => above(right, j, i, back[j]))
      .map((j) => [i, j] as [number, number]),
  );
}

export function drawPrefs(rng: Rng, n: number): Prefs {
  return range(n).map(() => rng.shuffle(range(n)));
}
