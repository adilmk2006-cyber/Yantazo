/**
 * A cryptarithm written in columns (W12): the words right-aligned, the
 * operator beside the last one, a rule, then the result. With digits, each
 * letter is drawn small with its digit beneath; given digits are underlined
 * and wrong ones struck through with a cross (never colour alone).
 */
import type { SumVisual } from '../../engine/types';
import { describeSum } from '../../engine/codes/describe';

const CW = 30;
const PAD = 8;

/** `checks`: a mark under each column, from the units leftwards (the workbench's column check). */
export function SumView({ v, label, checks }: { v: SumVisual; label?: string; checks?: ('ok' | 'bad' | 'open')[] }) {
  const width = Math.max(...v.operands.map((w) => w.length), v.result.length);
  const cols = width + 1;
  const withDigits = !!v.digits;
  const RH = withDigits ? 50 : 36;
  const rows = [...v.operands, v.result];
  const RULE = 12;
  const W = cols * CW + PAD * 2;
  const H = rows.length * RH + RULE + PAD * 2 + (checks ? 22 : 0);
  const x = (c: number) => PAD + (c + 1) * CW + CW / 2;
  const top = (r: number) => PAD + r * RH + (r === rows.length - 1 ? RULE : 0);
  const wrong = new Set(v.wrong ?? []);
  const given = new Set(v.given ?? []);
  const ruleY = PAD + v.operands.length * RH + RULE / 2;
  return (
    <svg className="viz-sum" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label ?? describeSum(v)} style={{ width: `min(100%, ${Math.round(W * 1.45)}px)` }}>
      {rows.map((w, r) => {
        const off = width - w.length;
        const y0 = top(r);
        return (
          <g key={r}>
            {r === v.operands.length - 1 && (
              <text x={PAD + CW / 2} y={y0 + (withDigits ? 40 : 26)} className="sv-op" textAnchor="middle">
                {v.op}
              </text>
            )}
            {[...w].map((L, i) => {
              const cx = x(off + i);
              const d = v.digits?.[L];
              const bad = wrong.has(L);
              if (!withDigits)
                return (
                  <text key={i} x={cx} y={y0 + 26} className="sv-letter" textAnchor="middle">
                    {L}
                  </text>
                );
              return (
                <g key={i} className={`${bad ? 'sv-wrong' : ''}${given.has(L) ? ' sv-given' : ''}`}>
                  <text x={cx} y={y0 + 15} className="sv-small" textAnchor="middle">
                    {L}
                  </text>
                  <text x={cx} y={y0 + 40} className={d === undefined ? 'sv-digit sv-empty' : 'sv-digit'} textAnchor="middle">
                    {d ?? '·'}
                  </text>
                  {given.has(L) && <line x1={cx - 7} x2={cx + 7} y1={y0 + 45} y2={y0 + 45} className="sv-underline" />}
                  {bad && (
                    <>
                      <line x1={cx - 9} x2={cx + 9} y1={y0 + 36} y2={y0 + 26} className="sv-strike" />
                      <text x={cx + 11} y={y0 + 24} className="sv-x">
                        ✗
                      </text>
                    </>
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
      <line x1={PAD} x2={W - PAD} y1={ruleY} y2={ruleY} className="sv-rule" />
      {checks?.map((st, j) =>
        st === 'open' ? null : (
          <text key={j} x={x(width - 1 - j)} y={H - PAD} className={`sv-check is-${st}`} textAnchor="middle">
            {st === 'ok' ? '✓' : '✗'}
          </text>
        ),
      )}
    </svg>
  );
}
