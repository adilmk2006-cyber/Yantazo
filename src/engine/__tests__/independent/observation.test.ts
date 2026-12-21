/**
 * Independent check for observation.location: the question's square (named
 * in text, outlined, or clicked) must be where the object was actually drawn
 * in the memorised scene, and every hint about its position must be true.
 */
import { describe, expect, it } from 'vitest';
import type { Figure, Glyph } from '../../types';
import { samplePuzzles } from './helpers';

const colLetter = (c: number) => String.fromCharCode(65 + c);

describe('observation.location, read back from the drawn scene', () => {
  it('the asked-about square holds the asked-about object, and positional hints are true', () => {
    const puzzles = samplePuzzles('observation.location', 60);
    expect(puzzles.length).toBeGreaterThan(150);
    for (const p of puzzles) {
      const mem = p.display.memorize?.blocks[0];
      if (!mem || mem.type !== 'visual' || mem.visual.kind !== 'figure') throw new Error('unexpected memorise block');
      const scene: Figure = mem.visual.figure;
      // grid size from the drawn grid lines: n + 1 vertical lines, borders included
      const vertical = (scene.lines ?? []).filter((l) => l.x1 === l.x2 && !l.dashed).length;
      const n = vertical - 1;
      const s = 100 / n;
      const cellOf = (g: Glyph) => Math.floor(g.y / s) * n + Math.floor(g.x / s);
      const same = (a: Glyph, b: Glyph) => a.shape === b.shape && a.shade === b.shade;
      let target: Glyph;
      let cell: number;
      if (p.interaction.type === 'cell') {
        const shown = p.display.blocks[0];
        if (shown.type !== 'visual' || shown.visual.kind !== 'figure') throw new Error('unexpected display');
        const wanted = shown.visual.figure.glyphs[0];
        const matches = scene.glyphs.filter((g) => same(g, wanted));
        expect(matches.length, `${p.id}: the object must be unique in the scene`).toBe(1);
        target = matches[0];
        cell = cellOf(target);
        expect(p.answer.type === 'cell' && p.answer.index, p.id).toBe(cell);
      } else {
        const shown = p.display.blocks[0];
        if (shown.type !== 'visual' || shown.visual.kind !== 'figure') throw new Error('unexpected display');
        const dashed = (shown.visual.figure.lines ?? []).filter((l) => l.dashed);
        const cx = dashed.reduce((a, l) => a + l.x1 + l.x2, 0) / (2 * dashed.length);
        const cy = dashed.reduce((a, l) => a + l.y1 + l.y2, 0) / (2 * dashed.length);
        cell = Math.floor(cy / s) * n + Math.floor(cx / s);
        const there = scene.glyphs.filter((g) => cellOf(g) === cell);
        expect(there.length, p.id).toBe(1);
        target = there[0];
        if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected shape');
        const good = p.interaction.choices.filter((c) => c.visual?.kind === 'figure' && same(c.visual.figure.glyphs[0], target));
        expect(good.map((c) => c.id), p.id).toEqual([p.answer.correct]);
      }
      // positional words in hints and explanation must match the drawing
      const col = cell % n;
      const row = Math.floor(cell / n);
      const text = [...p.hints, ...p.explanation.steps, p.explanation.answer].join(' ');
      for (const m of text.matchAll(/column ([A-Z])/g)) expect(m[1], p.id).toBe(colLetter(col));
      for (const m of text.matchAll(/row (\d+)/g)) expect(Number(m[1]), p.id).toBe(row + 1);
      if (/in the top half/.test(text)) expect(row + 0.5 < n / 2, `${p.id}: "top half" but row ${row + 1} of ${n}`).toBe(true);
      if (/in the bottom half/.test(text)) expect(row + 0.5 > n / 2, `${p.id}: "bottom half" but row ${row + 1} of ${n}`).toBe(true);
      if (/in the middle row/.test(text)) expect(row * 2 + 1, `${p.id}: "middle row" but row ${row + 1} of ${n}`).toBe(n);
    }
  });
});
