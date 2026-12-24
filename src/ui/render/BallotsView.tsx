/**
 * Rankings by blocs of voters, and counts of them as bars (10.1). It is laid
 * out as text, so it grows with the text size and wraps on a phone. The
 * winner and the names that go out are marked with a word and a symbol.
 */
import type { BallotsVisual } from '../../engine/types';
import { describeBallots } from '../../engine/games/describe';

export function BallotsView({ v, label }: { v: BallotsVisual; label?: string }) {
  const top = Math.max(1, ...(v.rounds ?? []).flatMap((r) => r.votes.map((x) => x ?? 0)));
  return (
    <div className="viz-ballots" role="img" aria-label={label ?? describeBallots(v)}>
      {v.blocs && (
        <div className="bl-rows" aria-hidden>
          {v.blocs.map((b, i) => (
            <div key={i} className="bl-row">
              <span className="bl-count">
                <strong>{b.n}</strong> {b.n === 1 ? v.voters.replace(/s$/, '') : v.voters}
              </span>
              <span className="bl-rank">
                {b.rank.map((c, k) => (
                  <span key={c} className="bl-step">
                    {k > 0 && <span className="bl-gt">&gt;</span>}
                    <span className={`bl-name bl-c${c}`}>{v.names[c]}</span>
                  </span>
                ))}
              </span>
            </div>
          ))}
        </div>
      )}
      {v.rounds?.map((r, i) => (
        <div key={i} className="bl-round" aria-hidden>
          <p className="bl-title">{r.title}</p>
          {v.names.map((n, c) => {
            const votes = r.votes[c];
            if (votes === null) return null;
            const out = r.out.includes(c);
            const win = r.win === c;
            return (
              <div key={c} className={`bl-bar${out ? ' is-out' : ''}${win ? ' is-win' : ''}`}>
                <span className="bl-bar-name">{n}</span>
                <span className="bl-track">
                  <span className={`bl-fill bl-c${c}`} style={{ width: `${(100 * votes) / top}%` }} />
                </span>
                <span className="bl-votes">{votes}</span>
                <span className="bl-mark">{win ? '✓ wins' : out ? '✕ out' : ''}</span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
