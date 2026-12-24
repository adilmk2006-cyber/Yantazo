/**
 * Two sides that rank each other (10.3): a column of ranked lists on either
 * side and, when there is a matching, a line for each pair. Every line
 * carries a letter that is also on both cards, so the pairs can be read
 * without following a line or a colour. Laid out as text, so it grows with
 * the text size.
 */
import type { RankingsVisual } from '../../engine/types';
import { describeRankings } from '../../engine/games/describe';

const LETTER = 'PQRST';

/** Where each line's letter sits (0–1 along the line), moved until no two letters touch. */
function letterSpots(pairs: readonly number[]): number[] {
  const at: { t: number; y: number }[] = [];
  pairs.forEach((j, i) => {
    const spot = (t: number) => ({ t, y: i + (j - i) * t });
    const free = [0.24, 0.5, 0.76, 0.37, 0.63].map(spot).find((s) => at.every((o) => Math.abs(o.y - s.y) > 0.32 || Math.abs(o.t - s.t) > 0.45));
    at.push(free ?? spot(0.24));
  });
  return at.map((s) => s.t);
}

export function RankingsView({ v, label }: { v: RankingsVisual; label?: string }) {
  const n = v.left.names.length;
  const spots = v.pairs ? letterSpots(v.pairs) : [];
  const back = v.pairs ? v.right.names.map((_, j) => v.pairs!.indexOf(j)) : null;
  const card = (a: RankingsVisual['left'], b: RankingsVisual['left'], i: number, partner: number | undefined, tag: string) => (
    <div className="rk-card">
      <p className="rk-name">
        {a.names[i]}
        {tag && <span className="rk-tag">{tag}</span>}
      </p>
      <ol>
        {a.ranks[i].map((j) => (
          <li key={j} className={j === partner ? 'is-partner' : ''}>
            {b.names[j]}
          </li>
        ))}
      </ol>
    </div>
  );
  return (
    <div className={`viz-rankings${v.pairs ? ' has-pairs' : ''}`} role="img" aria-label={label ?? describeRankings(v)}>
      <div className="rk-heads" aria-hidden>
        <p>{v.left.title}</p>
        <p>{v.right.title}</p>
      </div>
      <div className="rk-body" aria-hidden>
        <div className="rk-side">
          {v.left.names.map((_, i) => (
            <div key={i}>{card(v.left, v.right, i, v.pairs?.[i], v.pairs ? LETTER[i] : '')}</div>
          ))}
        </div>
        <div className="rk-lines">
          {v.pairs && (
            <>
              <svg viewBox={`0 0 100 ${n * 100}`} preserveAspectRatio="none">
                {v.pairs.map((j, i) => (
                  <line key={i} x1={0} y1={i * 100 + 50} x2={100} y2={j * 100 + 50} />
                ))}
              </svg>
              {v.pairs.map((j, i) => {
                const y = i + (j - i) * spots[i] + 0.5;
                return (
                  <span key={i} className="rk-tag" style={{ left: `${100 * spots[i]}%`, top: `${(100 * y) / n}%` }}>
                    {LETTER[i]}
                  </span>
                );
              })}
            </>
          )}
        </div>
        <div className="rk-side">
          {v.right.names.map((_, j) => (
            <div key={j}>{card(v.right, v.left, j, back?.[j], back ? LETTER[back[j]] : '')}</div>
          ))}
        </div>
      </div>
    </div>
  );
}
