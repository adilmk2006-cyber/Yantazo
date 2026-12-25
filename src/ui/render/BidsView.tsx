/**
 * Bids, values or counts as bars (12.1). Laid out as text, so it grows with the
 * text size. A price mark is a dashed line across the bars and is also written
 * out below them; the winner has a word and a symbol, not only a colour.
 */
import type { BidsVisual } from '../../engine/types';
import { bidAmount, describeBids } from '../../engine/games/describe';

export function BidsView({ v, label }: { v: BidsVisual; label?: string }) {
  const top = Math.max(1, ...v.rows.map((r) => r.amount ?? 0), ...(v.marks ?? []).map((m) => m.at));
  const at = (x: number) => `${(100 * x) / top}%`;
  return (
    <div className="viz-bids" role="img" aria-label={label ?? describeBids(v)}>
      <p className="bd-title" aria-hidden>
        {v.title}
      </p>
      <div className="bd-rows" aria-hidden>
        {v.rows.map((r, i) => {
          const win = v.winners?.includes(i) ?? false;
          return (
            <div key={i} className={`bd-row${win ? ' is-win' : ''}`}>
              <span className="bd-name">{r.name}</span>
              <span className="bd-track">
                {r.amount === null ? <span className="bd-sealed">?</span> : <span className="bd-fill" style={{ width: at(r.amount) }} />}
                {v.marks?.map((m, k) => (
                  <span key={k} className={`bd-line bd-line-${k}`} style={{ left: at(m.at) }} />
                ))}
              </span>
              <span className="bd-amount">{r.amount === null ? '' : bidAmount(v, r.amount)}</span>
              {(win || r.note) && <span className="bd-note">{[win ? '✓ wins' : '', r.note ?? ''].filter(Boolean).join(' · ')}</span>}
            </div>
          );
        })}
      </div>
      {v.marks && v.marks.length > 0 && (
        <p className="bd-marks" aria-hidden>
          {v.marks.map((m, k) => (
            <span key={k}>
              <span className={`bd-key bd-line-${k}`} /> {m.label}: <strong>{bidAmount(v, m.at)}</strong>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
