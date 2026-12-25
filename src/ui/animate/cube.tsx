/**
 * "Show me" for cube nets: the net tips back, folds up flap by flap with the
 * print outside, and turns to the view in the question.
 *
 * Geometry. Net cells use screen coordinates (y down), so cell (x, y) covers
 * x…x+1 and −y−1…−y of the flat sheet at z = 0, print towards the viewer (+z).
 * One cell stays put; each other cell hangs on the edge it shares with its
 * parent and is turned up to 90° away from the viewer about that edge. The
 * pictures of cubes look at the corner between the faces drawn left (+X),
 * right (+Y) and top (+Z).
 */
import type { CubeSymbol, Puzzle, Visual } from '../../engine/types';
import { SymbolInBox, SYMBOL_LABEL } from '../render/VisualView';
import type { Quat, V3 } from './space';
import { about, add, dot, likeness, nearest, sub, times, toMatrix, toQuat, turn } from './space';
import type { M3 } from './space';
import type { Show, ShowFrame } from './types';

type NetCell = Extract<Visual, { kind: 'net' }>['cells'][number];
type CubeVisual = Extract<Visual, { kind: 'cube' }>;

const W = 240;
const H = 176;
const PAD = 12;
const QUARTER = Math.PI / 2;

/** Looking at the corner (1, 1, 1): rows are screen right, screen up and towards the viewer. */
const CORNER_VIEW: M3 = [
  [-Math.SQRT1_2, Math.SQRT1_2, 0],
  [-1 / Math.sqrt(6), -1 / Math.sqrt(6), 2 / Math.sqrt(6)],
  [1 / Math.sqrt(3), 1 / Math.sqrt(3), 1 / Math.sqrt(3)],
];

interface Hinge {
  parent: number;
  /** A point on the shared edge, and the axis that turns the flap away from the viewer. */
  at: V3;
  axis: V3;
  depth: number;
}

/** Hangs every cell on a neighbour, starting from `root`. */
function hang(cells: readonly { x: number; y: number }[], root: number): (Hinge | null)[] {
  const at = new Map(cells.map((c, i) => [`${c.x},${c.y}`, i]));
  const out: (Hinge | null)[] = cells.map(() => null);
  const seen = new Set([root]);
  const queue = [{ i: root, depth: 0 }];
  while (queue.length) {
    const { i, depth } = queue.shift()!;
    const c = cells[i];
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const j = at.get(`${c.x + dx},${c.y + dy}`);
      if (j === undefined || seen.has(j)) continue;
      seen.add(j);
      const mid: V3 = [c.x + 0.5 + dx / 2, -(c.y + 0.5 + dy / 2), 0];
      // z × (direction to the flap): turning about it moves the flap to −z
      out[j] = { parent: i, at: mid, axis: [dy, dx, 0], depth: depth + 1 };
      queue.push({ i: j, depth: depth + 1 });
    }
  }
  return out;
}

interface Placed {
  m: M3;
  /** Where the sheet's origin lands. */
  o: V3;
}

/** Each cell's position with its hinge closed by `folds[i]` (0 flat, 1 a right angle). */
function place(hinges: readonly (Hinge | null)[], folds: readonly number[]): Placed[] {
  const done: (Placed | undefined)[] = hinges.map(() => undefined);
  const get = (i: number): Placed => {
    if (done[i]) return done[i]!;
    const h = hinges[i];
    if (!h) return (done[i] = { m: about([0, 0, 1], 0), o: [0, 0, 0] });
    const p = get(h.parent);
    const r = about(h.axis, folds[i] * QUARTER);
    return (done[i] = { m: times(p.m, r), o: add(p.o, turn(p.m, sub(h.at, turn(r, h.at)))) });
  };
  return hinges.map((_, i) => get(i));
}

/** The corners of a cell on the flat sheet: top left, top right, bottom right, bottom left as printed. */
const corners = (c: { x: number; y: number }): V3[] => [
  [c.x, -c.y, 0],
  [c.x + 1, -c.y, 0],
  [c.x + 1, -c.y - 1, 0],
  [c.x, -c.y - 1, 0],
];

interface Side {
  i: number;
  /** Screen positions of the four corners, before scaling (y down). */
  pts: [number, number][];
  /** Towards the viewer, for drawing the far faces first. */
  depth: number;
  normal: V3;
}

