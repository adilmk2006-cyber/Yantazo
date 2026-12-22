/**
 * Hand-checked fixtures for W10 `wing.magic`. Every square, triangle and
 * star below was added up line by line on paper (the sums are in the
 * comments); both the engine's enumeration and the independent one in
 * magicCheck.ts must agree with them.
 */
import { describe, expect, it } from 'vitest';
import { magicCompletions, magicLetters, makeFigure, square3From, squares3Matching } from '../../grids/magic';
import { arrangementsThatWork, squares3ByRows } from '../../grids/magicCheck';

const rows3 = (s: readonly number[]) => [s.slice(0, 3), s.slice(3, 6), s.slice(6, 9)].map((r) => r.join(' ')).join(' / ');

describe('3×3 squares of 1–9', () => {
  const fig = makeFigure('square3');

  it('there are exactly 8: the Lo Shu 2 7 6 / 9 5 1 / 4 3 8 turned and flipped', () => {
    // 2+7+6 = 9+5+1 = 4+3+8 = 2+9+4 = 7+5+3 = 6+1+8 = 2+5+8 = 6+5+4 = 15
    const all = magicCompletions(fig, new Array(9).fill(null), 20);
    expect(all).toHaveLength(8);
    const turns = (s: number[]) => {
      const rot = (q: number[]) => [q[6], q[3], q[0], q[7], q[4], q[1], q[8], q[5], q[2]];
      const flip = (q: number[]) => [q[2], q[1], q[0], q[5], q[4], q[3], q[8], q[7], q[6]];
      const out: string[] = [];
      let q = s;
      for (let k = 0; k < 4; k++) {
        out.push(rows3(q), rows3(flip(q)));
        q = rot(q);
      }
      return new Set(out);
    };
    const loShu = turns([2, 7, 6, 9, 5, 1, 4, 3, 8]);
    for (const s of all) expect(loShu.has(rows3(s))).toBe(true);
    // the centre is always 5
    for (const s of all) expect(s[4]).toBe(5);
  });

  it('2 and 7 across the top fix the whole square', () => {
    // row 1: 15 − 2 − 7 = 6; centre 5; diagonal 2 + 5 + ? → 8; other diagonal 6 + 5 + ? → 4;
    // column 1: 15 − 2 − 4 = 9; row 2: 15 − 9 − 5 = 1; row 3: 15 − 4 − 8 = 3
    const given = [2, 7, null, null, null, null, null, null, null];
    expect(magicCompletions(fig, given).map(rows3)).toEqual(['2 7 6 / 9 5 1 / 4 3 8']);
    expect(arrangementsThatWork(fig.lines, 15, fig.values, given).map(rows3)).toEqual(['2 7 6 / 9 5 1 / 4 3 8']);
  });

  it('with 0–8 the total is 36 ÷ 3 = 12 and the centre 4', () => {
    const f = makeFigure('square3', { offset: -1 });
    expect(f.total).toBe(12);
    for (const s of magicCompletions(f, new Array(9).fill(null), 20)) expect(s[4]).toBe(4);
  });
});

describe('Dürer’s square (Melencolia I, 1514)', () => {
  // 16 3 2 13 / 5 10 11 8 / 9 6 7 12 / 4 15 14 1: rows, columns and diagonals all make 34
  const durer = [16, 3, 2, 13, 5, 10, 11, 8, 9, 6, 7, 12, 4, 15, 14, 1];
  const fig = makeFigure('square4');

  it('adds up to 34 along every line', () => {
    for (const line of fig.lines) expect(line.reduce((s, p) => s + durer[p], 0)).toBe(34);
  });

  it('with the middle 2×2 and the corners hidden, only Dürer’s numbers complete it', () => {
    const hide = new Set([0, 3, 5, 6, 9, 10, 12, 15]);
    const given = durer.map((v, i) => (hide.has(i) ? null : v));
    expect(magicCompletions(fig, given, 3)).toEqual([durer]);
    expect(arrangementsThatWork(fig.lines, 34, fig.values, given, 3)).toEqual([durer]);
  });
});

describe('magic triangles of 1–9', () => {
  it('the corners add up to 3 × side − 45: 6 when the sides make 17, 24 when they make 23', () => {
    // three sides count all nine numbers (45) once and the corners twice
    for (const [total, corners] of [
      [17, 6],
      [20, 15],
      [23, 24],
    ]) {
      const fig = makeFigure('triangle', { total });
      const all = magicCompletions(fig, new Array(9).fill(null), 5000);
      expect(all.length).toBeGreaterThan(0);
      for (const s of all) expect(s[0] + s[1] + s[2]).toBe(corners);
    }
  });
});

describe('the five-point star of 1–12 without 7 and 11', () => {
  // A5 D8 G9 J2 = 24; E1 G9 H4 I10 = 24; J2 H4 F6 B12 = 24; I10 F6 C3 A5 = 24; B12 C3 D8 E1 = 24
  // (letters as drawn: A at the top, then reading order)
  const byLetter: Record<string, number> = { A: 5, B: 12, C: 3, D: 8, E: 1, F: 6, G: 9, H: 4, I: 10, J: 2 };
  const letters = magicLetters('star');
  const star = letters.map((l) => byLetter[l]);
  const fig = makeFigure('star');
  const lineText = (line: number[]) => line.map((p) => letters[p]).sort().join('');

  it('its five lines are the ones summed above', () => {
    expect(fig.lines.map(lineText).sort()).toEqual(['ADGJ', 'BCDE', 'BFHJ', 'ACFI', 'EGHI'].map((x) => [...x].sort().join('')).sort());
  });

  it('every line makes 24 and each number is used once', () => {
    for (const line of fig.lines) expect(line.reduce((s, p) => s + star[p], 0)).toBe(24);
    expect([...star].sort((a, b) => a - b)).toEqual(fig.values);
  });

  it('with H hidden, H must be the one number left: 4', () => {
    const given = star.map((v, i) => (letters[i] === 'H' ? null : v));
    expect(magicCompletions(fig, given)).toEqual([star]);
    expect(arrangementsThatWork(fig.lines, 24, fig.values, given)).toEqual([star]);
  });
});

describe('3×3 squares of unknown numbers', () => {
  it('centre 9 with offsets 2 and 5 gives 4 16 7 / 12 9 6 / 11 2 14, every line 27 = 3 × 9', () => {
    // 4+16+7 = 12+9+6 = 11+2+14 = 4+12+11 = 16+9+2 = 7+6+14 = 4+9+14 = 7+9+11 = 27
    expect(rows3(square3From(9, 2, 5))).toBe('4 16 7 / 12 9 6 / 11 2 14');
  });

  it('two cells opposite each other through the centre (4 and 14) fix the total at 27; one cell alone does not', () => {
    const pair = [4, null, null, null, null, null, null, null, 14];
    for (const all of [squares3Matching(pair, 40), squares3ByRows(pair, 40)]) {
      expect(all.length).toBeGreaterThan(1);
      expect(new Set(all.map((s) => s[0] + s[1] + s[2]))).toEqual(new Set([27]));
    }
    const lone = [4, null, null, null, null, null, null, null, null];
    expect(new Set(squares3ByRows(lone, 40).map((s) => s[0] + s[1] + s[2])).size).toBeGreaterThan(1);
  });
});
