/** Magic triangles and stars (W10): lettered circles on the figure's lines, the asked one starred. */
import type { MagicVisual } from '../../engine/types';
import type { VisualSize } from './VisualView';
import { magicLetters, magicLines, magicPoints } from '../../engine/grids/magic';
import { describeMagic } from '../../engine/grids/describe';

export function MagicShapeView({ v, size, label }: { v: MagicVisual; size: VisualSize; label?: string }) {
  const pts = magicPoints(v.shape);
  const letters = magicLetters(v.shape);
  const lines = magicLines(v.shape);
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  return (
    <svg viewBox="-10 -6 120 112" className={`viz viz-${size} viz-magic`} role="img" aria-label={label ?? describeMagic(v)}>
      {lines.map((line, k) => {
        // draw each line from its first to its last position
        const a = pts[line[0]];
        const b = pts[line[line.length - 1]];
        return <line key={k} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="mg-line" />;
      })}
      {pts.map((p, i) => {
        const starred = i === v.star;
        const dx = p.x - cx;
        const dy = p.y - cy;
        const len = Math.hypot(dx, dy) || 1;
        return (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={7.4} className={`mg-circle${starred ? ' is-star' : ''}${v.values[i] !== null ? ' is-filled' : ''}`} />
            {starred && <circle cx={p.x} cy={p.y} r={10} className="mg-star-ring" />}
            <text x={p.x} y={p.y + 3.3} className="mg-value">
              {starred ? '?' : (v.values[i] ?? '')}
            </text>
            <text x={p.x + (dx / len) * 13} y={p.y + (dy / len) * 13 + 2.4} className="mg-letter">
              {letters[i]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
