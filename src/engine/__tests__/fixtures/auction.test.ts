/**
 * Hand-worked auctions for 12.1. The working is in the comments; the engine,
 * the second checker used by verify(), and the marked answers must agree.
 */
import { describe, expect, it } from 'vitest';
import { ranked, rising, sameItems, sealed, tally, twiceProfit } from '../../games/auction';
import { averageOf, outcomes, safeBids, safeStops, stops } from '../../games/auctionCheck';
import { gameAuction } from '../../generators/games/auction';
import { buildPuzzle } from '../../registry';
import type { Puzzle } from '../../types';
import { RejectCandidate } from '../../util';

describe('sealed bids', () => {
  // Bids 40, 65, 52. Highest 65 (the second bidder); next 52.
  // Own-bid sale: pays 65. Second-price sale: pays 52.
  const bids = [40, 65, 52];
  it('who wins and what they pay', () => {
    expect(ranked(bids)).toEqual([1, 2, 0]);
    expect(sealed(bids, 'first')).toEqual({ winner: 1, price: 65 });
    expect(sealed(bids, 'second')).toEqual({ winner: 1, price: 52 });
    expect(outcomes(bids, 'first')).toEqual([{ winner: 1, price: 65 }]);
    expect(outcomes(bids, 'second')).toEqual([{ winner: 1, price: 52 }]);
  });
  it('a reserve stops the sale, sets the price, or changes nothing', () => {
    // 70 is above every bid: not sold. 60 lies between 52 and 65: the price. 50 is below 52: still 52. 65 is just reached.
    const want = [
      [70, null],
      [60, { winner: 1, price: 60 }],
      [50, { winner: 1, price: 52 }],
      [65, { winner: 1, price: 65 }],
    ] as const;
    for (const [reserve, sale] of want) {
      expect(sealed(bids, 'second', reserve)).toEqual(sale);
      expect(outcomes(bids, 'second', reserve)).toEqual([sale]);
    }
  });
  it('a tie for highest is refused, and the checker sees two outcomes', () => {
    expect(() => sealed([50, 50, 20], 'second')).toThrow();
    expect(outcomes([50, 50, 20], 'second')).toHaveLength(2);
  });
  it('identical items: the best losing bid is the price for all', () => {
    // 80, 71, 64, 30 with two items: 80 and 71 win, both pay 64. With three: 80, 71 and 64 pay 30.
    expect(sameItems([64, 80, 30, 71], 2)).toEqual({ winners: [1, 3], price: 64 });
    expect(sameItems([64, 80, 30, 71], 3)).toEqual({ winners: [1, 3, 0], price: 30 });
  });
});

describe('a rising price', () => {
  // Values 47, 72, 31. Calls 20, 30, 40, 50: all up, all up, two up (47 and 72), one up (72). Sold at 50.
  it('stops at the first call the runner-up cannot follow', () => {
    const { calls, sale } = rising([47, 72, 31], 20, 10);
    expect(calls).toEqual([
      { price: 20, up: [0, 1, 2] },
      { price: 30, up: [0, 1, 2] },
      { price: 40, up: [0, 1] },
      { price: 50, up: [1] },
    ]);
    expect(sale).toEqual({ winner: 1, price: 50 });
    expect(stops([47, 72, 31], 20, 10)).toEqual([{ winner: 1, price: 50 }]);
  });
  it('a value on a call still follows that call', () => {
    // 50 is called and 50 can pay it, so the sale runs on to 60
    expect(rising([50, 72], 20, 10).sale).toEqual({ winner: 1, price: 60 });
    expect(stops([50, 72], 20, 10)).toEqual([{ winner: 1, price: 60 }]);
  });
  it('the last two hands can fall together', () => {
    // 72 and 78 both follow 70 and both refuse 80
    expect(rising([72, 78], 20, 10).sale).toBeNull();
    expect(stops([72, 78], 20, 10)).toEqual([]);
  });
});

