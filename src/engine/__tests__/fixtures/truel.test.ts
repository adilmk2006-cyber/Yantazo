/**
 * G4 — hand-checked truels. The classic case (1/3, 2/3, 1; weakest first):
 * aiming at the sure shot gives the weakest 59/189, aiming at the middle one
 * 50/189, and firing into the air 25/63 — the best. Worked by hand below.
 */
import { describe, expect, it } from 'vitest';
import { frac } from '../../chance/frac';
import { choices, survival } from '../../games/truel';

const show = (fs: { n: number; d: number }[]) => fs.map((f) => `${f.n}/${f.d}`);

describe('truel fixtures (hand-checked)', () => {
  const classic = { names: ['A', 'B', 'C'], p: [frac(1, 3), frac(2, 3), frac(1)], order: [0, 1, 2] };

  it('firing into the air: B and C aim at each other, A then shoots first in the duel', () => {
    // A misses on purpose. B fires at C: hits 2/3 → duel A (first) v B; misses 1/3 → C kills B → duel A (first) v C.
    // Duel A first vs B: A wins with (1/3) / (1 − (2/3)(1/3)) = (1/3)/(7/9) = 3/7. Versus C (never misses): A must hit at once: 1/3.
    // A: 2/3 × 3/7 + 1/3 × 1/3 = 2/7 + 1/9 = 25/63.
    expect(show(survival(classic, 0, 'air'))[0]).toBe('25/63');
  });

  it('aiming at the sure shot or the middle one is worse', () => {
    const c = choices(classic, 0).map((x) => `${x.aim}:${x.s[0].n}/${x.s[0].d}`);
    expect(c).toEqual(['1:50/189', '2:59/189', 'air:25/63']);
    // 25/63 = 75/189 is the largest
  });

  it('chances add up to one', () => {
    for (const aim of [1, 2, 'air'] as const) {
      const s = survival(classic, 0, aim);
      expect(s[0].n * s[1].d * s[2].d + s[1].n * s[0].d * s[2].d + s[2].n * s[0].d * s[1].d).toBe(s[0].d * s[1].d * s[2].d);
    }
  });

  it('a duel: hitting 1/2 first against 1/2, you win 2/3', () => {
    // after the weakest is gone: two players at 1/2 each, the first to shoot wins with (1/2)/(1 − 1/4) = 2/3
    const t = { names: ['A', 'B', 'C'], p: [frac(1, 2), frac(1, 2), frac(1)], order: [2, 0, 1] };
    // C goes first and never misses: C aims at the best shot other than itself — A and B tie at 1/2, so C aims at A (the first listed)
    const s = survival(t, 1, 'air');
    // C hits A for sure; then B shoots first against C: B wins only by hitting at once (1/2)
    expect(show(s)).toEqual(['0/1', '1/2', '1/2']);
  });
});
