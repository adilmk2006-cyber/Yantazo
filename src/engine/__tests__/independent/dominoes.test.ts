/**
 * Independent ground truth for W22 (`wing.dominoes`): the board is read
 * from the picture and tilings are COUNTED with a row-by-row profile method
 * (each row's squares already covered from above, as a bitmask) — no
 * colours, no matching, no backtracking search. The colour counts in every
 * option and step are re-counted.
 */
import { describe, expect, it } from 'vitest';
import type { BoardVisual, Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(12, Math.round(Number(process.env.MV_SEEDS ?? 40) / 3));

function countTilings(rows: number, cols: number, removed: Set<number>): number {
  let dp = new Map<number, number>([[0, 1]]); // mask of squares in this row already filled from the row above
  for (let r = 0; r < rows; r++) {
    const next = new Map<number, number>();
    for (const [mask, ways] of dp) {
      // fill row r left to right; returns masks for row r+1
      const fill = (c: number, cur: number, down: number) => {
        if (c === cols) {
          next.set(down, (next.get(down) ?? 0) + ways);
          return;
        }
        const i = r * cols + c;
        if (removed.has(i)) {
          if (cur & (1 << c)) return; // a domino from above into a hole: impossible
          fill(c + 1, cur, down);
          return;
        }
        if (cur & (1 << c)) {
          fill(c + 1, cur, down);
          return;
        }
        // vertical domino down
        if (r + 1 < rows && !removed.has(i + cols)) fill(c + 1, cur | (1 << c), down | (1 << c));
        // horizontal domino right
        if (c + 1 < cols && !(cur & (1 << (c + 1))) && !removed.has(i + 1)) fill(c + 2, cur | (1 << c) | (1 << (c + 1)), down);
      };
      fill(0, mask, 0);
    }
    dp = next;
  }
  return dp.get(0) ?? 0;
}

function check(p: Puzzle) {
  const v = (p.display.blocks[0] as { visual: BoardVisual }).visual;
  const removed = new Set(v.removed);
  const dark = Array.from({ length: v.rows * v.cols }, (_, i) => i).filter((i) => !removed.has(i) && (Math.floor(i / v.cols) + (i % v.cols)) % 2 === 1).length;
  const light = v.rows * v.cols - removed.size - dark;
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  const correct = p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text!;
  if (/Which one square could you also remove/.test(p.prompt)) {
    for (const c of p.interaction.choices) {
      const i = (v.rows - Number(c.text!.slice(1))) * v.cols + 'ABCDEFGHIJ'.indexOf(c.text![0]);
      expect(removed.has(i)).toBe(false);
      const n = countTilings(v.rows, v.cols, new Set([...removed, i]));
      expect(n > 0, c.text!).toBe(c.text === correct);
    }
    return;
  }
  const n = countTilings(v.rows, v.cols, removed);
  expect(p.explanation.steps[0]).toBe(`${dark} shaded and ${light} white squares remain.`);
  const want = n > 0 ? 'Yes' : dark > light ? 'No — there are more shaded' : light > dark ? 'No — there are more white' : 'No — the colours balance';
  expect(correct.startsWith(want), `${correct} (tilings ${n})`).toBe(true);
  if (n > 0) {
    // the drawn covering really covers every remaining square once
    const ans = p.explanation.answerVisual as BoardVisual;
    const seen = new Set<number>();
    for (const [a, b] of ans.dominoes!) {
      expect(Math.abs(a - b) === 1 || Math.abs(a - b) === v.cols).toBe(true);
      for (const x of [a, b]) {
        expect(removed.has(x) || seen.has(x)).toBe(false);
        seen.add(x);
      }
    }
    expect(seen.size).toBe(v.rows * v.cols - removed.size);
  }
}

describe('wing.dominoes — independent check', () => {
  const puzzles = samplePuzzles('wing.dominoes', PER_TIER, 'ind-dom');
  it('samples every tier and verdict', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    const verdicts = puzzles.map((p) =>
      p.interaction.type === 'choice' && p.answer.type === 'choice' ? p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text! : '',
    );
    for (const re of [/^Yes/, /more shaded/, /more white/, /colours balance/])
      expect(
        verdicts.some((t) => re.test(t)),
        String(re),
      ).toBe(true);
    expect(puzzles.some((p) => /Which one square/.test(p.prompt))).toBe(true);
    expect(puzzles.some((p) => /chessboard/.test(p.prompt))).toBe(true);
  });
  for (const p of puzzles) it(`${p.id}: the answer is right`, () => check(p));
});
