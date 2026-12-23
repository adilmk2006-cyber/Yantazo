/**
 * E1 — hand-checked syllogisms, and an exhaustive cross-check of model
 * enumeration against the region-survivor theory.
 */
import { describe, expect, it } from 'vitest';
import type { Stmt } from '../../logic/syllogism';
import { allStatements, models, status } from '../../logic/syllogism';
import { theory } from '../../logic/syllogismTheory';

const S = (q: Stmt['q'], s: number, p: number): Stmt => ({ q, s, p });
const st = (prem: Stmt[], x: Stmt, n = 3) => status(x, models(prem, n), n);

describe('syllogism fixtures (hand-checked)', () => {
  it('counts the models of three non-empty groups: 256 − 3·16 + 3·4 − 2 = 218', () => {
    // a group is empty when its 4 regions are; two groups when their 6 regions are; all three when all 7 are
    expect(models([], 3).length).toBe(218);
  });

  it('All A are B, All B are C: All A are C must hold; so must Some A are C (A has a member); All C are A need not', () => {
    const p = [S('all', 0, 1), S('all', 1, 2)];
    expect(st(p, S('all', 0, 2))).toBe('must');
    expect(st(p, S('some', 0, 2))).toBe('must');
    expect(st(p, S('all', 2, 0))).toBe('may');
    expect(st(p, S('no', 0, 2))).toBe('cannot');
  });

  it('All A are B, All C are B: nothing follows about A and C (the undistributed middle)', () => {
    const p = [S('all', 0, 1), S('all', 2, 1)];
    for (const q of ['all', 'no', 'some', 'somenot'] as const) {
      expect(st(p, S(q, 0, 2))).toBe('may');
      expect(st(p, S(q, 2, 0))).toBe('may');
    }
  });

  it('No B are C, All A are B: No A are C', () => {
    expect(st([S('no', 1, 2), S('all', 0, 1)], S('no', 0, 2))).toBe('must');
  });

  it('All B are C, Some A are B: Some A are C — but not All A are C', () => {
    const p = [S('all', 1, 2), S('some', 0, 1)];
    expect(st(p, S('some', 0, 2))).toBe('must');
    expect(st(p, S('all', 0, 2))).toBe('may');
  });

  it('No B are C, All B are A: Some A are not C — only because B has a member', () => {
    const p = [S('no', 1, 2), S('all', 1, 0)];
    expect(st(p, S('somenot', 0, 2))).toBe('must');
    expect(theory(p, 3).justify(S('somenot', 0, 2))).toMatchObject({ kind: 'existential', source: { term: 1 } });
  });

  it('four groups in a chain: All A are B, All B are C, All C are D gives All A are D', () => {
    expect(st([S('all', 0, 1), S('all', 1, 2), S('all', 2, 3)], S('all', 0, 3), 4)).toBe('must');
  });

  it('contradictory premises have no model: All A are B and Some A are not B', () => {
    expect(models([S('all', 0, 1), S('somenot', 0, 1)], 3)).toEqual([]);
    expect(theory([S('all', 0, 1), S('somenot', 0, 1)], 3).consistent).toBe(false);
  });

  it('enumeration and the survivor theory agree on every pair of premises over three groups', () => {
    const forms: Stmt[] = [];
    for (const q of ['all', 'no', 'some', 'somenot'] as const)
      for (const [a, b] of [
        [0, 1],
        [1, 0],
      ])
        forms.push(S(q, a, b));
    const second = forms.map((f) => ({ ...f, s: f.s + 1, p: f.p + 1 }));
    let checked = 0;
    for (const f of forms)
      for (const g of second) {
        const prem = [f, g];
        const ms = models(prem, 3);
        const th = theory(prem, 3);
        expect(th.consistent).toBe(ms.length > 0);
        if (!ms.length) continue;
        for (const x of allStatements(3)) {
          expect(th.must(x)).toBe(status(x, ms, 3) === 'must');
          checked++;
        }
      }
    expect(checked).toBe(64 * 24);
  });
});