describe('what to bid', () => {
  // Worth 50 to you, second-price. Best other 45: a bid of 60 or 50 gains 5, a bid of 40 gains 0.
  // Best other 55: a bid of 60 loses 5; 50 and 40 gain 0.
  it('the gain from a bid', () => {
    expect([60, 50, 40].map((b) => twiceProfit(50, b, 45) / 2)).toEqual([5, 5, 0]);
    expect([60, 50, 40].map((b) => twiceProfit(50, b, 55) / 2)).toEqual([-5, 0, 0]);
  });
  it('only your true value is never worse than any other bid', () => {
    for (const v of [1, 7, 20, 33]) expect(safeBids(v, 70)).toEqual([v]);
  });
  it('and in a rising sale, the last call below your value', () => {
    // worth 47, calls 20, 30, 40, 50 …: stay for 40, not for 50
    expect(safeStops(47, 20, 10, 90)).toEqual([40]);
    expect(safeStops(41, 10, 5, 90)).toEqual([40]);
  });
});

describe('averages over every case', () => {
  it('two estimates, each 10 too high or 10 too low', () => {
    // HH, HL, LH, LL: the highest is +10 three times and −10 once, so (30 − 10) ÷ 4 = 5. The second is the mirror image.
    expect(tally(2, [-10, 10], 'highest')).toEqual({
      rows: [
        { value: 10, ways: 3 },
        { value: -10, ways: 1 },
      ],
      ways: 4,
      sum: 20,
    });
    expect(tally(2, [-10, 10], 'second').sum).toBe(-20);
    expect(averageOf(2, [-10, 10], 1)).toBeCloseTo(5);
    expect(averageOf(2, [-10, 10], 2)).toBeCloseTo(-5);
  });
  it('three estimates that are 9 low, right or 9 high', () => {
    // At most 0: 2×2×2 = 8 of 27. At most −9: 1. So +9 in 19, 0 in 7, −9 in 1: (171 − 9) ÷ 27 = 6.
    const t = tally(3, [-9, 0, 9], 'highest');
    expect(t.rows.map((r) => r.ways)).toEqual([19, 7, 1]);
    expect(t.sum / t.ways).toBe(6);
    expect(averageOf(3, [-9, 0, 9], 1)).toBeCloseTo(6);
    // the middle one of three balances out
    expect(tally(3, [-9, 0, 9], 'second').sum).toBe(0);
    expect(averageOf(3, [-9, 0, 9], 2)).toBeCloseTo(0);
  });
  it('a seller with two bidders at 20 or 60', () => {
    // the lower of the two is 60 only when both are: 60 once, 20 three times, 120 ÷ 4 = 30
    expect(tally(2, [20, 60], 'second').sum / 4).toBe(30);
    expect(averageOf(2, [20, 60], 2)).toBeCloseTo(30);
  });
});

describe('verify() refuses a wrong answer', () => {
  const build = (d: 1 | 2 | 3 | 4, want: string): Puzzle => {
    for (let i = 0; i < 200; i++) {
      try {
        const p = buildPuzzle(gameAuction, `spoil-${i}`, d);
        if ((p.hidden as { q: string }).q === want) return p;
      } catch (e) {
        if (!(e instanceof RejectCandidate)) throw e;
      }
    }
    throw new Error(`no ${want}`);
  };
  const cases: [1 | 2 | 3 | 4, string][] = [
    [1, 'who'],
    [1, 'price'],
    [2, 'bid'],
    [2, 'stop'],
    [2, 'rising'],
    [2, 'gain'],
    [3, 'change'],
    [3, 'reserve'],
    [3, 'items'],
    [3, 'versus'],
    [4, 'curse'],
    [4, 'cut'],
    [4, 'income'],
  ];
  it.each(cases)('tier %i, %s', (d, q) => {
    const p = build(d, q);
    expect(gameAuction.verify!(p)).toEqual([]);
    if (p.answer.type === 'number') {
      expect(gameAuction.verify!({ ...p, answer: { ...p.answer, value: p.answer.value + 1 } })).not.toEqual([]);
    } else if (p.answer.type === 'choice' && p.interaction.type === 'choice') {
      const right = p.answer.correct;
      for (const c of p.interaction.choices) if (c.id !== right) expect(gameAuction.verify!({ ...p, answer: { type: 'choice', correct: c.id } })).not.toEqual([]);
    }
  });
});
