/**
 * W21 — gears and belts. Gears (and belt pulleys) are joined by links:
 *  - 'mesh': teeth engage — opposite direction, speed × (teeth here / teeth there);
 *  - 'open': an open belt — same direction, same speed ratio as a mesh;
 *  - 'crossed': a crossed belt — opposite direction, same ratio;
 *  - 'axle': fixed on one axle — same direction, same speed.
 *
 * `spin` turns gear 0 clockwise at `rpm` and spreads the motion along the
 * links (a breadth-first walk with exact fractions); a link that disagrees
 * with what is already set makes the mechanism jam (an odd loop of
 * reversing links, or speeds that cannot match round a loop).
 * `layout` places the gears so meshing teeth touch and nothing else overlaps.
 */
import type { Frac } from '../chance/frac';
import { div, eq, frac, mul } from '../chance/frac';
import type { Rng } from '../rng';

export type LinkKind = 'mesh' | 'open' | 'crossed' | 'axle';
export interface Gear {
  name: string;
  teeth: number;
}
export interface Link {
  a: number;
  b: number;
  kind: LinkKind;
}
export interface Mechanism {
  gears: Gear[];
  links: Link[];
}

export interface Spin {
  /** Signed turns a minute: positive = clockwise. Null if the gear is not reached. */
  speed: (Frac | null)[];
  jam: { link: Link; why: 'direction' | 'speed' } | null;
}

export const reverses = (k: LinkKind) => k === 'mesh' || k === 'crossed';

export function linkSpeed(m: Mechanism, l: Link, from: number, v: Frac): Frac {
  const to = l.a === from ? l.b : l.a;
  const ratio = l.kind === 'axle' ? frac(1) : div(frac(m.gears[from].teeth), frac(m.gears[to].teeth));
  const s = mul(v, ratio);
  return reverses(l.kind) ? mul(s, frac(-1)) : s;
}

export function spin(m: Mechanism, rpm: number): Spin {
  const speed: (Frac | null)[] = m.gears.map(() => null);
  speed[0] = frac(rpm);
  const queue = [0];
  for (let h = 0; h < queue.length; h++) {
    const g = queue[h];
    for (const l of m.links) {
      if (l.a !== g && l.b !== g) continue;
      const to = l.a === g ? l.b : l.a;
      const v = linkSpeed(m, l, g, speed[g]!);
      if (speed[to] === null) {
        speed[to] = v;
        queue.push(to);
      } else if (!eq(speed[to]!, v)) {
        const why = Math.sign(speed[to]!.n) !== Math.sign(v.n) ? 'direction' : 'speed';
        return { speed, jam: { link: l, why } };
      }
    }
  }
  return { speed, jam: null };
}

/** Radius for drawing: proportional to teeth. */
export const radius = (teeth: number) => teeth * 1.6;

export interface Placed {
  x: number;
  y: number;
  r: number;
}

/**
 * Place gears: each new gear joins one already placed (mesh: touching; belt:
 * a gap; axle: same centre). `extra` links (loops) are only allowed if the
 * geometry fits them — a mesh loop is placed by circle intersection.
 */
export function layout(rng: Rng, m: Mechanism): Placed[] | null {
  const pos: (Placed | null)[] = m.gears.map(() => null);
  pos[0] = { x: 0, y: 0, r: radius(m.gears[0].teeth) };
  const placedBy = new Map<number, Link[]>();
  for (const l of m.links) {
    const k = Math.max(l.a, l.b);
    placedBy.set(k, [...(placedBy.get(k) ?? []), l]);
  }
  for (let i = 1; i < m.gears.length; i++) {
    const r = radius(m.gears[i].teeth);
    const ls = (placedBy.get(i) ?? []).filter((l) => Math.min(l.a, l.b) < i);
    if (!ls.length) return null;
    let ok = false;
    for (let t = 0; t < 40 && !ok; t++) {
      let cand: Placed | null = null;
      const meshes = ls.filter((l) => l.kind === 'mesh');
      if (ls.some((l) => l.kind === 'axle')) {
        const p = pos[Math.min(ls[0].a, ls[0].b)]!;
        cand = { x: p.x, y: p.y, r };
      } else if (meshes.length >= 2) {
        // touch two placed gears at once: circle intersection
        const p = pos[Math.min(meshes[0].a, meshes[0].b)]!;
        const q = pos[Math.min(meshes[1].a, meshes[1].b)]!;
        const r1 = p.r + r;
        const r2 = q.r + r;
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d > r1 + r2 || d < Math.abs(r1 - r2)) return null;
        const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
        const hgt = Math.sqrt(Math.max(0, r1 * r1 - a * a));
        const mx = p.x + (a * (q.x - p.x)) / d;
        const my = p.y + (a * (q.y - p.y)) / d;
        const sgn = rng.chance(0.5) ? 1 : -1;
        cand = { x: mx + (sgn * hgt * (q.y - p.y)) / d, y: my - (sgn * hgt * (q.x - p.x)) / d, r };
      } else {
        const l = ls[0];
        const p = pos[Math.min(l.a, l.b)]!;
        const ang = ((rng.int(-50, 50) + (t > 20 ? rng.int(0, 360) : 0)) * Math.PI) / 180;
        const dist = l.kind === 'mesh' ? p.r + r : p.r + r + rng.int(18, 34);
        cand = { x: p.x + dist * Math.cos(ang), y: p.y + dist * Math.sin(ang), r };
      }
      // no overlap with gears it is not joined to; belts must be long enough
      const joined = new Set(ls.map((l) => Math.min(l.a, l.b)));
      const axleMates = new Set(ls.filter((l) => l.kind === 'axle').map((l) => Math.min(l.a, l.b)));
      ok = pos.every((p, j) => {
        if (!p || j >= i) return true;
        const d = Math.hypot(p.x - cand!.x, p.y - cand!.y);
        if (axleMates.has(j)) return true;
        if (joined.has(j)) return ls.find((l) => Math.min(l.a, l.b) === j)!.kind === 'mesh' ? Math.abs(d - (p.r + r)) < 0.01 : d > p.r + r + 10;
        // not joined: must not touch
        return d > p.r + r + 6;
      });
      if (ok) pos[i] = cand;
    }
    if (!ok) return null;
  }
  return pos as Placed[];
}

export const dirWord = (v: Frac) => (v.n > 0 ? 'clockwise' : 'anticlockwise');
export const speedText = (v: Frac) => {
  const a = { n: Math.abs(v.n), d: v.d };
  return a.d === 1 ? `${a.n}` : `${a.n}/${a.d}`;
};
