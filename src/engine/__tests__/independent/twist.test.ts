/**
 * Independent ground truth for E2 (`logic.twist`): every arrangement of the
 * people is tried (at most 6! = 720), with this file's own meaning for each
 * kind of clue; each mode's condition is then checked for every option, and
 * exactly the marked option must satisfy it. The clue texts shown must name
 * the people their clue is about.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import type { ClueSpec } from '../../logic/positional';
import type { TwistHidden } from '../../generators/logic/twist';
import { samplePuzzles } from './helpers';
import { GENERATORS } from '../../generators';
import { buildPuzzle } from '../../registry';

const PER_TIER = Math.max(10, Math.round(Number(process.env.MV_SEEDS ?? 40) / 4));

function perms(m: number): number[][] {
  if (m === 0) return [[]];
  const out: number[][] = [];
  for (const p of perms(m - 1)) for (let i = 0; i <= p.length; i++) out.push([...p.slice(0, i), m - 1, ...p.slice(i)]);
  return out;
}

/** True when the clue holds; pos[person] = place (0 = first). */
function holds(c: ClueSpec, pos: number[], m: number): boolean {
  const [a, b, d] = c.items;
  const k = c.param ?? 0;
  switch (c.kind) {
    case 'at':
      return pos[a] === k;
    case 'notAt':
      return pos[a] !== k;
    case 'before':
      return pos[a] < pos[b];
    case 'justBefore':
      return pos[b] - pos[a] === 1;
    case 'adjacent':
      return Math.abs(pos[a] - pos[b]) === 1;
    case 'notAdjacent':
      return Math.abs(pos[a] - pos[b]) > 1;
    case 'gap':
      return Math.abs(pos[a] - pos[b]) === k + 1;
    case 'end':
      return pos[a] === 0 || pos[a] === m - 1;
    case 'notEnd':
      return pos[a] !== 0 && pos[a] !== m - 1;
    case 'between':
      return (pos[a] - pos[b]) * (pos[a] - pos[d]) < 0;
  }
  throw new Error(`unknown clue kind ${c.kind}`);
}

function check(p: Puzzle) {
  const h = p.hidden as unknown as TwistHidden;
  const all = perms(h.m);
  const fit = (specs: ClueSpec[]) => all.filter((pos) => specs.every((c) => holds(c, pos, h.m)));
  const same = (x: number[], y: number[]) => x.every((v, i) => v === y[i]);
  const qualifies = (i: number): boolean => {
    if (h.mode === 'redundant') return fit(h.clues.filter((_, j) => j !== i)).length === 1;
    if (h.mode === 'lie') {
      const f = fit(h.clues.filter((_, j) => j !== i));
      return f.length === 1 && !holds(h.clues[i], f[0], h.m);
    }
    if (h.mode === 'extra') return fit([...h.clues, h.offered[i][0]]).length === 1;
    if (h.mode === 'contradicts') return fit([...h.clues, h.offered[i][0]]).length === 0;
    const f = fit(h.offered[i]);
    return f.length === 1 && same(f[0], h.pos);
  };
  const q = h.offered.map((_, i) => qualifies(i));
  expect(q.filter(Boolean).length).toBe(1);
  expect(q[h.correct]).toBe(true);
  // mode-wide facts
  if (h.mode === 'lie') expect(fit(h.clues).length).toBe(0);
  if (h.mode === 'redundant') expect(fit(h.clues).map((x) => x.join())).toEqual([h.pos.join()]);
  if (h.mode === 'extra') expect(fit(h.clues).length).toBeGreaterThan(1);
  if (h.mode !== 'lie' && h.mode !== 'reverse') expect(fit(h.clues).some((x) => same(x, h.pos))).toBe(true);
  // the shown text: each clue names its people; the marked choice is the right option
  const shown = h.mode === 'reverse' ? [] : (p.display.blocks[0] as { items: string[] }).items;
  h.clues.forEach((c, i) => {
    for (const who of c.items) expect(shown[i]).toContain(h.names[who]);
  });
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  const text = p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text!;
  if (h.mode === 'lie' || h.mode === 'redundant') expect(text).toBe(`Clue ${h.correct + 1}`);
  else for (const c of h.offered[h.correct]) for (const who of c.items) expect(text).toContain(h.names[who]);
}

describe('logic.twist — independent check', () => {
  const puzzles = samplePuzzles('logic.twist', PER_TIER, 'ind-twist');
  it('samples every tier and every mode', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    expect(new Set(puzzles.map((p) => (p.hidden as unknown as TwistHidden).mode)).size).toBe(5);
  });
  for (const p of puzzles) it(`${p.id}: exactly the marked option qualifies`, () => check(p));

  it('reverse mode: the right clue set is not simply the one whose clues turn up most often among the options', () => {
    const def = GENERATORS.find((g) => g.id === 'logic.twist')!;
    let n = 0;
    let hit = 0;
    for (let i = 0; i < 600 && n < 60; i++)
      for (const d of [3, 4] as const) {
        let p: Puzzle;
        try {
          p = buildPuzzle(def, `cue-${i}`, d);
        } catch {
          continue;
        }
        const h = p.hidden as unknown as TwistHidden;
        if (h.mode !== 'reverse') continue;
        const key = (c: ClueSpec) => `${c.kind}:${c.items.join(',')}:${c.param ?? ''}`;
        const freq = new Map<string, number>();
        for (const set of h.offered) for (const c of set) freq.set(key(c), (freq.get(key(c)) ?? 0) + 1);
        const score = h.offered.map((set) => set.reduce((a, c) => a + freq.get(key(c))!, 0));
        const best = Math.max(...score);
        n++;
        if (score.filter((x) => x === best).length === 1 && score[h.correct] === best) hit++;
      }
    expect(n).toBeGreaterThanOrEqual(40);
    expect(hit / n).toBeLessThan(0.35);
  });
});
