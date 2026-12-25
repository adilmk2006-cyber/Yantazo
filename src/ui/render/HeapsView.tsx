/**
 * Heaps for take-away games (G1): one row per heap with its letter and
 * count, drawn as counters, coins, matchsticks or stones. Counters just
 * taken are hollow with a cross — shape, not colour.
 */
import type { HeapsVisual } from '../../engine/types';
import { describeHeaps } from '../../engine/games/describe';
import { LETTERS } from '../../engine/games/nim';

/** Distance from one counter to the next. */
export const STEP = 26;

export function HeapItem({ skin, x, gone }: { skin: HeapsVisual['skin']; x: number; gone: boolean }) {
  const cls = `hp-item hp-${skin}${gone ? ' is-gone' : ''}`;
  const cross = gone ? <path d={`M${x - 6} -6 L${x + 6} 6 M${x + 6} -6 L${x - 6} 6`} className="hp-cross" /> : null;
  if (skin === 'matchsticks')
    return (
      <g className={cls}>
        <rect x={x - 2.5} y={-11} width={5} height={22} rx={1.5} />
        <circle cx={x} cy={-10} r={3.6} className="hp-head" />
        {cross}
      </g>
    );
  if (skin === 'coins')
    return (
      <g className={cls}>
        <circle cx={x} cy={0} r={10} />
        <circle cx={x} cy={0} r={6.5} className="hp-rim" />
        {cross}
      </g>
    );
  if (skin === 'stones')
    return (
      <g className={cls}>
        <ellipse cx={x} cy={1} rx={11} ry={8} />
        {cross}
      </g>
    );
  return (
    <g className={cls}>
      <circle cx={x} cy={0} r={10} />
      {cross}
    </g>
  );
}

export function HeapsView({ v, label }: { v: HeapsVisual; label?: string }) {
  const widest = Math.max(...v.heaps.map((h, i) => h + (v.taken?.[i] ?? 0)), 1);
  const w = 60 + widest * STEP;
  const rowH = 34;
  return (
    <svg className="viz-heaps" viewBox={`0 0 ${w} ${v.heaps.length * rowH + 8}`} role="img" aria-label={label ?? describeHeaps(v)} style={{ maxWidth: `${Math.min(w * 1.15, 640)}px` }}>
      {v.heaps.map((h, i) => (
        <g key={i} transform={`translate(0 ${i * rowH + 21})`} data-heap={i} data-count={h}>
          {v.heaps.length > 1 && (
            <text x={8} y={5} className="hp-label">
              {LETTERS[i]}
            </text>
          )}
          {Array.from({ length: h + (v.taken?.[i] ?? 0) }, (_, k) => (
            <HeapItem key={k} skin={v.skin} x={44 + k * STEP} gone={k >= h} />
          ))}
          {h === 0 && !v.taken?.[i] && (
            <text x={44} y={5} className="hp-empty">
              empty
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
