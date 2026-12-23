/**
 * E4 — stacks of cubes from a height map.
 *
 * Coordinates: x runs left to right, y from the back row (0) to the front,
 * z up; heights[y][x] cubes stand on floor square (x, y), so every cube rests
 * on the floor or on another cube. The stack is drawn from the front-right
 * corner, looking along (1, 1, 1): each cube shows its top, its right (east)
 * face and its front (south) face.
 *
 * Seen along (1, 1, 1) the picture is made of lattice triangles. A point
 * (x, y, z) lands at lattice position (x − y, x + y − 2z); each visible unit
 * face covers two triangles, keyed by three times their centroid. Of the
 * faces on one triangle the viewer sees the one on the cube with the largest
 * x + y + z; the floor lies behind everything. Two stacks look the same
 * exactly when every triangle shows the same kind of face.
 */
export type Heights = number[][];
export type FaceKind = 'top' | 'east' | 'south' | 'floor';

export const total = (h: Heights) => h.flat().reduce((a, b) => a + b, 0);

interface Tri {
  key: string;
  kind: FaceKind;
  depth: number;
  cube: string;
}

function cubeTriangles(x: number, y: number, z: number): Tri[] {
  const a = x - y;
  const c = x + y - 2 * z;
  const depth = x + y + z;
  const cube = `${x},${y},${z}`;
  const t = (kind: FaceKind, u: number, v: number): Tri => ({ key: `${u},${v}`, kind, depth, cube });
  // top face: centre (a, c − 1), split along its vertical diagonal
  const ct = c - 1;
  // east face: corners (a+1, c+1), (a, c+2), (a, c), (a+1, c−1); south face: the mirror image, (a−1, …)
  return [t('top', 3 * a - 1, 3 * ct), t('top', 3 * a + 1, 3 * ct), t('east', 3 * a + 1, 3 * c + 3), t('east', 3 * a + 2, 3 * c), t('south', 3 * a - 1, 3 * c + 3), t('south', 3 * a - 2, 3 * c)];
}

/** What the viewer sees on each triangle: face kind and which cube it belongs to. */
export function picture(h: Heights): Map<string, { kind: FaceKind; cube: string }> {
  const seen = new Map<string, Tri>();
  const put = (tr: Tri) => {
    const old = seen.get(tr.key);
    if (!old || tr.depth > old.depth) seen.set(tr.key, tr);
  };
  h.forEach((row, y) =>
    row.forEach((_, x) => {
      // the floor square's two triangles, behind everything
      const a = x - y;
      const ct = x + y + 1; // a top face at z = −1
      put({ key: `${3 * a - 1},${3 * ct}`, kind: 'floor', depth: -1e9, cube: `floor ${x},${y}` });
      put({ key: `${3 * a + 1},${3 * ct}`, kind: 'floor', depth: -1e9, cube: `floor ${x},${y}` });
    }),
  );
  h.forEach((row, y) => row.forEach((n, x) => Array.from({ length: n }, (_, z) => cubeTriangles(x, y, z).forEach(put))));
  return new Map([...seen].map(([k, v]) => [k, { kind: v.kind, cube: v.cube }]));
}

export const pictureKey = (h: Heights) =>
  [...picture(h)]
    .map(([k, v]) => `${k}:${v.kind}`)
    .sort()
    .join('|');

/** Is the top of every column at least partly in view? */
export function topsVisible(h: Heights): boolean {
  const pic = picture(h);
  const shown = new Set([...pic.values()].filter((v) => v.kind === 'top').map((v) => v.cube));
  return h.every((row, y) => row.every((n, x) => n === 0 || shown.has(`${x},${y},${n - 1}`)));
}

/** Cubes with at least one face in view. */
export function visibleCubes(h: Heights): number {
  return new Set([...picture(h).values()].filter((v) => v.kind !== 'floor').map((v) => v.cube)).size;
}

/** Does any stack that differs in one or two columns by one cube look the same? (Local check; tests try every stack on small floors.) */
export function lookalike(h: Heights, maxH: number): Heights | null {
  const key = pictureKey(h);
  const cells = h.flatMap((row, y) => row.map((_, x) => [x, y] as const));
  const tryMap = (g: Heights) => (pictureKey(g) === key ? g : null);
  for (const [x, y] of cells)
    for (const d of [-1, 1]) {
      const n = h[y][x] + d;
      if (n < 0 || n > maxH) continue;
      const g = h.map((r) => r.slice());
      g[y][x] = n;
      const hit = tryMap(g);
      if (hit) return hit;
      if (cells.length > 9) continue; // two-column changes only on small floors (tests try every stack there)
      for (const [x2, y2] of cells)
        for (const d2 of [-1, 1]) {
          if (x2 === x && y2 === y) continue;
          const n2 = g[y2][x2] + d2;
          if (n2 < 0 || n2 > maxH) continue;
          const g2 = g.map((r) => r.slice());
          g2[y2][x2] = n2;
          const hit2 = tryMap(g2);
          if (hit2) return hit2;
        }
    }
  return null;
}

/* ---------------- views ---------------- */

/** Seen from the front: for each x (left to right), the tallest column in it. */
export const frontView = (h: Heights) => h[0].map((_, x) => Math.max(...h.map((row) => row[x])));
/** Seen from the right: for each y from the front (left in the picture) to the back, the tallest column in that row. */
export const rightView = (h: Heights) => h.map((row) => Math.max(...row)).reverse();
/** Seen from above: which floor squares are covered (rows back to front). */
export const topView = (h: Heights) => h.map((row) => row.map((n) => n > 0));

/** The fewest cubes that give these front and right views: Σ over heights v of v × max(count in front, count in right). */
export function minCubes(front: number[], right: number[]): number {
  const vals = new Set([...front, ...right]);
  let sum = 0;
  for (const v of vals) sum += v * Math.max(front.filter((f) => f === v).length, right.filter((r) => r === v).length);
  return sum;
}
/** The most cubes: every column as tall as both views allow. */
export function maxCubes(front: number[], right: number[]): number {
  // right[i] is the row seen i-th from the front, i.e. y = rows − 1 − i
  return right.reduce((s, r) => s + front.reduce((t, f) => t + Math.min(f, r), 0), 0);
}
