/**
 * Hat puzzles (G6): people as simple figures — in a line with the back on
 * the left, all facing right, or round a circle. Each hat carries its colour
 * name's letter and, for the first colour, a stripe pattern, so colours are
 * never told apart by colour alone. Hidden hats show "?".
 */
import { useId } from 'react';
import type { HatsVisual } from '../../engine/types';
import { describeHats } from '../../engine/games/describe';

const FILL = ['#c0392b', '#f4f1e8', '#2c3e50', '#2f80ed'];

export function HatsView({ v, label }: { v: HatsVisual; label?: string }) {
  const id = `hat-stripes-${useId().replace(/:/g, '')}`;
  const n = v.people.length;
  const pos = v.people.map((_, i) =>
    v.layout === 'line' ? [50 + i * 80, 110] : [170 + 95 * Math.cos(-Math.PI / 2 + (i * 2 * Math.PI) / n), 120 + 75 * Math.sin(-Math.PI / 2 + (i * 2 * Math.PI) / n)],
  );
  const W = v.layout === 'line' ? 60 + n * 80 : 340;
  const H = v.layout === 'line' ? 175 : 245;
  return (
    <svg className="viz-hats" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label ?? describeHats(v)}>
      <defs>
        <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="#f4f1e8" strokeWidth="2" />
        </pattern>
      </defs>
      {v.layout === 'line' && (
        <text x={W - 10} y={20} textAnchor="end" className="ht-facing">
          all facing this way →
        </text>
      )}
      {v.people.map((p, i) => {
        const [x, y] = pos[i];
        return (
          <g key={i} className="ht-person" data-person={p.name} data-hat={p.hat ?? ''}>
            <circle cx={x} cy={y} r={14} className="ht-head" />
            <path d={`M${x - 18} ${y + 46} Q${x} ${y + 14} ${x + 18} ${y + 46} Z`} className="ht-body" />
            <path d={`M${x - 16} ${y - 10} L${x} ${y - 42} L${x + 16} ${y - 10} Z`} className={`ht-hat${p.hat === null ? ' is-hidden' : ''}`} fill={p.hat === null ? 'none' : FILL[p.hat]} />
            {p.hat === 0 && <path d={`M${x - 16} ${y - 10} L${x} ${y - 42} L${x + 16} ${y - 10} Z`} fill={`url(#${id})`} />}
            <text x={x} y={y - 16} textAnchor="middle" className="ht-letter">
              {p.hat === null ? '?' : v.colours[p.hat].letter}
            </text>
            <text x={x} y={y + 62} textAnchor="middle" className="ht-name">
              {p.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
