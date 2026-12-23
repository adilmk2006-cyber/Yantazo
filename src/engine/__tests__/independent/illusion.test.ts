/**
 * Independent ground truth for W23 (`wing.illusion`): every picture is
 * rendered to SVG markup and the two compared parts are MEASURED from their
 * drawn coordinates (line ends, circle radii) — the answer is then decided
 * from the drawing alone, with the 8% rule. Wording is checked never to claim
 * the puzzle measures perception or ability.
 */
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { IllusionVisual, Puzzle } from '../../types';
import { IllusionView } from '../../../ui/render/IllusionView';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(15, Math.round(Number(process.env.MV_SEEDS ?? 40) / 2));

function measure(markup: string, part: 'A' | 'B'): number {
  const tag = new RegExp(`<(line|circle)[^>]*data-part="${part}"[^>]*>`).exec(markup)![0];
  const num = (k: string) => Number(new RegExp(`\\b${k}="([-0-9.]+)"`).exec(tag)![1]);
  if (tag.startsWith('<circle')) return 2 * num('r');
  return Math.hypot(num('x2') - num('x1'), num('y2') - num('y1'));
}

function check(p: Puzzle) {
  const v = (p.display.blocks[0] as { visual: IllusionVisual }).visual;
  const svg = renderToStaticMarkup(createElement(IllusionView, { v }));
  const A = measure(svg, 'A');
  const B = measure(svg, 'B');
  const equal = Math.abs(A - B) < 1e-9;
  if (!equal) expect(Math.abs(A - B) / Math.min(A, B)).toBeGreaterThanOrEqual(0.08 - 1e-9);
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  const correct = p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text!;
  expect(correct).toMatch(equal ? /^They are/ : A > B ? / A is/ : / B is/);
  // the answer picture's rulers show the same sizes as drawn
  const ans = renderToStaticMarkup(createElement(IllusionView, { v: p.explanation.answerVisual as IllusionVisual }));
  expect(ans).toContain(`A: ${Math.round(A)}`);
  expect(ans).toContain(`B: ${Math.round(B)}`);
  // no claim to measure the player
  const words = [p.prompt, p.explanation.rule, ...p.explanation.steps, ...p.hints].join(' ');
  expect(words).not.toMatch(/\b(IQ|intelligence|ability score|cognitive score|your perception is)\b/i);
}

describe('wing.illusion — independent check', () => {
  const puzzles = samplePuzzles('wing.illusion', PER_TIER, 'ind-ill');
  it('samples every tier, figure and kind of answer', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    expect(new Set(puzzles.map((p) => (p.display.blocks[0] as { visual: IllusionVisual }).visual.type)).size).toBe(5);
    expect(puzzles.some((p) => p.explanation.answer.startsWith('They are'))).toBe(true);
  });
  for (const p of puzzles) it(`${p.id}: the answer matches the drawing`, () => check(p));
});
