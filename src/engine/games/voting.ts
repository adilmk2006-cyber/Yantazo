/**
 * 10.1 Voting: blocs of voters who rank every candidate, and the counting
 * methods. Every count returns null when a tie decides something, unless a
 * tie-break order is given.
 */
import type { Rng } from '../rng';

export interface Bloc {
  n: number;
  /** Candidate indexes, favourite first. */
  rank: number[];
}

export type Method = 'plurality' | 'runoff' | 'irv' | 'borda';
export const METHODS: readonly Method[] = ['plurality', 'runoff', 'irv', 'borda'];

/** A tie-break: candidates listed earlier are placed higher when level. Without it a deciding tie gives null. */
export type TieBreak = readonly number[] | undefined;

export const voters = (b: readonly Bloc[]) => b.reduce((s, x) => s + x.n, 0);

/** First choices among the candidates still standing. */
export function firsts(b: readonly Bloc[], m: number, standing: readonly number[]): number[] {
  const out = Array<number>(m).fill(0);
  for (const x of b) out[x.rank.find((c) => standing.includes(c))!] += x.n;
  return out;
}

/** Points for the ranked-points count: last place 0, one more for each place higher. */
export function points(b: readonly Bloc[], m: number, standing: readonly number[]): number[] {
  const out = Array<number>(m).fill(0);
  for (const x of b) x.rank.filter((c) => standing.includes(c)).forEach((c, i) => (out[c] += x.n * (standing.length - 1 - i)));
  return out;
}

/** Voters who rank `a` above `c`. */
export const prefers = (b: readonly Bloc[], a: number, c: number) => b.reduce((s, x) => s + (x.rank.indexOf(a) < x.rank.indexOf(c) ? x.n : 0), 0);

/** Candidates from most to fewest votes, or null when two neighbours at a place in `cuts` are level. */
function order(score: readonly number[], standing: readonly number[], cuts: readonly number[], tie: TieBreak): number[] | null {
  const sorted = [...standing].sort((a, c) => score[c] - score[a] || (tie ? tie.indexOf(a) - tie.indexOf(c) : 0));
  if (!tie) for (const k of cuts) if (k + 1 < sorted.length && score[sorted[k]] === score[sorted[k + 1]]) return null;
  return sorted;
}

export interface Round {
  /** Votes per candidate (by index); candidates no longer standing have 0. */
  votes: number[];
  standing: number[];
  /** Who goes out after this round. */
  out: number[];
}

export interface Count {
  winner: number;
  rounds: Round[];
}

/** Counts an election, or returns null when a tie decides it. */
export function count(method: Method, b: readonly Bloc[], m: number, tie?: TieBreak, among?: readonly number[]): Count | null {
  let standing = among ? [...among] : Array.from({ length: m }, (_, i) => i);
  const total = voters(b);
  if (method === 'borda' || method === 'plurality') {
    const votes = method === 'borda' ? points(b, m, standing) : firsts(b, m, standing);
    const o = order(votes, standing, [0], tie);
    return o && { winner: o[0], rounds: [{ votes, standing, out: o.slice(1) }] };
  }
  const rounds: Round[] = [];
  for (;;) {
    const votes = firsts(b, m, standing);
    const best = standing.find((c) => votes[c] * 2 > total);
    if (best !== undefined) {
      rounds.push({ votes, standing, out: standing.filter((c) => c !== best) });
      return { winner: best, rounds };
    }
    const keep = method === 'runoff' ? Math.min(2, standing.length - 1) : standing.length - 1;
    const o = order(votes, standing, [keep - 1], tie);
    if (!o) return null;
    rounds.push({ votes, standing, out: o.slice(keep) });
    standing = standing.filter((c) => o.slice(0, keep).includes(c));
    if (standing.length === 1) return { winner: standing[0], rounds };
  }
}

/** Who beats whom head-to-head: `beats[a][c]`, or null when some pair is level. */
export function pairwise(b: readonly Bloc[], m: number): boolean[][] | null {
  const total = voters(b);
  const out = Array.from({ length: m }, () => Array<boolean>(m).fill(false));
  for (let a = 0; a < m; a++)
    for (let c = a + 1; c < m; c++) {
      const x = prefers(b, a, c);
      if (x * 2 === total) return null;
      if (x * 2 > total) out[a][c] = true;
      else out[c][a] = true;
    }
  return out;
}

/** The candidate who beats every other head-to-head, or -1. */
export const beatsAll = (beats: readonly boolean[][]) => beats.findIndex((row, a) => row.every((w, c) => w || c === a));

/** Candidates whose withdrawal would change the winner, or null when a tie decides one of the counts. */
export function spoilers(method: Method, b: readonly Bloc[], m: number): number[] | null {
  const base = count(method, b, m);
  if (!base) return null;
  const out: number[] = [];
  for (let c = 0; c < m; c++) {
    if (c === base.winner) continue;
    const r = count(
      method,
      b,
      m,
      undefined,
      Array.from({ length: m }, (_, i) => i).filter((x) => x !== c),
    );
    if (!r) return null;
    if (r.winner !== base.winner) out.push(c);
  }
  return out;
}

export function rankings(m: number): number[][] {
  const out: number[][] = [];
  const go = (left: number[], acc: number[]) => {
    if (!left.length) out.push(acc);
    left.forEach((x, i) =>
      go(
        left.filter((_, k) => k !== i),
        [...acc, x],
      ),
    );
  };
  go(
    Array.from({ length: m }, (_, i) => i),
    [],
  );
  return out;
}

export interface Misreport {
  rank: number[];
  winner: number;
}

/** Every false ranking that gives bloc `k` a winner it likes better than the honest one. */
export function misreports(method: Method, b: readonly Bloc[], m: number, k: number, tie: readonly number[]): Misreport[] {
  const honest = count(method, b, m, tie)!.winner;
  const mine = b[k].rank;
  const out: Misreport[] = [];
  for (const rank of rankings(m)) {
    if (rank.every((c, i) => c === mine[i])) continue;
    const w = count(
      method,
      b.map((x, i) => (i === k ? { n: x.n, rank } : x)),
      m,
      tie,
    )!.winner;
    if (mine.indexOf(w) < mine.indexOf(honest)) out.push({ rank, winner: w });
  }
  return out;
}

/** Random blocs with different rankings: `blocs` of them, `lo`–`hi` voters in all. */
export function makeBlocs(rng: Rng, m: number, blocs: number, lo: number, hi: number): Bloc[] {
  const all = rng.shuffle(rankings(m)).slice(0, blocs);
  const total = rng.int(lo, hi);
  // distinct sizes where there is room, so no two blocs are easily mistaken for each other
  const cuts = new Set<number>();
  while (cuts.size < blocs - 1) cuts.add(rng.int(1, total - 1));
  const at = [0, ...[...cuts].sort((a, c) => a - c), total];
  const out = all.map((rank, i) => ({ n: at[i + 1] - at[i], rank }));
  return out.sort((a, c) => c.n - a.n);
}
