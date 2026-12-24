/**
 * A Minesweeper field (10.5). Every state has its own shape: closed cells are
 * raised tiles, flags stand on a pole, mines are spiked balls, a wrong flag
 * and the opened mine are crossed, and a cell that logic had settled shows a
 * tick (safe) or a dashed ball (mine).
 */
import type { MinefieldVisual } from '../../engine/types';
import { describeMinefield } from '../../engine/grids/describe';

const FLAG = 'M3.4 8.2V1.8L7.6 3.7 3.4 5.6';
const SPIKES = 'M5 1.4V8.6M1.4 5H8.6M2.5 2.5L7.5 7.5M7.5 2.5L2.5 7.5';
const CROSS = 'M1.8 1.8L8.2 8.2M8.2 1.8L1.8 8.2';

/** What stands in one cell, on a 10 × 10 square. Numbers are text, so they are drawn by the caller. */
export function MineMark({ mark }: { mark: string }) {
  if (mark === 'F' || mark === 'W')
    return (
      <>
        <path d={FLAG} className="mf-flag" />
        {mark === 'W' && <path d={CROSS} className="mf-cross" />}
      </>
    );
  if (mark === 'M' || mark === 'X')
    return (
      <>
        <path d={SPIKES} className="mf-spikes" />
        <circle cx={5} cy={5} r={2.3} className="mf-ball" />
        {mark === 'X' && <path d={CROSS} className="mf-cross" />}
      </>
    );
  if (mark === 'S') return <path d="M2.4 5.2L4.4 7.3 7.8 2.9" className="mf-tick" />;
  if (mark === 'D') return <circle cx={5} cy={5} r={2.6} className="mf-sure" />;
  return null;
}

const S = 10;
export function MinefieldView({ v, size = 'md', label }: { v: MinefieldVisual; size?: 'xs' | 'sm' | 'md' | 'lg'; label?: string }) {
  const W = v.cols * S;
  const H = v.rows * S;
  return (
    <svg viewBox={`-1 -1 ${W + 2} ${H + 2}`} className={`viz viz-${size} viz-minefield`} role="img" aria-label={label ?? describeMinefield(v)}>
      <rect width={W} height={H} className="mf-bg" />
      {[...v.cells].map((mark, i) => (
        <g key={i} transform={`translate(${(i % v.cols) * S} ${Math.floor(i / v.cols) * S})`}>
          <rect width={S} height={S} className="mf-cell" />
          {/[#FWSD]/.test(mark) && <rect x={0.8} y={0.8} width={S - 1.6} height={S - 1.6} rx={1.4} className="mf-tile" />}
          {/[1-8]/.test(mark) ? (
            <text x={5} y={7.3} className="mf-number">
              {mark}
            </text>
          ) : (
            <MineMark mark={mark} />
          )}
        </g>
      ))}
      <rect width={W} height={H} className="mf-border" />
    </svg>
  );
}
