/**
 * Size illusions (W23), drawn exactly from their geometry. The two parts
 * compared carry data-part="A"/"B" and data-size, so tests can measure the
 * drawing itself. With `measure`, a ruler under each part shows its true
 * size; the rulers slide in unless motion is reduced.
 */
import type { ReactElement } from 'react';
import type { IllusionVisual } from '../../engine/types';
import { describeIllusion } from '../../engine/curios/describe';

function Ruler({ x, y, len, label }: { x: number; y: number; len: number; label: string }) {
  return (
    <g className="il-ruler" transform={`translate(${x} ${y})`}>
      <rect x={0} y={0} width={len} height={8} />
      {Array.from({ length: Math.floor(len / 10) + 1 }, (_, i) => (
        <line key={i} x1={i * 10} y1={0} x2={i * 10} y2={i % 5 === 0 ? 8 : 4} />
      ))}
      <text x={len / 2} y={19} textAnchor="middle">
        {label}
      </text>
    </g>
  );
}

export function IllusionView({ v, label }: { v: IllusionVisual; label?: string }) {
  const parts: ReactElement[] = [];
  const rulers: ReactElement[] = [];
  let W = 340;
  let H = 200;
  if (v.type === 'muller-lyer') {
    const [fin] = v.context;
    const yA = 50;
    const yB = 130;
    const x0A = 170 - v.a / 2;
    const x0B = 170 - v.b / 2;
    const f = fin * 0.7071;
    parts.push(
      <g key="A" className="il-shape">
        <line data-part="A" data-size={v.a} x1={x0A} y1={yA} x2={x0A + v.a} y2={yA} />
        {/* inward arrowheads */}
        <path d={`M${x0A + f} ${yA - f} L${x0A} ${yA} L${x0A + f} ${yA + f} M${x0A + v.a - f} ${yA - f} L${x0A + v.a} ${yA} L${x0A + v.a - f} ${yA + f}`} />
        <text x={14} y={yA + 4} className="il-tag">
          A
        </text>
      </g>,
      <g key="B" className="il-shape">
        <line data-part="B" data-size={v.b} x1={x0B} y1={yB} x2={x0B + v.b} y2={yB} />
        <path d={`M${x0B - f} ${yB - f} L${x0B} ${yB} L${x0B - f} ${yB + f} M${x0B + v.b + f} ${yB - f} L${x0B + v.b} ${yB} L${x0B + v.b + f} ${yB + f}`} />
        <text x={14} y={yB + 4} className="il-tag">
          B
        </text>
      </g>,
    );
    rulers.push(<Ruler key="ra" x={x0A} y={yA + 24} len={v.a} label={`A: ${v.a}`} />, <Ruler key="rb" x={x0B} y={yB + 24} len={v.b} label={`B: ${v.b}`} />);
    H = 190;
  } else if (v.type === 'ebbinghaus' || v.type === 'delboeuf') {
    const cA = [90, 100];
    const cB = [255, 100];
    const ring = (c: number[], r: number, ctx: number, big: boolean) =>
      v.type === 'ebbinghaus'
        ? Array.from({ length: big ? 6 : 8 }, (_, i) => {
            const ang = (i / (big ? 6 : 8)) * 2 * Math.PI;
            const d = r + ctx + (big ? 8 : 5);
            return <circle key={i} cx={c[0] + d * Math.cos(ang)} cy={c[1] + d * Math.sin(ang)} r={ctx} className="il-context" />;
          })
        : [<circle key="ring" cx={c[0]} cy={c[1]} r={ctx} className="il-ring" />];
    parts.push(
      <g key="A" className="il-shape">
        {ring(cA, v.a, v.context[0], true)}
        <circle data-part="A" data-size={v.a} cx={cA[0]} cy={cA[1]} r={v.a} className="il-target" />
        <text x={cA[0]} y={190} textAnchor="middle" className="il-tag">
          A
        </text>
      </g>,
      <g key="B" className="il-shape">
        {ring(cB, v.b, v.context[1], false)}
        <circle data-part="B" data-size={v.b} cx={cB[0]} cy={cB[1]} r={v.b} className="il-target" />
        <text x={cB[0]} y={190} textAnchor="middle" className="il-tag">
          B
        </text>
      </g>,
    );
    rulers.push(<Ruler key="ra" x={cA[0] - v.a} y={202} len={2 * v.a} label={`A: ${2 * v.a} across`} />, <Ruler key="rb" x={cB[0] - v.b} y={202} len={2 * v.b} label={`B: ${2 * v.b} across`} />);
    H = 200;
  } else if (v.type === 'ponzo') {
    // rails converge towards the top
    const top = 20;
    const bottom = 190;
    parts.push(
      <g key="rails" className="il-context-lines">
        <line x1={150} y1={top} x2={40} y2={bottom} />
        <line x1={190} y1={top} x2={300} y2={bottom} />
        {Array.from({ length: 7 }, (_, i) => {
          const y = top + 20 + i * 24;
          const t = (y - top) / (bottom - top);
          return <line key={i} x1={150 - 110 * t - 6} y1={y} x2={190 + 110 * t + 6} y2={y} className="il-sleeper" />;
        })}
      </g>,
      <g key="A" className="il-shape">
        <line data-part="A" data-size={v.a} x1={170 - v.a / 2} y1={60} x2={170 + v.a / 2} y2={60} className="il-bar" />
        <text x={170 + v.a / 2 + 8} y={64} className="il-tag">
          A
        </text>
      </g>,
      <g key="B" className="il-shape">
        <line data-part="B" data-size={v.b} x1={170 - v.b / 2} y1={160} x2={170 + v.b / 2} y2={160} className="il-bar" />
        <text x={170 + v.b / 2 + 8} y={164} className="il-tag">
          B
        </text>
      </g>,
    );
    rulers.push(<Ruler key="ra" x={170 - v.a / 2} y={66} len={v.a} label={`A: ${v.a}`} />, <Ruler key="rb" x={170 - v.b / 2} y={166} len={v.b} label={`B: ${v.b}`} />);
    H = 200;
  } else {
    // vertical–horizontal: an upside-down T
    const baseY = 170;
    parts.push(
      <g key="A" className="il-shape">
        <line data-part="A" data-size={v.a} x1={170 - v.a / 2} y1={baseY} x2={170 + v.a / 2} y2={baseY} />
        <text x={170 + v.a / 2 + 8} y={baseY + 4} className="il-tag">
          A
        </text>
      </g>,
      <g key="B" className="il-shape">
        <line data-part="B" data-size={v.b} x1={170} y1={baseY} x2={170} y2={baseY - v.b} />
        <text x={178} y={baseY - v.b + 4} className="il-tag">
          B
        </text>
      </g>,
    );
    rulers.push(
      <Ruler key="ra" x={170 - v.a / 2} y={baseY + 8} len={v.a} label={`A: ${v.a}`} />,
      <g key="rb" transform={`translate(${170 - 14} ${baseY}) rotate(-90)`}>
        <Ruler x={0} y={0} len={v.b} label={`B: ${v.b}`} />
      </g>,
    );
    H = 200;
    W = 340;
  }
  const extra = v.measure ? 34 : 0;
  return (
    <svg className={`viz-illusion${v.measure ? ' is-measured' : ''}`} viewBox={`0 0 ${W} ${H + extra}`} role="img" aria-label={label ?? describeIllusion(v)} data-type={v.type}>
      {parts}
      {v.measure && <g className="il-rulers">{rulers}</g>}
    </svg>
  );
}
