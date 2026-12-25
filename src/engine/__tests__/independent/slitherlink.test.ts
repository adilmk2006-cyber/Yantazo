/**
 * Independent ground truth for 12.2 Slitherlink (`wing.slitherlink`).
 *
 * Uses the printed numbers only, and its own names for lines: "h r c" runs
 * along the top of cell (r, c), "v r c" down its left side. The loop search
 * walks from dot to dot in reading order; at each dot the lines from above
 * and from the left are known, and the two others must bring the total to
 * none or two. A line's two ends are tracked, so a loop is noticed when it
 * closes. Then:
 *  - every board has exactly one loop, and it is the marked one;
 *  - every line or cross named in the explanation is true, sentence by
 *    sentence, and every what-if ends in the truth;
 *  - the first hints name no line, and the last one names a line of the loop;
 *  - easier tiers are smaller or need fewer kinds of steps.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(20, Number(process.env.MV_SEEDS ?? 40));

interface Board {
  rows: number;
  cols: number;
  n: (number | null)[][];
}
function read(p: Puzzle): Board {
  if (p.interaction.type !== 'grid-edges') throw new Error('no board');
  const { rows, cols, clues } = p.interaction;
  return { rows, cols, n: Array.from({ length: rows }, (_, r) => clues.slice(r * cols, (r + 1) * cols)) };
}

/** All loops that fit, as sets of line names; stops after `most`. */
function loops(b: Board, most = 2): Set<string>[] {
  const { rows, cols, n } = b;
  const found: Set<string>[] = [];
  const right: boolean[][] = Array.from({ length: rows + 1 }, () => new Array<boolean>(cols + 1).fill(false));
  const down: boolean[][] = Array.from({ length: rows + 1 }, () => new Array<boolean>(cols + 1).fill(false));
  const id = (r: number, c: number) => r * (cols + 1) + c;
  // other[d]: the far end of the line that ends at dot d (itself when there is none)
  const other = Array.from({ length: (rows + 1) * (cols + 1) }, (_, i) => i);
  let closed = false;
  const join = (a: number, z: number, then: () => void) => {
    if (closed) return;
    if (other[a] === z) {
      closed = true;
      then();
      closed = false;
      return;
    }
    const [x, y] = [other[a], other[z]];
    [other[x], other[y]] = [y, x];
    then();
    [other[x], other[y]] = [a, z];
  };
  const go = (r: number, c: number): void => {
    if (found.length >= most) return;
    if (r > rows) {
      if (!closed) return;
      const s = new Set<string>();
      for (let i = 0; i <= rows; i++)
        for (let j = 0; j <= cols; j++) {
          if (right[i][j]) s.add(`h ${i} ${j}`);
          if (down[i][j]) s.add(`v ${i} ${j}`);
        }
      found.push(s);
      return;
    }
    const next = () => (c === cols ? go(r + 1, 0) : go(r, c + 1));
    const into = (r > 0 && down[r - 1][c] ? 1 : 0) + (c > 0 && right[r][c - 1] ? 1 : 0);
    for (const [goRight, goDown] of [
      [false, false],
      [true, false],
      [false, true],
      [true, true],
    ]) {
      if ((goRight && c === cols) || (goDown && r === rows)) continue;
      if (![0, 2].includes(into + Number(goRight) + Number(goDown))) continue;
      right[r][c] = goRight;
      down[r][c] = goDown;
      // the cell up and to the left now has its bottom (drawn at the dot before) and its right side: check it
      if (r > 0 && c > 0) {
        const k = n[r - 1][c - 1];
        const has = Number(right[r - 1][c - 1]) + Number(down[r - 1][c - 1]) + Number(down[r - 1][c]) + Number(right[r][c - 1]);
        if (k !== null && k !== has) continue;
      }
      const a = id(r, c);
      if (goRight && goDown) join(a, id(r, c + 1), () => join(a, id(r + 1, c), next));
      else if (goRight) join(a, id(r, c + 1), next);
      else if (goDown) join(a, id(r + 1, c), next);
      else next();
    }
    right[r][c] = false;
    down[r][c] = false;
  };
  go(0, 0);
  return found;
}

/** The four lines round a cell: top, right, bottom, left. */
const round = (r: number, c: number) => [`h ${r} ${c}`, `v ${r} ${c + 1}`, `h ${r + 1} ${c}`, `v ${r} ${c}`];
const SIDES = ['top', 'right', 'bottom', 'left'];

/** Lines mentioned in a piece of text. */
function named(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/((?:(?:top|right|bottom|left)(?:, | and )?)+) sides? of R(\d+)C(\d+)/g)) {
    const at = round(Number(m[2]) - 1, Number(m[3]) - 1);
    for (const w of m[1].split(/, | and /)) out.push(at[SIDES.indexOf(w)]);
  }
  for (const m of text.matchAll(/between R(\d+)C(\d+) and R(\d+)C(\d+)/g)) {
    const [r, c, R, C] = m.slice(1).map((x) => Number(x) - 1);
    expect([R - r, C - c].join()).toMatch(/^(0,1|1,0)$/);
    out.push(C > c ? `v ${R} ${C}` : `h ${R} ${C}`);
  }
  return out;
}

