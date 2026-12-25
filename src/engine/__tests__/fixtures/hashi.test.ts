/**
 * Hand-worked Hashi maps for 12.2. The working is in the comments; the step
 * solver, the island-by-island counter used by verify() and the rule check
 * must agree with it. Bridges are written "R1C1-R1C3: 2".
 */
import { describe, expect, it } from 'vitest';
import type { LinkLevel, LinkSpec } from '../../grids/links';
import { judgeLinks, mapOf, settleLinks } from '../../grids/links';
import { countLinks } from '../../grids/linksCheck';
import { tellLinks } from '../../grids/linksText';
import { wingHashi } from '../../generators/wing/hashi';
import { buildPuzzle } from '../../registry';

const map = (...rows: string[]): LinkSpec => ({
  rows: rows.length,
  cols: rows[0].length,
  islands: [...rows.join('')].flatMap((x, at) => (x === '.' ? [] : [{ at, n: Number(x) }])),
});
const name = (s: LinkSpec, i: number) => `R${Math.floor(s.islands[i].at / s.cols) + 1}C${(s.islands[i].at % s.cols) + 1}`;
/** Bridges by name; everything not named has none. */
const drawn = (s: LinkSpec, w: Record<string, number>) => {
  const names = mapOf(s).pairs.map((p) => `${name(s, p.a)}-${name(s, p.b)}`);
  expect(names).toEqual(expect.arrayContaining(Object.keys(w)));
  return names.map((x) => w[x] ?? 0);
};

function expectOnly(s: LinkSpec, w: Record<string, number>, level: LinkLevel) {
  const links = drawn(s, w);
  expect(judgeLinks(s, links).done).toBe(true);
  expect(countLinks(s)).toBe(1);
  expect(settleLinks(s, level)!.links).toEqual(links);
  if (level > 1) expect(settleLinks(s, (level - 1) as LinkLevel)).toBeNull();
}

describe('maps worked by hand', () => {
  it('counting at one island', () => {
    // The 4 has two neighbours, so two bridges each way; the 2 is done with that. The 3 has one more, to the 1.
    expectOnly(map('4.2', '...', '3.1'), { 'R1C1-R1C3': 2, 'R1C1-R3C1': 2, 'R3C1-R3C3': 1 }, 1);
  });
  it('a bridge in the way', () => {
    // R1C2 (1) sees only R5C2: one bridge. That blocks R3C1–R3C3. So R3C1 (1) and R3C3 (1) go down. R5C2 (3) has one each way.
    expectOnly(map('.1.', '...', '1.1', '...', '232'), { 'R1C2-R5C2': 1, 'R3C1-R5C1': 1, 'R3C3-R5C3': 1, 'R5C1-R5C2': 1, 'R5C2-R5C3': 1 }, 1);
  });
  it('two islands are never joined to each other only', () => {
    // Two bridges along the top would use up both 2s. So each goes down once, and the 1s are done.
    expectOnly(map('2.2', '...', '1.1'), { 'R1C1-R1C3': 1, 'R1C1-R3C1': 1, 'R1C3-R3C3': 1 }, 2);
  });
  it('a group is never complete too early', () => {
    // The 1 in R1C1 has only the 2 in R1C3, the 2 in R5C3 only the 4: two bridges. If the 2 in R1C3 went on to the 1 in R1C5,
    // the top row would be complete by itself. So it goes down to the 4, the 1 in R1C5 goes down to the 2 in R3C5, and the
    // fourth bridge of the 4 goes there as well.
    expectOnly(map('1.2.1', '.....', '..4.2', '.....', '..2..'), { 'R1C1-R1C3': 1, 'R1C3-R3C3': 1, 'R1C5-R3C5': 1, 'R3C3-R3C5': 1, 'R3C3-R5C3': 2 }, 3);
  });
  it('a what-if', () => {
    // Say there were no bridge from the 3 in R1C3 down to the 2 in R3C3. Then that 2 would go to the 1s in R3C1 and R5C3, and
    // these three would be complete by themselves. So there is one, and the 3 has one each to the left, to the right and down.
    // The 2 in R1C1 goes down to R3C1, which is then done, so R3C3 goes down to R5C3; the 3 in R1C5 has two bridges to R5C5.
    expectOnly(map('2.3.3', '.....', '1.2..', '.....', '..1.2'), { 'R1C1-R1C3': 1, 'R1C1-R3C1': 1, 'R1C3-R1C5': 1, 'R1C3-R3C3': 1, 'R1C5-R5C5': 2, 'R3C3-R5C3': 1 }, 4);
  });
  it('no solution', () => {
    // The two pairs cross in the middle, so only one of them can be joined.
    const s = map('.1.', '1.1', '.1.');
    expect(countLinks(s)).toBe(0);
    expect(settleLinks(s)).toBeNull();
    expect(judgeLinks(s, [1, 1])).toMatchObject({ done: false, right: 4, crossed: [0, 1] });
    // 1 and 1 above, 1 and 1 below: the numbers can be met, but never in one piece
    expect(countLinks(map('1.1', '...', '1.1'))).toBe(0);
  });
  it('several solutions are never “worked out”', () => {
    // A square with 2, 3, 1 and 2: either two bridges along the top and the 1 to the right, or two bridges down the right side
    // and the 1 upwards.
    const s = map('2.3', '...', '1.2');
    expect(judgeLinks(s, drawn(s, { 'R1C1-R1C3': 2, 'R1C3-R3C3': 1, 'R3C1-R3C3': 1 })).done).toBe(true);
    expect(judgeLinks(s, drawn(s, { 'R1C1-R1C3': 1, 'R1C1-R3C1': 1, 'R1C3-R3C3': 2 })).done).toBe(true);
    expect(countLinks(s, 9)).toBe(2);
    expect(settleLinks(s)).toBeNull();
  });
});

