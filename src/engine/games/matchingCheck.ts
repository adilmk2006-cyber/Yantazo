/**
 * A second way to the same matchings, for verify(): nobody asks anybody.
 * Every one of the possible matchings is listed and tested for stability. The
 * askers' matching is the stable one that is best for each of them at once.
 */
import type { RankingsVisual } from '../types';

/** Partner names by the left side's names. */
export type Pairing = Map<string, string>;

export class Listing {
  readonly L: string[];
  readonly R: string[];
  private readonly rank = new Map<string, string[]>();
  constructor(v: RankingsVisual) {
    this.L = v.left.names;
    this.R = v.right.names;
    v.left.ranks.forEach((r, i) =>
      this.rank.set(
        `L${this.L[i]}`,
        r.map((j) => this.R[j]),
      ),
    );
    v.right.ranks.forEach((r, i) =>
      this.rank.set(
        `R${this.R[i]}`,
        r.map((j) => this.L[j]),
      ),
    );
  }
  place(side: 'L' | 'R', who: string, other: string) {
    return this.rank.get(side + who)!.indexOf(other);
  }
  all(): Pairing[] {
    const go = (i: number, left: string[]): [string, string][][] =>
      i === this.L.length
        ? [[]]
        : left.flatMap((r) =>
            go(
              i + 1,
              left.filter((x) => x !== r),
            ).map((rest) => [[this.L[i], r] as [string, string], ...rest]),
          );
    return go(0, this.R).map((p) => new Map(p));
  }
  leavers(p: Pairing): [string, string][] {
    const of = new Map([...p].map(([a, b]) => [b, a]));
    return this.L.flatMap((a) =>
      this.R.filter((b) => this.place('L', a, b) < this.place('L', a, p.get(a)!) && this.place('R', b, a) < this.place('R', b, of.get(b)!)).map((b) => [a, b] as [string, string]),
    );
  }
  stable(): Pairing[] {
    return this.all().filter((p) => this.leavers(p).length === 0);
  }
  /** The stable matching that no member of the asking side would swap for another stable one. */
  bestFor(side: 'L' | 'R'): Pairing {
    const s = this.stable();
    /** The place each asker gives its partner, always in the same order of askers. */
    const score = (p: Pairing) => (side === 'L' ? this.L.map((a) => this.place('L', a, p.get(a)!)) : this.R.map((b) => this.place('R', b, this.L.find((a) => p.get(a) === b)!)));
    const best = s.filter((p) => s.every((q) => score(p).every((x, i) => x <= score(q)[i])));
    if (best.length !== 1) throw new Error('no single best stable matching');
    return best[0];
  }
}
