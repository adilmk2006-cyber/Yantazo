/**
 * A Venn diagram (W24): two or three labelled circles inside a box for
 * everyone asked. Region numbers sit at fixed points inside each region; the
 * asked region shows "?" (or a dashed outline when several regions make up
 * the group asked about).
 */
import type { VennVisual } from '../../engine/types';
import { describeVenn } from '../../engine/curios/describe';

const C2 = [
  [120, 110],
  [200, 110],
];
const P2 = [
  [85, 110],
  [235, 110],
  [160, 110],
  [295, 190],
];
const C3 = [
  [130, 95],
  [210, 95],
  [170, 160],
];
const P3 = [
  [100, 75],
  [240, 75],
  [170, 200],
  [170, 72],
  [132, 140],
  [208, 140],
  [170, 118],
  [300, 228],
];

export function VennView({ v, label }: { v: VennVisual; label?: string }) {
  const three = v.sets.length === 3;
  const centres = three ? C3 : C2;
  const points = three ? P3 : P2;
  const R = three ? 68 : 70;
  const H = three ? 250 : 210;
  const marked = new Set(v.askRegions ?? []);
  return (
    <svg className="viz-venn" viewBox={`0 0 330 ${H}`} role="img" aria-label={label ?? describeVenn(v)}>
      <rect x={4} y={4} width={322} height={H - 8} rx={10} className="vn-box" />
      {centres.map(([x, y], i) => (
        <g key={i} className="vn-set">
          <circle cx={x} cy={y} r={R} />
          <text x={three ? (i === 2 ? x : i === 0 ? x - 50 : x + 50) : i === 0 ? x - 40 : x + 40} y={three ? (i === 2 ? y + R + 14 : y - R - 4) : y - R - 4} textAnchor="middle" className="vn-label">
            {v.sets[i]}
          </text>
        </g>
      ))}
      {points.map(([x, y], i) => {
        const val = v.counts?.[i];
        const ask = v.ask === i;
        if (val === undefined && !ask && !marked.has(i)) return null;
        return (
          <g key={`p${i}`} className={`vn-region${ask ? ' is-ask' : ''}${marked.has(i) ? ' is-marked' : ''}`} data-region={i}>
            {marked.has(i) && <circle cx={x} cy={y - 4} r={14} className="vn-ring" />}
            <text x={x} y={y} textAnchor="middle">
              {ask ? '?' : (val ?? '')}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
