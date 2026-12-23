/**
 * A second way through a gear mechanism (W21), used by `verify()`: a
 * union–find that keeps, for each gear, its direction relative to its
 * group's root (parity) and its speed relative to the root (a fraction).
 * Joining two gears already in one group checks both; any disagreement
 * means the mechanism jams.
 */
import type { Frac } from '../chance/frac';
import { div, eq, frac, mul } from '../chance/frac';
import type { Mechanism } from './gears';

export function checkSpin(m: Mechanism, rpm: number): { jam: boolean; speed: Frac[] | null } {
  const n = m.gears.length;
  const parent = Array.from({ length: n }, (_, i) => i);
  const rel = Array.from({ length: n }, () => frac(1)); // speed of i = rel[i] × speed of parent[i] (signed)
  const find = (i: number): [number, Frac] => {
    if (parent[i] === i) return [i, frac(1)];
    const [root, r] = find(parent[i]);
    parent[i] = root;
    rel[i] = mul(rel[i], r);
    return [root, rel[i]];
  };
  for (const l of m.links) {
    // speed(b) = f × speed(a)
    const sign = l.kind === 'mesh' || l.kind === 'crossed' ? -1 : 1;
    const f = l.kind === 'axle' ? frac(sign) : mul(frac(sign), frac(m.gears[l.a].teeth, m.gears[l.b].teeth));
    const [ra, xa] = find(l.a);
    const [rb, xb] = find(l.b);
    if (ra === rb) {
      if (!eq(xb, mul(f, xa))) return { jam: true, speed: null };
    } else {
      // attach rb under ra: speed(rb) = speed(b) / xb = f × xa / xb × speed(ra)
      parent[rb] = ra;
      rel[rb] = div(mul(f, xa), xb);
    }
  }
  const speed = m.gears.map((_, i) => {
    const [root, x] = find(i);
    const [, x0] = find(0);
    void root;
    return mul(div(x, x0), frac(rpm));
  });
  return { jam: false, speed };
}
