/**
 * G2 — hand-checked payoff matrices: the three classic 2×2 shapes, a 3×3
 * solved by repeated elimination, and two mixed equilibria worked out by
 * hand from the indifference equations.
 */
import { describe, expect, it } from 'vitest';
import type { MatrixGame } from '../../games/matrix';
import { dominant, eliminate, fracText, mixCol, mixRow, mixRowOwn, stable } from '../../games/matrix';
import { dominantByPairs, eliminateColsFirst, indifferenceP, stableByDeviation } from '../../games/matrixCheck';

const g2 = (pay: [number, number][][]): MatrixGame => ({ rows: ['C', 'D'], cols: ['C', 'D'], pay });

describe('payoff-matrix fixtures (hand-checked)', () => {
  it("prisoner's dilemma: defecting dominates, the stable outcome is worse for both", () => {
    // R = 3, T = 5, P = 1, S = 0
    const g = g2([
      [
        [3, 3],
        [0, 5],
      ],
      [
        [5, 0],
        [1, 1],
      ],
    ]);
    expect(dominant(g, 'row')).toBe(1); // 5 > 3 against C, 1 > 0 against D
    expect(dominant(g, 'col')).toBe(1);
    expect(stable(g)).toEqual([[1, 1]]);
    expect(stableByDeviation(g)).toEqual(['1,1']);
  });

  it('chicken: two stable outcomes, no dominant strategy', () => {
    // swerve/swerve 3,3; swerve/straight 1,5; straight/swerve 5,1; crash 0,0
    const g = g2([
      [
        [3, 3],
        [1, 5],
      ],
      [
        [5, 1],
        [0, 0],
      ],
    ]);
    expect(dominant(g, 'row')).toBeNull();
    expect(dominantByPairs(g, 'col')).toBeNull();
    expect(stable(g)).toEqual([
      [0, 1],
      [1, 0],
    ]);
  });

  it('stag hunt: both stag and both hare are stable', () => {
    const g = g2([
      [
        [5, 5],
        [0, 3],
      ],
      [
        [3, 0],
        [2, 2],
      ],
    ]);
    expect(stable(g)).toEqual([
      [0, 0],
      [1, 1],
    ]);
    expect(stableByDeviation(g)).toEqual(['0,0', '1,1']);
  });

  it('a 3×3 solved by repeated elimination, in either order', () => {
    // rows T, M, B; columns L, C, R
    //        L      C      R
    // T    4,3    5,1    6,2
    // M    2,1    8,4    3,6
    // B    3,0    9,6    2,8
    // Columns: R beats C for the column player (2>1, 6>4, 8>6), so C goes.
    // Then rows against L, R: T (4, 6) beats M (2, 3) and B (3, 2) — both go.
    // Then against row T only: L (3) beats R (2), so R goes. Left: T with L.
    const g: MatrixGame = {
      rows: ['T', 'M', 'B'],
      cols: ['L', 'C', 'R'],
      pay: [
        [
          [4, 3],
          [5, 1],
          [6, 2],
        ],
        [
          [2, 1],
          [8, 4],
          [3, 6],
        ],
        [
          [3, 0],
          [9, 6],
          [2, 8],
        ],
      ],
    };
    const e = eliminate(g);
    expect([e.rows, e.cols]).toEqual([[0], [0]]);
    const f = eliminateColsFirst(g);
    expect([f.rows, f.cols]).toEqual([[0], [0]]);
    expect(stable(g)).toEqual([[0, 0]]);
  });

  it('mixed equilibria from the indifference equations', () => {
    // penalty: taker LL 2, LR 8, RL 6, RR 3; keeper gets 10 minus that
    // keeper diving left: 8p + 4(1 − p) = 4 + 4p; right: 2p + 7(1 − p) = 7 − 5p; equal at p = 1/3
    const pen = g2([
      [
        [2, 8],
        [8, 2],
      ],
      [
        [6, 4],
        [3, 7],
      ],
    ]);
    expect(stable(pen)).toEqual([]);
    expect(fracText(mixRow(pen))).toBe('1/3');
    expect(fracText(indifferenceP(pen)!)).toBe('1/3');
    // taker indifferent: 2q + 8(1 − q) = 6q + 3(1 − q) → 8 − 6q = 3 + 3q → q = 5/9
    expect(fracText(mixCol(pen))).toBe('5/9');
    // constant-sum: plugging in the taker's own numbers happens to give the same p
    expect(fracText(mixRowOwn(pen))).toBe('1/3');
    // inspector: check/buy 2,3; check/ride 6,0; skip/buy 5,3; skip/ride 1,7
    // passenger buying: 3 either way; riding: 0p + 7(1 − p); equal when 7 − 7p = 3 → p = 4/7
    const ins = g2([
      [
        [2, 3],
        [6, 0],
      ],
      [
        [5, 3],
        [1, 7],
      ],
    ]);
    expect(stable(ins)).toEqual([]);
    expect(fracText(mixRow(ins))).toBe('4/7');
    // own numbers in the same formula: (1 − 5) / (2 − 6 − 5 + 1) = −4 / −8 = 1/2 — a different, wrong answer
    expect(fracText(mixRowOwn(ins))).toBe('1/2');
  });
});
