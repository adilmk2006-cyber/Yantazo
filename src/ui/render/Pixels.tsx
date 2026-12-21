/** SVG renderer for `pixels` visuals: nonogram pictures and the player's grid in the result view. */
import type { PixelsVisual } from '../../engine/types';
import { describePixels } from '../../engine/grids/describe';

const S = 10;

export function PixelsView({ v, size = 'md', label, reveal }: { v: PixelsVisual; size?: 'xs' | 'sm' | 'md' | 'lg'; label?: string; reveal?: boolean }) {
  const W = v.cols * S + 2;
  const H = v.rows * S + 2;
  const wrong = new Set(v.wrong ?? []);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`viz viz-${size} viz-pixels${reveal ? ' is-reveal' : ''}`} role="img" aria-label={label ?? describePixels(v)}>
      <rect x={1} y={1} width={v.cols * S} height={v.rows * S} className="px-bg" />
      {v.cells.map((on, i) => {
        if (!on) return null;
        const r = Math.floor(i / v.cols);
        const c = i % v.cols;
        // the reveal sweeps in diagonally; reduced motion turns animations off entirely
        return <rect key={i} x={1 + c * S} y={1 + r * S} width={S} height={S} className="px-on" style={reveal ? { animationDelay: `${(r + c) * 22}ms` } : undefined} />;
      })}
      {Array.from({ length: v.cols - 1 }, (_, k) => (
        <line key={`v${k}`} x1={1 + (k + 1) * S} y1={1} x2={1 + (k + 1) * S} y2={1 + v.rows * S} className={`px-grid${(k + 1) % 5 === 0 ? ' is-five' : ''}`} />
      ))}
      {Array.from({ length: v.rows - 1 }, (_, k) => (
        <line key={`h${k}`} x1={1} y1={1 + (k + 1) * S} x2={1 + v.cols * S} y2={1 + (k + 1) * S} className={`px-grid${(k + 1) % 5 === 0 ? ' is-five' : ''}`} />
      ))}
      {[...wrong].map((i) => {
        const x = 1 + (i % v.cols) * S;
        const y = 1 + Math.floor(i / v.cols) * S;
        return (
          <g key={`w${i}`} className="px-wrong">
            <rect x={x + 0.8} y={y + 0.8} width={S - 1.6} height={S - 1.6} />
            <path d={`M${x + 2.5} ${y + 2.5}L${x + S - 2.5} ${y + S - 2.5}M${x + S - 2.5} ${y + 2.5}L${x + 2.5} ${y + S - 2.5}`} />
          </g>
        );
      })}
      <rect x={1} y={1} width={v.cols * S} height={v.rows * S} className="px-border" />
    </svg>
  );
}
