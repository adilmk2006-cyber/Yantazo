/**
 * Independent ground truth for W18 (`wing.words`). The word list is data
 * from the dictionary (without capitalised names); the square is read from
 * the picture, and every completion found by this file's own loops.
 */
import { describe, expect, it } from 'vitest';
import type { NumGridVisual, Puzzle } from '../../types';
import { dictionary } from '../../content/dictionary';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(12, Math.round(Number(process.env.MV_SEEDS ?? 40) / 3));
const NAMES = /^(january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?$/;
const d = dictionary();
const heads = new Set(d.heads);
const WORDS = new Set([...d.all].filter((w) => /^[a-z]+$/.test(w) && w !== 'i' && (!NAMES.test(w) || heads.has(w) || d.baseOf.has(w))));
const back = (w: string) => w.split('').reverse().join('');

function check(p: Puzzle) {
  const ans =
    p.interaction.type === 'choice' && p.answer.type === 'choice'
      ? p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text!.toLowerCase()
      : p.answer.type === 'text'
        ? p.answer.canonical.toLowerCase()
        : '';
  const vis = p.display.blocks.find((b) => b.type === 'visual');
  if (vis && vis.type === 'visual' && vis.visual.kind === 'numgrid') {
    const g = vis.visual as NumGridVisual;
    const n = g.rows;
    const cell = (r: number, c: number) => g.values[r * n + c];
    // blank rows are the missing words; every other cell is shown
    const missing = Array.from({ length: n }, (_, i) => i).filter((i) => Array.from({ length: n }, (_, j) => cell(i, j)).every((x) => x === '?'));
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) expect(cell(r, c) === '?', `cell ${r},${c}`).toBe(missing.includes(r));
    // the known rows read the same as their columns wherever both cells are shown
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (cell(r, c) !== '?' && cell(c, r) !== '?') expect(cell(r, c)).toBe(cell(c, r));
    const words = [...WORDS].filter((w) => w.length === n);
    const fits = (m: number, w: string) => [...w].every((ch, j) => cell(j, m) === '?' || ch === cell(j, m)!.toLowerCase());
    if (missing.length === 1) {
      const found = words.filter((w) => fits(missing[0], w));
      expect(found).toEqual([ans]);
    } else {
      expect(missing.length).toBe(2);
      const [k, l] = missing;
      const found: string[] = [];
      for (const x of words) if (fits(k, x)) for (const y of words) if (fits(l, y) && x[l] === y[k]) found.push(`${x} and ${y}`);
      expect(found).toEqual([ans]);
    }
    return;
  }
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  const correct = p.answer.correct;
  if (/hid|tucked|hidden/.test(p.prompt)) {
    const hosts = (p.display.blocks[0] as { items: string[] }).items.map((x) => x.toLowerCase());
    expect(hosts.length).toBe(3);
    for (const c of p.interaction.choices)
      expect(
        hosts.every((h) => h.includes(c.text!.toLowerCase())),
        c.text!,
      ).toBe(c.id === correct);
    return;
  }
  const same = /same backwards|palindrome|either end/.test(p.prompt);
  for (const c of p.interaction.choices) {
    const x = c.text!.toLowerCase();
    const ok = same ? back(x) === x : back(x) !== x && WORDS.has(back(x));
    expect(ok, c.text!).toBe(c.id === correct);
  }
}

describe('wing.words — independent check', () => {
  const puzzles = samplePuzzles('wing.words', PER_TIER, 'ind-wrd');
  it('samples every tier and mode', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    for (const re of [
      /blank\. What|fills the blank row|row \d+ is blank, and/,
      /Which pair|Which two words/,
      /palindrome|same backwards|either end/,
      /different word|another real word|new word/,
      /hid|tucked|hidden/,
    ])
      expect(
        puzzles.some((p) => re.test(p.prompt)),
        String(re),
      ).toBe(true);
  });
  for (const p of puzzles) it(`${p.id}: the answer is right`, () => check(p));
});
