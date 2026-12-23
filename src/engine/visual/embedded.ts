/**
 * E5 — embedded figures on a lattice.
 *
 * A figure is a set of unit segments between neighbouring lattice points.
 * Square lattice: points (i, j), segments to the right, down, and (when
 * diagonals are allowed) both diagonals of a cell; a turn is 90°. Triangular
 * lattice: axial points (q, r) — screen position (q + r/2, r·√3/2) — with
 * six directions; a turn is 60°. A target is embedded in a figure when some
 * turn and some shift of the target lies wholly inside the figure's segments
 * (mirror images do not count).
 */
export type Lattice = 'square' | 'tri';
export type P = [number, number];
export type Seg = [P, P];

const ORTHO: P[] = [
  [1, 0],
  [0, 1],
];
const DIAG: P[] = [
  [1, 1],
  [1, -1],
];
const TRI: P[] = [
  [1, 0],
  [0, 1],
  [-1, 1],
];

/** Segment directions (one of each ± pair). */
export function directions(lat: Lattice, diagonals: boolean): P[] {
  return lat === 'tri' ? TRI : diagonals ? [...ORTHO, ...DIAG] : ORTHO;
}

const ptKey = (p: P) => `${p[0]},${p[1]}`;
/** Order-free key of a segment. */
export function segKey([a, b]: Seg): string {
  const ka = ptKey(a);
  const kb = ptKey(b);
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
}

/** Turn a point one step (90° square / 60° triangular), anticlockwise on screen. */
export function turn(lat: Lattice, [x, y]: P): P {
  // square (screen y down): (x, y) → (y, −x); triangular axial: (q, r) → (q + r, −q)
  return lat === 'square' ? [y, -x || 0] : [x + y, -x || 0];
}
export const turnsIn = (lat: Lattice) => (lat === 'square' ? 4 : 6);
/** Mirror left–right. */
export function mirror(lat: Lattice, [x, y]: P): P {
  // square: (x, y) → (−x, y); triangular: screen x = q + r/2 → −(q + r/2) gives q' = −q − r
  return lat === 'square' ? [-x || 0, y] : [-x - y || 0, y];
}

export function transform(segs: Seg[], f: (p: P) => P): Seg[] {
  return segs.map(([a, b]) => [f(a), f(b)]);
}

/** Every way of placing the target (turns × shifts that line a target point up with a figure point) that fits inside the figure. */
export function placements(lat: Lattice, target: Seg[], figure: Seg[]): Seg[][] {
  const fig = new Set(figure.map(segKey));
  const figPts = [...new Map(figure.flat().map((p) => [ptKey(p), p])).values()];
  const out: Seg[][] = [];
  const seen = new Set<string>();
  let t = target;
  for (let k = 0; k < turnsIn(lat); k++) {
    const anchor = t[0][0];
    for (const p of figPts) {
      const dx = p[0] - anchor[0];
      const dy = p[1] - anchor[1];
      const moved = transform(t, ([x, y]) => [x + dx, y + dy]);
      if (moved.every((s) => fig.has(segKey(s)))) {
        const key = moved.map(segKey).sort().join(';');
        if (!seen.has(key)) {
          seen.add(key);
          out.push(moved);
        }
      }
    }
    t = transform(t, (p) => turn(lat, p));
  }
  return out;
}

/** The most target segments any turn and shift can line up with the figure. */
export function bestOverlap(lat: Lattice, target: Seg[], figure: Seg[]): number {
  const fig = new Set(figure.map(segKey));
  const figPts = [...new Map(figure.flat().map((p) => [ptKey(p), p])).values()];
  let best = 0;
  let t = target;
  for (let k = 0; k < turnsIn(lat); k++) {
    for (const anchorSeg of t)
      for (const anchor of anchorSeg)
        for (const p of figPts) {
          const dx = p[0] - anchor[0];
          const dy = p[1] - anchor[1];
          const hit = t.filter(([a, b]) =>
            fig.has(
              segKey([
                [a[0] + dx, a[1] + dy],
                [b[0] + dx, b[1] + dy],
              ]),
            ),
          ).length;
          if (hit > best) best = hit;
        }
    t = transform(t, (p) => turn(lat, p));
  }
  return best;
}

/** All unit segments of a board: square n × n points, or a triangle of side n (rows r = 0..n, q = 0..n − r). */
export function boardSegments(lat: Lattice, n: number, diagonals: boolean): Seg[] {
  const pts: P[] = [];
  if (lat === 'square') for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) pts.push([i, j]);
  else for (let r = 0; r <= n; r++) for (let q = 0; q <= n - r; q++) pts.push([q, r]);
  const has = new Set(pts.map(ptKey));
  const out: Seg[] = [];
  for (const p of pts)
    for (const d of directions(lat, diagonals)) {
      const q: P = [p[0] + d[0], p[1] + d[1]];
      if (has.has(ptKey(q))) out.push([p, q]);
    }
  return out;
}

/** Is the shape the same as its mirror image (up to turning and shifting)? */
export function isChiral(lat: Lattice, target: Seg[]): boolean {
  const m = transform(target, (p) => mirror(lat, p));
  return placements(lat, m, target).length === 0;
}

/** Screen position of a lattice point (unit spacing). */
export function screen(lat: Lattice, [x, y]: P): [number, number] {
  return lat === 'square' ? [x, y] : [x + y / 2, (y * Math.sqrt(3)) / 2];
}

/* ---------------- descriptions ---------------- */

/** Name a point: square — column letter and row number (A1 top left); triangular — row number from the top and position in the row. */
export function pointName(lat: Lattice, [x, y]: P): string {
  return lat === 'square' ? `${String.fromCharCode(65 + x)}${y + 1}` : `row ${y + 1} dot ${x + 1}`;
}
export function describeLattice(v: { lattice: Lattice; n: number; segments: Seg[]; highlight?: Seg[] }): string {
  const lines = v.segments.map(([a, b]) => `${pointName(v.lattice, a)}–${pointName(v.lattice, b)}`);
  const hl = v.highlight?.length ? ` Marked: ${v.highlight.map(([a, b]) => `${pointName(v.lattice, a)}–${pointName(v.lattice, b)}`).join(', ')}.` : '';
  return `${v.segments.length} lines on a ${v.lattice === 'square' ? `${v.n} × ${v.n} grid of dots (columns A–${String.fromCharCode(64 + v.n)}, rows 1–${v.n})` : `triangle of dots, ${v.n + 1} rows`}: ${lines.join(', ')}.${hl}`;
}
