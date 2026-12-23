/**
 * G1 — hand-checked take-away positions. Each comment works the position out
 * by hand (binary for Nim, remainders for subtraction games, the misère
 * endgame rule, Wythoff's pairs).
 */
import { describe, expect, it } from 'vitest';
import type { Game } from '../../games/nim';
import { moveText, SKINS, theoryWins, winningMoves, wins, wythoffPairs } from '../../games/nim';

const nim: Game = { variant: 'nim' };
const mis: Game = { variant: 'misere' };
const sub = (k: number): Game => ({ variant: 'subtract', k });
const wy: Game = { variant: 'wythoff' };
const s = SKINS[0];
const texts = (g: Game, hs: number[]) => winningMoves(g, hs).map((m) => moveText(m, s, hs.length));

describe('take-away fixtures (hand-checked)', () => {
  it('Nim', () => {
    // 1 ⊕ 2 ⊕ 3 = 01 ⊕ 10 ⊕ 11 = 00: lost for the player to move
    expect(wins(nim, [1, 2, 3])).toBe(false);
    // 3 ⊕ 4 ⊕ 5 = 011 ⊕ 100 ⊕ 101 = 010; only heap A (011) has the 2s bit: 3 → 3 ⊕ 2 = 1, take 2
    expect(texts(nim, [3, 4, 5])).toEqual(['Take 2 counters from pile A']);
    // two equal heaps: the second player copies every move
    expect(wins(nim, [5, 5])).toBe(false);
    // 7 ⊕ 7 ⊕ 1 = 1: every heap has the 1s bit, so each can drop by one — A to 6 (6 ⊕ 7 ⊕ 1 = 0), B to 6, or C to 0 (leaving 7, 7)
    expect(texts(nim, [7, 7, 1]).sort()).toEqual(['Take 1 counter from pile A', 'Take 1 counter from pile B', 'Take 1 counter from pile C'].sort());
  });

  it('subtraction games', () => {
    // take 1–3: multiples of 4 lose; 13 = 4 × 3 + 1, so take 1
    expect(wins(sub(3), [12])).toBe(false);
    expect(texts(sub(3), [13])).toEqual(['Take 1 counter']);
    // take 1–2: 9 = 3 × 3 loses; 11 → take 2
    expect(wins(sub(2), [9])).toBe(false);
    expect(texts(sub(2), [11])).toEqual(['Take 2 counters']);
    // two piles, take 1–3: values 10 mod 4 = 2 and 8 mod 4 = 0; take 2 from A (→ 0, 0) or 2 from B (→ 2, 2)
    expect(texts(sub(3), [10, 8]).sort()).toEqual(['Take 2 counters from pile A', 'Take 2 counters from pile B']);
  });

  it('misère Nim', () => {
    // three single counters: whoever moves takes one, and in the end the first player takes the last — lost for the mover
    expect(wins(mis, [1, 1, 1])).toBe(false);
    // two single counters: take one, the opponent must take the last
    expect(wins(mis, [1, 1])).toBe(true);
    // 2, 2: nim-sum 0 with a heap of two or more — lost (copy the opponent, and at the end leave an odd number of singles)
    expect(wins(mis, [2, 2])).toBe(false);
    // 2, 1: emptying A leaves one single counter (odd), which the opponent must take; taking 1 from A leaves 1, 1 (even), and taking C leaves 2 — both lose
    expect(texts(mis, [2, 1])).toEqual(['Take 2 counters from pile A']);
    // nothing left at your turn: the other player took the last counter, so you have won
    expect(wins(mis, [0, 0])).toBe(true);
  });

  it("Wythoff's game", () => {
    // the losing pairs: (0,0), (1,2), (3,5), (4,7), (6,10), (8,13)
    expect(wythoffPairs(8)).toEqual([
      [0, 0],
      [1, 2],
      [3, 5],
      [4, 7],
      [6, 10],
      [8, 13],
    ]);
    expect(wins(wy, [3, 5])).toBe(false);
    expect(wins(wy, [4, 7])).toBe(false);
    // 5, 1: only taking 3 from A reaches a losing pair, (2, 1)
    expect(texts(wy, [5, 1])).toEqual(['Take 3 counters from pile A']);
    // 4, 4: take all from both
    expect(texts(wy, [4, 4])).toEqual(['Take 4 counters from both piles']);
  });

  it('the whole-tree search and the theory agree on every small position', () => {
    for (const g of [nim, mis, sub(2), sub(3)])
      for (let a = 0; a <= 7; a++) for (let b = 0; b <= 7; b++) for (let c = 0; c <= 5; c++) expect(wins(g, [a, b, c]), `${g.variant} ${a},${b},${c}`).toBe(theoryWins(g, [a, b, c]));
    for (let a = 0; a <= 12; a++) for (let b = 0; b <= 12; b++) expect(wins(wy, [a, b]), `wythoff ${a},${b}`).toBe(theoryWins(wy, [a, b]));
  });
});
