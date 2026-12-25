/**
 * Independent ground truth for 12.2 Nurikabe (`wing.nurikabe`).
 *
 * Uses the printed numbers only. Cells are coloured one by one in reading
 * order; all that is remembered is the last row of cells: their colour,
 * which of them hang together, and for land how many cells the island has so
 * far and which number stands on it. Equal situations are counted together,
 * so every colouring of the board is covered. Then:
 *  - every board has exactly one solution, and it is the marked one;
 *  - every cell named in the explanation is named rightly, sentence by
 *    sentence, and every what-if assumes the opposite of the truth;
 *  - the first two hints say nothing about a cell, the last one tells the
 *    truth about one;
 *  - harder tiers use the kind of step they stand for.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(20, Number(process.env.MV_SEEDS ?? 40));

function read(p: Puzzle) {
  if (p.interaction.type !== 'grid-shade' || p.interaction.board?.kind !== 'islands') throw new Error('no board');
  return { rows: p.interaction.rows, cols: p.interaction.cols, n: p.interaction.board.clues };
}

interface Part {
  land: boolean;
  size: number;
  /** The number on it, 0 for none yet. */
  num: number;
}
/** The last row: which part each cell belongs to; `shut` when the water has ended somewhere. */
interface Front {
  of: number[];
  parts: Part[];
  /** Was the cell up and to the left water? (it has left the row already) */
  corner: boolean;
  shut: boolean;
  ways: number;
  board: string;
}

function solutions(rows: number, cols: number, n: readonly (number | null)[]): { ways: number; board: string } {
  const largest = Math.max(...n.map((k) => k ?? 0));
  let now = new Map<string, Front>([['', { of: [], parts: [], corner: false, shut: false, ways: 1, board: '' }]]);
  for (let i = 0; i < rows * cols; i++) {
    const c = i % cols;
    const next = new Map<string, Front>();
    for (const f of now.values())
      for (const land of [true, false]) {
        if (!land && (n[i] !== null || f.shut)) continue;
        const parts = f.parts.map((x) => ({ ...x }));
        const of = f.of.slice();
        const up = i >= cols ? of[c] : -1;
        const left = c > 0 ? of[c - 1] : -1;
        const upWater = up >= 0 && !parts[up].land;
        // a full square of water
        if (!land && up >= 0 && left >= 0 && upWater && !parts[left].land && f.corner) continue;
        let me = parts.length;
        parts.push({ land, size: 1, num: n[i] ?? 0 });
        let ok = true;
        for (const o of [up, left]) {
          if (o < 0 || parts[o].land !== land || o === me) continue;
          const [a, b] = [parts[o], parts[me]];
          if (a.num && b.num) ok = false;
          parts[o] = { land, size: a.size + b.size, num: a.num || b.num };
          for (let k = 0; k < of.length; k++) if (of[k] === me) of[k] = o;
          me = o;
        }
        const mine = parts[me];
        if (!ok || (land && mine.size > (mine.num || largest))) continue;
        of[c] = me;
        // the part above ends here if no other cell of the last row belongs to it
        let shut = f.shut;
        if (up >= 0 && parts[up].land !== land && !of.includes(up)) {
          const gone = parts[up];
          if (gone.land) {
            if (gone.size !== gone.num) continue;
          } else {
            // this was all the water, or there is more of it elsewhere
            if (of.some((k) => !parts[k].land)) continue;
            shut = true;
          }
        }
        // rename the parts in order of appearance
        const names = [...new Set(of)];
        const front: Front = { of: of.map((k) => names.indexOf(k)), parts: names.map((k) => parts[k]), corner: upWater, shut, ways: f.ways, board: f.board + (land ? '.' : '#') };
        const key = `${front.of.join('')}|${front.parts.map((x) => (x.land ? `${x.size}:${x.num}` : 'w')).join()}|${Number(c < cols - 1 && front.corner)}${Number(shut)}`;
        const old = next.get(key);
        if (old) old.ways += front.ways;
        else next.set(key, front);
      }
    now = next;
  }
  let ways = 0;
  let board = '';
  for (const f of now.values()) {
    const water = f.parts.filter((x) => !x.land).length;
    if (water > 1 || (water === 1 && f.shut) || f.parts.some((x) => x.land && x.size !== x.num)) continue;
    ways += f.ways;
    board = f.board;
  }
  return { ways, board };
}

const cellsIn = (text: string, cols: number) => [...text.matchAll(/R(\d+)C(\d+)/g)].map((m) => (Number(m[1]) - 1) * cols + Number(m[2]) - 1);

const puzzles = samplePuzzles('wing.nurikabe', PER_TIER);
const truth = new Map(
  puzzles.map((p) => {
    const b = read(p);
    return [p, solutions(b.rows, b.cols, b.n)];
  }),
);

