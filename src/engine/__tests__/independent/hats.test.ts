/**
 * Independent ground truth for G6 (`game.hats`): counts, layout, speaking
 * order and answers are read from the text (and, at tier 4, the hats from
 * the picture); every assignment is enumerated here and each answer applied
 * as a public announcement with this file's own idea of who sees whom.
 */
import { describe, expect, it } from 'vitest';
import type { HatsVisual, Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(10, Math.round(Number(process.env.MV_SEEDS ?? 40) / 4));

function check(p: Puzzle) {
  const v = (p.display.blocks[0] as { visual: HatsVisual }).visual;
  const names = v.people.map((x) => x.name);
  const n = names.length;
  const m = /There (?:is|are) (\d+) (\w+) hats? and (\d+) (\w+) hats?/.exec(p.prompt)!;
  const counts = [Number(m[1]), Number(m[3])];
  const colourNames = [m[2], m[4]];
  expect(colourNames).toEqual(v.colours.map((c) => c.name));
  const circle = /sit in a circle/.test(p.prompt);
  const canSee = (i: number, j: number) => (circle ? i !== j : j > i);
  const all: number[][] = [];
  for (let k = 0; k < 2 ** n; k++) {
    const w = Array.from({ length: n }, (_, i) => (k >> i) & 1);
    if (w.filter((x) => x === 0).length <= counts[0] && w.filter((x) => x === 1).length <= counts[1]) all.push(w);
  }
  const tell = (W: number[][], i: number, w: number[]) => new Set(W.filter((y) => y.every((c, j) => !canSee(i, j) || c === w[j])).map((y) => y[i])).size === 1;
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  const correct = p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text!;
  if (/What colour is (\w+)'s hat\?$/.test(p.prompt)) {
    const target = names.indexOf(/What colour is (\w+)'s hat\?$/.exec(p.prompt)![1]);
    let W = all;
    for (const l of (p.display.blocks[1] as { items: string[] }).items) {
      const who = names.indexOf(l.split(':')[0]);
      const know = /I know/.test(l);
      W = W.filter((x) => tell(W, who, x) === know);
    }
    const cs = new Set(W.map((x) => x[target]));
    expect(cs.size).toBe(1);
    expect(correct.toLowerCase()).toBe(colourNames[[...cs][0]]);
    return;
  }
  const actual = v.people.map((x) => x.hat!);
  const order = /asked one at a time — (.+?) — whether/
    .exec(p.prompt)![1]
    .split(', then ')
    .map((x) => names.indexOf(x));
  let W = all;
  let first = 'Nobody can';
  for (const who of order) {
    if (tell(W, who, actual)) {
      first = names[who];
      break;
    }
    W = W.filter((x) => !tell(W, who, x));
  }
  expect(correct).toBe(first);
}

describe('game.hats — independent check', () => {
  const puzzles = samplePuzzles('game.hats', PER_TIER, 'ind-hat');
  it('samples every tier and both layouts', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    expect(puzzles.some((p) => /circle/.test(p.prompt)) && puzzles.some((p) => /in a line/.test(p.prompt))).toBe(true);
  });
  for (const p of puzzles) it(`${p.id}: the answer is right`, () => check(p));
});
