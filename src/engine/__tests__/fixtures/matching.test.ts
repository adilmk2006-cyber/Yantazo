/**
 * Hand-worked matchings for 10.3. The working is in the comments; both
 * solvers and the marked answers must agree with it.
 */
import { describe, expect, it } from 'vitest';
import { flip, propose, restless } from '../../games/matching';
import { Listing } from '../../games/matchingCheck';
import { gameMatching } from '../../generators/games/matching';
import { buildPuzzle } from '../../registry';
import type { Puzzle, RankingsVisual } from '../../types';
import { RejectCandidate } from '../../util';

const view = (left: number[][], right: number[][]): RankingsVisual => ({
  kind: 'rankings',
  left: { title: 'Left', names: ['a', 'b', 'c', 'd'].slice(0, left.length), ranks: left },
  right: { title: 'Right', names: ['w', 'x', 'y', 'z'].slice(0, right.length), ranks: right },
});
const text = (m: Map<string, string>) => [...m].map((p) => p.join('')).join(' ');

describe('three a side, everything goes round', () => {
  // a: w x y, b: x y w, c: y w x — three different first choices, so when the left asks it is over in one round.
  // w: b c a, x: c a b, y: a b c — likewise from the right: w–b, x–c, y–a.
  // The matching a–x, b–y, c–w gives everybody their second choice and is stable as well.
  const left = [
    [0, 1, 2],
    [1, 2, 0],
    [2, 0, 1],
  ];
  const right = [
    [1, 2, 0],
    [2, 0, 1],
    [0, 1, 2],
  ];
  it('each side gets its first choices when it asks', () => {
    expect(propose(left, right)).toMatchObject({ match: [0, 1, 2], rounds: [{ refused: [] }] });
    expect(flip(propose(right, left).match)).toEqual([2, 0, 1]);
    expect(restless(left, right, [1, 2, 0])).toEqual([]);
  });
  it('listing all six matchings finds exactly these three', () => {
    const l = new Listing(view(left, right));
    expect(l.all()).toHaveLength(6);
    expect(l.stable().map(text).sort()).toEqual(['aw bx cy', 'ax by cw', 'ay bw cx']);
    expect(text(l.bestFor('L'))).toBe('aw bx cy');
    expect(text(l.bestFor('R'))).toBe('ay bw cx');
  });
});

describe('four a side with refusals', () => {
  // a: w x y z, b: w y x z, c: x w z y, d: w x y z
  // w: d a b c, x: a c b d, y: b a c d, z: c b a d
  // Round 1: a, b and d ask w, c asks x. w prefers d, so a and b are turned away; x keeps c.
  // Round 2: a asks x, b asks y. x prefers a to c, so c is turned away; y keeps b.
  // Round 3: c asks w. w prefers d.
  // Round 4: c asks z. Over: a–x, b–y, c–z, d–w.
  const left = [
    [0, 1, 2, 3],
    [0, 2, 1, 3],
    [1, 0, 3, 2],
    [0, 1, 2, 3],
  ];
  const right = [
    [3, 0, 1, 2],
    [0, 2, 1, 3],
    [1, 0, 2, 3],
    [2, 1, 0, 3],
  ];
  it('takes four rounds and four refusals', () => {
    const { match, rounds } = propose(left, right);
    expect(match).toEqual([1, 2, 3, 0]);
    expect(rounds.map((r) => r.asks.length)).toEqual([4, 2, 1, 1]);
    expect(rounds.flatMap((r) => r.refused)).toEqual([
      { from: 0, by: 0, for: 3 },
      { from: 1, by: 0, for: 3 },
      { from: 2, by: 1, for: 0 },
      { from: 2, by: 0, for: 3 },
    ]);
  });
  it('asking from the right gives the same: each of w, x, y, z gets its first choice in round 1', () => {
    expect(flip(propose(right, left).match)).toEqual([1, 2, 3, 0]);
    expect(new Listing(view(left, right)).stable().map(text)).toEqual(['ax by cz dw']);
  });
  it('one pair that would leave', () => {
    // a–w, b–y, c–x, d–z. w is d's first choice, and w ranks d above a: they leave. a has a first choice. b wants w, which prefers a.
    // c has a first choice. d also wants x (which prefers c) and y (which prefers b). So only d and w.
    expect(restless(left, right, [0, 2, 1, 3])).toEqual([[3, 0]]);
    const l = new Listing(view(left, right));
    expect(
      l.leavers(
        new Map([
          ['a', 'w'],
          ['b', 'y'],
          ['c', 'x'],
          ['d', 'z'],
        ]),
      ),
    ).toEqual([['d', 'w']]);
  });
});

describe('verify()', () => {
  it('notices a wrong marked answer and a changed list', () => {
    let changed = 0;
    for (const d of [1, 2, 3, 4] as const)
      for (let i = 0; i < 12; i++) {
        let p: Puzzle;
        try {
          p = buildPuzzle(gameMatching, `fx${i}`, d);
        } catch (e) {
          if (e instanceof RejectCandidate) continue;
          throw e;
        }
        expect(gameMatching.verify!(p)).toEqual([]);
        const other = structuredClone(p);
        if (other.answer.type !== 'choice' || other.interaction.type !== 'choice') throw new Error('choice expected');
        const was = other.answer.correct;
        other.answer.correct = other.interaction.choices.find((c) => c.id !== was)!.id;
        expect(gameMatching.verify!(other).length).toBeGreaterThan(0);
        const v = p.display.blocks.find((b) => b.type === 'visual')!;
        if (v.type !== 'visual' || v.visual.kind !== 'rankings') throw new Error('rankings expected');
        v.visual.right.ranks.forEach((r) => r.reverse());
        if (gameMatching.verify!(p).length) changed++;
      }
    // turning every list on one side upside down changes most answers
    expect(changed).toBeGreaterThan(20);
  });
});
