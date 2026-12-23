/**
 * A truel (G4): three shooters at the corners of a triangle, each with a
 * hit chance and a numbered badge for the firing order; arrows show the
 * order round the triangle. In answers, each one's survival chance is
 * written under the name.
 */
import type { DuelVisual } from '../../engine/types';
import { describeDuel } from '../../engine/games/describe';

const SPOTS = [
  [70, 150],
  [250, 150],
  [160, 40],
];

export function DuelView({ v, label }: { v: DuelVisual; label?: string }) {
  return (
    <svg className="viz-duel" viewBox="0 0 320 210" role="img" aria-label={label ?? describeDuel(v)}>
      <path d={`M${SPOTS[0][0]} ${SPOTS[0][1]} L${SPOTS[1][0]} ${SPOTS[1][1]} L${SPOTS[2][0]} ${SPOTS[2][1]} Z`} className="du-tri" />
      {v.shooters.map((x, i) => {
        const [cx, cy] = SPOTS[i];
        const place = v.order.indexOf(i) + 1;
        return (
          <g key={i} className="du-shooter" data-shooter={x.name}>
            <circle cx={cx} cy={cy} r={22} />
            <text x={cx} y={cy + 5} textAnchor="middle" className="du-name">
              {x.name}
            </text>
            <circle cx={cx + 20} cy={cy - 18} r={9} className="du-badge" />
            <text x={cx + 20} y={cy - 14.5} textAnchor="middle" className="du-place">
              {place}
            </text>
            <text x={cx} y={cy + 38} textAnchor="middle" className="du-chance">
              hits {x.chance}
            </text>
            {v.survive && (
              <text x={cx} y={cy + 52} textAnchor="middle" className="du-survive">
                survives {v.survive[i]}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