const puzzles = samplePuzzles('wing.slitherlink', PER_TIER);
const truth = new Map(puzzles.map((p) => [p, loops(read(p))]));

describe('wing.slitherlink, solved from the printed numbers', () => {
  it('has puzzles at every tier', () => {
    for (const d of [1, 2, 3, 4]) expect(puzzles.filter((p) => p.difficulty === d).length).toBeGreaterThan(PER_TIER * 0.6);
  });

  it('every board has exactly one loop, and it is the marked one', () => {
    for (const p of puzzles) {
      const all = truth.get(p)!;
      expect(all, `${p.seed} tier ${p.difficulty}`).toHaveLength(1);
      const b = read(p);
      const marked = new Set<string>();
      // edges: horizontal ones row by row, then vertical ones row by row
      (p.answer as { edges: boolean[] }).edges.forEach((on, e) => {
        const H = (b.rows + 1) * b.cols;
        if (on) marked.add(e < H ? `h ${Math.floor(e / b.cols)} ${e % b.cols}` : `v ${Math.floor((e - H) / (b.cols + 1))} ${(e - H) % (b.cols + 1)}`);
      });
      expect([...marked].sort()).toEqual([...all[0]].sort());
      expect(p.explanation.answer).toContain(`The loop has ${all[0].size} lines`);
    }
  });

  it('every sentence of the explanation is true', () => {
    let checked = 0;
    for (const p of puzzles) {
      const loop = truth.get(p)![0];
      const b = read(p);
      for (const s of p.explanation.steps.slice(1)) {
        const at = `${p.seed} tier ${p.difficulty}: ${s}`;
        const what = /^What if there were (a|no) line (.+?)\? .+ So there is (no|a) line there\.$/.exec(s);
        if (what) {
          expect(what[1] === 'a' ? 'no' : 'a', at).toBe(what[3]);
          const [e] = named(what[2].replace(/^on the/, 'the'));
          expect(loop.has(e), at).toBe(what[3] === 'a');
          checked++;
          continue;
        }
        const early = /^A line (.+?) would close a loop/.exec(s);
        if (early) {
          for (const e of named(early[1])) expect(loop.has(e), at).toBe(false);
          checked++;
          continue;
        }
        // the last sentence is about everything that no other one names
        if (s === 'The loop is closed and every number has its lines, so everything else is crossed out.') continue;
        const zero = /^(.+?) (?:is|are) 0, so none of/.exec(s);
        if (zero) {
          for (const m of zero[1].matchAll(/R(\d+)C(\d+)/g)) {
            expect(b.n[Number(m[1]) - 1][Number(m[2]) - 1], at).toBe(0);
            for (const e of round(Number(m[1]) - 1, Number(m[2]) - 1)) expect(loop.has(e), at).toBe(false);
          }
          checked++;
          continue;
        }
        // what comes after the reason, cut at each verdict: "… are drawn and … is crossed out"
        const claims = s.slice(Math.max(s.lastIndexOf(', so '), s.lastIndexOf('So '), s.lastIndexOf('fits, '), s.lastIndexOf('way: '), s.lastIndexOf('way on: '), 0));
        let from = 0;
        for (const v of claims.matchAll(/(?:is|are) (drawn|crossed out)/g)) {
          const lines = named(claims.slice(from, v.index));
          expect(lines.length, at).toBeGreaterThan(0);
          for (const e of lines) expect(loop.has(e), at).toBe(v[1] === 'drawn');
          from = v.index + v[0].length;
          checked++;
        }
        const needs = /^R(\d+)C(\d+) (?:needs|already has) (?:its )?(\d+|line)/.exec(s);
        if (needs) expect(b.n[Number(needs[1]) - 1][Number(needs[2]) - 1], at).toBe(needs[3] === 'line' ? 1 : Number(needs[3]));
      }
    }
    expect(checked).toBeGreaterThan(puzzles.length * 5);
  });

  it('hints: a method, a place, and one line of the loop', () => {
    for (const p of puzzles) {
      const loop = truth.get(p)![0];
      expect(named(p.hints[0]), p.seed).toEqual([]);
      expect(p.hints[1], p.seed).not.toMatch(/there is|drawn/i);
      const last = named(p.hints[2].replace('on the', 'the').replace(/\(.*\)/, ''));
      expect(last, p.seed).toHaveLength(1);
      expect(loop.has(last[0]), p.seed).toBe(true);
    }
  });

  it('what-ifs belong to tier 4, pairs to tiers 3 and 4, and tier 1 is counting only', () => {
    for (const p of puzzles) {
      const t = p.explanation.steps.join(' ');
      if (p.difficulty < 4) expect(t).not.toContain('What if');
      else expect(t).toContain('What if');
      if (p.difficulty < 3) expect(t).not.toContain('together');
      if (p.difficulty === 3) expect(t).toContain('together');
      if (p.difficulty === 1) expect(t).not.toMatch(/in every way|close a loop/i);
    }
  });
});