function project(cells: readonly NetCell[], hinges: readonly (Hinge | null)[], folds: readonly number[], q: Quat): Side[] {
  const eye = toMatrix(q);
  return place(hinges, folds).map((p, i) => {
    const world = corners(cells[i]).map((v) => turn(eye, add(p.o, turn(p.m, v))));
    return {
      i,
      pts: world.map(([x, y]) => [x, -y] as [number, number]),
      depth: world.reduce((s, v) => s + v[2], 0) / 4,
      normal: turn(eye, turn(p.m, [0, 0, 1])),
    };
  });
}

/** The point of the model to keep in the middle of the stage (so a turn is about its own centre), and the scale that shows all of it. */
function fit(sides: readonly Side[], q: Quat): [number, number, number, number] {
  const xs = sides.flatMap((s) => s.pts.map((p) => p[0]));
  const ys = sides.flatMap((s) => s.pts.map((p) => p[1]));
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const seen: V3 = [(x0 + x1) / 2, -(y0 + y1) / 2, sides.reduce((s, x) => s + x.depth, 0) / sides.length];
  const [a, b, c] = toMatrix(q);
  // the inverse of a turn is its transpose
  const middle: V3 = [0, 1, 2].map((j) => a[j] * seen[0] + b[j] * seen[1] + c[j] * seen[2]) as V3;
  return [...middle, Math.min(68, (W - 2 * PAD) / (x1 - x0), (H - 2 * PAD) / (y1 - y0))];
}

/** The turn that shows these three (outward normals of the folded cube) as left, right and top. */
const showing = (left: V3, right: V3, top: V3): Quat => toQuat(times(CORNER_VIEW, [left, right, top]));

const nameOf = (c: NetCell) => c.letter ?? SYMBOL_LABEL[c.symbol];
const verb = (c: NetCell, one: string, many: string) => (!c.letter && c.symbol === 'dots4' ? many : one);

