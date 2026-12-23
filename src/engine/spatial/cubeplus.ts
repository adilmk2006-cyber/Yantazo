/**
 * E3 — cubes with orientation, for `spatial.cubeplus`.
 *
 * Folding. Net cells use screen coordinates (x right, y DOWN). Flat on the
 * table the print faces the viewer (+z) and screen-down is physical −y. The
 * first cell stays put; every other cell is turned 90° away from the viewer
 * about the edge it shares with its parent, so the print ends up outside.
 * Each cell gets a frame (images of x, y, z): its outward normal is the image
 * of z, and the "up" of a symbol printed upright on it is the image of y.
 *
 * Pictures. A cube view shows three faces meeting at a corner, as drawn by
 * `CubeView`: the left face has outward normal +X, the right face +Y, the
 * top +Z. Each face's drawing box has a fixed "up" (left and right faces: +Z;
 * top: −Y) and "right" = up × normal. A symbol's turn r (0–3, clockwise
 * quarter turns as seen from outside) says where its up points: box up,
 * box right, down, box left.
 */
export type Vec = [number, number, number];
export type Frame = { x: Vec; y: Vec; z: Vec };

export const X: Vec = [1, 0, 0];
export const Y: Vec = [0, 1, 0];
export const Z: Vec = [0, 0, 1];
export const neg = (v: Vec): Vec => [-v[0] || 0, -v[1] || 0, -v[2] || 0];
export const eq = (a: Vec, b: Vec) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1] || 0, a[2] * b[0] - a[0] * b[2] || 0, a[0] * b[1] - a[1] * b[0] || 0];
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (v: Vec, k: number): Vec => [v[0] * k || 0, v[1] * k || 0, v[2] * k || 0];

export const IDENTITY: Frame = { x: X, y: Y, z: Z };
export const applyFrame = (f: Frame, v: Vec): Vec => add(add(scale(f.x, v[0]), scale(f.y, v[1])), scale(f.z, v[2]));
export const compose = (f: Frame, g: Frame): Frame => ({ x: applyFrame(f, g.x), y: applyFrame(f, g.y), z: applyFrame(f, g.z) });
/** A right-handed quarter turn about unit axis k: v ↦ k×v + k(k·v). */
export const quarter = (k: Vec): Frame => {
  const t = (v: Vec) => add(cross(k, v), scale(k, dot(k, v)));
  return { x: t(X), y: t(Y), z: t(Z) };
};

/** Every rotation of the cube: the 24 frames with integer axes and determinant +1. */
export const ROTATIONS: Frame[] = (() => {
  const axes: Vec[] = [X, Y, Z, neg(X), neg(Y), neg(Z)];
  const out: Frame[] = [];
  for (const x of axes) for (const y of axes) if (dot(x, y) === 0) out.push({ x, y, z: cross(x, y) });
  return out;
})();

export interface FoldedCell {
  normal: Vec;
  /** Where the top of an upright print on this cell points after folding. */
  up: Vec;
}

/** Fold a net (screen-coordinate cells; first cell is the root). Returns null if the cells are not connected. */
export function foldFrames(cells: readonly [number, number][]): FoldedCell[] | null {
  const index = new Map(cells.map((c, i) => [`${c[0]},${c[1]}`, i]));
  const frames: (Frame | null)[] = cells.map(() => null);
  frames[0] = IDENTITY;
  const queue = [0];
  while (queue.length) {
    const p = queue.shift()!;
    const [px, py] = cells[p];
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const c = index.get(`${px + dx},${py + dy}`);
      if (c === undefined || frames[c]) continue;
      const d: Vec = [dx, -dy || 0, 0]; // parent → child, physical
      frames[c] = compose(frames[p]!, quarter(cross(Z, d))); // turn the flap away from the viewer
      queue.push(c);
    }
  }
  if (frames.some((f) => !f)) return null;
  return frames.map((f) => ({ normal: f!.z, up: f!.y }));
}

/** Is this hexomino a cube net? (Six cells landing on six different faces.) */
export function foldsToCube(cells: readonly [number, number][]): boolean {
  const f = foldFrames(cells);
  return !!f && cells.length === 6 && new Set(f.map((c) => c.normal.join())).size === 6;
}

/** Two cells that land on the same face, if any. */
export function collision(cells: readonly [number, number][]): [number, number] | null {
  const f = foldFrames(cells);
  if (!f) return null;
  for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) if (eq(f[i].normal, f[j].normal)) return [i, j];
  return null;
}

/** Print up on a flat cell for a symbol turned r quarter turns clockwise (on screen). */
export const flatUp = (r: number): Vec => [Y, X, neg(Y), neg(X)][((r % 4) + 4) % 4];

export interface Face {
  normal: Vec;
  label: string;
  up: Vec;
}

