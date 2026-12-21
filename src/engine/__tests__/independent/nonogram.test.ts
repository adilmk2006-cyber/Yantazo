/**
 * Independent ground truth for W4 nonograms.
 *
 * Reads each generated puzzle the way the player sees it — the row and
 * column numbers on the interaction — and re-solves it with code written
 * here: every column's layouts listed outright, columns chosen left to right
 * while each row stays a possible prefix of its clue (the verifier goes by
 * rows; this goes by columns), never touching `hidden`. It re-checks that
 * tiers 1–3 fall to line logic with its own line enumeration, and that the
 * picture is only named after solving.
 */
import { describe, expect, it } from 'vitest';
import type { GridShadeInteraction } from '../../types';
import { samplePuzzles } from './helpers';

function layouts(clue: readonly number[], len: number): boolean[][] {
  if (!clue.length) return [new Array(len).fill(false)];
  const out: boolean[][] = [];
  const [first, ...rest] = clue;
  // every later block needs its own length plus one gap before it
  const restMin = rest.reduce((a, b) => a + b + 1, 0);
  for (let s = 0; s + first + restMin <= len; s++) {
    const head = [...new Array(s).fill(false), ...new Array(first).fill(true)];
    if (!rest.length) out.push([...head, ...new Array(len - head.length).fill(false)]);
    else for (const tail of layouts(rest, len - head.length - 1)) out.push([...head, false, ...tail]);
  }
  return out;
}

const runs = (xs: boolean[]) => xs.join(',').split('false').map((part) => part.split('true').length - 1).filter((n) => n > 0);

function solveByColumns(it: GridShadeInteraction, limit = 2): boolean[][] {
  const { rows, cols } = it;
  const colOptions = it.colClues.map((c) => layouts(c, rows));
  const chosen: boolean[][] = [];
  const out: boolean[][] = [];
  const rowPrefixOk = (r: number, upto: number) => {
    const got = runs(chosen.slice(0, upto).map((col) => col[r]));
    const clue = it.rowClues[r];
    const open = chosen[upto - 1][r];
    // finished runs must match; the last one may still be growing
    for (let k = 0; k < got.length; k++) {
      const last = k === got.length - 1;
      if (k >= clue.length) return false;
      if (last && open ? got[k] > clue[k] : got[k] !== clue[k]) return false;
    }
    return true;
  };
  const go = (c: number) => {
    if (out.length >= limit) return;
    if (c === cols) {
      if (it.rowClues.every((clue, r) => runs(chosen.map((col) => col[r])).join() === clue.join())) {
        out.push(Array.from({ length: rows * cols }, (_, i) => chosen[i % cols][Math.floor(i / cols)]));
      }
      return;
    }
    for (const col of colOptions[c]) {
      chosen.push(col);
      if (Array.from({ length: rows }, (_, r) => r).every((r) => rowPrefixOk(r, c + 1))) go(c + 1);
      chosen.pop();
    }
  };
  go(0);
  return out;
}

/** Line logic by explicit layouts: keep every layout that fits what is known, fix what they all agree on. */
function lineLogic(it: GridShadeInteraction): boolean {
  const { rows, cols } = it;
  const known: (boolean | null)[] = new Array(rows * cols).fill(null);
  const lines = [
    ...it.rowClues.map((clue, r) => ({ clue, cells: Array.from({ length: cols }, (_, c) => r * cols + c) })),
    ...it.colClues.map((clue, c) => ({ clue, cells: Array.from({ length: rows }, (_, r) => r * cols + c) })),
  ];
  const all = lines.map((l) => layouts(l.clue, l.cells.length));
  for (let changed = true; changed; ) {
    changed = false;
    lines.forEach((l, k) => {
      all[k] = all[k].filter((lay) => lay.every((v, p) => known[l.cells[p]] === null || known[l.cells[p]] === v));
      l.cells.forEach((i, p) => {
        if (known[i] !== null || !all[k].length) return;
        const v = all[k][0][p];
        if (all[k].every((lay) => lay[p] === v)) {
          known[i] = v;
          changed = true;
        }
      });
    });
  }
  return !known.includes(null);
}

const puzzles = samplePuzzles('wing.nonogram', 20);
const SIZE: Record<number, string[]> = { 1: ['5x5'], 2: ['7x7'], 3: ['10x10'], 4: ['12x12', '15x10'] };

describe('wing.nonogram re-solved from what the player sees', () => {
  it('samples every tier, with drawn and generated pictures', () => {
    expect(new Set(puzzles.map((p) => p.difficulty))).toEqual(new Set([1, 2, 3, 4]));
    const sources = new Set(puzzles.map((p) => p.fingerprint.features.find((f) => f.startsWith('source:'))));
    expect(sources.has('source:art')).toBe(true);
    expect(sources.has('source:shape') || sources.has('source:blob')).toBe(true);
  });

  it('has exactly one picture, and it is the answer', () => {
    for (const p of puzzles) {
      const it = p.interaction as GridShadeInteraction;
      const sols = solveByColumns(it);
      expect(sols.length, p.id).toBe(1);
      expect(sols[0], p.id).toEqual(p.answer.type === 'grid-shade' ? p.answer.solution : null);
    }
  });

  it('keeps its tier promises: size, and line logic alone for tiers 1–3', () => {
    for (const p of puzzles) {
      const it = p.interaction as GridShadeInteraction;
      expect(SIZE[p.difficulty], p.id).toContain(`${it.rows}x${it.cols}`);
      if (p.difficulty <= 3) expect(lineLogic(it), p.id).toBe(true);
    }
  });

  it('names the picture only after solving, and shows it', () => {
    for (const p of puzzles) {
      const m = p.explanation.answer.match(/^The picture is (an? |the )?(.+)\.$/);
      expect(m, p.id).not.toBeNull();
      const noun = m![2].toLowerCase();
      const before = [p.title, p.prompt, ...p.hints, ...p.display.blocks.flatMap((b) => (b.type === 'list' ? b.items : []))].join(' ').toLowerCase();
      expect(new RegExp(`\\b${noun}\\b`).test(before), `${p.id}: "${noun}" shown before solving`).toBe(false);
      const v = p.explanation.answerVisual;
      expect(v?.kind).toBe('pixels');
      if (v?.kind === 'pixels' && p.answer.type === 'grid-shade') {
        expect(v.cells).toEqual(p.answer.solution);
        expect(v.name).toBe(`${m![1] ?? ''}${m![2]}`);
      }
    }
  });
});
