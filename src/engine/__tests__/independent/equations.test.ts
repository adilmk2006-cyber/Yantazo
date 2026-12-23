/**
 * Independent ground truth for `fluid.equations` (v2): every displayed line
 * is read and evaluated with this file's own parser (× before + and −,
 * brackets), both sides of balance lines included. Values 1–30 are tried for
 * every symbol by backtracking (a line is checked once all its symbols have
 * values); the lines must allow exactly one assignment, and the answer must
 * be the last line's value — or, for balances, the asked shape's weight.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(10, Math.round(Number(process.env.MV_SEEDS ?? 40) / 4));

function evaluate(tokens: string[], val: (s: string) => number): number {
  let i = 0;
  const factor = (): number => {
    const t = tokens[i++];
    if (t === '(') {
      const v = sum();
      i++;
      return v;
    }
    return t.startsWith('sym:') ? val(t.slice(4)) : Number(t);
  };
  const product = (): number => {
    let v = factor();
    while (tokens[i] === '×') (i++, (v *= factor()));
    return v;
  };
  const sum = (): number => {
    let v = product();
    while (tokens[i] === '+' || tokens[i] === '−') v = tokens[i++] === '+' ? v + product() : v - product();
    return v;
  };
  return sum();
}

function check(p: Puzzle) {
  const block = p.display.blocks.find((b) => b.type === 'equations');
  if (!block || block.type !== 'equations') throw new Error('no equations');
  const balance = /balanced scale|scales in balance/.test(p.prompt);
  const lines = balance ? block.lines : block.lines.slice(0, -1);
  const syms = [
    ...new Set(
      block.lines
        .flat()
        .filter((t) => t.startsWith('sym:'))
        .map((t) => t.slice(4)),
    ),
  ];
  const symsOf = (line: string[]) => new Set(line.filter((t) => t.startsWith('sym:')).map((t) => t.slice(4)));
  const sols: Record<string, number>[] = [];
  const assign: Record<string, number> = {};
  const rec = (k: number) => {
    if (sols.length > 1) return;
    for (const line of lines) {
      const needed = symsOf(line);
      if ([...needed].every((s) => s in assign) && [...needed].some((s) => s === syms[k - 1])) {
        const eq = line.indexOf('=');
        if (evaluate(line.slice(0, eq), (s) => assign[s]) !== evaluate(line.slice(eq + 1), (s) => assign[s])) return;
      }
    }
    if (k === syms.length) {
      sols.push({ ...assign });
      return;
    }
    for (let v = 1; v <= 30; v++) {
      assign[syms[k]] = v;
      rec(k + 1);
    }
    delete assign[syms[k]];
  };
  rec(0);
  expect(sols.length, p.id).toBe(1);
  const sol = sols[0];
  if (/different whole number/.test(p.prompt)) expect(new Set(Object.values(sol)).size).toBe(syms.length);
  if (p.answer.type !== 'number') throw new Error('unexpected');
  if (balance) {
    const asked = /What does a (\w[\w-]*) weigh\?$/.exec(p.prompt)![1];
    const sym = syms.find((s) => p.explanation.rule.includes(`${asked} = ${sol[s]}`) && block.lines.some((l) => l.includes(`sym:${s}`)));
    expect(sym, `${p.id}: the asked shape's weight`).toBeDefined();
    expect(p.answer.value).toBe(sol[sym!]);
  } else {
    const last = block.lines[block.lines.length - 1];
    expect(last.slice(-2)).toEqual(['=', '?']);
    expect(p.answer.value).toBe(evaluate(last.slice(0, -2), (s) => sol[s]));
  }
}

describe('fluid.equations — independent check', () => {
  const puzzles = samplePuzzles('fluid.equations', PER_TIER, 'ind-eq');
  it('samples every tier, balances and a two-digit symbol', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    expect(puzzles.some((p) => /balanced scale|scales in balance/.test(p.prompt))).toBe(true);
    expect(puzzles.some((p) => /worth more than 12/.test(p.prompt))).toBe(true);
  });
  for (const p of puzzles) it(`${p.id}: one solution, and the answer follows`, () => check(p));
});
