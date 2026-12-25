/**
 * Crack a hidden code (10.4). Fill the places from the symbol buttons, then
 * check the guess; the engine marks it and the marks are read out. Guesses
 * cannot be taken back. Every control is a native button; the number keys and
 * Backspace are shortcuts for the same buttons.
 */
import { useRef, useState } from 'react';
import type { CodeGuessInteraction, PlayerResponse } from '../../engine/types';
import { judgeGuesses } from '../../engine/games/cracker';
import { codeText, markText } from '../../engine/games/describe';
import { CodeRow, CodeSymbol } from '../render/CodeBoardView';
import { hit, useShortcutScope } from '../shortcuts';
import { capitalize, plural, range } from '../../engine/util';

interface Props {
  interaction: CodeGuessInteraction;
  /** The hidden code, used only to have the engine mark each guess. */
  code: number[];
  value: PlayerResponse | null;
  onChange(r: PlayerResponse | null): void;
  disabled: boolean;
}

export function CodeGuessInput({ interaction: it, code, value, onChange, disabled }: Props) {
  useShortcutScope('code-guess');
  const spec = { symbols: it.symbols.length, length: it.length, repeats: it.repeats };
  const guesses = value?.type === 'code-guess' ? value.guesses : [];
  const j = judgeGuesses(spec, it.limit, code, guesses);
  const empty = () => range(it.length).map((): number | null => null);
  const [slots, setSlots] = useState(empty);
  const [at, setAt] = useState(0);
  const palette = useRef<HTMLDivElement>(null);
  const outcome = useRef<HTMLParagraphElement>(null);
  const full = slots.every((s) => s !== null);
  const locked = disabled || j.over;

  const put = (s: number) => {
    if (locked || (!it.repeats && slots.includes(s) && slots[at] !== s)) return;
    const next = slots.map((x, i) => (i === at ? s : x));
    setSlots(next);
    const free = range(it.length)
      .map((i) => (at + 1 + i) % it.length)
      .find((i) => next[i] === null);
    if (free !== undefined) setAt(free);
  };
  const back = () => {
    if (locked) return;
    // the chosen place, or the last filled one before it
    const i =
      slots[at] !== null
        ? at
        : range(it.length)
            .filter((x) => x < at && slots[x] !== null)
            .pop();
    if (i === undefined) return;
    setSlots(slots.map((x, k) => (k === i ? null : x)));
    setAt(i);
  };
  const check = () => {
    if (locked || !full) return;
    const next = [...guesses, slots as number[]];
    onChange({ type: 'code-guess', guesses: next });
    setSlots(empty());
    setAt(0);
    // the check button switches itself off, so the keyboard carries on at the symbols; after the last guess all the
    // buttons go away, so it waits at the outcome, with the submit button next in line
    if (judgeGuesses(spec, it.limit, code, next).over) outcome.current?.focus();
    else palette.current?.querySelector('button')?.focus();
  };
  const keys = (e: React.KeyboardEvent) => {
    if (hit(e, 'code-guess.back')) {
      e.preventDefault();
      back();
    } else if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && Number(e.key) <= it.symbols.length) {
      e.preventDefault();
      put(Number(e.key) - 1);
    }
  };

  const last = j.steps[j.steps.length - 1];
  const remaining = it.limit - guesses.length;
  const status = j.ok
    ? `Cracked in ${plural(j.steps.length, 'guess', 'guesses')}: ${codeText(it.symbols, last.guess)}. Submit your answer.`
    : j.over
      ? `${last ? `Guess ${j.steps.length} earned ${markText(last.mark)}. ` : ''}No guesses left. Submit to see the code.`
      : last
        ? `Guess ${j.steps.length}: ${codeText(it.symbols, last.guess)} earned ${markText(last.mark)}. ${capitalize(plural(remaining, 'guess', 'guesses'))} left.`
        : `${plural(it.limit, 'guess', 'guesses')} left.`;
  return (
    <div className="cg-bench" onKeyDown={keys}>
      {j.steps.length > 0 && (
        <ol className="cg-log viz-codeboard" aria-label="Your guesses so far">
          {j.steps.map((s, i) => (
            <li key={i} className="cb-row">
              <span className="sr-only">{`${codeText(it.symbols, s.guess)}: ${markText(s.mark)}`}</span>
              <span className="cg-shown" aria-hidden>
                <CodeRow symbols={it.symbols} code={s.guess} mark={s.mark} n={i + 1} />
              </span>
            </li>
          ))}
        </ol>
      )}
      {!j.over && (
        <>
          <div className="cg-slots" role="group" aria-label={`Guess ${guesses.length + 1} of ${it.limit}`}>
            <span className="cg-turn" aria-hidden>
              Guess {guesses.length + 1}
            </span>
            {slots.map((s, i) => (
              <button
                key={i}
                type="button"
                className={`cg-slot${i === at ? ' is-at' : ''}`}
                aria-pressed={i === at}
                aria-label={`Position ${i + 1}: ${s === null ? 'empty' : it.symbols[s]}`}
                disabled={disabled}
                onClick={() => setAt(i)}
              >
                {s === null ? <span aria-hidden>{i + 1}</span> : <CodeSymbol name={it.symbols[s]} />}
              </button>
            ))}
          </div>
          <div className="cg-palette" role="group" aria-label={`Symbols for position ${at + 1}`} ref={palette}>
            {it.symbols.map((s, i) => (
              <button key={s} type="button" className="cg-symbol" disabled={disabled} aria-disabled={!it.repeats && slots.includes(i) && slots[at] !== i} onClick={() => put(i)}>
                <CodeSymbol name={s} />
                <span>{s}</span>
              </button>
            ))}
          </div>
          <div className="cg-actions">
            <button type="button" className="btn btn-primary" onClick={check} disabled={disabled || !full}>
              Check guess
            </button>
            <button type="button" className="btn btn-ghost" onClick={back} disabled={disabled || slots.every((s) => s === null)}>
              Clear a symbol
            </button>
          </div>
          <p className="field-help">
            {it.repeats ? 'A symbol can appear more than once.' : 'No symbol appears twice.'} Keys 1–{it.symbols.length} choose a symbol.
          </p>
        </>
      )}
      <p className="cg-status" aria-live="polite" ref={outcome} tabIndex={-1}>
        {capitalize(status)}
      </p>
    </div>
  );
}
