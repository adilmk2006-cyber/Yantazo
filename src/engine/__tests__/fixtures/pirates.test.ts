/**
 * G3 — hand-checked backward induction: the classic pirate splits, a strict
 * majority where a pirate votes yes to stay alive, a captain who cannot
 * afford the votes, and the three tree games.
 */
import { describe, expect, it } from 'vitest';
import { bruteForce, induce } from '../../games/pirates';
import { centipede, entry, path, solve, ultimatum } from '../../games/tree';

describe('backward-induction fixtures (hand-checked)', () => {
  it('three pirates, 10 coins, half the votes passes: A 9, B 0, C 1', () => {
    // B and C alone: B's own vote is half, so B keeps all 10. A needs 2 votes: C is cheapest (0 + 1).
    expect(induce(3, 10, 'half')[3].gold).toEqual([9, 0, 1]);
    expect(bruteForce(3, 10, 'half')[3].gold).toEqual([9, 0, 1]);
  });

  it('five pirates, 100 coins, half passes: the classic 98, 0, 1, 0, 1', () => {
    expect(induce(5, 100, 'half')[5].plan).toEqual([98, 0, 1, 0, 1]);
    expect(induce(5, 100, 'half')[5].ambiguous).toBe(false);
  });

  it('a strict majority: a pirate who would go overboard votes yes for nothing', () => {
    // B and C alone: B needs both votes and C says no, so B goes overboard. A needs 2 votes: B, to stay alive, says yes to 0.
    const st = induce(3, 10, 'majority');
    expect(st[2].passes).toBe(false);
    expect(st[3].gold).toEqual([10, 0, 0]);
    // four pirates: A needs 3 votes; B would get 10 next (costs 11), C and D would get 0 (cost 1 each): A 8, B 0, C 1, D 1
    expect(induce(4, 10, 'majority')[4].gold).toEqual([8, 0, 1, 1]);
    expect(bruteForce(4, 10, 'majority')[4].gold).toEqual([8, 0, 1, 1]);
  });

  it('a captain who cannot afford the votes goes overboard', () => {
    // 4 pirates, 1 coin, majority: B C D alone give B 1 (C would die, so votes yes). A needs C and D at 1 coin each — 2 > 1.
    const st = induce(4, 1, 'majority');
    expect(st[4].passes).toBe(false);
    expect(st[4].alive).toEqual([false, true, true, true]);
    expect(st[4].gold).toEqual([0, 1, 0, 0]);
  });

  it('five pirates, 100 coins, strict majority: two equally cheap votes — ambiguous, never asked', () => {
    expect(induce(5, 100, 'majority')[5].ambiguous).toBe(true);
  });

  it('the ultimatum game: offer 1 if nothing is rejected, 0 if it is accepted', () => {
    const t = ultimatum(4);
    const rejectTies = solve(t, (n, best) => (n.player === 1 ? best[best.length - 1] : best[0]));
    expect(rejectTies.choice.get('offer')).toBe(1);
    const acceptTies = solve(t, (n, best) => (n.player === 1 ? best[0] : best[0]));
    expect(acceptTies.choice.get('offer')).toBe(0);
  });

  it('market entry: an empty threat does not deter; a believable one does', () => {
    const names = { out: 'Out', enter: 'In', fight: 'Fight', share: 'Share' };
    // fighting pays the incumbent 2 < 4 for sharing: it shares, so the newcomer enters (5 > 3)
    const a = solve(entry([3, 8], [1, 2], [5, 4], names));
    expect(a.choice.get('n1')).toBe(1);
    expect(a.choice.get('n2')).toBe(1);
    // fighting pays 6 > 4: it would fight, the newcomer gets 1 < 3 and stays out
    const b = solve(entry([3, 8], [1, 6], [5, 4], names));
    expect(b.choice.get('n1')).toBe(0);
  });

  it('a centipede game ends at once; a changed one later', () => {
    // takes: A (3,1), B (1,4), A (5,2), B (2,6); end (5,5). Turn 4: B 6 > 5 takes. Turn 3: A 5 > 2 takes. Turn 2: B 4 > 2 takes. Turn 1: A 3 > 1 takes.
    const t = centipede(
      [
        [3, 1],
        [1, 4],
        [5, 2],
        [2, 6],
      ],
      [5, 5],
    );
    expect(path(t, solve(t))[0].move).toBe(0);
    // lower A's first take to (0, 1): A gets 1 by passing (B takes at turn 2), so A passes, and B takes at turn 2
    const u = centipede(
      [
        [0, 1],
        [1, 4],
        [5, 2],
        [2, 6],
      ],
      [5, 5],
    );
    const pu = path(u, solve(u));
    expect(pu.map((x) => x.move)).toEqual([1, 0]);
  });
});
