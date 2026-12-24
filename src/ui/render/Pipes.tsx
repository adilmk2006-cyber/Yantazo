/**
 * A board of pipes (10.7). Pipes joined to the source have a filled core, the
 * others are hollow. The source is a square, an outlet a round end; locked
 * tiles have bolts in the corners and blocked cells are hatched.
 */
import type { PipesVisual } from '../../engine/types';
import { DIRS, DOWN, judgePipes, LEFT, RIGHT, UP } from '../../engine/grids/pipes';
import { describePipes } from '../../engine/grids/describe';

const EDGE: Record<number, string> = { [UP]: '6 0', [RIGHT]: '12 6', [DOWN]: '6 12', [LEFT]: '0 6' };

/** One tile on a 12 × 12 square. */
export function PipeTile({ mask, joined, source, locked }: { mask: number; joined: boolean; source?: boolean; locked?: boolean }) {
  if (!mask) return <path d="M0 4L4 0M0 8L8 0M0 12L12 0M4 12L12 4M8 12L12 8" className="pp-hatch" />;
  const arms = DIRS.filter((d) => mask & d);
  // two arms are one line, so that a bend has no gap on its outer side
  const d = arms.length === 2 ? `M${EDGE[arms[0]]}L6 6L${EDGE[arms[1]]}` : arms.map((x) => `M6 6L${EDGE[x]}`).join('');
  const core = joined ? 'pp-core is-joined' : 'pp-core';
  return (
    <>
      {locked && <path d="M1.4 1.4h.01M10.6 1.4h.01M1.4 10.6h.01M10.6 10.6h.01" className="pp-bolt" />}
      <path d={d} className="pp-pipe" />
      {arms.length === 1 && !source && <circle cx={6} cy={6} r={3} className="pp-end" />}
      <path d={d} className={core} />
      {arms.length === 1 && !source && <circle cx={6} cy={6} r={1.9} className={joined ? 'pp-bulb is-joined' : 'pp-bulb'} />}
      {source && (
        <>
          <rect x={2.9} y={2.9} width={6.2} height={6.2} rx={1} className="pp-source" />
          <path d="M6 4L8 6L6 8L4 6Z" className="pp-mark" />
        </>
      )}
    </>
  );
}

const S = 12;
export function PipesView({ v, size = 'md', label }: { v: PipesVisual; size?: 'xs' | 'sm' | 'md' | 'lg'; label?: string }) {
  const W = v.cols * S;
  const H = v.rows * S;
  const masks = [...v.tiles].map((x) => (x === '.' ? 0 : parseInt(x, 16)));
  const { joined } = judgePipes(v.rows, v.cols, masks, v.source);
  return (
    <svg viewBox={`-1 -1 ${W + 2} ${H + 2}`} className={`viz viz-${size} viz-pipes`} role="img" aria-label={label ?? describePipes(v)}>
      <rect width={W} height={H} className="pp-board" />
      {masks.map((mask, i) => (
        <g key={i} transform={`translate(${(i % v.cols) * S} ${Math.floor(i / v.cols) * S})`}>
          <rect width={S} height={S} className="pp-cell" />
          <PipeTile mask={mask} joined={joined[i]} source={i === v.source} locked={v.locked?.includes(i)} />
        </g>
      ))}
      <rect width={W} height={H} className="pp-border" />
    </svg>
  );
}
