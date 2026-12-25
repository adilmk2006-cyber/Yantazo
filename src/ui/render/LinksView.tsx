/**
 * Hashi map (12.2): numbered islands and the bridges between them. `LinkMarks`
 * is shared with the input, which lays its own tap areas over it.
 */
import type { LinksVisual } from '../../engine/types';
import { describeLinks } from '../../engine/grids/describe';

/** Side of a cell in drawing units. */
export const CELL = 20;

interface Props extends Pick<LinksVisual, 'cols' | 'islands' | 'spans'> {
  /** What the check says about each island. */
  state?: ('done' | 'bad' | null)[];
}

export function LinkMarks({ cols, islands, spans, state }: Props) {
  const at = (cell: number): [number, number] => [((cell % cols) + 0.5) * CELL, (Math.floor(cell / cols) + 0.5) * CELL];
  return (
    <>
      {spans.map(({ from, to, n }) => {
        const [[x1, y1], [x2, y2]] = [at(from), at(to)];
        const flat = y1 === y2;
        return (n === 2 ? [-2.2, 2.2] : [0]).map((d) => (
          <line key={`${from}-${to}-${d}`} x1={x1 + (flat ? 0 : d)} x2={x2 + (flat ? 0 : d)} y1={y1 + (flat ? d : 0)} y2={y2 + (flat ? d : 0)} className="lk-line" />
        ));
      })}
      {islands.map(({ at: cell, n }, i) => (
        <g key={cell} className={`lk-isle${state?.[i] ? ` is-${state[i]}` : ''}`}>
          <circle cx={at(cell)[0]} cy={at(cell)[1]} r={7.6} />
          <text x={at(cell)[0]} y={at(cell)[1]}>
            {n}
          </text>
          {state?.[i] === 'bad' && (
            <text x={at(cell)[0] + 8} y={at(cell)[1] - 4.8} className="lk-flag">
              !
            </text>
          )}
        </g>
      ))}
    </>
  );
}

export function LinksView({ v, size = 'md', label }: { v: LinksVisual; size?: 'xs' | 'sm' | 'md' | 'lg'; label?: string }) {
  return (
    <svg viewBox={`0 0 ${v.cols * CELL} ${v.rows * CELL}`} className={`viz viz-${size} viz-links`} role="img" aria-label={label ?? describeLinks(v)}>
      <LinkMarks cols={v.cols} islands={v.islands} spans={v.spans} />
    </svg>
  );
}
