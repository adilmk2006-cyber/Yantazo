/**
 * A Lights Out board (10.6). A light that is on is a filled circle with a sun
 * in it, a dim one is half filled, and one that is off is a hollow circle
 * with a moon. Pressed cells get a frame, with ×2 for two presses.
 */
import type { LightsVisual } from '../../engine/types';
import { describeLights } from '../../engine/curios/describe';

const MOON = 'M7.2 7.5A3 3 0 1 1 5.6 3.4 2.6 2.6 0 0 0 7.2 7.5Z';
const RAYS = 'M6 2.9V3.9M6 8.1V9.1M2.9 6H3.9M8.1 6H9.1M3.8 3.8L4.5 4.5M7.5 7.5L8.2 8.2M8.2 3.8L7.5 4.5M4.5 7.5L3.8 8.2';

/** One light on a 12 × 12 square. */
export function LightMark({ state }: { state: string }) {
  if (state === '*')
    return (
      <>
        <circle cx={6} cy={6} r={4.4} className="lt-on" />
        <path d={RAYS} className="lt-rays" />
        <circle cx={6} cy={6} r={1.3} className="lt-sun" />
      </>
    );
  return (
    <>
      <circle cx={6} cy={6} r={4.4} className="lt-off" />
      {state === 'o' ? <path d="M6 1.6A4.4 4.4 0 0 0 6 10.4Z" className="lt-on" /> : <path d={MOON} className="lt-moon" />}
    </>
  );
}

const S = 12;
export function LightsView({ v, size = 'md', label }: { v: LightsVisual; size?: 'xs' | 'sm' | 'md' | 'lg'; label?: string }) {
  const W = v.cols * S;
  const H = v.rows * S;
  return (
    <svg viewBox={`-1 -1 ${W + 2} ${H + 2}`} className={`viz viz-${size} viz-lights`} role="img" aria-label={label ?? describeLights(v)}>
      <rect width={W} height={H} className="lt-board" />
      {[...v.cells].map((state, i) => {
        const n = v.presses?.[i] ?? 0;
        const tag = v.tags?.find((t) => t.cell === i);
        return (
          <g key={i} transform={`translate(${(i % v.cols) * S} ${Math.floor(i / v.cols) * S})`}>
            <rect width={S} height={S} className="lt-cell" />
            <LightMark state={state} />
            {n > 0 && <rect x={0.8} y={0.8} width={S - 1.6} height={S - 1.6} rx={1.6} className="lt-press" />}
            {n > 1 && (
              <>
                <rect x={7} y={7.6} width={4.6} height={4} rx={1} className="lt-tag" />
                <text x={9.3} y={10.7} className="lt-text">
                  ×{n}
                </text>
              </>
            )}
            {tag && (
              <>
                <rect x={0.4} y={0.4} width={4} height={4} rx={1} className="lt-tag" />
                <text x={2.4} y={3.5} className="lt-text">
                  {tag.text}
                </text>
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
