/**
 * Hand-worked traffic for 10.2. The arithmetic is in the comments; the
 * engine's stable splits, the second checker used by verify() and the marked
 * answers must agree with it.
 */
import { describe, expect, it } from 'vitest';
import type { Road, Town } from '../../games/traffic';
import { closingHelps, outcome, routesOf, settle, settledTime } from '../../games/traffic';
import { oneTime, readLabel, restingTimes } from '../../games/trafficCheck';
import { gameTraffic } from '../../generators/games/traffic';
import { buildPuzzle } from '../../registry';
import type { Puzzle, RoadsVisual } from '../../types';
import { RejectCandidate } from '../../util';

const road = (a: number, b: number, fixed: number, per: number): Road => ({ a, b, fixed, per });
/** Start 0, A 1, B 2, End 3. */
const diamond = (n: number, sa: [number, number], ae: [number, number], sb: [number, number], be: [number, number], link?: [number, number]): Town => ({
  n,
  end: 3,
  roads: [road(0, 1, ...sa), road(1, 3, ...ae), road(0, 2, ...sb), road(2, 3, ...be), ...(link ? [road(1, 2, ...link)] : [])],
});
const view = (t: Town): RoadsVisual => ({
  kind: 'roads',
  nodes: ['Start', 'A', 'B', 'End'].map((label) => ({ x: 0, y: 0, label })),
  roads: t.roads.map((r, i) => ({ a: r.a, b: r.b, label: r.per ? `${r.fixed ? `${r.fixed} + ` : ''}${r.per} per car` : `${r.fixed} min`, ...(i === 4 ? { state: 'new' as const } : {}) })),
});

describe('Braess’s own example, in units of 100 cars', () => {
  // 40 units. Start→A and B→End take 1 minute per unit, the other two take 45. The link takes no time.
  // Without it: 20 and 20, so 20 + 45 = 65.
  // With it: Start→A is at most 40 < 45, so everybody starts by A; likewise everybody ends by B. 40 + 0 + 40 = 80.
  // Nobody can improve: the old routes now take 40 + 45 = 85.
  const t = diamond(40, [0, 1], [45, 0], [45, 0], [0, 1], [0, 0]);
  it('the free road costs everybody 15 minutes', () => {
    const before = outcome(t, 4);
    expect(before.time).toBe(65);
    expect(before.stable.map((s) => s.cars)).toEqual([[20, 20]]);
    const after = outcome(t);
    expect(after.time).toBe(80);
    expect(after.stable).toHaveLength(1);
    expect(after.stable[0].load).toEqual([40, 0, 0, 40, 40]);
    expect(closingHelps(before, 80)).toBe(true);
  });
});

describe('small towns', () => {
  it('a link that hurts four cars', () => {
    // Start→A and B→End: 2 per car. The others: 10 minutes. Link: 1 minute.
    // Without: 2 and 2, 4 + 10 = 14. With: all four by A and B, 8 + 1 + 8 = 17; the old routes would take 8 + 10 = 18.
    const t = diamond(4, [0, 2], [10, 0], [10, 0], [0, 2], [1, 0]);
    expect(outcome(t, 4).time).toBe(14);
    expect(outcome(t).time).toBe(17);
    expect(settledTime(t)).toBe(17);
    expect(routesOf(t)).toHaveLength(3);
    // closing anything else leaves one or two slow routes
    // without Start→A everybody takes Start→B→End: 10 + 8 = 18. Without A→End: 17 as now.
    expect([0, 1, 2, 3, 4].map((e) => closingHelps(outcome(t, e), 17))).toEqual([false, false, false, false, true]);
    // the second checker reads the same town from its labels
    expect(oneTime(restingTimes(view(t), 4, (_, s) => s === 'new'))).toBe(14);
    expect(oneTime(restingTimes(view(t), 4, () => false))).toBe(17);
    expect(restingTimes(view(t), 4, () => false)[0].through('B')).toBe(4);
  });
  it('an uneven split', () => {
    // 15 cars; the route by A takes 2 + 2 per car, the one by B 1 + 1 per car. 4a = 2(15 − a) gives a = 5: 20 minutes each.
    const t = diamond(15, [0, 2], [0, 2], [0, 1], [0, 1]);
    const o = outcome(t);
    expect(o.stable.map((s) => s.cars)).toEqual([[5, 10]]);
    expect(o.time).toBe(20);
    expect(settle(t, routesOf(t)).cars).toEqual([5, 10]);
  });
  it('several stable splits with different times give no answer', () => {
    // 10 cars, one route always 10 minutes, the other 1 per car. With 9 on the second, a tenth would gain nothing (10, not less than 10),
    // so 9 and 10 are both stable, and trips take 9 or 10 minutes.
    const t = diamond(10, [0, 1], [0, 0], [10, 0], [0, 0]);
    const o = outcome(t);
    expect(o.stable.map((s) => s.cars)).toEqual([
      [9, 1],
      [10, 0],
    ]);
    expect(o.time).toBeNull();
    expect(oneTime(restingTimes(view(t), 10, () => false))).toBeNull();
  });
  it('a direct road that helps', () => {
    // 4 cars, 1 per car and 10 minutes on each route: 2 and 2, 12 minutes. A direct road of 5 minutes takes everybody: 5.
    const t: Town = { ...diamond(4, [0, 1], [10, 0], [10, 0], [0, 1]) };
    t.roads.push(road(0, 3, 5, 0));
    expect(outcome(t, 4).time).toBe(12);
    expect(outcome(t).time).toBe(5);
  });
  it('labels', () => {
    expect([readLabel('25 min')(7), readLabel('3 per car')(7), readLabel('5 + 2 per boat')(7)]).toEqual([25, 21, 19]);
    expect(() => readLabel('fast')).toThrow();
  });
});

describe('verify()', () => {
  const some = (d: 1 | 2 | 3 | 4): Puzzle => {
    for (let i = 0; i < 200; i++)
      try {
        return buildPuzzle(gameTraffic, `fx${i}`, d);
      } catch (e) {
        if (!(e instanceof RejectCandidate)) throw e;
      }
    throw new Error('no puzzle');
  };
  it('notices a wrong marked answer and a changed label', () => {
    for (const d of [1, 2, 3, 4] as const) {
      const p = some(d);
      expect(gameTraffic.verify!(p)).toEqual([]);
      const other = structuredClone(p);
      if (other.answer.type === 'number') other.answer.value += 1;
      else if (other.answer.type === 'choice' && other.interaction.type === 'choice') {
        const was = other.answer.correct;
        other.answer.correct = other.interaction.choices.find((c) => c.id !== was)!.id;
      }
      expect(gameTraffic.verify!(other).length).toBeGreaterThan(0);
    }
    const p = some(1);
    const v = p.display.blocks.find((b) => b.type === 'visual')!;
    if (v.type !== 'visual' || v.visual.kind !== 'roads') throw new Error('roads expected');
    for (const r of v.visual.roads) r.label = '90 min';
    expect(gameTraffic.verify!(p).length).toBeGreaterThan(0);
  });
});
