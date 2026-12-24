/**
 * Geometry for the practice-profile radar chart (Phase 5), kept apart from
 * the component so the layout can be tested: axis angles, value points, ring
 * radii and label boxes (estimated text extents, used to check that labels
 * never overlap or leave the drawing, even with all 12 axes on a phone).
 */
export const VIEW = { w: 360, h: 320, cx: 180, cy: 160, r: 100 };
export const LABEL_FONT = 13;
export const LABEL_GAP = 16;
export const RINGS = [25, 50, 75, 100];
/** Average glyph width as a share of the font size (a deliberately generous estimate). */
const GLYPH = 0.62;

export const angleOf = (i: number, n: number) => -Math.PI / 2 + (2 * Math.PI * i) / n;

/** The point at `value` (0–100) on axis i of n. */
export function pointAt(i: number, n: number, value: number): [number, number] {
  const a = angleOf(i, n);
  const k = (VIEW.r * Math.max(0, Math.min(100, value))) / 100;
  return [VIEW.cx + k * Math.cos(a), VIEW.cy + k * Math.sin(a)];
}

export interface LabelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface AxisLabelLayout {
  text: string;
  /** Text anchor point and alignment. */
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
  box: LabelBox;
}

/** Places a label outside the end of axis i; text is drawn with its baseline at y. */
export function labelLayout(text: string, i: number, n: number): AxisLabelLayout {
  const a = angleOf(i, n);
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const rr = VIEW.r + LABEL_GAP;
  const ax = VIEW.cx + rr * cos;
  const ay = VIEW.cy + rr * sin;
  const anchor: AxisLabelLayout['anchor'] = Math.abs(cos) < 0.26 ? 'middle' : cos > 0 ? 'start' : 'end';
  const w = text.length * GLYPH * LABEL_FONT;
  const h = LABEL_FONT;
  // baseline: above the end point at the top, below it at the bottom, centred at the sides
  const y = sin < -0.26 ? ay - 2 : sin > 0.26 ? ay + h : ay + h * 0.35;
  const left = anchor === 'start' ? ax : anchor === 'end' ? ax - w : ax - w / 2;
  return { text, x: ax, y, anchor, box: { x: left, y: y - h * 0.85, w, h } };
}

export const overlaps = (a: LabelBox, b: LabelBox) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export const inside = (a: LabelBox) => a.x >= 0 && a.y >= 0 && a.x + a.w <= VIEW.w && a.y + a.h <= VIEW.h;
