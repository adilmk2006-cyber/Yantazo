/**
 * A chequered board (W22). Shaded squares carry a hatch pattern as well as
 * a darker tone (never colour alone); removed squares are blank with a
 * cross; dominoes are rounded outlines over two squares; marked squares get
 * a thick dashed outline and are listed in the description. Column letters
 * and row numbers run along the edges.
 */
import { useId } from 'react';
import type { BoardVisual } from '../../engine/types';
import { describeBoard } from '../../engine/curios/describe';

const S = 28;

export function BoardView({ v, label }: { v: BoardVisual; label?: string }) {
  const hatch = `bd-hatch-${useId().replace(/:/g, '')}`;
  const W = v.cols * S + 22;
  const H = v.rows * S + 22;
  const removed = new Set(v.removed);
  const marked = new Set(v.marked ?? []);
  const xy = (i: number) => [20 + (i % v.cols) * S, 2 + Math.floor(i / v.cols) * S] as const;
  return (
    <svg className="viz-board" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label ?? describeBoard(v)} style={{ maxWidth: `${Math.min(W * 1.6, 520)}px` }}>
      <defs>
        <pattern id={hatch} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="5" className="bd-hatch-line" />
        </pattern>
      </defs>
      {Array.from({ length: v.rows * v.cols }, (_, i) => {
        const [x, y] = xy(i);
        const dark = (Math.floor(i / v.cols) + (i % v.cols)) % 2 === 1;
        if (removed.has(i))
          return (
            <g key={i} className="bd-hole" data-sq={i}>
              <rect x={x} y={y} width={S} height={S} />
              <path d={`M${x + 8} ${y + 8} L${x + S - 8} ${y + S - 8} M${x + S - 8} ${y + 8} L${x + 8} ${y + S - 8}`} />
            </g>
          );
        return (
          <g key={i} className={`bd-sq${dark ? ' is-dark' : ''}`} data-sq={i}>
            <rect x={x} y={y} width={S} height={S} />
            {dark && <rect x={x} y={y} width={S} height={S} fill={`url(#${hatch})`} />}
          </g>
        );
      })}
      {(v.dominoes ?? []).map(([a, b], k) => {
        const [x1, y1] = xy(a);
        const [x2, y2] = xy(b);
        return <rect key={`d${k}`} x={Math.min(x1, x2) + 3} y={Math.min(y1, y2) + 3} width={Math.abs(x2 - x1) + S - 6} height={Math.abs(y2 - y1) + S - 6} rx={6} className="bd-domino" />;
      })}
      {[...marked].map((i) => {
        const [x, y] = xy(i);
        return <rect key={`m${i}`} x={x + 2} y={y + 2} width={S - 4} height={S - 4} className="bd-mark" />;
      })}
      {Array.from({ length: v.cols }, (_, c) => (
        <text key={`c${c}`} x={20 + c * S + S / 2} y={H - 4} textAnchor="middle" className="bd-coord">
          {'ABCDEFGHIJ'[c]}
        </text>
      ))}
      {Array.from({ length: v.rows }, (_, r) => (
        <text key={`r${r}`} x={9} y={2 + r * S + S / 2 + 4} textAnchor="middle" className="bd-coord">
          {v.rows - r}
        </text>
      ))}
    </svg>
  );
}