export function cubeShow(p: Puzzle): Show | null {
  const block = p.display.blocks[0];
  if (block?.type !== 'visual' || block.visual.kind !== 'net' || p.interaction.type !== 'choice' || p.answer.type !== 'choice') return null;
  const cells = block.visual.cells;
  const correct = p.answer.correct;
  const right = p.interaction.choices.find((c) => c.id === correct);
  const label = right?.label ?? '';
  const cube: CubeVisual | null = right?.visual?.kind === 'cube' ? right.visual : null;
  const lone = right?.visual?.kind === 'net' ? right.visual.cells[0] : null;
  if (cells.length !== 6 || (!cube && !lone)) return null;

  const findSymbol = (s: CubeSymbol) => cells.findIndex((c) => !c.letter && c.symbol === s);
  // "opposite" questions: the square asked about is the one that folds onto the far side of the answer
  const answer = lone ? findSymbol(lone.symbol) : -1;
  const normalsFrom = (root: number) => {
    const h = hang(cells, root);
    return place(
      h,
      h.map((x) => (x ? 1 : 0)),
    ).map((q) => turn(q.m, [0, 0, 1]).map(Math.round) as V3);
  };
  const asked = lone
    ? (() => {
        const n = normalsFrom(0);
        return n.findIndex((v) => dot(v, n[answer]) === -1);
      })()
    : -1;

  // the square that stays still: the one asked about, otherwise the most central
  const reach = (root: number) => Math.max(...hang(cells, root).map((h) => h?.depth ?? 0));
  const root = asked >= 0 ? asked : cells.map((_, i) => i).sort((a, b) => reach(a) - reach(b) || a - b)[0];
  const hinges = hang(cells, root);
  const order = cells
    .map((_, i) => i)
    .filter((i) => i !== root)
    .sort((a, b) => hinges[b]!.depth - hinges[a]!.depth || a - b);

  const frames: ShowFrame[] = [];
  const folds = cells.map(() => 0);
  let q: Quat = [1, 0, 0, 0];
  const push = (caption: string, step: number | null) => {
    const prev = frames.length ? (frames[frames.length - 1].state.slice(6, 10) as Quat) : q;
    q = nearest(q, prev);
    frames.push({ caption, step, state: [...folds, ...q, ...fit(project(cells, hinges, folds, q), q)] });
  };
  // explanation steps: view and letter puzzles describe the folded cube first, "opposite" puzzles start with a general rule
  const foldStep = asked >= 0 ? 1 : 0;
  const endStep = asked >= 0 ? 2 : 1;
  push('The net, with its printed side facing you.', foldStep);
  q = toQuat(times(about([1, 0, 0], (-52 * Math.PI) / 180), about([0, 0, 1], (24 * Math.PI) / 180)));
  push(`Tip it back. The ${nameOf(cells[root])} ${verb(cells[root], 'stays', 'stay')} still, and every fold goes away from the print, so the print ends up outside.`, foldStep);
  order.forEach((i, k) => {
    folds[i] = 1;
    const carried = cells.map((_, j) => j).filter((j) => hinges[j]?.parent === i);
    const extra = carried.length ? `, taking the ${carried.map((j) => nameOf(cells[j])).join(' and the ')} with ${verb(cells[i], 'it', 'them')}` : '';
    push(
      `Fold ${k + 1} of 5: the ${nameOf(cells[i])} ${verb(cells[i], 'folds', 'fold')} down along the edge shared with the ${nameOf(cells[hinges[i]!.parent])}${extra}.${k === 4 ? ' The cube is closed.' : ''}`,
      foldStep,
    );
  });

  const out = place(hinges, folds).map((x) => turn(x.m, [0, 0, 1]).map(Math.round) as V3);
  if (cube) {
    const at = (side: 'left' | 'right' | 'top') => (cube.letters ? cells.findIndex((c) => c.letter === cube.letters![side]) : findSymbol(cube[side]));
    const [l, r, t] = [at('left'), at('right'), at('top')];
    if ([l, r, t].some((x) => x < 0)) return null;
    q = showing(out[l], out[r], out[t]);
    push(`Turn the cube: the ${nameOf(cells[t])} on top, the ${nameOf(cells[l])} on the left and the ${nameOf(cells[r])} on the right. That is option ${label}.`, endStep);
  } else {
    // all four ways to stand the cube with this face on top; take the smallest turn from where it is now
    const withTop = (top: number): Quat => {
      const options: Quat[] = [];
      for (let a = 0; a < 6; a++)
        for (let b = 0; b < 6; b++) {
          const [x, y, z] = [out[a], out[b], out[top]];
          const det = x[0] * (y[1] * z[2] - y[2] * z[1]) - x[1] * (y[0] * z[2] - y[2] * z[0]) + x[2] * (y[0] * z[1] - y[1] * z[0]);
          if (det === 1) options.push(showing(x, y, z));
        }
      return options.sort((a, b) => likeness(b, q) - likeness(a, q))[0];
    };
    q = withTop(asked);
    push(`The folded cube, with the ${nameOf(cells[asked])} on top.`, endStep);
    q = withTop(answer);
    push(`Turn it over: the face that was underneath, opposite the ${nameOf(cells[asked])}, shows the ${nameOf(cells[answer])}. That is option ${label}.`, endStep);
  }

  const marked = asked >= 0 ? new Set([asked, answer]) : null;
  return {
    frames,
    draw: ({ state }) => {
      const [mx, my, mz, s] = state.slice(10);
      const [cx, up] = turn(toMatrix(state.slice(6, 10) as Quat), [mx, my, mz]);
      const cy = -up;
      const sides = project(cells, hinges, state.slice(0, 6), state.slice(6, 10) as Quat).sort((a, b) => a.depth - b.depth);
      const X = (x: number) => W / 2 + (x - cx) * s;
      const Y = (y: number) => H / 2 + (y - cy) * s;
      return (
        <svg viewBox={`0 0 ${W} ${H}`} className="sm-svg sm-cube">
          {sides.map(({ i, pts, normal }) => {
            const [a, b, , d] = pts.map(([x, y]) => [X(x), Y(y)]);
            const front = normal[2] > 0.001;
            // light from above left, as on the cubes in the options
            const shade = Math.max(0, Math.min(0.62, 0.3 * (1 - (normal[1] + 0.408) / 1.224) + 0.32 * Math.max(0, normal[0] / 0.707)));
            const poly = pts.map(([x, y]) => `${X(x).toFixed(2)},${Y(y).toFixed(2)}`).join(' ');
            return (
              <g key={i} data-cell={i} data-front={front || undefined}>
                <polygon points={poly} className={`sm-face${front ? '' : ' is-back'}${marked?.has(i) ? ' is-marked' : ''}`} />
                {front && <polygon points={poly} className="sm-shade" opacity={shade.toFixed(3)} />}
                {front && (
                  <g transform={`matrix(${[b[0] - a[0], b[1] - a[1], d[0] - a[0], d[1] - a[1], a[0], a[1]].map((v) => v.toFixed(3)).join(' ')})`}>
                    <SymbolInBox s={cells[i].symbol} letter={cells[i].letter} rot={cells[i].rot} />
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      );
    },
  };
}
