/**
 * W21 — hand-checked gear trains: directions alternate along meshes, belts
 * keep or reverse, idlers do not change the speed, an axle starts a new
 * ratio, three meshing gears in a ring jam, and a loop with two reversals
 * turns.
 */
import { describe, expect, it } from 'vitest';
import type { Mechanism } from '../../curios/gears';
import { spin } from '../../curios/gears';
import { checkSpin } from '../../curios/gearsCheck';

const g = (...teeth: number[]) => teeth.map((t, i) => ({ name: 'ABCDEF'[i], teeth: t }));
const show = (m: Mechanism) => spin(m, 60).speed.map((v) => (v ? `${v.n}/${v.d}` : null));

describe('gear fixtures (hand-checked)', () => {
  it('meshing gears alternate; an idler does not change the speed', () => {
    // A 20 → B 10 → C 40, A at 60: B = −60×20/10 = −120, C = +120×10/40... = +60×20/40 = 30
    const m: Mechanism = {
      gears: g(20, 10, 40),
      links: [
        { a: 0, b: 1, kind: 'mesh' },
        { a: 1, b: 2, kind: 'mesh' },
      ],
    };
    expect(show(m)).toEqual(['60/1', '-120/1', '30/1']);
  });

  it('an open belt keeps the direction, a crossed one reverses it', () => {
    const open: Mechanism = { gears: g(30, 15), links: [{ a: 0, b: 1, kind: 'open' }] };
    const crossed: Mechanism = { gears: g(30, 15), links: [{ a: 0, b: 1, kind: 'crossed' }] };
    expect(show(open)).toEqual(['60/1', '120/1']);
    expect(show(crossed)).toEqual(['60/1', '-120/1']);
  });

  it('gears on one axle turn together, and the next mesh starts a new ratio', () => {
    // A 36 drives B 12 (B = −180); C 30 on B's axle (−180); C drives D 10: D = +180 × 30/10 = 540
    const m: Mechanism = {
      gears: g(36, 12, 30, 10),
      links: [
        { a: 0, b: 1, kind: 'mesh' },
        { a: 1, b: 2, kind: 'axle' },
        { a: 2, b: 3, kind: 'mesh' },
      ],
    };
    expect(show(m)).toEqual(['60/1', '-180/1', '-180/1', '540/1']);
  });

  it('three gears meshing in a ring jam; a ring with two reversals turns', () => {
    const ring: Mechanism = {
      gears: g(20, 20, 20),
      links: [
        { a: 0, b: 1, kind: 'mesh' },
        { a: 1, b: 2, kind: 'mesh' },
        { a: 0, b: 2, kind: 'mesh' },
      ],
    };
    expect(spin(ring, 60).jam?.why).toBe('direction');
    expect(checkSpin(ring, 60).jam).toBe(true);
    const ok: Mechanism = {
      gears: g(20, 20, 20),
      links: [
        { a: 0, b: 1, kind: 'mesh' },
        { a: 1, b: 2, kind: 'mesh' },
        { a: 0, b: 2, kind: 'open' },
      ],
    };
    expect(spin(ok, 60).jam).toBeNull();
    expect(checkSpin(ok, 60).jam).toBe(false);
  });

  it('a loop whose ratios disagree jams by speed', () => {
    // A 20 –open belt– B 10: B = +120. B –mesh– C 20: C = −120 × 10/20 = −60. C –crossed belt– A: A = +60 × 20/20 = 60 ✓
    const fine: Mechanism = {
      gears: g(20, 10, 20),
      links: [
        { a: 0, b: 1, kind: 'open' },
        { a: 1, b: 2, kind: 'mesh' },
        { a: 2, b: 0, kind: 'crossed' },
      ],
    };
    expect(spin(fine, 60).jam).toBeNull();
    // an axle in the loop breaks the matching: A 20 –mesh– B 10, B on an axle with C 30, C –open– A: C = −120, A would be −120×30/20 = −180
    const bad: Mechanism = {
      gears: g(20, 10, 30),
      links: [
        { a: 0, b: 1, kind: 'mesh' },
        { a: 1, b: 2, kind: 'axle' },
        { a: 2, b: 0, kind: 'open' },
      ],
    };
    expect(spin(bad, 60).jam).not.toBeNull();
    expect(checkSpin(bad, 60).jam).toBe(true);
  });
});
