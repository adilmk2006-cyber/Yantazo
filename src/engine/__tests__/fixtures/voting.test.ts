/**
 * Hand-counted elections for 10.1. The working is in the comments; the
 * engine's counts, the second counter used by verify(), and the marked
 * answers must agree with it.
 */
import { describe, expect, it } from 'vitest';
import type { Bloc } from '../../games/voting';
import { beatsAll, count, firsts, misreports, pairwise, points, prefers, spoilers, voters } from '../../games/voting';
import { duel, elect, electWith, papers } from '../../games/votingCheck';
import { gameVoting } from '../../generators/games/voting';
import { buildPuzzle } from '../../registry';
import type { BallotsVisual, Puzzle } from '../../types';
import { RejectCandidate } from '../../util';

const A = 0;
const B = 1;
const C = 2;
const D = 3;
const view = (names: string[], blocs: Bloc[]): BallotsVisual => ({ kind: 'ballots', names, voters: 'voters', blocs });

describe('Tennessee chooses a capital (a standard example)', () => {
  // Memphis 42: M > N > C > K. Nashville 26: N > C > K > M. Chattanooga 15: C > K > N > M. Knoxville 17: K > C > N > M.
  // First choices: M 42, N 26, K 17, C 15. Nobody has more than 50.
  // Two rounds: M 42 against N 58, so Nashville.
  // Instant runoff: C (15) goes, its votes to K: M 42, K 32, N 26. N goes, 26 to C, who is out, then K: K 58. Knoxville.
  // Points (3, 2, 1, 0): M 42×3 = 126. N 42×2 + 26×3 + 15 + 17 = 194. C 42 + 26×2 + 15×3 + 17×2 = 173. K 26 + 15×2 + 17×3 = 107. Nashville.
  // Head-to-head: Nashville beats M 58–42, C 68–32 and K 68–32, so it beats everyone.
  const [M, N, Ch, K] = [0, 1, 2, 3];
  const b: Bloc[] = [
    { n: 42, rank: [M, N, Ch, K] },
    { n: 26, rank: [N, Ch, K, M] },
    { n: 15, rank: [Ch, K, N, M] },
    { n: 17, rank: [K, Ch, N, M] },
  ];
  const names = ['Memphis', 'Nashville', 'Chattanooga', 'Knoxville'];
  it('three methods, three winners', () => {
    expect(voters(b)).toBe(100);
    expect(firsts(b, 4, [0, 1, 2, 3])).toEqual([42, 26, 15, 17]);
    expect(points(b, 4, [0, 1, 2, 3])).toEqual([126, 194, 173, 107]);
    expect(count('plurality', b, 4)!.winner).toBe(M);
    expect(count('runoff', b, 4)!.winner).toBe(N);
    expect(count('irv', b, 4)!.winner).toBe(K);
    expect(count('borda', b, 4)!.winner).toBe(N);
    expect(count('irv', b, 4)!.rounds.map((r) => r.votes)).toEqual([
      [42, 26, 15, 17],
      [42, 26, 0, 32],
      [42, 0, 0, 58],
    ]);
    expect(beatsAll(pairwise(b, 4)!)).toBe(N);
    expect([prefers(b, N, M), prefers(b, N, Ch), prefers(b, N, K)]).toEqual([58, 68, 68]);
  });
  it('the second counter agrees', () => {
    const pile = papers(view(names, b));
    expect(pile).toHaveLength(100);
    expect(['plurality', 'runoff', 'irv', 'borda'].map((m) => elect(m, names, pile))).toEqual(['Memphis', 'Nashville', 'Knoxville', 'Nashville']);
    expect(duel(pile, 'Nashville', 'Knoxville')).toBe(1);
  });
});

