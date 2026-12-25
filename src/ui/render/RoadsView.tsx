/**
 * One-way roads with their labels (10.2). Each road ends in an arrowhead; a
 * new road is dashed and tagged "new", a closed one is dashed with a cross and
 * tagged "closed", so neither relies on colour.
 */
import type { ReactNode } from 'react';
import type { RoadsVisual } from '../../engine/types';
import type { VisualSize } from './VisualView';
import { describeRoads } from '../../engine/games/describe';

/** Radius of a stop. */
export const R = 17;

/** `traffic` is drawn on the roads, under the stops and the labels ("Show me"). */
export function RoadsView({ v, size, label, traffic }: { v: RoadsVisual; size: VisualSize; label?: string; traffic?: ReactNode }) {
  const crossing = v.roads.filter((r) => Math.abs(v.nodes[r.a].y - v.nodes[r.b].y) > 100 && v.nodes[r.a].x !== v.nodes[r.b].x);
  const upright = v.roads.find((r) => v.nodes[r.a].x === v.nodes[r.b].x);
  /** Where along the road its label sits, so that labels in the middle of the picture stay apart. */
  const place = (r: RoadsVisual['roads'][number]) => {
    if (!crossing.includes(r)) return 0.48;
    if (crossing.length > 1) return 0.3;
    return !upright ? 0.48 : v.nodes[upright.a].x === v.nodes[r.a].x ? 0.68 : 0.32;
  };
  return (
    <svg viewBox="0 0 360 220" className={`viz viz-${size} viz-roads`} role="img" aria-label={label ?? describeRoads(v)}>
      {v.roads.map((r, i) => {
        const [p, q] = [v.nodes[r.a], v.nodes[r.b]];
        const len = Math.hypot(q.x - p.x, q.y - p.y);
        const [ux, uy] = [(q.x - p.x) / len, (q.y - p.y) / len];
        const [ex, ey] = [q.x - ux * (R + 3), q.y - uy * (R + 3)];
        const [bx, by] = [ex - ux * 9, ey - uy * 9];
        return (
          <g key={i} className={`rd-road${r.state ? ` is-${r.state}` : ''}`}>
            <line x1={p.x + ux * R} y1={p.y + uy * R} x2={bx} y2={by} className="rd-line" />
            <path
              d={`M${ex.toFixed(1)} ${ey.toFixed(1)}L${(bx - uy * 5.5).toFixed(1)} ${(by + ux * 5.5).toFixed(1)}L${(bx + uy * 5.5).toFixed(1)} ${(by - ux * 5.5).toFixed(1)}Z`}
              className="rd-tip"
            />
          </g>
        );
      })}
      {traffic}
      {v.nodes.map((n, i) => (
        <g key={i}>
          <circle cx={n.x} cy={n.y} r={R} className={`rd-node${i === 0 || i === v.nodes.length - 1 ? ' is-end' : ''}`} />
          <text x={n.x} y={n.y} className={n.label.length > 1 ? 'rd-word' : 'rd-letter'}>
            {n.label}
          </text>
        </g>
      ))}
      {v.roads.map((r, i) => {
        const [p, q] = [v.nodes[r.a], v.nodes[r.b]];
        const at = place(r);
        const [x, y] = [p.x + (q.x - p.x) * at, p.y + (q.y - p.y) * at];
        const tag = r.state === 'new' ? 'new' : r.state === 'closed' ? '✕ closed' : '';
        const lines = [tag, r.label, r.load ?? ''].filter(Boolean);
        const w = Math.max(...lines.map((t) => t.length)) * 6.3 + 10;
        const h = lines.length * 13 + 5;
        return (
          <g key={i} className={`rd-tag${r.state ? ` is-${r.state}` : ''}`}>
            <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={5} />
            {lines.map((t, k) => (
              <text key={k} x={x} y={y - h / 2 + 9 + k * 13} className={t === r.load ? 'rd-load' : t === tag ? 'rd-state' : ''}>
                {t}
              </text>
            ))}
          </g>
        );
      })}
    </svg>
  );
}
