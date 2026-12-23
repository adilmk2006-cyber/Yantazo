/**
 * G5 — hand-checked dialogues. P is told the first part, Q the second.
 */
import { describe, expect, it } from 'vitest';
import type { Cand } from '../../games/knowledge';
import { run } from '../../games/knowledge';

const C = (s: string): Cand[] => s.split(' ').map((x) => x.split('-') as Cand);

describe('knowledge fixtures (hand-checked)', () => {
  it('"I don’t know" / "Now I know" / "Then I know too"', () => {
    // a-1 a-2 b-2 b-3 c-3 c-4 c-5
    // P: I don't know → every first part has ≥ 2 options: nothing removed... use a single-option row to make it bite:
    const W = C('a-1 a-2 b-2 b-3 c-3 c-4 d-5');
    const st = run(W, [
      { who: 0, atoms: ['dont'] }, // removes d-5 (d is alone)
      { who: 1, atoms: ['know'] }, // seconds that are now unique: 1, 4 (5 is gone) → a-1, c-4
      { who: 0, atoms: ['know'] }, // a has only a-1 left, c only c-4 → both still possible!
    ]);
    expect(st.map((s) => s.length)).toEqual([6, 2, 2]);
    // with c-4 replaced so that c keeps two: a-1 a-2 b-2 b-3 c-3 c-4 c-6 → Q knows: 1, 4 or 6; P knows only if its row has one left: a (a-1) — c has c-4 and c-6
    const W2 = C('a-1 a-2 b-2 b-3 c-3 c-4 c-6 d-5');
    const st2 = run(W2, [
      { who: 0, atoms: ['dont'] },
      { who: 1, atoms: ['know'] },
      { who: 0, atoms: ['know'] },
    ]);
    expect(st2[st2.length - 1]).toEqual([['a', '1']]);
  });

  it('"I don’t know, but I know Q doesn’t know either"', () => {
    // Q would know at once if told 1 or 5 (unique). P can say this only for a first part none of whose options has a unique second part.
    const W = C('a-1 a-2 b-2 b-3 c-3 c-4 d-4 d-5');
    const st = run(W, [{ who: 0, atoms: ['dont', 'otherDont'] }]);
    // a has a-1 (unique 1) → out; d has d-5 (unique 5) → out; b and c stay
    expect(st[0]).toEqual(C('b-2 b-3 c-3 c-4'));
    // now Q knows if told 2 or 4 (unique among b-2 b-3 c-3 c-4): b-2 and c-4; then P knows only if its row has one left — both b and c do: two answers, so a puzzle would add another line
    const st2 = run(W, [
      { who: 0, atoms: ['dont', 'otherDont'] },
      { who: 1, atoms: ['know'] },
    ]);
    expect(st2[1]).toEqual(C('b-2 c-4'));
  });

  it('a round of "I don’t know" before anyone knows', () => {
    // P: don't know removes d-6. Q: don't know removes unique seconds among the rest.
    const W = C('a-1 a-2 b-1 b-3 c-2 c-3 c-4 d-6');
    const st = run(W, [
      { who: 0, atoms: ['dont'] }, // a-1 a-2 b-1 b-3 c-2 c-3 c-4
      { who: 1, atoms: ['dont'] }, // 4 is unique → c-4 out: a-1 a-2 b-1 b-3 c-2 c-3
      { who: 0, atoms: ['know'] }, // every row still has two → nobody: empty
    ]);
    expect(st.map((s) => s.length)).toEqual([7, 6, 0]);
  });
});
