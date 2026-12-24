/**
 * The second method for Lights Out (10.6), used by `verify()`: no equations.
 * It decides the cells one by one in reading order. A light is settled as
 * soon as the last cell that reaches it is decided, and if it is not off by
 * then the branch ends. So every set of presses is tried or ruled out.
 */
export interface LightsCount {
  solutions: number;
  fewest: number;
  /** How many solutions use the fewest presses. */
  shortest: number;
  /** For each cell, how many of those press it. */
  used: number[];
}

export function searchLights(rows: number, cols: number, diagonal: boolean, wrap: boolean, states: number, lights: readonly number[]): LightsCount {
  const n = rows * cols;
  const touches = (a: number, b: number): boolean => {
    if (a === b) return true;
    let dr = Math.abs(Math.floor(a / cols) - Math.floor(b / cols));
    let dc = Math.abs((a % cols) - (b % cols));
    if (wrap) {
      dr = Math.min(dr, rows - dr);
      dc = Math.min(dc, cols - dc);
    }
    return diagonal ? dr === 1 && dc === 1 : dr + dc === 1;
  };
  const reach = Array.from({ length: n }, (_, a) => Array.from({ length: n }, (_, b) => b).filter((b) => touches(a, b)));
  const settled = Array.from({ length: n }, () => [] as number[]);
  reach.forEach((cells, light) => settled[Math.max(...cells)].push(light));
  const now = lights.slice();
  const put = new Array<number>(n).fill(0);
  const out: LightsCount = { solutions: 0, fewest: Infinity, shortest: 0, used: new Array<number>(n).fill(0) };
  const go = (i: number, made: number) => {
    if (i === n) {
      out.solutions++;
      if (made > out.fewest) return;
      if (made < out.fewest) {
        out.fewest = made;
        out.shortest = 0;
        out.used.fill(0);
      }
      out.shortest++;
      put.forEach((v, c) => v && out.used[c]++);
      return;
    }
    for (let k = 0; k < states; k++) {
      put[i] = k;
      if (settled[i].every((light) => now[light] % states === 0)) go(i + 1, made + k);
      for (const light of reach[i]) now[light]++;
    }
    put[i] = 0;
    for (const light of reach[i]) now[light] -= states;
  };
  go(0, 0);
  return out;
}
