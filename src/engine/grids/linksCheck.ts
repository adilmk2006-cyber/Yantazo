/**
 * Second method for Hashi, used only by `verify()`: goes through the islands
 * in reading order and tries every number of bridges to the right and down.
 * An island gets exactly what the bridges from above and from the left leave
 * open. Cells under a bridge are marked, so crossing bridges are noticed;
 * whether everything hangs together is checked at the end.
 */
import type { LinkSpec } from './links';

export function countLinks({ rows, cols, islands }: LinkSpec, most = 2): number {
  const isle = new Array<number>(rows * cols).fill(-1);
  islands.forEach((x, i) => (isle[x.at] = i));
  const next = (at: number, step: number) => {
    for (let x = at + step; x < rows * cols && (step > 1 || x % cols > 0); x += step) if (isle[x] >= 0) return isle[x];
    return -1;
  };
  const left = islands.map((x) => x.n);
  const used = new Uint8Array(rows * cols);
  const joined: [number, number][] = [];
  let found = 0;
  const whole = () => {
    const seen = new Set([0]);
    for (const x of seen)
      for (const [a, b] of joined) {
        if (a === x) seen.add(b);
        if (b === x) seen.add(a);
      }
    return seen.size === islands.length;
  };
  /** Lays or lifts a bridge; false when another one is in the way. */
  const lay = (from: number, to: number, step: number, on: 0 | 1) => {
    for (let x = from + step; x < to; x += step) {
      if (on && used[x]) {
        for (let y = from + step; y < x; y += step) used[y] = 0;
        return false;
      }
      used[x] = on;
    }
    return true;
  };
  const go = (i: number) => {
    if (found >= most) return;
    if (i === islands.length) {
      if (whole()) found++;
      return;
    }
    const { at } = islands[i];
    const [r, d] = [next(at, 1), next(at, cols)];
    const open = left[i];
    for (let right = 0; right <= Math.min(2, open); right++) {
      const down = open - right;
      if (down > 2 || (right && (r < 0 || left[r] < right)) || (down && (d < 0 || left[d] < down))) continue;
      if (right && !lay(at, islands[r].at, 1, 1)) continue;
      if (!down || lay(at, islands[d].at, cols, 1)) {
        if (right) {
          left[r] -= right;
          joined.push([i, r]);
        }
        if (down) {
          left[d] -= down;
          joined.push([i, d]);
        }
        go(i + 1);
        if (down) {
          left[d] += down;
          joined.pop();
          lay(at, islands[d].at, cols, 0);
        }
        if (right) {
          left[r] += right;
          joined.pop();
        }
      }
      if (right) lay(at, islands[r].at, 1, 0);
    }
  };
  go(0);
  return found;
}
