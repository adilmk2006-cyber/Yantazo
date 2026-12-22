/**
 * Hand-checked fixtures for W8 `wing.onestroke`. The counts in the comments
 * were made by hand from the drawings; the rule (odd points) and the search
 * (tracing strokes line by line) must both agree with them.
 */
import { describe, expect, it } from 'vitest';
import { FIGURES } from '../../content/onestroke';
import type { Graph } from '../../curios/graph';
import { degreesOf, oddPoints, searchStrokes, strokeKind, traceStroke, withEdge, withoutEdge } from '../../curios/graph';

const fig = (id: string): Graph => {
  const f = FIGURES.find((x) => x.id === id)!;
  return { n: f.points.length, edges: f.lines };
};

describe('drawings', () => {
  it('the house: the two bottom corners have 3 lines, so the stroke runs from one to the other', () => {
    // points: 0 bottom-left, 1 bottom-right, 2 top-right, 3 top-left, 4 roof, 5 centre
    // bottom-left: bottom, left wall, diagonal = 3; top corners: wall, top, diagonal, roof = 4; roof 2; centre 4
    const g = fig('house');
    expect(degreesOf(g)).toEqual([3, 3, 4, 4, 2, 4]);
    expect(strokeKind(g)).toBe('path');
    expect(searchStrokes(g)).toEqual({ starts: [0, 1], closed: false });
  });

  it('the closed envelope: four corners with 3 lines each — impossible', () => {
    const g = fig('envelope');
    expect(degreesOf(g)).toEqual([3, 3, 3, 3, 4]);
    expect(strokeKind(g)).toBe('none');
    expect(searchStrokes(g).starts).toEqual([]);
  });

  it('the open envelope: the flap makes the top corners even, so it is possible from the bottom corners', () => {
    const g = fig('open-envelope');
    expect(oddPoints(g)).toEqual([0, 1]);
    expect(searchStrokes(g).starts).toEqual([0, 1]);
  });

  it('the star outline: every corner has 2 lines — a closed tour from anywhere', () => {
    const g = fig('star');
    expect(degreesOf(g).every((d) => d === 2)).toBe(true);
    const s = searchStrokes(g);
    expect(s.closed).toBe(true);
    expect(s.starts).toHaveLength(10);
  });

  it('the wheel: six rim points with 3 lines and a hub with 6 — six odd points, impossible', () => {
    const g = fig('wheel');
    expect(degreesOf(g)).toEqual([3, 3, 3, 3, 3, 3, 6]);
    expect(searchStrokes(g).starts).toEqual([]);
  });

  it('a traced stroke uses every line exactly once', () => {
    const g = fig('house');
    const t = traceStroke(g, 0)!;
    expect([...t.lines].sort((a, b) => a - b)).toEqual(g.edges.map((_, i) => i));
    expect(t.points[0]).toBe(0);
    expect(t.points[t.points.length - 1]).toBe(1);
  });
});

describe('the seven bridges of Königsberg', () => {
  // regions: 0 north bank, 1 south bank, 2 the Kneiphof island, 3 the eastern island
  // bridges: two north–island, two south–island, island–east, north–east, south–east
  const konigsberg: Graph = {
    n: 4,
    edges: [
      [0, 2],
      [0, 2],
      [1, 2],
      [1, 2],
      [2, 3],
      [0, 3],
      [1, 3],
    ],
  };

  it('every piece of land has an odd number of bridges (3, 3, 5, 3), so no walk crosses each once', () => {
    expect(degreesOf(konigsberg)).toEqual([3, 3, 5, 3]);
    expect(strokeKind(konigsberg)).toBe('none');
    expect(searchStrokes(konigsberg).starts).toEqual([]);
  });

  it('taking down any one bridge leaves exactly two odd pieces of land, and then a walk exists', () => {
    // each bridge joins two odd regions; removing it makes both even
    for (let e = 0; e < 7; e++) {
      const g = withoutEdge(konigsberg, e);
      expect(oddPoints(g)).toHaveLength(2);
      expect(searchStrokes(g).starts).toEqual(oddPoints(g));
    }
  });

  it('a new bridge between the two banks also works: the walk then runs between the islands', () => {
    const g = withEdge(konigsberg, 0, 1);
    expect(oddPoints(g)).toEqual([2, 3]);
    expect(searchStrokes(g).starts).toEqual([2, 3]);
  });
});
