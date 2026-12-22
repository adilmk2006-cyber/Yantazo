/**
 * W7 — an original glyph alphabet for symbol substitution. Each glyph is a
 * few strokes in a 20 × 20 box (drawn with round caps), plus optional dots,
 * and a short name that screen readers announce in place of the shape.
 * The names are all different, so a spoken message keeps the cipher intact.
 */
export interface Glyph {
  id: string;
  name: string;
  /** Stroke path in a 20 × 20 box. */
  d: string;
  /** Filled dots (cx, cy). */
  dots?: [number, number][];
}

export const GLYPHS: readonly Glyph[] = [
  { id: 'g0', name: 'ring', d: 'M10 3a7 7 0 1 0 0.01 0' },
  { id: 'g1', name: 'dotted ring', d: 'M10 3a7 7 0 1 0 0.01 0', dots: [[10, 10]] },
  { id: 'g2', name: 'box', d: 'M4 4H16V16H4Z' },
  { id: 'g3', name: 'dotted box', d: 'M4 4H16V16H4Z', dots: [[10, 10]] },
  { id: 'g4', name: 'triangle', d: 'M10 3L17 16H3Z' },
  { id: 'g5', name: 'down triangle', d: 'M3 4H17L10 17Z' },
  { id: 'g6', name: 'plus', d: 'M10 3V17M3 10H17' },
  { id: 'g7', name: 'cross', d: 'M4 4L16 16M16 4L4 16' },
  { id: 'g8', name: 'equals sign', d: 'M3 7H17M3 13H17' },
  { id: 'g9', name: 'fence', d: 'M5 3V17M10 3V17M15 3V17' },
  { id: 'g10', name: 'up arrow', d: 'M10 17V3M5 8L10 3L15 8' },
  { id: 'g11', name: 'right arrow', d: 'M3 10H17M12 5L17 10L12 15' },
  { id: 'g12', name: 'hook', d: 'M13 3V12A4 4 0 0 1 5 12' },
  { id: 'g13', name: 'moon', d: 'M13 3A7 7 0 1 0 13 17A5.5 5.5 0 0 1 13 3Z' },
  { id: 'g14', name: 'wave', d: 'M2 10Q5.5 4 9 10T16 10T19 8' },
  { id: 'g15', name: 'zigzag', d: 'M3 14L7 6L11 14L15 6L17 10' },
  { id: 'g16', name: 'fork', d: 'M10 17V9M4 3V9H16V3M10 3V9' },
  { id: 'g17', name: 'arch', d: 'M4 17V9A6 6 0 0 1 16 9V17' },
  { id: 'g18', name: 'cup', d: 'M4 3V15H16V3' },
  { id: 'g19', name: 'corner', d: 'M4 3V16H17' },
  { id: 'g20', name: 'staircase', d: 'M3 17H8V11H13V5H17' },
  { id: 'g21', name: 'diamond', d: 'M10 2L18 10L10 18L2 10Z' },
  { id: 'g22', name: 'eye', d: 'M2 10Q10 2 18 10Q10 18 2 10Z', dots: [[10, 10]] },
  { id: 'g23', name: 'bow tie', d: 'M3 4L17 16V4L3 16Z' },
  { id: 'g24', name: 'star', d: 'M10 2L12.4 7.6L18 8.2L13.8 12L15 17.6L10 14.8L5 17.6L6.2 12L2 8.2L7.6 7.6Z' },
  { id: 'g25', name: 'dot pair', d: '', dots: [[6, 10], [14, 10]] },
];

export const GLYPH_BY_ID: ReadonlyMap<string, Glyph> = new Map(GLYPHS.map((g) => [g.id, g]));
