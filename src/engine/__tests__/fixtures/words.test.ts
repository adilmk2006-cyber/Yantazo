/**
 * W18 — hand-checked word squares and teasers.
 */
import { describe, expect, it } from 'vitest';
import { completions, isWordHere, palindromes, reverse, reversibles } from '../../codes/words';

describe('word-square and wordplay fixtures (hand-checked)', () => {
  it('a 3×3 square reads the same across and down', () => {
    // D E W / E Y E / W E T: column 1 = DEW, column 2 = EYE, column 3 = WET
    const sq = ['dew', 'eye', 'wet'];
    for (let i = 0; i < 3; i++) expect(sq.map((r) => r[i]).join('')).toBe(sq[i]);
    // row 2 must fit E?E: EYE (and EWE, if the list has it) — check against the list
    const found = completions(sq, [1]).map((x) => x[0]);
    expect(found).toContain('eye');
    expect(found.every((w) => w[0] === 'e' && w[2] === 'e')).toBe(true);
  });

  it('a 4×4 square with one missing word has exactly one completion', () => {
    // L A N D / A R E A / N E W S / D A S H: row 2 must fit A?EA — only AREA
    const sq = ['land', 'area', 'news', 'dash'];
    for (let i = 0; i < 4; i++) expect(sq.map((r) => r[i]).join('')).toBe(sq[i]);
    expect(completions(sq, [1])).toEqual([['area']]);
  });

  it('two missing words must agree where they cross', () => {
    // S T A B / T E L L / A L S O / B L O W (a square): rows 1 and 3 fit ?T?B and ?L?O and share cell (1,3)
    const sq = ['stab', 'tell', 'also', 'blow'];
    for (let i = 0; i < 4; i++) expect(sq.map((r) => r[i]).join('')).toBe(sq[i]);
    const pairs = completions(sq, [0, 2]);
    expect(pairs).toContainEqual(['stab', 'also']);
    for (const [x, y] of pairs) expect(x[2]).toBe(y[0]);
  });

  it('palindromes and reversals', () => {
    expect(palindromes()).toEqual(expect.arrayContaining(['level', 'refer', 'noon']));
    for (const p of palindromes()) expect(reverse(p)).toBe(p);
    expect(reversibles()).toEqual(expect.arrayContaining(['draw', 'stop', 'live']));
    expect(isWordHere('ward')).toBe(true); // DRAW backwards
    expect(isWordHere('rood')).toBe(false); // DOOR backwards — not in this list
    for (const r of reversibles()) expect(isWordHere(reverse(r))).toBe(true);
  });
});
