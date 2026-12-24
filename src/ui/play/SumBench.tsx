/**
 * The workbench for cryptarithms (W12): a `mapping` interaction with a sum.
 *
 * - The calculation in columns, with the digits typed so far under its
 *   letters (live).
 * - One box per letter: typing a digit fills it and moves to the next;
 *   ←/→ move, Home/End jump, Backspace clears (or steps back when empty).
 *   Given letters are filled and locked.
 * - The digits used so far; a digit given to two letters and a number
 *   starting with 0 are flagged with "!" and in words.
 * - "Check the columns" (on by default only with hints): judges each column,
 *   from the units leftwards, once its digits are known — from the board
 *   only, so it never gives an answer away.
 */
import { useId, useMemo, useRef, useState } from 'react';
import type { MappingInteraction, PlayerResponse } from '../../engine/types';
import type { Sum } from '../../engine/codes/cryptarithm';
import { columnStatus, leadingOf, placeName } from '../../engine/codes/cryptarithm';
import { SumView } from '../render/SumView';
import { hit, useShortcutScope } from '../shortcuts';

interface Props {
  interaction: MappingInteraction;
  value: PlayerResponse | null;
  onChange(r: PlayerResponse | null): void;
  disabled: boolean;
  hintsEnabled: boolean;
}

