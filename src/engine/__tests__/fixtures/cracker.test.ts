/**
 * 10.4 fixtures: marks worked out by hand, a lock solved by hand, and the
 * proof that the fixed way of playing always cracks every lock in time.
 */
import { describe, expect, it } from 'vitest';
import { allCodes, codeCount, isLegal, judgeGuesses, leftAfter, markOf, mostLeft, opening, SETTINGS, solveLine, SPARE, stillFit, worstCase } from '../../games/cracker';
import { feedbackText, fitting } from '../../games/crackerCheck';
import { markText } from '../../games/describe';

const code = (s: string) => [...s].map((c) => c.charCodeAt(0) - 65);

describe('marks, worked out by hand', () => {
  // code, guess, exact, misplaced
  const HAND: [string, string, number, number, string][] = [
    ['ABC', 'ABC', 3, 0, 'the code itself'],
    ['ABC', 'BCA', 0, 3, 'every symbol moved one place'],
    ['ABC', 'ACD', 1, 1, 'A is right, C belongs last, D is not in the code'],
    ['AABB', 'ABAB', 2, 2, 'the outer two are right, the inner two are swapped'],
    ['AABC', 'AAAD', 2, 0, 'the third A earns nothing: the code has only two'],
    ['ABBC', 'BADD', 0, 2, 'one B and the A are misplaced; the second B of the code earns nothing'],
    ['ABCD', 'EEEE', 0, 0, 'E is not in the code'],
    ['AABCA', 'BAAAD', 1, 3, 'the second A is right; B and two more As are misplaced'],
  ];
  it.each(HAND)('code %s, guess %s: %i exact, %i misplaced (%s)', (c, g, exact, near) => {
    expect(markOf(code(c), code(g))).toEqual({ exact, near });
    expect(markOf(code(g), code(c))).toEqual({ exact, near }); // the marks are the same the other way round
    expect(feedbackText([...c], [...g])).toBe(`${exact} exact, ${near} misplaced`);
    expect(markText({ exact, near })).toBe(`${exact} exact, ${near} misplaced`);
  });
});

describe('locks solved by hand', () => {
  it('three places, symbols A–D: ABC earns 0 exact 3 misplaced, then BCA is wrong, so CAB', () => {
    // all three symbols are A, B, C and none stays put: only BCA and CAB
    const fit = fitting(['A', 'B', 'C', 'D'], 3, false, [{ guess: ['A', 'B', 'C'], text: '0 exact, 3 misplaced' }]);
    expect(fit.map((c) => c.join(''))).toEqual(['BCA', 'CAB']);
    expect(stillFit(allCodes({ symbols: 4, length: 3, repeats: false }), code('ABC'), { exact: 0, near: 3 })).toEqual([code('BCA'), code('CAB')]);
  });
  it('AAB earns 1 exact, 0 misplaced with symbols A–B: nothing fits but BAA is ruled out by its marks', () => {
    // codes of A and B: AAA 2/0, AAB 3/0, ABA 1/2, ABB 2/0, BAA 1/2, BAB 2/0, BBA 0/2, BBB 1/0
    const all = allCodes({ symbols: 2, length: 3, repeats: true });
    expect(all).toHaveLength(8);
    expect(stillFit(all, code('AAB'), { exact: 1, near: 0 })).toEqual([code('BBB')]);
    expect(stillFit(all, code('AAB'), { exact: 1, near: 2 })).toEqual([code('ABA'), code('BAA')]);
  });
  it('counts what is left after each guess of a game', () => {
    const spec = { symbols: 4, length: 3, repeats: false };
    const j = judgeGuesses(spec, 6, code('CAB'), [code('ABC'), code('BCA'), code('CAB')]);
    expect(j.steps.map((s) => markText(s.mark))).toEqual(['0 exact, 3 misplaced', '0 exact, 3 misplaced', '3 exact, 0 misplaced']);
    expect(j).toMatchObject({ ok: true, over: true });
    expect(leftAfter(spec, j.steps)).toEqual([2, 1, 1]);
  });
});

describe('what counts as cracking the lock', () => {
  const spec = { symbols: 4, length: 3, repeats: false };
  const secret = code('CAB');
  const reasons = (guesses: number[][], limit = 3) => judgeGuesses(spec, limit, secret, guesses);
  it('needs the code within the limit, and nothing after it', () => {
    expect(reasons([secret])).toMatchObject({ ok: true, over: true });
    expect(reasons([])).toMatchObject({ ok: false, over: false });
    expect(reasons([code('ABC')])).toMatchObject({ ok: false, over: false });
    expect(reasons([code('ABC'), code('ABD'), code('ACD')])).toMatchObject({ ok: false, over: true, reason: 'no guess left after 3' });
    expect(reasons([code('ABC'), code('ABD'), code('ACD'), secret])).toMatchObject({ ok: false, reason: 'more guesses than allowed' });
    expect(reasons([secret, code('ABC')])).toMatchObject({ ok: false, reason: 'guesses after the code was found' });
  });
  it('refuses guesses the lock does not take', () => {
    for (const g of [code('AAB'), code('AB'), code('ABCD'), code('ABE'), [0, 1, 1.5], [0, -1, 2]]) {
      expect(isLegal(spec, g)).toBe(false);
      expect(reasons([g]).ok).toBe(false);
    }
    expect(isLegal({ ...spec, repeats: true }, code('AAB'))).toBe(true);
  });
});

describe('every lock can be cracked in time', () => {
  const list = ([1, 2, 3, 4] as const).flatMap((d) => SETTINGS[d].map((s) => ({ d, s, name: `tier ${d}: ${s.length} places, ${s.symbols} symbols${s.repeats ? ', repeats' : ''}` })));
  it.each(list)('$name', ({ s }) => {
    // one fixed way of playing, followed for every possible code
    expect(worstCase(s)).toBe(s.worst);
    expect(SPARE).toBeGreaterThanOrEqual(1);
    expect(codeCount(s)).toBe(allCodes(s).length);
  });
  it('the largest locks: exact worst cases on record', () => {
    expect(list.map(({ s }) => `${s.symbols}^${s.length}${s.repeats ? 'r' : ''}:${s.worst}`)).toEqual(['4^3:4', '5^3:4', '6^3:5', '5^4:6', '6^4:6', '5^4r:6', '6^4r:6', '7^4r:7', '8^4r:8', '6^5r:7']);
  });
  it('repeats start at tier 3', () => {
    for (const { d, s } of list) expect(s.repeats).toBe(d >= 3);
  });
  it('the opening guess of the classic game leaves at most 256 of 1296 codes, and the example game ends with the code', () => {
    const s = { symbols: 6, length: 4, repeats: true };
    expect(opening(s)).toEqual(code('AABB'));
    expect(mostLeft(allCodes(s), opening(s))).toBe(256);
    const line = solveLine(s, code('FEDA'));
    expect(line[line.length - 1]).toEqual(code('FEDA'));
    expect(line.length).toBeLessThanOrEqual(6);
  });
});
