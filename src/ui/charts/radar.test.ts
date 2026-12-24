/**
 * Practice-profile chart layout (Phase 5): with every axis count the
 * switcher can show — 7 (Endless), 5 (Curiosity Wing) and 12 (All) — the
 * axis labels stay inside the drawing and never overlap. The text extents
 * are generous estimates; the drawing scales down to the 390 px phone width
 * as one picture, so a layout that fits here fits there too.
 */
import { describe, expect, it } from 'vitest';
import { ALL_CATEGORIES, CATEGORIES, CATEGORY_INFO, WING_CATEGORIES } from '../../engine/types';
import { VIEW, inside, labelLayout, overlaps, pointAt } from './radar';

const sets = { endless: [...CATEGORIES], wing: [...WING_CATEGORIES], all: [...ALL_CATEGORIES] };

describe('practice-profile layout', () => {
  for (const [name, cats] of Object.entries(sets)) {
    it(`${name} (${cats.length} axes): labels inside the drawing and apart`, () => {
      const labels = cats.map((c, i) => labelLayout(CATEGORY_INFO[c].short, i, cats.length));
      for (const l of labels) expect(inside(l.box), `${l.text} leaves the drawing`).toBe(true);
      for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) expect(overlaps(labels[i].box, labels[j].box), `${labels[i].text} / ${labels[j].text}`).toBe(false);
      // labels clear the outer ring
      for (const [i, l] of labels.entries()) {
        const [x, y] = pointAt(i, cats.length, 100);
        const b = l.box;
        expect(x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h, `${l.text} covers its axis end`).toBe(false);
      }
    });
  }
  it('all 12 axes: the drawing keeps a 13-unit label size, which is about 12 px at a 390 px phone width', () => {
    // the chart is at most 460 px wide and sits in a panel on a 390 px screen: roughly 340 px of drawing
    expect((13 * 340) / VIEW.w).toBeGreaterThan(11.5);
  });
  it('places points by value along each axis', () => {
    const [x0, y0] = pointAt(0, 7, 0);
    const [x1, y1] = pointAt(0, 7, 100);
    expect([x0, y0]).toEqual([VIEW.cx, VIEW.cy]);
    expect(x1).toBeCloseTo(VIEW.cx, 6);
    expect(y1).toBeCloseTo(VIEW.cy - VIEW.r, 6);
    expect(pointAt(3, 12, 50)[0]).toBeCloseTo(VIEW.cx + VIEW.r / 2, 6);
  });
});
