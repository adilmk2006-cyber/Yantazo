/**
 * Independent ground truth for G5 (`game.knowledge`): the candidates are
 * read from the table and each line of dialogue is turned back into its
 * meaning from its words. Knowledge is modelled with this file's own
 * counting: a person knows when their part matches one candidate still
 * possible. Each wrong option's reason must name the line that rules it out.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(10, Math.round(Number(process.env.MV_SEEDS ?? 40) / 4));

function check(p: Puzzle) {
  const tbl = p.display.blocks[0] as { rows: string[][] };
  const cands = tbl.rows.flatMap(([f, ss]) => ss.split(', ').map((s) => [f, s] as [string, string]));
  const lines = (p.display.blocks[1] as { items: string[] }).items;
  const names = [...new Set(lines.map((l) => l.split(':')[0]))];
  // who is told the first part: the name the intro pairs with "only the month/day/suit"
  const firstHolder = /(?:tells|is told only) (\w+) only|(\w+) is told only its suit|tells (\w+) only the (?:month|day)/.exec(p.prompt);
  const P = firstHolder ? firstHolder.slice(1).find(Boolean)! : names[0];
  const partOf = (who: string) => (who === P ? 0 : 1);
  let W = cands;
  const outLine = new Map<string, number>();
  lines.forEach((l, i) => {
    const who = partOf(l.split(':')[0]);
    const other = who === 0 ? 1 : 0;
    const text = l.slice(l.indexOf(':') + 2);
    const count = (side: number, v: string, ws: [string, string][]) => ws.filter((c) => c[side] === v).length;
    const keep = W.filter((c) => {
      const mine = count(who, c[who], W);
      if (/but I know \w+ doesn’t know either/.test(text)) return mine > 1 && W.filter((x) => x[who] === c[who]).every((x) => count(other, x[other], W) > 1);
      if (/don’t know/.test(text)) return mine > 1;
      if (/know/.test(text)) return mine === 1;
      throw new Error(`cannot read: ${text}`);
    });
    for (const c of W) if (!keep.includes(c)) outLine.set(c.join('|'), i + 1);
    W = keep;
  });
  expect(W.length).toBe(1);
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  const correct = p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text!;
  expect(correct).toContain(W[0][0]);
  expect(correct).toContain(W[0][1]);
  for (const c of p.interaction.choices) {
    if (c.text === correct) continue;
    const cand = cands.find((x) => c.text!.includes(x[0]) && new RegExp(`(^|\\s)${x[1].replace('.', '\\.')}(\\s|$)`).test(c.text!))!;
    const reason = p.explanation.alternatives.find((a) => a.choiceId === c.id)!.reason;
    expect(reason).toMatch(new RegExp(`^Ruled out by line ${outLine.get(cand.join('|'))}:`));
  }
}

describe('game.knowledge — independent check', () => {
  const puzzles = samplePuzzles('game.knowledge', PER_TIER, 'ind-know');
  it('samples every tier and skin', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    expect(new Set(puzzles.map((p) => /birthday|meeting|card/.exec(p.prompt)![0])).size).toBe(3);
  });
  for (const p of puzzles) it(`${p.id}: the answer is right`, () => check(p));
});
