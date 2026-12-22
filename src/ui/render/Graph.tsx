/**
 * One-stroke pictures (W8): line drawings with lettered points, and river
 * towns with numbered bridges. In explanations each point or piece of land
 * also shows its count; odd counts get a ring and the word "odd" is in the
 * description, so the mark never relies on colour.
 */
import type { BridgesVisual, GraphVisual } from '../../engine/types';
import type { VisualSize } from './VisualView';
import { MAPS } from '../../engine/content/onestroke';
import { bridgeDegrees, describeBridges, describeGraph, graphDegrees } from '../../engine/curios/describe';

export function GraphView({ v, size, label }: { v: GraphVisual; size: VisualSize; label?: string }) {
  const cx = v.nodes.reduce((s, n) => s + n.x, 0) / v.nodes.length;
  const cy = v.nodes.reduce((s, n) => s + n.y, 0) / v.nodes.length;
  const deg = v.degrees ? graphDegrees(v) : null;
  // labels sit outside the figure, away from its middle; counts on the other side of the label
  const away = (x: number, y: number, r: number): [number, number] => {
    const dx = x - cx;
    const dy = y - cy;
    const len = Math.hypot(dx, dy);
    if (len < 4) return [x + r * 0.7, y - r * 0.7];
    return [x + (dx / len) * r, y + (dy / len) * r];
  };
  const line = (a: number, b: number) => ({ x1: v.nodes[a].x, y1: v.nodes[a].y, x2: v.nodes[b].x, y2: v.nodes[b].y });
  return (
    <svg viewBox="-22 -14 144 128" className={`viz viz-${size} viz-graph`} role="img" aria-label={label ?? describeGraph(v)}>
      {v.edges.map(([a, b], i) => (
        <line key={i} {...line(a, b)} className={`gr-line${i === v.removed ? ' is-removed' : ''}`} />
      ))}
      {v.removed !== undefined && (
        <text x={(v.nodes[v.edges[v.removed][0]].x + v.nodes[v.edges[v.removed][1]].x) / 2} y={(v.nodes[v.edges[v.removed][0]].y + v.nodes[v.edges[v.removed][1]].y) / 2} className="gr-x">
          ×
        </text>
      )}
      {v.added && <line {...line(v.added[0], v.added[1])} className="gr-line is-added" />}
      {v.nodes.map((n, i) => {
        const [lx, ly] = away(n.x, n.y, 9);
        const odd = deg ? deg[i] % 2 === 1 : false;
        // with a count beside the letter, anchor the text on the side away from the point
        const anchor = !deg || Math.abs(lx - n.x) < 3 ? 'middle' : lx < n.x ? 'end' : 'start';
        return (
          <g key={i}>
            {odd && <circle cx={n.x} cy={n.y} r={5.2} className="gr-odd" />}
            <circle cx={n.x} cy={n.y} r={2.6} className="gr-point" />
            <text x={anchor === 'middle' ? lx : n.x + (lx - n.x) * 0.8} y={ly} className="gr-label" textAnchor={anchor}>
              {n.label}
              {deg ? <tspan className="gr-count">{` ${deg[i]}`}</tspan> : null}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function BridgesView({ v, size, label }: { v: BridgesVisual; size: VisualSize; label?: string }) {
  const spec = MAPS[v.layout];
  const deg = v.degrees ? bridgeDegrees(v) : null;
  const ends = (b: { a: number; b: number; slot: number }) => {
    const key = b.a < b.b ? `${b.a}-${b.b}` : `${b.b}-${b.a}`;
    return spec.slots[key][b.slot];
  };
  const bridge = (b: { a: number; b: number; slot: number }, n: string, cls: string, key: string) => {
    const [x1, y1, x2, y2] = ends(b);
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    return (
      <g key={key} className={`br ${cls}`}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} className="br-deck" />
        <line x1={x1} y1={y1} x2={x2} y2={y2} className="br-planks" />
        <circle cx={mx} cy={my} r={7.5} className="br-badge" />
        <text x={mx} y={my} className="br-num">
          {n}
        </text>
      </g>
    );
  };
  return (
    <svg viewBox="0 0 300 200" className={`viz viz-${size} viz-bridges`} role="img" aria-label={label ?? describeBridges(v)}>
      <rect x={0} y={0} width={300} height={200} className="br-water" />
      {spec.land.map((d, i) => (
        <g key={i}>
          <path d={d} className="br-land" />
          {i === 0 && spec.water && <path d={spec.water} className="br-water" />}
        </g>
      ))}
      {v.bridges.map((b, i) => bridge(b, String(i + 1), i === v.removed ? 'is-removed' : '', `b${i}`))}
      {v.added && bridge(v.added, '+', 'is-added', 'new')}
      {spec.regions.map((r, i) => {
        const odd = deg ? deg[i] % 2 === 1 : false;
        return (
          <g key={i} className="br-region">
            {odd && <circle cx={r.label[0]} cy={r.label[1]} r={14} className="br-odd" />}
            <circle cx={r.label[0]} cy={r.label[1]} r={9.5} className="br-label-bg" />
            <text x={r.label[0]} y={r.label[1]} className="br-label">
              {String.fromCharCode(65 + i)}
            </text>
            {deg && (
              <text x={r.label[0] + 22} y={r.label[1]} className="br-count">
                {deg[i]}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
