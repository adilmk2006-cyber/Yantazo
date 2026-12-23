/**
 * Independent ground truth for E5 (`visual.embedded`): the target and every
 * option are rendered through the real picture component, the drawn lines
 * are read back from the SVG, and the target is turned (90° or 60° steps)
 * and slid over each option in pixel space. Exactly one option must contain
 * it, the marked one; the answer's highlighted lines must be the target's
 * size and lie on the marked figure.
 */
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Puzzle, Visual } from '../../types';
import { VisualView } from '../../../ui/render/VisualView';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(10, Math.round(Number(process.env.MV_SEEDS ?? 40) / 4));
type L = [number, number, number, number];

function drawn(v: Visual, cls: 'lt-seg' | 'lt-hl'): L[] {
  const svg = renderToStaticMarkup(createElement(VisualView, { v }));
  return [...svg.matchAll(new RegExp(`<line x1="([-\\d.]+)" y1="([-\\d.]+)" x2="([-\\d.]+)" y2="([-\\d.]+)" class="${cls}"`, 'g'))].map((m) => [1, 2, 3, 4].map((i) => Number(m[i])) as L);
}
const r = (x: number) => Math.round(x * 100) / 100 + 0;
const key = (x1: number, y1: number, x2: number, y2: number) => {
  const a = `${r(x1)},${r(y1)}`;
  const b = `${r(x2)},${r(y2)}`;
  return a < b ? `${a}|${b}` : `${b}|${a}`;
};
function contains(target: L[], fig: L[], step: number): boolean {
  const lines = new Set(fig.map((l) => key(...l)));
  const pts = fig.flatMap((l) => [
    [l[0], l[1]],
    [l[2], l[3]],
  ]);
  for (let k = 0; k < Math.round((2 * Math.PI) / step); k++) {
    const c = Math.cos(k * step);
    const s = Math.sin(k * step);
    const t = target.map(([x1, y1, x2, y2]) => [x1 * c - y1 * s, x1 * s + y1 * c, x2 * c - y2 * s, x2 * s + y2 * c]);
    for (const [px, py] of pts) {
      const dx = px - t[0][0];
      const dy = py - t[0][1];
      if (t.every(([x1, y1, x2, y2]) => lines.has(key(x1 + dx, y1 + dy, x2 + dx, y2 + dy)))) return true;
    }
  }
  return false;
}

function check(p: Puzzle) {
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  const targetV = (p.display.blocks[0] as { visual: Visual }).visual;
  const step = /quarter turns/.test(p.prompt) ? Math.PI / 2 : Math.PI / 3;
  expect(p.prompt).toMatch(/not flipped over/);
  const target = drawn(targetV, 'lt-seg');
  expect(target.length).toBeGreaterThan(2);
  const figs = p.interaction.choices.map((c) => drawn(c.visual!, 'lt-seg'));
  expect(new Set(figs.map((f) => f.length)).size).toBe(1); // same number of lines in every option
  const ok = figs.map((f) => contains(target, f, step));
  expect(ok.filter(Boolean).length).toBe(1);
  const ci = p.interaction.choices.findIndex((c) => c.id === (p.answer as { correct: string }).correct);
  expect(ok[ci]).toBe(true);
  // a reason that claims a mirror image must be true: the flipped shape is there
  const flipped = target.map(([x1, y1, x2, y2]) => [-x1, y1, -x2, y2] as L);
  p.interaction.choices.forEach((c, i) => {
    const reason = p.explanation.alternatives.find((a) => a.choiceId === c.id)?.reason ?? '';
    if (/mirror image/.test(reason)) expect(contains(flipped, figs[i], step)).toBe(true);
  });
  const hl = drawn(p.explanation.answerVisual!, 'lt-hl');
  expect(hl.length).toBe(target.length);
  const lines = new Set(figs[ci].map((l) => key(...l)));
  for (const l of hl) expect(lines.has(key(...l))).toBe(true);
  expect(contains(target, hl, step)).toBe(true);
}

describe('visual.embedded — independent check', () => {
  const puzzles = samplePuzzles('visual.embedded', PER_TIER, 'ind-emb');
  it('samples every tier and both lattices', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    expect(puzzles.some((p) => /60°/.test(p.prompt)) && puzzles.some((p) => /quarter turns/.test(p.prompt))).toBe(true);
    // mirror images are the classic trap: some puzzles must offer one
    expect(puzzles.filter((p) => p.explanation.alternatives.some((a) => /mirror image/.test(a.reason))).length).toBeGreaterThan(puzzles.length / 4);
  });
  for (const p of puzzles) it(`${p.id}: exactly the marked figure hides the shape`, () => check(p));
});