describe('the row-by-row count itself', () => {
  it('agrees with small boards counted by hand', () => {
    const none = null;
    expect(solutions(2, 2, [2, none, none, none]).ways).toBe(2);
    expect(solutions(3, 3, [3, none, none, none, none, none, none, none, none]).ways).toBe(2);
    expect(solutions(3, 3, [none, none, none, none, 1, none, none, none, none])).toEqual({ ways: 1, board: '####.####' });
    expect(solutions(3, 3, [3, none, 1, none, none, none, none, none, none]).ways).toBe(0);
  });
});

describe('wing.nurikabe, solved from the printed numbers', () => {
  it('has puzzles at every tier', () => {
    for (const d of [1, 2, 3, 4]) expect(puzzles.filter((p) => p.difficulty === d).length).toBeGreaterThan(PER_TIER * 0.6);
  });

  it('every board has exactly one solution, and it is the marked one', () => {
    for (const p of puzzles) {
      const { ways, board } = truth.get(p)!;
      expect(ways, `${p.seed} tier ${p.difficulty}`).toBe(1);
      expect((p.answer as { solution: boolean[] }).solution.map((x) => (x ? '#' : '.')).join('')).toBe(board);
      expect(p.explanation.answer).toContain(`${[...board].filter((x) => x === '#').length} cells are `);
    }
  });

  it('every sentence of the explanation is true', () => {
    let checked = 0;
    for (const p of puzzles) {
      const { board } = truth.get(p)!;
      const { cols, n } = read(p);
      const it = p.interaction as { cellNoun?: string; board: { isle: string } };
      const [shade, isle] = [it.cellNoun!, it.board.isle];
      const is = (cells: number[], want: string, at: string) => {
        expect(cells.length, at).toBeGreaterThan(0);
        for (const c of cells) expect(board[c], at).toBe(want);
        checked++;
      };
      for (const s of p.explanation.steps.slice(1)) {
        const at = `${p.seed} tier ${p.difficulty}: ${s}`;
        // every "the 3 in R1C2" is on the board
        for (const m of s.matchAll(/[Tt]he (\d) in R(\d+)C(\d+)/g)) expect(n[(Number(m[2]) - 1) * cols + Number(m[3]) - 1], at).toBe(Number(m[1]));
        const what = /^What if (R\d+C\d+) (were part of|belonged to)/.exec(s);
        if (what) is(cellsIn(what[1], cols), what[2] === 'were part of' ? '.' : '#', at);
        // the verdicts, sentence by sentence and after every "so"
        const verdict = s.slice(Math.max(s.lastIndexOf('So '), s.lastIndexOf(', so '), s.lastIndexOf(': '), s.lastIndexOf('not: '), 0));
        let from = 0;
        // "so they are part of the water" is about the cells named before
        let some = /(?:it is|they are|they are all) part of the \w+\.$/.test(s);
        if (some) is(cellsIn(s, cols), '#', at);
        for (const v of some ? [] : verdict.matchAll(new RegExp(`(?:is|are) part of the ${shade}|belongs? to (?:an?|the) ${isle}s?`, 'g'))) {
          is(cellsIn(verdict.slice(from, v.index), cols), v[0].includes('part of') ? '#' : '.', at);
          from = v.index + v[0].length;
          some = true;
        }
        if (/what is left belongs to/.test(s)) is(cellsIn(verdict, cols), '.', at);
        else expect(some, at).toBe(true);
        const ways = /all of them (?:contain ([^t]+?))?(?: and )?(?:touch (.+?) from outside)?\. So/.exec(s);
        if (ways) {
          if (ways[1]) is(cellsIn(ways[1], cols), '.', at);
          if (ways[2]) is(cellsIn(ways[2], cols), '#', at);
        }
      }
    }
    expect(checked).toBeGreaterThan(puzzles.length * 5);
  });

  it('hints: a method, a place, and the truth about one cell', () => {
    for (const p of puzzles) {
      const { board } = truth.get(p)!;
      const { cols } = read(p);
      expect(cellsIn(p.hints[0], cols), p.seed).toEqual([]);
      expect(p.hints[1], p.seed).toMatch(/\? \(R2C3 is row 2, column 3\.\)$/);
      expect(p.hints[1], p.seed).not.toMatch(/ (is|are) part of| belongs to/);
      const m = /^(R\d+C\d+) (is part of the|belongs to an?) /.exec(p.hints[2])!;
      expect(board[cellsIn(m[1], cols)[0]], p.seed).toBe(m[2].startsWith('is') ? '#' : '.');
    }
  });

  it('what-ifs belong to tier 4, listing the ways of an island to tiers 3 and 4', () => {
    for (const p of puzzles) {
      const t = p.explanation.steps.join(' ');
      if (p.difficulty < 4) expect(t).not.toContain('What if');
      else expect(t).toContain('What if');
      if (p.difficulty < 3) expect(t).not.toMatch(/ways? left to complete/);
      if (p.difficulty === 3) expect(t).toMatch(/ways? left to complete/);
      if (p.difficulty === 1) expect(t).not.toMatch(/No number can reach|fall into two parts/);
      if (p.difficulty === 2) expect(t).toMatch(/No number can reach|fall into two parts/);
    }
  });
});
