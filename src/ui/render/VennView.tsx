/**
 * A Venn diagram (W24): two or three labelled circles inside a box for
 * everyone asked. Region numbers sit at fixed points inside each region; the
 * asked region shows "?" (or a dashed outline when several regions make up
 * the group asked about).
 *
 * Syllogism diagrams (E1) carry `marks` instead: a region ruled out is
 * hatched (pattern, not colour — clipped to the circles it lies in and
 * masked by the others), and a region that must hold someone gets a cross.
 */
import { useId } from 'react';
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

/** Circle membership of each region, in VENN_REGIONS order. */
const MEMBERS: Record<number, number[]> = { 2: [1, 2, 3, 0], 3: [1, 2, 4, 3, 5, 6, 7, 0] };

export function VennView({ v, label }: { v: VennVisual; label?: string }) {
  const uid = useId().replace(/:/g, '');
  const three = v.sets.length === 3;
  const centres = three ? C3 : C2;
  const points = three ? P3 : P2;
  const R = three ? 68 : 70;
  const H = three ? 250 : 210;
  const marked = new Set(v.askRegions ?? []);
  return (
    <svg className="viz-venn" viewBox={`0 0 330 ${H}`} role="img" aria-label={label ?? describeVenn(v)}>
      <rect x={4} y={4} width={322} height={H - 8} rx={10} className="vn-box" />
      {v.marks && (
        <defs>
          <pattern id={`${uid}-hatch`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="7" className="vn-hatch" />
          </pattern>
          {centres.map(([x, y], k) => (
            <clipPath key={k} id={`${uid}-c${k}`}>
              <circle cx={x} cy={y} r={R} />
            </clipPath>
          ))}
          {MEMBERS[v.sets.length].map((bits, i) => (
            <mask key={i} id={`${uid}-x${i}`}>
              <rect x={0} y={0} width={330} height={H} fill="white" />
              {centres.map(([x, y], k) => (!((bits >> k) & 1) ? <circle key={k} cx={x} cy={y} r={R} fill="black" /> : null))}
            </mask>
          ))}
        </defs>
      )}
      {v.marks?.map((m, i) => {
        const bits = MEMBERS[v.sets.length][i];
        if (m !== 'empty' || !bits) return null;
        const ins = centres.map((_, k) => k).filter((k) => (bits >> k) & 1);
        let inner = <rect x={0} y={0} width={330} height={H} fill={`url(#${uid}-hatch)`} mask={`url(#${uid}-x${i})`} />;
        for (const k of ins) inner = <g clipPath={`url(#${uid}-c${k})`}>{inner}</g>;
        return (
          <g key={`e${i}`} className="vn-empty" data-region={i} data-mark="empty">
            {inner}
          </g>
        );
      })}
      {centres.map(([x, y], i) => (
        <g key={i} className="vn-set">
          <circle cx={x} cy={y} r={R} />
          <text x={three ? (i === 2 ? x : i === 0 ? x - 50 : x + 50) : i === 0 ? x - 40 : x + 40} y={three ? (i === 2 ? y + R + 14 : y - R - 4) : y - R - 4} textAnchor="middle" className="vn-label">
            {v.sets[i]}
          </text>
        </g>
      ))}
      {v.marks?.map((m, i) =>
        m === 'some' ? (
          <text key={`s${i}`} x={points[i][0]} y={points[i][1] + 6} textAnchor="middle" className="vn-cross" data-region={i} data-mark="some">
            ×
          </text>
        ) : null,
      )}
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