describe('a cycle', () => {
  // 4: A > B > C, 3: B > C > A, 2: C > A > B (9 voters). A beats B 6–3, B beats C 7–2, C beats A 5–4.
  const b: Bloc[] = [
    { n: 4, rank: [A, B, C] },
    { n: 3, rank: [B, C, A] },
    { n: 2, rank: [C, A, B] },
  ];
  it('goes round, so nobody beats everyone', () => {
    const p = pairwise(b, 3)!;
    expect([p[A][B], p[B][C], p[C][A]]).toEqual([true, true, true]);
    expect(beatsAll(p)).toBe(-1);
  });
  it('withdrawals: with most first choices A wins 4–3–2, and only B is a spoiler', () => {
    // Without B: A 4, C 3 + 2 = 5, so C wins instead of A. Without C: A 4 + 2 = 6, B 3, so A still wins.
    expect(count('plurality', b, 3)!.winner).toBe(A);
    expect(spoilers('plurality', b, 3)).toEqual([B]);
  });
  it('misreporting: only the B voters can gain', () => {
    // A wins with 4. The B > C > A voters can put C first: C 3 + 2 = 5 against A 4. C is better for them than A.
    // The C > A > B voters like A second: they could only help B, which is worse, or C, who then still has 2.
    expect([0, 1, 2].map((k) => misreports('plurality', b, 3, k, [A, B, C]).map((r) => r.winner))).toEqual([[], [C, C], []]);
    expect(electWith('plurality', view(['A', 'B', 'C'], b), 1, ['C', 'B', 'A'])).toBe('C');
  });
});

describe('ties and majorities', () => {
  it('a tie that decides something gives no result, and with a tie-break it does', () => {
    // 3: A > B > C, 3: B > A > C, 1: C > A > B. First choices 3–3–1. A and B are level at the top, but the top two are clear.
    // Second round: C's voter prefers A, so A wins 4–3.
    const b: Bloc[] = [
      { n: 3, rank: [A, B, C] },
      { n: 3, rank: [B, A, C] },
      { n: 1, rank: [C, A, B] },
    ];
    expect(count('plurality', b, 3)).toBeNull();
    expect(count('plurality', b, 3, [A, B, C])!.winner).toBe(A);
    expect(count('plurality', b, 3, [C, B, A])!.winner).toBe(B);
    expect(count('runoff', b, 3)!.winner).toBe(A);
    expect(elect('plurality', ['A', 'B', 'C'], papers(view(['A', 'B', 'C'], b)))).toBeNull();
  });
  it('a majority wins at once', () => {
    const b: Bloc[] = [
      { n: 5, rank: [D, A, B, C] },
      { n: 2, rank: [A, B, C, D] },
      { n: 1, rank: [B, C, A, D] },
    ];
    // D has 5 of 8 first choices. Points: D 15, A 5×2 + 2×3 + 1 = 17, so ranked points choose A.
    expect(count('irv', b, 4)!.rounds).toHaveLength(1);
    expect(count('irv', b, 4)!.winner).toBe(D);
    expect(count('borda', b, 4)!.winner).toBe(A);
  });
});

describe('verify()', () => {
  const some = (d: 1 | 2 | 3 | 4, want: (p: Puzzle) => boolean = () => true): Puzzle => {
    for (let i = 0; i < 200; i++)
      try {
        const p = buildPuzzle(gameVoting, `fx${i}`, d);
        if (want(p)) return p;
      } catch (e) {
        if (!(e instanceof RejectCandidate)) throw e;
      }
    throw new Error('no puzzle');
  };
  it('notices a wrong marked answer and a changed row', () => {
    for (const d of [1, 2, 3, 4] as const) {
      const p = some(d, (x) => x.answer.type === 'choice');
      expect(gameVoting.verify!(p)).toEqual([]);
      const other = structuredClone(p);
      if (other.answer.type !== 'choice' || other.interaction.type !== 'choice') throw new Error('choice expected');
      const was = other.answer.correct;
      other.answer.correct = other.interaction.choices.find((c) => c.id !== was)!.id;
      expect(gameVoting.verify!(other).length).toBeGreaterThan(0);
    }
    const p = some(1, (x) => x.interaction.type === 'choice' && x.fingerprint.structure.includes('first'));
    const v = p.display.blocks.find((b) => b.type === 'visual')!;
    if (v.type !== 'visual' || v.visual.kind !== 'ballots') throw new Error('ballots expected');
    // hand every vote to a name that lost
    const lost = v.visual.names.findIndex((n) => !p.explanation.answer.includes(n));
    v.visual.blocs!.forEach((b) => (b.rank = [lost, ...b.rank.filter((c) => c !== lost)]));
    expect(gameVoting.verify!(p).length).toBeGreaterThan(0);
  });
});
