/**
 * Hand-checked fixtures for W14 Simpson's paradox. Every comparison below
 * was cross-multiplied by hand (the working is in the comments); the tests
 * check that the engine's exact comparisons, kinds of table and answers
 * agree, and that `verify()` recounts the table the player sees.
 */
import { describe, expect, it } from 'vitest';
import type { Table } from '../../chance/simpson';
import { analyse, compare, makeTable, overall, percentOf, scenarioOf } from '../../chance/simpson';
import { createRng } from '../../rng';
import { rightAnswer, wingSimpson } from '../../generators/wing/simpson';
import { buildPuzzle } from '../../registry';
import type { Puzzle } from '../../types';
import { RejectCandidate } from '../../util';

const names: [string, string] = ['North', 'South'];

describe('the classic kidney-stone figures (a real reversal)', () => {
  // Treatment X: small stones 81 of 87, large stones 192 of 263. Treatment Y: 234 of 270, 55 of 80.
  // Small: 81 × 270 = 21,870 against 234 × 87 = 20,358 — X ahead (93.1% vs 86.7%).
  // Large: 192 × 80 = 15,360 against 55 × 263 = 14,465 — X ahead (73.0% vs 68.8%).
  // Overall: X 273 of 350, Y 289 of 350 — the same totals, so Y ahead (78.0% vs 82.6%).
  const t: Table = {
    x: [
      { s: 81, n: 87 },
      { s: 192, n: 263 },
    ],
    y: [
      { s: 234, n: 270 },
      { s: 55, n: 80 },
    ],
  };

  it('X is ahead in both groups and behind overall', () => {
    expect(analyse(t)).toEqual({ g1: 1, g2: 1, all: -1 });
    expect(overall(t.x)).toEqual({ s: 273, n: 350 });
    expect(overall(t.y)).toEqual({ s: 289, n: 350 });
    expect(scenarioOf(t)).toBe('reverse');
  });

  it('answers every question the right way', () => {
    expect(rightAnswer('both', t, names)).toBe('North');
    expect(rightAnswer('overall', t, names)).toBe('South');
    expect(rightAnswer('statements', t, names)).toBe('Both are true here.');
  });

  it('percentages to one decimal for close calls', () => {
    expect([percentOf(t.x[0], 1), percentOf(t.y[0], 1), percentOf(overall(t.x), 1), percentOf(overall(t.y), 1)]).toEqual(['93.1%', '86.7%', '78%', '82.6%']);
  });
});

describe('a table that does not reverse', () => {
  // X: 18 of 20 and 30 of 60; Y: 16 of 20 and 25 of 60. X is ahead in each group (90% vs 80%, 50% vs 41.7%)
  // and, with the same split of cases, overall too: 48 of 80 = 60% against 41 of 80 = 51.25%.
  const t: Table = {
    x: [
      { s: 18, n: 20 },
      { s: 30, n: 60 },
    ],
    y: [
      { s: 16, n: 20 },
      { s: 25, n: 60 },
    ],
  };
  it('agrees overall', () => {
    expect(scenarioOf(t)).toBe('agree');
    expect(rightAnswer('overall', t, names)).toBe('North');
    expect(rightAnswer('statements', t, names)).toBe('Only statement 1 is true here.');
  });
});

describe('a split table', () => {
  // X: 9 of 10 (90%) and 20 of 100 (20%); Y: 160 of 200 (80%) and 3 of 10 (30%).
  // X is ahead for the easy group, Y for the hard one. Overall X 29 of 110 (26.4%), Y 163 of 210 (77.6%).
  const t: Table = {
    x: [
      { s: 9, n: 10 },
      { s: 20, n: 100 },
    ],
    y: [
      { s: 160, n: 200 },
      { s: 3, n: 10 },
    ],
  };
  it('neither is better in both groups; only "better overall" holds for Y', () => {
    expect(scenarioOf(t)).toBe('split');
    expect(rightAnswer('both', t, names)).toBe('Neither: each is better in one group');
    expect(rightAnswer('statements', t, names)).toBe('Only statement 2 is true here.');
  });
});

describe('ties are never used', () => {
  // X: 9 of 10 and 2 of 10; Y: 8 of 10 and 3 of 10. Overall both 11 of 20: an exact tie.
  it('an exact overall tie is refused', () => {
    const t: Table = {
      x: [
        { s: 9, n: 10 },
        { s: 2, n: 10 },
      ],
      y: [
        { s: 8, n: 10 },
        { s: 3, n: 10 },
      ],
    };
    expect(compare(overall(t.x), overall(t.y))).toBe(0);
    expect(scenarioOf(t)).toBeNull();
  });
});

describe('the table maker and the puzzles', () => {
  it('makes each kind of table on request', () => {
    const rng = createRng('fx-simpson');
    for (const want of ['reverse', 'agree', 'split'] as const) {
      let t: Table | null = null;
      for (let k = 0; k < 300 && !t; k++) t = makeTable(rng, { want, nice: false });
      expect(t && scenarioOf(t)).toBe(want);
    }
  });

  it('verify() recounts the table the player sees: swapping the row names is caught', () => {
    for (const d of [1, 2, 3, 4] as const) {
      let p: Puzzle | null = null;
      for (let k = 0; k < 30 && !p; k++) {
        try {
          p = buildPuzzle(wingSimpson, `fx-sw-${d}-${k}`, d);
        } catch (e) {
          if (!(e instanceof RejectCandidate)) throw e;
        }
      }
      expect(wingSimpson.verify!(p!)).toEqual([]);
      const blocks = p!.display.blocks.map((b) =>
        b.type === 'table'
          ? {
              ...b,
              rows: [
                [b.rows[1][0], ...b.rows[0].slice(1)],
                [b.rows[0][0], ...b.rows[1].slice(1)],
              ],
            }
          : b,
      );
      expect(wingSimpson.verify!({ ...p!, display: { ...p!.display, blocks } }).length).toBeGreaterThan(0);
    }
  });
});
