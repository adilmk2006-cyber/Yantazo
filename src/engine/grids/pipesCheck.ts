/**
 * The second method for pipes (10.7), used by `verify()`: no deductions. It
 * lays the tiles one by one in reading order, each in every way that meets
 * the tiles above and to the left, and drops a branch as soon as a group of
 * tiles is finished before the last one. Counts networks, not turns: a
 * straight pipe turned halfway is the same.
 */
const COUNT = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
/** Same number of openings, and straight or bent alike. */
const alike = (a: number, b: number) => COUNT[a] === COUNT[b] && (COUNT[a] !== 2 || (a % 5 === 0) === (b % 5 === 0));

export function countNetworks(rows: number, cols: number, tiles: readonly number[], locked: readonly number[], most = 2): { count: number; first: number[] | null } {
  const n = rows * cols;
  const total = tiles.filter(Boolean).length;
  const put = new Array<number>(n).fill(0);
  let count = 0;
  let first: number[] | null = null;
  // which group each tile belongs to, and for each group its size and its openings that still wait for a tile
  const go = (i: number, group: number[], size: number[], waiting: number[]) => {
    if (count >= most) return;
    if (i === n) {
      count++;
      first ??= put.slice();
      return;
    }
    const top = i >= cols ? (put[i - cols] & 4) !== 0 : false;
    const left = i % cols ? (put[i - 1] & 2) !== 0 : false;
    if (tiles[i] === 0) {
      if (top || left) return;
      put[i] = 0;
      go(i + 1, [...group, -1], size, waiting);
      return;
    }
    for (let m = 1; m < 16; m++) {
      if (!alike(m, tiles[i]) || (locked.includes(i) && m !== tiles[i])) continue;
      if (((m & 1) !== 0) !== top || ((m & 8) !== 0) !== left) continue;
      if ((m & 2 && i % cols === cols - 1) || (m & 4 && i + cols >= n)) continue;
      put[i] = m;
      const g = [...group, i];
      const sz = size.slice();
      const wait = waiting.slice();
      sz[i] = 1;
      wait[i] = (m & 2 ? 1 : 0) + (m & 4 ? 1 : 0);
      let ring = false;
      const join = (other: number) => {
        const a = g[other];
        const b = g[i];
        if (a === b) ring = true;
        else {
          sz[b] += sz[a];
          wait[b] += wait[a];
          for (let k = 0; k <= i; k++) if (g[k] === a) g[k] = b;
        }
        wait[b]--;
      };
      if (top) join(i - cols);
      if (left) join(i - 1);
      if (ring || (wait[g[i]] === 0 && sz[g[i]] < total)) continue;
      go(i + 1, g, sz, wait);
    }
    put[i] = 0;
  };
  go(0, [], [], []);
  return { count, first };
}
