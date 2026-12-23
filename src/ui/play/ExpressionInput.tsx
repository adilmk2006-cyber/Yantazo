/**
 * The expression workbench (W16, make-24): type a calculation, or build it
 * with the buttons. Any calculation that uses every number exactly once, only
 * the allowed signs, and makes the target is right.
 *
 * A live line says what the calculation makes so far and which numbers are
 * still unused — judged from what is typed only, so it never gives an answer
 * away. * x and / are read as × and ÷.
 */
import { useId, useRef } from 'react';
import type { ExpressionInteraction, PlayerResponse } from '../../engine/types';
import { parse } from '../../engine/curios/make24';

interface Props {
  interaction: ExpressionInteraction;
  value: PlayerResponse | null;
  onChange(r: PlayerResponse | null): void;
  disabled: boolean;
}

const show = (f: { n: number; d: number }) => (f.d === 1 ? String(f.n) : `${f.n}/${f.d}`);

/** The numbers not used yet (a multiset difference), or null when a number is used too often or is not one of them. */
export function unusedNumbers(numbers: number[], used: number[]): { left: number[]; extra: number[] } {
  const left = [...numbers];
  const extra: number[] = [];
  for (const u of used) {
    const k = left.indexOf(u);
    if (k >= 0) left.splice(k, 1);
    else extra.push(u);
  }
  return { left, extra };
}

export function ExpressionInput({ interaction: it, value, onChange, disabled }: Props) {
  const text = value?.type === 'expression' ? value.text : '';
  const ref = useRef<HTMLInputElement>(null);
  const id = useId();
  const set = (t: string) => onChange(t.trim() ? { type: 'expression', text: t } : null);
  const append = (s: string) => {
    const t = text.replace(/\s+$/, '');
    const glue = /^[0-9]$/.test(s) && /[0-9]$/.test(t) ? ' ' : t && !t.endsWith('(') && s !== ')' ? ' ' : '';
    set(`${t}${s === ')' ? '' : glue}${s}`);
    ref.current?.focus();
  };
  // what the typed calculation uses and makes
  const numbersTyped = (text.match(/\d+/g) ?? []).map(Number);
  const { left, extra } = unusedNumbers(it.numbers, numbersTyped);
  const p = text.trim() ? parse(text) : null;
  const status = !text.trim()
    ? `Use ${it.numbers.join(', ')} — each once — to make ${it.target}.`
    : extra.length
      ? `${extra.join(', ')} ${extra.length === 1 ? 'is' : 'are'} not left to use. Numbers still to use: ${left.join(', ') || 'none'}.`
      : p?.ok
        ? `That makes ${show(p.value!)}${left.length ? `; still to use: ${left.join(', ')}` : ''}.`
        : `${p?.error ? p.error.charAt(0).toUpperCase() + p.error.slice(1) : 'Keep going'}. Still to use: ${left.join(', ') || 'none'}.`;
  const countLeft = (n: number) => left.filter((x) => x === n).length;
  return (
    <div className="expr-bench">
      <label className="field" htmlFor={id}>
        <span className="field-label">Your calculation</span>
        <input
          id={id}
          ref={ref}
          type="text"
          className="expr-in"
          autoComplete="off"
          spellCheck={false}
          inputMode="text"
          placeholder={`e.g. (${it.numbers[0]} + ${it.numbers[1]}) × …`}
          value={text}
          disabled={disabled}
          onChange={(e) => set(e.target.value)}
          aria-describedby={`${id}-status`}
        />
      </label>
      <div className="expr-keys" role="group" aria-label="Build the calculation">
        {[...new Set(it.numbers)].map((n) => (
          <button
            key={`n${n}`}
            type="button"
            className="btn expr-key expr-num"
            onClick={() => append(String(n))}
            disabled={disabled || countLeft(n) === 0}
            aria-label={`Add ${n}${countLeft(n) > 1 ? ` (${countLeft(n)} left)` : ''}`}
          >
            {n}
            {countLeft(n) > 1 && (
              <sup className="expr-count" aria-hidden="true">
                ×{countLeft(n)}
              </sup>
            )}
          </button>
        ))}
        {it.operators.map((o) => (
          <button
            key={o}
            type="button"
            className="btn expr-key"
            onClick={() => append(o)}
            disabled={disabled}
            aria-label={`Add ${o === '+' ? 'plus' : o === '−' ? 'minus' : o === '×' ? 'times' : 'divided by'}`}
          >
            {o}
          </button>
        ))}
        <button type="button" className="btn expr-key" onClick={() => append('(')} disabled={disabled} aria-label="Open a bracket">
          (
        </button>
        <button type="button" className="btn expr-key" onClick={() => append(')')} disabled={disabled} aria-label="Close a bracket">
          )
        </button>
        <button type="button" className="btn btn-ghost expr-key" onClick={() => set(text.replace(/\s*\S\s*$/, ''))} disabled={disabled || !text} aria-label="Delete the last sign">
          ⌫
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => set('')} disabled={disabled || !text}>
          Clear
        </button>
      </div>
      <p className="expr-status" id={`${id}-status`} aria-live="polite">
        {status}
      </p>
      {it.operators.length < 4 && <p className="field-help">Allowed signs: {it.operators.join(' ')} and brackets.</p>}
    </div>
  );
}