/** The cube folded from a net whose cells carry labels turned rot[i] quarter turns. */
export function cubeFromNet(cells: readonly [number, number][], labels: string[], rot: number[]): Face[] {
  const f = foldFrames(cells)!;
  return cells.map((_, i) => {
    // the frame maps flat vectors to the folded cube: rebuild it from normal and up
    const up0 = f[i].up;
    const normal = f[i].normal;
    const right0 = cross(up0, normal);
    const fu = flatUp(rot[i]);
    // flat up = a·x + b·y; x maps to right0, y maps to up0
    return { normal, label: labels[i], up: add(scale(right0, fu[0]), scale(up0, fu[1])) };
  });
}

export const BOX_UP: Record<'left' | 'right' | 'top', Vec> = { left: Z, right: Z, top: neg(Y) };
export const BOX_NORMAL: Record<'left' | 'right' | 'top', Vec> = { left: X, right: Y, top: Z };

export interface View {
  left: string;
  right: string;
  top: string;
  rot: { left: number; right: number; top: number };
}

/** Turn r of a symbol whose up is `up` on the box `side`. */
export function turnOn(side: 'left' | 'right' | 'top', up: Vec): number {
  const u = BOX_UP[side];
  const r = cross(u, BOX_NORMAL[side]);
  return [u, r, neg(u), neg(r)].findIndex((v) => eq(v, up));
}

/** The view of the cube after turning it by `rot` (world = rot applied to body). */
export function viewOf(cube: Face[], rot: Frame): View {
  const world = cube.map((f) => ({ ...f, normal: applyFrame(rot, f.normal), up: applyFrame(rot, f.up) }));
  const at = (side: 'left' | 'right' | 'top') => world.find((f) => eq(f.normal, BOX_NORMAL[side]))!;
  return {
    left: at('left').label,
    right: at('right').label,
    top: at('top').label,
    rot: { left: turnOn('left', at('left').up), right: turnOn('right', at('right').up), top: turnOn('top', at('top').up) },
  };
}

export const viewKey = (v: View, withTurns: boolean) => `${v.left}/${v.right}/${v.top}${withTurns ? `|${v.rot.left}${v.rot.right}${v.rot.top}` : ''}`;

/** Every view of the cube (24). */
export function allViews(cube: Face[]): View[] {
  return ROTATIONS.map((r) => viewOf(cube, r));
}

/* ---------------- rolling on a grid ---------------- */

export type Dir = 'north' | 'south' | 'east' | 'west';
export interface DiceState {
  top: string;
  bottom: string;
  north: string;
  south: string;
  east: string;
  west: string;
}

/** Tip the cube over one edge: the face that was on top ends up facing the direction of travel. */
export function roll(s: DiceState, d: Dir): DiceState {
  if (d === 'north') return { ...s, north: s.top, bottom: s.north, south: s.bottom, top: s.south };
  if (d === 'south') return { ...s, south: s.top, bottom: s.south, north: s.bottom, top: s.north };
  if (d === 'east') return { ...s, east: s.top, bottom: s.east, west: s.bottom, top: s.west };
  return { ...s, west: s.top, bottom: s.west, east: s.bottom, top: s.east };
}

export const STEP: Record<Dir, [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };

/* ---------------- descriptions (screen readers) ---------------- */

const TURN_WORDS = ['upright', 'turned a quarter turn clockwise', 'upside down', 'turned a quarter turn anticlockwise'];

/** "The F, upright" etc. for nets: turns are as printed on the page. */
export function describeLetterNet(cells: { x: number; y: number; letter?: string; rot?: number }[]): string {
  const rows = [...new Set(cells.map((c) => c.y))].sort((a, b) => a - b);
  return `Cube net, row by row from the top: ${rows
    .map((y) =>
      cells
        .filter((c) => c.y === y)
        .sort((a, b) => a.x - b.x)
        .map((c) => `${c.letter} in column ${c.x + 1}, ${TURN_WORDS[c.rot ?? 0]}`)
        .join('; '),
    )
    .join(' — next row: ')}.`;
}

/** Orientation of each visible letter told by where its top points, in terms of the other faces. */
export function describeLetterCube(v: { letters: { top: string; left: string; right: string }; rot: { top: number; left: number; right: number } }): string {
  const sides = ['left', 'right', 'top'] as const;
  const toward = (side: (typeof sides)[number]) => {
    const u = BOX_UP[side];
    const r = cross(u, BOX_NORMAL[side]);
    const up = [u, r, neg(u), neg(r)][v.rot[side]];
    const other = sides.find((s) => s !== side && eq(BOX_NORMAL[s], up));
    if (other) return `its top points towards the ${v.letters[other]}`;
    const away = sides.find((s) => s !== side && eq(BOX_NORMAL[s], neg(up)))!;
    return `its top points away from the ${v.letters[away]}`;
  };
  return `Cube showing ${v.letters.top} on top (${toward('top')}), ${v.letters.left} on the left face (${toward('left')}) and ${v.letters.right} on the right face (${toward('right')}).`;
}