describe('judging a map', () => {
  it('counts groups, numbers and bridges', () => {
    const s = map('2.2', '...', '1.1');
    expect(judgeLinks(s, [0, 0, 0, 0])).toMatchObject({ done: false, built: 0, total: 3, right: 0, groups: 4 });
    // both pairs on their own: every number is right, but there are two groups
    expect(judgeLinks(s, drawn(s, { 'R1C1-R1C3': 2, 'R3C1-R3C3': 1 }))).toMatchObject({ done: false, built: 3, right: 4, groups: 2 });
    // one bridge too many between the 2s
    expect(judgeLinks(s, drawn(s, { 'R1C1-R1C3': 2, 'R1C1-R3C1': 1, 'R1C3-R3C3': 1 }))).toMatchObject({ done: false, built: 4, right: 2, groups: 1 });
  });
});

describe('the words', () => {
  it('tells the map of 2s and 1s in order', () => {
    const s = map('2.2', '...', '1.1');
    expect(tellLinks(s, mapOf(s), settleLinks(s, 2)!.steps, { isle: 'island', link: 'bridge' })).toEqual([
      'The 2 in R1C1 has room for only 3 bridges: at most two to R1C3 and one to R3C1. To reach 2, it has at least one bridge to R1C3.',
      'Two bridges between the 2 in R1C1 and the 2 in R1C3 would use up both numbers and leave the other islands out. So there is exactly one bridge between R1C1 and R1C3.',
      'The 2 in R1C1 has room for exactly 2 bridges, so it needs them all: it has exactly one bridge to R3C1.',
      'The 2 in R1C3 has room for exactly 2 bridges, so it needs them all: it has exactly one bridge to R3C3.',
      'The 1 in R3C1 has its bridge already, so it has no bridge to R3C3.',
    ]);
  });
});

describe('verify()', () => {
  it('refuses a changed answer, a changed number and a wrong drawing', () => {
    const p = buildPuzzle(wingHashi, 'spoil-1', 2);
    if (p.interaction.type !== 'island-links' || p.answer.type !== 'island-links') throw new Error('wrong kind');
    expect(wingHashi.verify!(p)).toEqual([]);
    const links = p.answer.links.map((x, i, all) => (i === all.findIndex((y) => y > 0) ? 3 - x : x));
    expect(wingHashi.verify!({ ...p, answer: { type: 'island-links', links } })).toContain('the answer does not meet the rules');
    const islands = p.interaction.islands.map((x, i) => (i === 0 ? { ...x, n: x.n + 1 } : x));
    expect(wingHashi.verify!({ ...p, interaction: { ...p.interaction, islands } }).join()).toMatch(/does not meet the rules.*0 solutions/);
    expect(wingHashi.verify!({ ...p, explanation: { ...p.explanation, answerVisual: { kind: 'links', rows: 7, cols: 7, islands: p.interaction.islands, spans: [] } } })).toContain(
      'the drawing shows another map',
    );
  });
});