const listAnd = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export function SumBench({ interaction: it, value, onChange, disabled, hintsEnabled }: Props) {
  useShortcutScope(...(disabled ? [] : (['sum-bench'] as const)));
  const sum = it.sum! as Sum;
  const given = useMemo(() => it.given ?? {}, [it.given]);
  const map: Record<string, string | null> = value?.type === 'mapping' ? value.map : {};
  const valueOf = (L: string): string | null => given[L] ?? map[L] ?? null;
  const [check, setCheck] = useState(hintsEnabled);
  const [said, setSaid] = useState('');
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const helpId = `sb-help-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const leading = useMemo(() => leadingOf(sum), [sum]);

  const digits: Record<string, string> = {};
  for (const L of it.from) {
    const d = valueOf(L);
    if (d !== null) digits[L] = d;
  }
  const holders = new Map<string, string[]>();
  for (const L of it.from) {
    const d = valueOf(L);
    if (d !== null) holders.set(d, [...(holders.get(d) ?? []), L]);
  }
  const shared = [...holders].filter(([, ls]) => ls.length > 1);
  const zeroLead = it.from.filter((L) => leading.has(L) && valueOf(L) === '0');
  const status = columnStatus(sum, Object.fromEntries(Object.entries(digits).map(([L, d]) => [L, Number(d)])));
  const filled = it.from.filter((L) => valueOf(L) !== null).length;

  const set = (L: string, d: string | null) => {
    if (disabled || L in given) return;
    onChange({ type: 'mapping', map: { ...map, [L]: d } });
    const other = d === null ? [] : it.from.filter((x) => x !== L && valueOf(x) === d);
    setSaid(d === null ? `${L} cleared.` : `${L} = ${d}.${other.length ? ` ${d} is also given to ${listAnd(other)}.` : ''}`);
  };
  const focusAt = (i: number) => refs.current[Math.max(0, Math.min(it.from.length - 1, i))]?.focus();

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, i: number) => {
    const L = it.from[i];
    const to = hit(e, 'sum-bench.previous') ? i - 1 : hit(e, 'sum-bench.next') ? i + 1 : hit(e, 'sum-bench.first') ? 0 : hit(e, 'sum-bench.last') ? it.from.length - 1 : null;
    if (to !== null) {
      e.preventDefault();
      focusAt(to);
      return;
    }
    if (hit(e, 'sum-bench.back') || hit(e, 'sum-bench.delete')) {
      e.preventDefault();
      if (valueOf(L) !== null && !(L in given)) set(L, null);
      else if (hit(e, 'sum-bench.back')) focusAt(i - 1);
      return;
    }
    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      if (L in given) {
        setSaid(`${L} is given: ${given[L]}.`);
        return;
      }
      set(L, e.key);
      focusAt(i + 1);
    }
  };

  const columnWords = status.map((st, j) => `${placeName(j)} ${st === 'ok' ? 'adds up' : st === 'bad' ? 'does not add up' : 'not known yet'}`);

  return (
    <div className="sum-bench">
      <SumView v={{ kind: 'sum', operands: sum.operands, op: sum.op, result: sum.result, digits, given: Object.keys(given) }} checks={check ? status : undefined} />
      {check && (
        <>
          {/* the marks under the columns say it on screen; this says it to screen readers */}
          <ol className="sr-only" aria-label="Columns, from the units leftwards">
            {columnWords.map((t, j) => (
              <li key={j}>{t}</li>
            ))}
          </ol>
          <p className="sb-cols-key" aria-hidden>
            Under each column: ✓ adds up, ✗ doesn’t.
          </p>
        </>
      )}
      <p className="input-instruction" id={helpId}>
        Type a digit for each letter: the box moves on by itself. ← and → move, Backspace clears. {filled} of {it.from.length} letters filled.
      </p>
      <div className="sb-table" role="group" aria-label="A digit for each letter" aria-describedby={helpId}>
        {it.from.map((L, i) => {
          const d = valueOf(L);
          const isGiven = L in given;
          const clash = d !== null && (holders.get(d)?.length ?? 0) > 1;
          const zero = zeroLead.includes(L);
          return (
            <label key={L} className={`sb-cell${isGiven ? ' is-given' : ''}${clash || zero ? ' is-flagged' : ''}`}>
              <span className="sb-letter" aria-hidden>
                {L}
              </span>
              <input
                ref={(el) => {
                  refs.current[i] = el;
                }}
                className="sb-in"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={1}
                value={d ?? ''}
                readOnly={isGiven}
                disabled={disabled}
                aria-label={`Digit for ${L}${isGiven ? ', given' : ''}${leading.has(L) ? ', starts a number' : ''}${
                  clash
                    ? `, ${d} is also used for ${holders
                        .get(d!)!
                        .filter((x) => x !== L)
                        .join(' and ')}`
                    : ''
                }${zero ? ', a number cannot start with 0' : ''}`}
                onKeyDown={(e) => onKeyDown(e, i)}
                onChange={(e) => {
                  // phones without key events: take the last digit typed
                  const ch = e.target.value.replace(/[^0-9]/g, '').slice(-1);
                  if (ch) {
                    set(L, ch);
                    focusAt(i + 1);
                  } else set(L, null);
                }}
              />
              {(clash || zero) && (
                <span className="sb-flag" aria-hidden>
                  !
                </span>
              )}
            </label>
          );
        })}
      </div>
      <p className="sb-used">
        <span className="sb-used-title">Digits used:</span>{' '}
        {Array.from({ length: 10 }, (_, d) => {
          const ls = holders.get(String(d)) ?? [];
          return (
            <span key={d} className={`sb-digit${ls.length ? ' is-used' : ''}${ls.length > 1 ? ' is-flagged' : ''}`}>
              {d}
              {ls.length ? `: ${ls.join(', ')}` : ''}
            </span>
          );
        })}
      </p>
      {(shared.length > 0 || zeroLead.length > 0) && (
        <ul className="sb-problems">
          {shared.map(([d, ls]) => (
            <li key={`d${d}`}>
              <span aria-hidden>! </span>
              {d} is used for both {listAnd(ls)}: different letters need different digits.
            </li>
          ))}
          {zeroLead.map((L) => (
            <li key={`z${L}`}>
              <span aria-hidden>! </span>
              {L} starts a number, so it can’t be 0.
            </li>
          ))}
        </ul>
      )}
      <div className="row-actions sb-tools">
        <label className="check">
          <input type="checkbox" checked={check} onChange={(e) => setCheck(e.target.checked)} disabled={disabled} /> Check the columns
        </label>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            onChange({ type: 'mapping', map: {} });
            setSaid('Every digit cleared.');
            focusAt(0);
          }}
          disabled={disabled || !Object.values(map).some((d) => d !== null)}
        >
          Clear all
        </button>
      </div>
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
    </div>
  );
}
