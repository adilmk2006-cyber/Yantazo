/**
 * G7 — hand-checked positions and games.
 */
import { describe, expect, it } from 'vitest';
import type { PlaySpec } from '../../games/play';
import { computerMove, judgePlay, winningMoves, wins } from '../../games/play';

const race = (target: number, k: number, start = 0): PlaySpec => ({ kind: 'race', heaps: [target - start], takes: Array.from({ length: k }, (_, i) => i + 1), target, start, skin: 'counters' });

describe('play fixtures (hand-checked)', () => {
  it('race to 21 adding 1–3: say 1, then keep to 5, 9, 13, 17, 21', () => {
    const s = race(21, 3);
    expect(wins(s, s.heaps)).toBe(true);
    expect(winningMoves(s, s.heaps)).toEqual([[0, 1]]); // 21 − 1 = 20, a multiple of 4
    for (const t of [5, 9, 13, 17]) expect(wins(s, [21 - t])).toBe(false);
  });

  it('a pile of 10 taking 1–3: take 2 to leave 8', () => {
    const s: PlaySpec = { kind: 'pile', heaps: [10], takes: [1, 2, 3], skin: 'stones' };
    expect(winningMoves(s, [10])).toEqual([[0, 2]]);
  });

  it('Nim 3, 4, 5: nim-sum 3 ⊕ 4 ⊕ 5 = 2, and the only winning move is 2 from heap A', () => {
    const s: PlaySpec = { kind: 'nim', heaps: [3, 4, 5], takes: [], skin: 'counters' };
    // 011 ⊕ 100 ⊕ 101 = 010; only heap A (011) has that bit: 3 → 1 gives 001 ⊕ 100 ⊕ 101 = 0
    expect(winningMoves(s, [3, 4, 5])).toEqual([[0, 2]]);
  });

  it('taking 1, 3 or 4: the lost piles are 0, 2, 7, 9, 14, 16 … (remainder 0 or 2 on dividing by 7)', () => {
    const s: PlaySpec = { kind: 'pile', heaps: [20], takes: [1, 3, 4], skin: 'coins' };
    const lost = Array.from({ length: 21 }, (_, h) => h).filter((h) => !wins(s, [h]));
    expect(lost).toEqual([0, 2, 7, 9, 14, 16]);
  });

  it('race to 10 adding 1–2: a perfect game, and a game lost from the first move', () => {
    const s = race(10, 2);
    // you 1 (total 1); computer stalls with 1 (2); you 2 (4); computer 1 (5); you 2 (7); computer 1 (8); you 2 (10)
    const good = judgePlay(
      s,
      [
        [0, 1],
        [0, 2],
        [0, 2],
        [0, 2],
      ],
      4,
    );
    expect(good.ok).toBe(true);
    expect(good.steps.map((x) => x.move[1])).toEqual([1, 1, 2, 1, 2, 1, 2]);
    expect([good.good, good.yours]).toEqual([4, 4]);
    // you 2 (total 2) hands over a winning position: the computer adds 2 (4), and from then on keeps the totals 7 and 10
    expect(computerMove(s, [8])).toEqual([0, 2]);
    const bad = judgePlay(
      s,
      [
        [0, 2],
        [0, 1],
        [0, 1],
      ],
      4,
    );
    expect(bad.ok).toBe(false);
    expect(bad.reason).toBe('the computer made the last move');
    expect(bad.steps.map((x) => x.move[1])).toEqual([2, 2, 1, 2, 1, 2]);
  });

  it('rejects illegal moves and moves after the end', () => {
    const s = race(10, 2);
    expect(judgePlay(s, [[0, 3]], 4).reason).toBe('move 1 is not allowed');
    expect(
      judgePlay(
        s,
        [
          [0, 1],
          [0, 2],
          [0, 2],
          [0, 2],
          [0, 1],
        ],
        5,
      ).ok,
    ).toBe(false);
  });
});
