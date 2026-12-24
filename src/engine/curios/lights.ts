/**
 * Lights Out (10.6). A press moves every light in the pressed cell's shape on
 * by one state: on ↔ off, or off → dim → bright → off. The order of presses
 * never matters and as many presses as there are states cancel out, so a
 * solution is a number of presses (0, 1 or 2) for every cell. All solutions
 * come from elimination modulo the number of states: one of them, plus every
 * combination of the press patterns that change nothing.
 */
export interface LightsSpec {
  rows: number;
  cols: number;
  /** The cells a press reaches besides its own: straight neighbours, or diagonal ones. */
  shape: 'plus' | 'x';
  /** The left edge touches the right one, and the top the bottom. */
  wrap: boolean;
  states: 2 | 3;
}

/** More presses than anyone needs; a longer list is not accepted. */
export const MOST_PRESSES = 500;

const STEPS = {
  plus: [
    [-1, 0],
    [0, -1],
    [0, 1],
    [1, 0],
  ],
  x: [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ],
};

/** The cells one press switches, in reading order. */
export function reachOf(s: LightsSpec, cell: number): number[] {
  const r = Math.floor(cell / s.cols);
  const c = cell % s.cols;
  const out = new Set([cell]);
  for (const [dr, dc] of STEPS[s.shape]) {
    let y = r + dr;
    let x = c + dc;
    if (s.wrap) {
      y = (y + s.rows) % s.rows;
      x = (x + s.cols) % s.cols;
    }
    if (y >= 0 && x >= 0 && y < s.rows && x < s.cols) out.add(y * s.cols + x);
  }
  return [...out].sort((a, b) => a - b);
}

/** The lights after pressing the cells in the list, one after another. */
export function pressAll(s: LightsSpec, lights: readonly number[], presses: readonly number[]): number[] {
  const out = lights.slice();
  for (const p of presses) for (const i of reachOf(s, p)) out[i] = (out[i] + 1) % s.states;
  return out;
}

const keyOf = (s: LightsSpec) => `${s.rows}x${s.cols}${s.shape}${s.wrap ? 'w' : ''}${s.states}`;

interface Reduced {
  /** Row operations applied to the unit matrix: turns a board into the reduced right-hand side. */
  ops: number[][];
  /** The pivot cell of each reduced row. */
  pivots: number[];
  /** Press patterns that change nothing; every such pattern is a combination of these. */
  quiet: number[][];
}
const cache = new Map<string, Reduced>();

/** Elimination modulo the number of states, once for each kind of board. */
function reduce(s: LightsSpec): Reduced {
  const key = keyOf(s);
  const known = cache.get(key);
  if (known) return known;
  const n = s.rows * s.cols;
  const p = s.states;
  // row i: how often each press moves light i; to its right, the unit matrix
  const m = Array.from({ length: n }, (_, i) => Array.from({ length: 2 * n }, (_, j): number => (j === n + i ? 1 : 0)));
  for (let j = 0; j < n; j++) for (const i of reachOf(s, j)) m[i][j] = 1;
  const pivots: number[] = [];
  for (let c = 0; c < n; c++) {
    const at = pivots.length;
    const k = m.findIndex((row, i) => i >= at && row[c] !== 0);
    if (k < 0) continue;
    [m[at], m[k]] = [m[k], m[at]];
    if (m[at][c] === 2) m[at] = m[at].map((v) => (v * 2) % p); // 2 is its own inverse modulo 3
    for (let i = 0; i < n; i++) {
      const f = m[i][c];
      if (i !== at && f) for (let x = 0; x < 2 * n; x++) m[i][x] = (m[i][x] + (p - f) * m[at][x]) % p;
    }
    pivots.push(c);
  }
  const quiet = Array.from({ length: n }, (_, c) => c)
    .filter((c) => !pivots.includes(c))
    .map((free) => {
      const v = new Array<number>(n).fill(0);
      v[free] = 1;
      pivots.forEach((c, i) => (v[c] = (p - m[i][free]) % p));
      return v;
    });
  const out = { ops: m.map((row) => row.slice(n)), pivots, quiet };
  cache.set(key, out);
  return out;
}

export const weigh = (x: readonly number[]) => x.reduce((a, b) => a + b, 0);

export interface LightsSolution {
  /** Every solution, as presses per cell, fewest presses first. */
  all: number[][];
  fewest: number;
  /** The solutions with the fewest presses. */
  shortest: number[][];
  /** Press patterns that change nothing. */
  quiet: number[][];
}

/** Every way to turn all the lights off, or null when there is none. */
export function solveLights(s: LightsSpec, lights: readonly number[]): LightsSolution | null {
  const { ops, pivots, quiet } = reduce(s);
  const n = lights.length;
  const p = s.states;
  const want = lights.map((v) => (p - v) % p);
  const rhs = ops.map((row) => row.reduce((a, v, i) => a + v * want[i], 0) % p);
  if (rhs.slice(pivots.length).some((v) => v !== 0)) return null;
  const one = new Array<number>(n).fill(0);
  pivots.forEach((c, i) => (one[c] = rhs[i]));
  let all = [one];
  for (const q of quiet) all = all.flatMap((x) => Array.from({ length: p }, (_, k) => x.map((v, i) => (v + k * q[i]) % p)));
  const ranked = all.map((x) => ({ x, w: weigh(x), k: x.join('') })).sort((a, b) => a.w - b.w || (a.k > b.k ? -1 : 1));
  const fewest = ranked[0].w;
  return { all: ranked.map((r) => r.x), fewest, shortest: ranked.filter((r) => r.w === fewest).map((r) => r.x), quiet };
}

/** Presses per cell as a list of presses in reading order; a cell pressed twice comes twice. */
export const pressList = (x: readonly number[]): number[] => x.flatMap((n, i) => new Array<number>(n).fill(i));

export interface LightsGame {
  lights: number[];
  /** Presses per cell, exactly as made. */
  presses: number[];
  on: number;
  solved: boolean;
  /** False for a list the game could not have produced. */
  legal: boolean;
}

export function playLights(s: LightsSpec, start: readonly number[], presses: readonly number[]): LightsGame {
  const legal = presses.length <= MOST_PRESSES && presses.every((i) => Number.isInteger(i) && i >= 0 && i < start.length);
  const made = legal ? presses : [];
  const lights = pressAll(s, start, made);
  const count = start.map(() => 0);
  for (const i of made) count[i]++;
  const on = lights.filter((v) => v !== 0).length;
  return { lights, presses: count, on, solved: legal && on === 0, legal };
}

/** The drawing's letters: '.' off, 'o' dim, '*' on. */
export const lightCells = (s: Pick<LightsSpec, 'states'>, lights: readonly number[]) => lights.map((v) => (v === 0 ? '.' : s.states === 3 && v === 1 ? 'o' : '*')).join('');
