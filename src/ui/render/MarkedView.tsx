/** Boards with shaded cells (12.2 Nurikabe): numbers, shading, crosses the player made and wrong cells. */
import type { MarkedVisual } from '../../engine/types';
import { describeMarked } from '../../engine/grids/describe';
import { range } from '../../engine/util';

const S = 20;

export function MarkedView({ v, size = 'md', label }: { v: MarkedVisual; size?: 'xs' | 'sm' | 'md' | 'lg'; label?: string }) {
  const [W, H] = [v.cols * S, v.rows * S];
  const at = (i: number): [number, number] => [(i % v.cols) * S, Math.floor(i / v.cols) * S];
  return (
    <svg viewBox={`-1 -1 ${W + 2} ${H + 2}`} className={`viz viz-${size} viz-marked`} role="img" aria-label={label ?? describeMarked(v)}>
      <rect x={0} y={0} width={W} height={H} className="mk-bg" />
      {v.on.map((i) => (
        <rect key={`s${i}`} x={at(i)[0]} y={at(i)[1]} width={S} height={S} className="mk-shade" />
      ))}
      {range(v.cols - 1).map((k) => (
        <line key={`v${k}`} x1={(k + 1) * S} y1={0} x2={(k + 1) * S} y2={H} className="mk-grid" />
      ))}
      {range(v.rows - 1).map((k) => (
        <line key={`h${k}`} x1={0} y1={(k + 1) * S} x2={W} y2={(k + 1) * S} className="mk-grid" />
      ))}
      {v.clues?.map((k, i) =>
        k === null ? null : (
          <text key={`t${i}`} x={at(i)[0] + S / 2} y={at(i)[1] + S / 2} className="mk-number">
            {k}
          </text>
        ),
      )}
      {v.off?.map((i) => (
        <circle key={`o${i}`} cx={at(i)[0] + S / 2} cy={at(i)[1] + S / 2} r={1.8} className="mk-off" />
      ))}
      {v.wrong?.map((i) => (
        <path key={`w${i}`} d={`M${at(i)[0] + 4} ${at(i)[1] + 4}l${S - 8} ${S - 8}m0 ${8 - S}l${8 - S} ${S - 8}`} className="mk-wrong" />
      ))}
      <rect x={0} y={0} width={W} height={H} className="mk-border" />
    </svg>
  );
}
