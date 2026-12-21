/**
 * Independent ground truth for cube nets.
 *
 * This file deliberately shares no geometry code with `spatial/cube.ts`. It
 * folds a printed paper net in 3D, the way a person would: the root cell lies
 * flat at z = 0 with its printed side facing the viewer (+z), and every flap
 * is turned 90° away from the viewer about the edge it shares with its parent.
 * The print therefore ends up on the outside of the cube.
 *
 * Net cells use screen coordinates (x right, y DOWN). The viewer looks down
 * from +z, so screen-down is physical -y: a cell (x, y) sits at (x, -y).
 *
 * Only `allNets`, `foldNet` and `isValidView` are imported, as the code under
 * test.
 */
import { describe, expect, it } from 'vitest';
import { allNets, foldNet, isValidView } from '../spatial/cube';
import { GENERATORS } from '../generators';
import { buildPuzzle } from '../registry';
import { RejectCandidate } from '../util';
import type { CubeSymbol } from '../types';

type Vec = [number, number, number];
type Mat = number[][];

const identity = (): Mat => [
  [1, 0, 0, 0],
  [0, 1, 0, 0],
  [0, 0, 1, 0],
  [0, 0, 0, 1],
];

function mul(a: Mat, b: Mat): Mat {
  return a.map((row) => b[0].map((_, j) => row.reduce((s, v, k) => s + v * b[k][j], 0)));
}

function translation([x, y, z]: Vec): Mat {
  return [
    [1, 0, 0, x],
    [0, 1, 0, y],
    [0, 0, 1, z],
    [0, 0, 0, 1],
  ];
}

/** Right-handed +90° rotation about a unit axis (Rodrigues: I + K + K²). */
function quarterTurn([x, y, z]: Vec): Mat {
  const k = [
    [0, -z, y],
    [z, 0, -x],
    [-y, x, 0],
  ];
  const k2 = k.map((row) => [0, 1, 2].map((j) => row.reduce((s, v, m) => s + v * k[m][j], 0)));
  const r = [0, 1, 2].map((i) => [0, 1, 2].map((j) => (i === j ? 1 : 0) + k[i][j] + k2[i][j]));
  return [[...r[0], 0], [...r[1], 0], [...r[2], 0], [0, 0, 0, 1]];
}

function apply(m: Mat, [x, y, z]: Vec, w: 0 | 1): Vec {
  const v = [x, y, z, w];
  return [0, 1, 2].map((i) => m[i].reduce((s, a, k) => s + a * v[k], 0)) as Vec;
}

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const det3 = (a: Vec, b: Vec, c: Vec) =>
  a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
const round = (v: Vec): Vec => v.map((x) => Math.round(x * 1e6) / 1e6 + 0) as Vec;

interface Folded {
  /** Outward normal of the printed side of each cell, in cell order. */
  normals: Vec[];
  /** Centre of each folded face. */
  centres: Vec[];
}

/** Physically folds a net (cells in screen coordinates), root = first cell. */
function physicalFold(cells: readonly [number, number][]): Folded {
  const flatCentre = ([x, y]: [number, number]): Vec => [x + 0.5, -(y + 0.5), 0];
  const index = new Map(cells.map((c, i) => [`${c[0]},${c[1]}`, i]));
  const transforms: (Mat | null)[] = cells.map(() => null);
  transforms[0] = identity();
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
      if (c === undefined || transforms[c]) continue;
      const d: Vec = [dx, -dy, 0]; // parent → child, physical (screen y is down)
      const hinge: Vec = [flatCentre(cells[p])[0] + d[0] / 2, flatCentre(cells[p])[1] + d[1] / 2, 0];
      const axis: Vec = [-d[1], d[0], 0]; // ẑ × d: turns the flap away from the viewer
      const fold = mul(translation(hinge), mul(quarterTurn(axis), translation([-hinge[0], -hinge[1], 0])));
      transforms[c] = mul(transforms[p]!, fold);
      queue.push(c);
    }
  }
  return {
    normals: transforms.map((t) => round(apply(t!, [0, 0, 1], 0))),
    centres: cells.map((cell, i) => round(apply(transforms[i]!, flatCentre(cell), 1))),
  };
}

/** How the generator names symbols in its text (written out here, not imported). */
const NAME: Record<CubeSymbol, string> = {
  circle: 'disc',
  ring: 'ring',
  cross: 'plus',
  xmark: 'cross (×)',
  square: 'square',
  diamond: 'diamond',
  dots4: 'four dots',
  star4: 'star',
};

/** Can faces with these outward normals be seen as (left, right, top) around one corner? */
function physicallyValidView(nL: Vec, nR: Vec, nT: Vec): boolean {
  const perpendicular = dot(nL, nR) === 0 && dot(nR, nT) === 0 && dot(nL, nT) === 0;
  return perpendicular && det3(nL, nR, nT) > 0;
}

