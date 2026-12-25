/**
 * Slitherlink board (12.2): dots, numbers, the lines of the loop and crosses
 * on sides that are ruled out. `LoopMarks` is shared with the input, which
 * lays it over its own cells.
 */
import type { LoopVisual } from '../../engine/types';
import { describeLoop } from '../../engine/grids/describe';
import { shapeOf } from '../../engine/grids/slither';
import { range } from '../../engine/util';

/** Side of a cell in drawing units. */
export const CELL = 20;

export function LoopMarks({ rows, cols, on, off }: { rows: number; cols: number; on: readonly number[]; off: readonly number[] }) {
  const g = shapeOf(rows, cols);
  const at = (d: number): [number, number] => [(d % (cols + 1)) * CELL, Math.floor(d / (cols + 1)) * CELL];
  return (
    <>
      {off.map((e) => {
        const [[a, b], [c, d]] = g.ends[e].map(at);
        const [x, y] = [(a + c) / 2, (b + d) / 2];
        return <path key={`x${e}`} d={`M${x - 2} ${y - 2}l4 4m0 -4l-4 4`} className="lp-cross" />;
      })}
      {on.map((e) => {
        const [[a, b], [c, d]] = g.ends[e].map(at);
        return <line key={`l${e}`} x1={a} y1={b} x2={c} y2={d} className="lp-line" />;
      })}
      {range(g.dots).map((d) => (
        <circle key={d} cx={at(d)[0]} cy={at(d)[1]} r={1.3} className="lp-dot" />
      ))}
    </>
  );
}

export function LoopView({ v, size = 'md', label }: { v: LoopVisual; size?: 'xs' | 'sm' | 'md' | 'lg'; label?: string }) {
  const [W, H] = [v.cols * CELL, v.rows * CELL];
  return (
    <svg viewBox={`-3 -3 ${W + 6} ${H + 6}`} className={`viz viz-${size} viz-loop`} role="img" aria-label={label ?? describeLoop(v)}>
      {v.clues.map((k, i) =>
        k === null ? null : (
          <text key={i} x={((i % v.cols) + 0.5) * CELL} y={(Math.floor(i / v.cols) + 0.5) * CELL} className="lp-number">
            {k}
          </text>
        ),
      )}
      <LoopMarks rows={v.rows} cols={v.cols} on={v.on} off={v.off ?? []} />
    </svg>
  );
}
