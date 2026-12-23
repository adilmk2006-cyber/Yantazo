/**
 * W20 — hand-checked river and bridge facts: the classic farmer (7
 * crossings), three of each with a boat of two (11), three knights and
 * squires (11), the 1-2-5-10 bridge (17 minutes, not 19), and the rule
 * checker's messages.
 */
import { describe, expect, it } from 'vitest';
import type { RiverSpec } from '../../curios/river';
import { judgeMoves, solve } from '../../curios/river';
import { bestByLevels, bestByRelaxation } from '../../curios/riverCheck';

const farmer: RiverSpec = {
  kind: 'escort',
  capacity: 2,
  items: [
    { id: 'farmer', name: 'farmer', rows: true },
    { id: 'fox', name: 'fox', rows: false },
    { id: 'goose', name: 'goose', rows: false },
    { id: 'corn', name: 'sack of corn', rows: false },
  ],
  harms: [
    ['fox', 'goose', 'eats'],
    ['goose', 'corn', 'eats'],
  ],
};
const three: RiverSpec = {
  kind: 'outnumber',
  capacity: 2,
  words: { protected: 'guards', other: 'thieves' },
  items: [
    ...[1, 2, 3].map((i) => ({ id: `g${i}`, name: `guard ${i}`, rows: true, side: 'protected' as const })),
    ...[1, 2, 3].map((i) => ({ id: `t${i}`, name: `thief ${i}`, rows: true, side: 'other' as const })),
  ],
};
const couples: RiverSpec = {
  kind: 'couples',
  capacity: 2,
  words: { leader: 'knight' },
  items: ['A', 'B', 'C'].flatMap((L, i) => [
    { id: `k${L}`, name: `Knight ${L}`, rows: true, pair: i, leader: true },
    { id: `s${L}`, name: `Squire ${L}`, rows: true, pair: i, leader: false },
  ]),
};
const bridge: RiverSpec = { kind: 'torch', capacity: 2, items: [1, 2, 5, 10].map((t) => ({ id: `p${t}`, name: `P${t}`, rows: true, time: t })) };

describe('river-crossing fixtures (hand-checked)', () => {
  it('the farmer, fox, goose and corn: 7 crossings, goose first', () => {
    // goose over; back; fox over; goose back; corn over; back; goose over
    const plan = [['farmer', 'goose'], ['farmer'], ['farmer', 'fox'], ['farmer', 'goose'], ['farmer', 'corn'], ['farmer'], ['farmer', 'goose']];
    expect(judgeMoves(farmer, plan, 7)).toMatchObject({ ok: true, total: 7 });
    expect(solve(farmer)!.best).toBe(7);
    expect(bestByLevels(farmer)).toBe(7);
    // taking the fox first leaves the goose with the corn
    expect(judgeMoves(farmer, [['farmer', 'fox']], 7).reason).toBe('after crossing 1, on the near bank, the goose eats the sack of corn');
  });

  it('three guards and three thieves with a boat of two: 11 crossings', () => {
    expect(solve(three)!.best).toBe(11);
    expect(bestByLevels(three)).toBe(11);
    // two guards first leaves one guard with three thieves
    expect(judgeMoves(three, [['g1', 'g2']], 11).reason).toMatch(/near bank, the thieves outnumber the guards 3 to 1/);
  });

  it('three knights and squires with a boat of two: 11 crossings', () => {
    expect(solve(couples)!.best).toBe(11);
    expect(judgeMoves(couples, [['kA', 'sB']], 11).reason).toMatch(/In the boat, Squire B is with Knight A without their own knight/);
  });

  it('the 1, 2, 5, 10 bridge: 17 minutes, not 19', () => {
    // 1+2 over (2), 1 back (1), 5+10 over (10), 2 back (2), 1+2 over (2) = 17
    expect(judgeMoves(bridge, [['p1', 'p2'], ['p1'], ['p5', 'p10'], ['p2'], ['p1', 'p2']], 17)).toMatchObject({ ok: true, total: 17 });
    // the fastest escorting everyone: 10 + 1 + 5 + 1 + 2 = 19
    expect(judgeMoves(bridge, [['p1', 'p10'], ['p1'], ['p1', 'p5'], ['p1'], ['p1', 'p2']], 17)).toMatchObject({ ok: false, total: 19 });
    expect(solve(bridge)!.best).toBe(17);
    expect(bestByRelaxation(bridge)).toBe(17);
  });

  it('names the first broken rule', () => {
    expect(judgeMoves(farmer, [['fox']], 7).reason).toBe('crossing 1: only the farmer can take the boat');
    expect(judgeMoves(bridge, [['p1', 'p2', 'p5']], 99).reason).toBe('crossing 1: the bridge holds at most 2');
    expect(judgeMoves(bridge, [['p1', 'p2'], ['p5']], 99).reason).toBe('crossing 2: P5 is on the other side');
    expect(judgeMoves(farmer, [['farmer', 'goose']], 7).reason).toMatch(/^not everyone is across yet/);
  });
});
