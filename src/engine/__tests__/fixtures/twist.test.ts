/**
 * E2 — hand-checked twists on a three-person queue (Ann, Bo, Cy; position 1
 * is the front). Arrangements are listed front to back.
 */
import { describe, expect, it } from 'vitest';
import type { ClueSpec } from '../../logic/positional';
import { twistCount } from '../../generators/logic/twist';

const h = { theme: 'queue', names: ['Ann', 'Bo', 'Cy'], m: 3 };
const [A, B, C] = [0, 1, 2];
const at = (who: number, place: number): ClueSpec => ({ kind: 'at', items: [who], param: place });
const ahead = (a: number, b: number): ClueSpec => ({ kind: 'before', items: [a, b] });
const justAhead = (a: number, b: number): ClueSpec => ({ kind: 'justBefore', items: [a, b] });
const n = (specs: ClueSpec[]) => twistCount(h, specs, 5).count;
const without = (specs: ClueSpec[], i: number) => specs.filter((_, j) => j !== i);

describe('twist fixtures (hand-checked)', () => {
  it('redundant: Ann ahead of Bo, Bo ahead of Cy, Ann ahead of Cy — only the third can go', () => {
    const clues = [ahead(A, B), ahead(B, C), ahead(A, C)];
    expect(n(clues)).toBe(1); // Ann, Bo, Cy
    expect(n(without(clues, 2))).toBe(1); // still Ann, Bo, Cy
    expect(n(without(clues, 0))).toBe(2); // Ann Bo Cy or Bo Ann Cy
    expect(n(without(clues, 1))).toBe(2); // Ann Bo Cy or Ann Cy Bo
  });

  it('lie: Ann is 1st, Bo is directly in front of Cy, Cy is 1st — only the last can be the lie', () => {
    const clues = [at(A, 0), justAhead(B, C), at(C, 0)];
    expect(n(clues)).toBe(0);
    const r = twistCount(h, without(clues, 2), 5);
    expect(r.count).toBe(1);
    expect(r.solutions[0]).toEqual([0, 1, 2]); // Ann 1st, Bo 2nd, Cy 3rd — and Cy is not 1st
    expect(n(without(clues, 0))).toBe(0); // Cy 1st and Bo directly in front of Cy: impossible
    expect(n(without(clues, 1))).toBe(0); // Ann and Cy both 1st
  });

  it('a cyclic lie is ambiguous: Ann ahead of Bo, Bo ahead of Cy, Cy ahead of Ann — any one could be the lie', () => {
    const clues = [ahead(A, B), ahead(B, C), ahead(C, A)];
    expect(n(clues)).toBe(0);
    for (let i = 0; i < 3; i++) expect(n(without(clues, i))).toBe(1); // so the generator never asks this
  });

  it('extra: with only "Ann is 1st", "Bo is ahead of Cy" settles it; "Ann is not 2nd" does not; "Cy is 1st" contradicts', () => {
    expect(n([at(A, 0)])).toBe(2);
    expect(n([at(A, 0), ahead(B, C)])).toBe(1);
    expect(n([at(A, 0), { kind: 'notAt', items: [A], param: 1 }])).toBe(2);
    expect(n([at(A, 0), at(C, 0)])).toBe(0);
  });

  it('reverse: for Ann, Bo, Cy, {Bo directly in front of Cy, Ann is 1st} produces it; {Ann ahead of Cy, Bo ahead of Cy} also allows Bo, Ann, Cy', () => {
    const good = twistCount(h, [justAhead(B, C), at(A, 0)], 5);
    expect([good.count, good.solutions[0]]).toEqual([1, [0, 1, 2]]);
    expect(n([ahead(A, C), ahead(B, C)])).toBe(2);
  });
});
