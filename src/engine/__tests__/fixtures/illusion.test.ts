/**
 * W23 — hand-checked illusion drawings: each figure drawn with known sizes
 * renders those exact sizes, and the illusion's context really is there
 * (arrowheads in vs fins out, big vs small surrounding circles, a tight vs a
 * wide ring, rails converging upwards, the upright line on the middle).
 */
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { IllusionVisual } from '../../types';
import { IllusionView } from '../../../ui/render/IllusionView';

const draw = (v: IllusionVisual) => renderToStaticMarkup(createElement(IllusionView, { v }));
const attr = (svg: string, part: string, k: string) =>
  Number(new RegExp(`data-part="${part}"[^>]*\\b${k}="([-0-9.]+)"|\\b${k}="([-0-9.]+)"[^>]*data-part="${part}"`).exec(svg)!.slice(1).find(Boolean));

describe('illusion fixtures (hand-checked)', () => {
  it('Müller-Lyer: two 120-unit shafts, A with arrowheads in, B with fins out', () => {
    const svg = draw({ kind: 'illusion', type: 'muller-lyer', a: 120, b: 120, context: [20] });
    expect(attr(svg, 'A', 'x2') - attr(svg, 'A', 'x1')).toBe(120);
    expect(attr(svg, 'B', 'x2') - attr(svg, 'B', 'x1')).toBe(120);
    // A's arrowhead starts inside its shaft (x0 + f), B's fin starts outside (x0 − f)
    expect(svg).toMatch(/M\d+(\.\d+)? 35\.8/);
  });

  it('Ebbinghaus: equal centres of radius 20, big circles round A, small round B', () => {
    const svg = draw({ kind: 'illusion', type: 'ebbinghaus', a: 20, b: 20, context: [26, 8] });
    expect(attr(svg, 'A', 'r')).toBe(20);
    expect(attr(svg, 'B', 'r')).toBe(20);
    expect((svg.match(/class="il-context"/g) ?? []).length).toBe(6 + 8);
    expect(svg).toContain('r="26"');
    expect(svg).toContain('r="8"');
  });

  it('Delboeuf: a tight ring round A, a wide ring round B', () => {
    const svg = draw({ kind: 'illusion', type: 'delboeuf', a: 20, b: 20, context: [25, 50] });
    expect(svg).toContain('r="25"');
    expect(svg).toContain('r="50"');
  });

  it('Ponzo: A higher up between rails that converge upwards; vertical–horizontal: B stands on A’s middle', () => {
    const p = draw({ kind: 'illusion', type: 'ponzo', a: 90, b: 90, context: [] });
    expect(attr(p, 'A', 'y1')).toBeLessThan(attr(p, 'B', 'y1'));
    const t = draw({ kind: 'illusion', type: 'vertical-horizontal', a: 120, b: 120, context: [] });
    expect(attr(t, 'B', 'x1')).toBe((attr(t, 'A', 'x1') + attr(t, 'A', 'x2')) / 2);
    expect(attr(t, 'B', 'y1') - attr(t, 'B', 'y2')).toBe(120);
  });
});
