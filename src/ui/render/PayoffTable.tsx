/**
 * A payoff matrix (G2) as a real table: the row player's strategies down the
 * side, the column player's across the top, and in each box the row
 * player's payoff first (bottom left) and the column player's second (top
 * right), each also read out in words. Stable boxes get a double border and
 * the word "stable"; removed strategies are struck through and say "removed".
 */
import type { PayoffVisual } from '../../engine/types';
import { describePayoff } from '../../engine/games/describe';

export function PayoffTable({ v, label }: { v: PayoffVisual; label?: string }) {
  const ring = new Set((v.ring ?? []).map(([r, c]) => `${r},${c}`));
  const sr = new Set(v.struck?.rows ?? []);
  const sc = new Set(v.struck?.cols ?? []);
  return (
    <figure className="viz-payoff" aria-label={label ?? describePayoff(v)}>
      <table className="pf-table">
        <caption className="pf-key">
          In each box: <b>{v.rowPlayer}</b>’s {v.unit} first, then <b>{v.colPlayer}</b>’s.
        </caption>
        <thead>
          <tr>
            <th scope="col" className="pf-corner">
              <span className="pf-who-row">{v.rowPlayer} ↓</span>
              <span className="pf-who-col">{v.colPlayer} →</span>
            </th>
            {v.cols.map((c, i) => (
              <th key={i} scope="col" className={sc.has(i) ? 'is-struck' : undefined}>
                {c}
                {sc.has(i) && <span className="pf-tag"> (removed)</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {v.rows.map((rn, r) => (
            <tr key={r}>
              <th scope="row" className={sr.has(r) ? 'is-struck' : undefined}>
                {rn}
                {sr.has(r) && <span className="pf-tag"> (removed)</span>}
              </th>
              {v.cols.map((cn, c) => {
                const out = sr.has(r) || sc.has(c);
                return (
                  <td key={c} className={`pf-cell${ring.has(`${r},${c}`) ? ' is-ring' : ''}${out ? ' is-out' : ''}`} data-cell={`${r},${c}`}>
                    <span className="pf-r" aria-hidden="true">
                      {v.pay[r][c][0]}
                    </span>
                    <span className="pf-c" aria-hidden="true">
                      {v.pay[r][c][1]}
                    </span>
                    <span className="sr-only">
                      {rn} with {cn}: {v.rowPlayer} {v.pay[r][c][0]}, {v.colPlayer} {v.pay[r][c][1]}
                    </span>
                    {ring.has(`${r},${c}`) && <span className="pf-stable">stable</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
