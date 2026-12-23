/**
 * E3 — hand-checked cube facts.
 */
import { describe, expect, it } from 'vitest';
import type { DiceState, Face } from '../../spatial/cubeplus';
import { collision, foldFrames, foldsToCube, IDENTITY, neg, roll, turnOn, viewOf, X, Y, Z } from '../../spatial/cubeplus';

describe('cube fixtures (hand-checked)', () => {
  it('the cross net: each arm is opposite the square two steps along', () => {
    // centre (1,1); arms (1,0) up, (0,1) left, (2,1) right, (1,2) down; tail (1,3)
    const cells: [number, number][] = [
      [1, 1],
      [1, 0],
      [0, 1],
      [2, 1],
      [1, 2],
      [1, 3],
    ];
    expect(foldsToCube(cells)).toBe(true);
    const f = foldFrames(cells)!;
    const opp = (i: number, j: number) => expect(f[i].normal).toEqual(neg(f[j].normal));
    opp(1, 4); // top arm and bottom arm
    opp(2, 3); // left arm and right arm
    opp(0, 5); // centre and tail
  });

  it('a straight row of six does not fold: the first and fifth squares meet', () => {
    const row: [number, number][] = [0, 1, 2, 3, 4, 5].map((x) => [x, 0]);
    expect(foldsToCube(row)).toBe(false);
    expect(collision(row)).toEqual([0, 4]);
  });

  it('a shape with a 2 × 2 block does not fold', () => {
    expect(
      foldsToCube([
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
        [2, 1],
        [3, 1],
      ]),
    ).toBe(false);
  });

  it('flaps fold away from the viewer, and an upright letter keeps pointing along the hinge or turns down', () => {
    // root flat (print towards the viewer, +z); an east flap folds down about a north–south hinge;
    // a north flap (screen up) folds down about an east–west hinge, so "up the page" now points down (−z)
    const f = foldFrames([
      [1, 1],
      [2, 1],
      [1, 0],
    ])!;
    expect(f[0]).toEqual({ normal: Z, up: Y });
    expect(f[1]).toEqual({ normal: X, up: Y });
    expect(f[2]).toEqual({ normal: Y, up: neg(Z) });
  });

  it('rolling: north then south undoes itself; north, east, south, west brings the old south face to the top', () => {
    const s: DiceState = { top: 't', bottom: 'b', north: 'n', south: 's', east: 'e', west: 'w' };
    expect(roll(roll(s, 'north'), 'south')).toEqual(s);
    expect(roll(s, 'north')).toMatchObject({ top: 's', north: 't', bottom: 'n', south: 'b', east: 'e', west: 'w' });
    // worked by hand: top s → w → t → s
    expect(['north', 'east', 'south', 'west'].reduce((st, d) => roll(st, d as 'north'), s).top).toBe('s');
  });

  it('views: left, right and top faces are +X, +Y, +Z; side boxes are upright along +Z, the top box along −Y', () => {
    const cube: Face[] = [
      { normal: X, label: 'L', up: Z },
      { normal: Y, label: 'R', up: Z },
      { normal: Z, label: 'T', up: neg(Y) },
      { normal: neg(X), label: 'a', up: Z },
      { normal: neg(Y), label: 'b', up: Z },
      { normal: neg(Z), label: 'c', up: Y },
    ];
    expect(viewOf(cube, IDENTITY)).toEqual({ left: 'L', right: 'R', top: 'T', rot: { left: 0, right: 0, top: 0 } });
    expect(turnOn('left', Y)).toBe(1); // a quarter turn clockwise: the letter's top points to the right face
    // on top the box's right is up × normal = (−Y) × Z = −X: so +Y is upside down and +X a quarter turn anticlockwise
    expect(turnOn('top', Y)).toBe(2);
    expect(turnOn('top', X)).toBe(3);
  });
});
