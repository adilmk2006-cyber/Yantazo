/**
 * Boards with shaded cells or stars (12.2 Nurikabe, Star Battle): numbers or
 * regions, marks, dots the player made and wrong cells. `RegionLines` and
 * `Star` are shared with the input.
 */
import type { MarkedVisual } from '../../engine/types';
import { describeMarked } from '../../engine/grids/describe';
import { range, unique } from '../../engine/util';
import { areaLetter } from '../../engine/grids/starsText';

/** Side of a cell in drawing units. */
export const CELL = 20;
const S = CELL;

/** Thick lines between the regions, and the letter of each in its first cell. */
export function RegionLines({ rows, cols, regions }: { rows: number; cols: number; regions: readonly number[] }) {
  const lines = regions.flatMap((r, i) => {
    const [x, y] = [(i % cols) * S, Math.floor(i / cols) * S];
    return [...(i % cols < cols - 1 && regions[i + 1] !== r ? [`M${x + S} ${y}v${S}`] : []), ...(i < cols * (rows - 1) && regions[i + cols] !== r ? [`M${x} ${y + S}h${S}`] : [])];
  });
  return (
    <>
      <path d={lines.join('')} className="mk-region" />
      {unique(regions).map((r) => {
        const i = regions.indexOf(r);
        return (
          <text key={r} x={(i % cols) * S + 2.2} y={Math.floor(i / cols) * S + 7} className="mk-letter">
            {areaLetter(r)}
          </text>
        );
      })}
    </>
  );
}

const POINTS = range(10).map((k) => [Math.sin((k * Math.PI) / 5), -Math.cos((k * Math.PI) / 5)].map((v) => v * (k % 2 ? 2.7 : 6.4)));
export function Star({ at, cols, bad }: { at: number; cols: number; bad?: boolean }) {
  const [x, y] = [((at % cols) + 0.5) * S, (Math.floor(at / cols) + 0.5) * S + 1];
  return <polygon points={POINTS.map(([dx, dy]) => `${(x + dx).toFixed(2)},${(y + dy).toFixed(2)}`).join(' ')} className={`mk-star${bad ? ' is-bad' : ''}`} />;
}

export function MarkedView({ v, size = 'md', label }: { v: MarkedVisual; size?: 'xs' | 'sm' | 'md' | 'lg'; label?: string }) {
  const [W, H] = [v.cols * S, v.rows * S];
  const at = (i: number): [number, number] => [(i % v.cols) * S, Math.floor(i / v.cols) * S];
  return (
    <svg viewBox={`-1 -1 ${W + 2} ${H + 2}`} className={`viz viz-${size} viz-marked`} role="img" aria-label={label ?? describeMarked(v)}>
      <rect x={0} y={0} width={W} height={H} className="mk-bg" />
      {v.mark === 'shade' && v.on.map((i) => <rect key={`s${i}`} x={at(i)[0]} y={at(i)[1]} width={S} height={S} className="mk-shade" />)}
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
      {v.regions && <RegionLines rows={v.rows} cols={v.cols} regions={v.regions} />}
      {v.mark === 'star' && v.on.map((i) => <Star key={`x${i}`} at={i} cols={v.cols} />)}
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
