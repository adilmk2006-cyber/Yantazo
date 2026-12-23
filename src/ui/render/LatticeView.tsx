/**
 * Line figures on a dot lattice (E5): every lattice point as a small dot,
 * the figure's unit segments as lines; marked segments (the hidden shape, in
 * answers) are drawn thick and dashed — a pattern, not just a colour. The
 * description lists every line by its end points, so the figure can be read
 * without seeing it.
 */
import type { LatticeVisual } from '../../engine/types';
import { describeLattice, screen } from '../../engine/visual/embedded';

const U = 20;

export function LatticeView({ v, label }: { v: LatticeVisual; label?: string }) {
  const pts: [number, number][] = [];
  if (v.lattice === 'square') for (let i = 0; i < v.n; i++) for (let j = 0; j < v.n; j++) pts.push([i, j]);
  else for (let r = 0; r <= v.n; r++) for (let q = 0; q <= v.n - r; q++) pts.push([q, r]);
  const S = (p: [number, number]) => {
    const [x, y] = screen(v.lattice, p);
    return [x * U + 8, y * U + 8] as const;
  };
  const xs = pts.map((p) => S(p)[0]);
  const ys = pts.map((p) => S(p)[1]);
  const W = Math.max(...xs) + 8;
  const H = Math.max(...ys) + 8;
  return (
    <svg className="viz-lattice" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label ?? describeLattice(v)}>
      {pts.map((p) => {
        const [x, y] = S(p);
        return <circle key={`${p[0]},${p[1]}`} cx={x} cy={y} r={1.6} className="lt-dot" />;
      })}
      {v.segments.map(([a, b], i) => {
        const [x1, y1] = S(a);
        const [x2, y2] = S(b);
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="lt-seg" />;
      })}
      {v.highlight?.map(([a, b], i) => {
        const [x1, y1] = S(a);
        const [x2, y2] = S(b);
        return <line key={`h${i}`} x1={x1} y1={y1} x2={x2} y2={y2} className="lt-hl" data-highlight />;
      })}
    </svg>
  );
}