describe('physical cube folding (independent of cube.ts)', () => {
  it('folds every net into a closed cube with the print facing outward', () => {
    const nets = allNets();
    expect(nets.length).toBeGreaterThan(0);
    for (const net of nets) {
      const { normals, centres } = physicalFold(net);
      const centre = round([0, 1, 2].map((k) => centres.reduce((s, c) => s + c[k], 0) / 6) as Vec);
      // six distinct face centres, each half a unit from the cube's centre along its own outward normal
      expect(new Set(centres.map((c) => c.join(','))).size).toBe(6);
      expect(new Set(normals.map((n) => n.join(','))).size).toBe(6);
      normals.forEach((n, i) => {
        const offset = sub(centres[i], centre);
        expect(dot(n, offset)).toBeCloseTo(0.5, 9);
        expect(dot(offset, offset)).toBeCloseTo(0.25, 9);
      });
    }
  });

  it('agrees with isValidView for every net and every ordered triple of faces', () => {
    let checks = 0;
    let validSeen = 0;
    const mismatches: string[] = [];
    for (const net of allNets()) {
      const faces = foldNet(net);
      expect(faces).not.toBeNull();
      const { normals } = physicalFold(net);
      for (let l = 0; l < 6; l++)
        for (let r = 0; r < 6; r++)
          for (let t = 0; t < 6; t++) {
            if (l === r || r === t || l === t) continue;
            checks++;
            const expected = physicallyValidView(normals[l], normals[r], normals[t]);
            if (expected) validSeen++;
            if (isValidView(faces![l], faces![r], faces![t]) !== expected && mismatches.length < 5)
              mismatches.push(`net ${JSON.stringify(net)} cells (${l},${r},${t}) expected ${expected}`);
          }
    }
    expect(checks).toBeGreaterThan(5000);
    expect(validSeen).toBe(allNets().length * 24); // a cube has 8 corners × 3 rotations of the view
    expect(mismatches).toEqual([]);
  });

  it('hand-checked fixture: the net with ring, disc, diamond, square, plus and ×', () => {
    // row 0:  .        .        ring     disc
    // row 1:  diamond  square   plus     .
    // row 2:  .        ×        .        .
    // Working: with the square facing you, the diamond folds to the left, the plus
    // to the right and the × underneath. The ring hangs off the top edge of the
    // plus, so it becomes the top; the disc hangs off the ring's outer edge and
    // becomes the back. Opposite pairs: square–disc, diamond–plus, ring–×.
    // From behind and to the right, the top-back-right corner shows the ring on
    // top, the plus on your left and the disc on your right.
    const cells: [number, number][] = [
      [1, 1], // square (root)
      [2, 0], // ring
      [3, 0], // disc
      [0, 1], // diamond
      [2, 1], // plus
      [1, 2], // ×
    ];
    const names = ['square', 'ring', 'disc', 'diamond', 'plus', 'x'];
    const at = (n: string) => names.indexOf(n);
    const faces = foldNet(cells)!;
    const { normals } = physicalFold(cells);
    const view = (top: string, left: string, right: string) => isValidView(faces[at(left)], faces[at(right)], faces[at(top)]);
    const physical = (top: string, left: string, right: string) => physicallyValidView(normals[at(left)], normals[at(right)], normals[at(top)]);

    // opposite pairs, from the physical fold
    const opposite = (a: string, b: string) => dot(normals[at(a)], normals[at(b)]) === -1;
    expect(opposite('square', 'disc')).toBe(true);
    expect(opposite('diamond', 'plus')).toBe(true);
    expect(opposite('ring', 'x')).toBe(true);

    expect(physical('ring', 'plus', 'disc')).toBe(true);
    expect(view('ring', 'plus', 'disc')).toBe(true);
    // the arrangement the old code accepted: impossible on a real cube
    expect(physical('square', 'plus', 'x')).toBe(false);
    expect(view('square', 'plus', 'x')).toBe(false);
    expect(physical('square', 'x', 'plus')).toBe(true);
    expect(view('square', 'x', 'plus')).toBe(true);
  });

  it('spatial.cube puzzles have exactly one physically possible view, and the explanation describes it', () => {
    const def = GENERATORS.find((g) => g.id === 'spatial.cube')!;
    let viewPuzzles = 0;
    for (const d of [2, 3, 4] as const)
      for (let i = 0; i < 60; i++) {
        let p;
        try {
          p = buildPuzzle(def, `fold-${d}-${i}`, d);
        } catch (e) {
          if (e instanceof RejectCandidate) continue;
          throw e;
        }
        if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') continue;
        const net = p.display.blocks[0];
        if (net.type !== 'visual' || net.visual.kind !== 'net') continue;
        const cells = net.visual.cells;
        const { normals } = physicalFold(cells.map((c) => [c.x, c.y] as [number, number]));
        const normalOf = (s: CubeSymbol) => normals[cells.findIndex((c) => c.symbol === s)];
        const valid = p.interaction.choices.filter((c) => {
          if (c.visual?.kind !== 'cube') return false;
          return physicallyValidView(normalOf(c.visual.left), normalOf(c.visual.right), normalOf(c.visual.top));
        });
        if (!p.interaction.choices.some((c) => c.visual?.kind === 'cube')) continue;
        viewPuzzles++;
        expect(valid.map((c) => c.id)).toEqual([p.answer.correct]);
        // "going clockwise around it from outside you meet top, right, left":
        // clockwise from outside means det(top, right, left) < 0.
        const v = valid[0].visual as { kind: 'cube'; top: CubeSymbol; left: CubeSymbol; right: CubeSymbol };
        expect(det3(normalOf(v.top), normalOf(v.right), normalOf(v.left))).toBeLessThan(0);
        const said = `clockwise around it from outside you meet ${NAME[v.top]}, ${NAME[v.right]}, ${NAME[v.left]}`;
        expect(p.explanation.steps.join(' ')).toContain(said);
      }
    expect(viewPuzzles).toBeGreaterThan(50);
  });
});
