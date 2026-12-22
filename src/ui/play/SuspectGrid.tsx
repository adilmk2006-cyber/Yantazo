/**
 * The suspect grid (W11): a `grid-shade` interaction with one person per
 * cell — 'on' marks a criminal, 'off' an innocent.
 *
 * The cards are one Tab stop with roving focus: arrows, Home and End move;
 * C marks a criminal, I an innocent, Backspace/Delete clear, Space applies
 * the chosen tool; Ctrl+Z / Ctrl+Y undo and redo. A tap applies the tool
 * (tap again to clear). Each card says the person's name, job, clue and
 * mark; the clue list beside the grid highlights the selected person's clue
 * and their neighbours are outlined. People known from the start are locked.
 */
import { useId, useMemo, useRef, useState } from 'react';
import type { GridShadeInteraction, PlayerResponse } from '../../engine/types';
import { neighboursOf } from '../../engine/grids/suspects';

type Mark = 'on' | 'off' | null;

export interface SuspectGridProps {
  interaction: GridShadeInteraction;
  value: PlayerResponse | null;
  onChange(r: PlayerResponse | null): void;
  disabled: boolean;
}

const markWord = (m: Mark) => (m === 'on' ? 'criminal' : m === 'off' ? 'innocent' : 'not marked');

export function suspectCardLabel(it: GridShadeInteraction, cells: readonly Mark[], i: number): string {
  const x = it.people![i];
  const known = it.fixed?.[i] != null;
  return `Row ${Math.floor(i / it.cols) + 1}, column ${(i % it.cols) + 1}: ${x.name}, ${x.job}. ${x.clue ? `Says: “${x.clue}”` : 'Says nothing.'} ${known ? `Known to be ${markWord(cells[i])}.` : cells[i] ? `Marked ${markWord(cells[i])}.` : 'Not marked yet.'}`;
}

export function SuspectGridInput({ interaction: it, value, onChange, disabled }: SuspectGridProps) {
  const n = it.rows * it.cols;
  const people = it.people!;
  const fixed = useMemo(() => it.fixed ?? new Array<Mark>(n).fill(null), [it.fixed, n]);
  const cells: Mark[] = value?.type === 'grid-shade' && value.cells.length === n ? value.cells : fixed.slice();
  const [focus, setFocus] = useState(() =>
    Math.max(
      0,
      fixed.findIndex((m) => m === null),
    ),
  );
  const [tool, setTool] = useState<'on' | 'off'>('on');
  const [past, setPast] = useState<Mark[][]>([]);
  const [future, setFuture] = useState<Mark[][]>([]);
  const [said, setSaid] = useState('');
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const helpId = `sg-help-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const near = useMemo(() => new Set(neighboursOf(it, focus)), [it, focus]);
  const crims = cells.filter((m) => m === 'on').length;
  const inn = cells.filter((m) => m === 'off').length;
  const left = n - crims - inn;

  const commit = (next: Mark[], message: string) => {
    setPast((p) => [...p.slice(-199), cells]);
    setFuture([]);
    onChange({ type: 'grid-shade', cells: next });
    setSaid(message);
  };
  const set = (i: number, m: Mark) => {
    if (disabled) return;
    if (fixed[i] !== null) {
      setSaid(`${people[i].name} is already known to be ${markWord(fixed[i])}.`);
      return;
    }
    if (cells[i] === m) return;
    const next = cells.slice();
    next[i] = m;
    commit(next, `${people[i].name}: ${markWord(m)}.${next.every((x) => x !== null) ? ' Everyone is marked.' : ''}`);
  };
  const toggle = (i: number, m: 'on' | 'off') => set(i, cells[i] === m ? null : m);
  const move = (to: number) => {
    setFocus(to);
    refs.current[to]?.focus();
  };
  const undo = () => {
    const prev = past[past.length - 1];
    if (!prev || disabled) return;
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [...f, cells]);
    onChange({ type: 'grid-shade', cells: prev });
    setSaid('Undone.');
  };
  const redo = () => {
    const next = future[future.length - 1];
    if (!next || disabled) return;
    setFuture((f) => f.slice(0, -1));
    setPast((p) => [...p, cells]);
    onChange({ type: 'grid-shade', cells: next });
    setSaid('Redone.');
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const at = refs.current.findIndex((el) => el === e.target);
    const cur = at >= 0 ? at : focus;
    const r = Math.floor(cur / it.cols);
    const c = cur % it.cols;
    const mod = e.ctrlKey || e.metaKey;
    let to: number | null = null;
    if (e.key === 'ArrowUp') to = r > 0 ? cur - it.cols : cur;
    else if (e.key === 'ArrowDown') to = r < it.rows - 1 ? cur + it.cols : cur;
    else if (e.key === 'ArrowLeft') to = c > 0 ? cur - 1 : cur;
    else if (e.key === 'ArrowRight') to = c < it.cols - 1 ? cur + 1 : cur;
    else if (e.key === 'Home') to = mod ? 0 : r * it.cols;
    else if (e.key === 'End') to = mod ? n - 1 : r * it.cols + it.cols - 1;
    if (to !== null) {
      e.preventDefault();
      move(to);
      return;
    }
    const k = e.key.toLowerCase();
    if (mod && (k === 'z' || k === 'y')) {
      e.preventDefault();
      if (k === 'y' || e.shiftKey) redo();
      else undo();
      return;
    }
    if (mod || e.altKey) return;
    if (k === 'c') {
      e.preventDefault();
      toggle(cur, 'on');
    } else if (k === 'i') {
      e.preventDefault();
      toggle(cur, 'off');
    } else if (e.key === ' ') {
      e.preventDefault();
      toggle(cur, tool);
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      set(cur, null);
    }
  };

  return (
    <div className="suspect-grid">
      <p className="input-instruction" id={helpId}>
        Select a person, then press C for criminal or I for innocent — or tap with the tool chosen below. Arrow keys move, Backspace clears. {crims} criminal{crims === 1 ? '' : 's'}, {inn} innocent,{' '}
        {left} not marked.
      </p>
      <div className="sg-layout">
        <div className="sg-main">
          <div
            role="grid"
            aria-label={`The people, ${it.rows} rows by ${it.cols} columns`}
            aria-describedby={helpId}
            aria-readonly={disabled || undefined}
            className="sg-grid"
            style={{
              gridTemplateColumns: `repeat(${it.cols}, minmax(0, 1fr))`,
            }}
            onKeyDown={onKeyDown}
          >
            {Array.from({ length: it.rows }, (_, r) => (
              <div role="row" className="sg-row" key={r}>
                {Array.from({ length: it.cols }, (_, c) => {
                  const i = r * it.cols + c;
                  const m = cells[i];
                  const x = people[i];
                  const known = fixed[i] !== null;
                  return (
                    <div
                      key={i}
                      role="gridcell"
                      ref={(el) => {
                        refs.current[i] = el;
                      }}
                      tabIndex={disabled ? -1 : i === focus ? 0 : -1}
                      aria-label={suspectCardLabel(it, cells, i)}
                      aria-readonly={known || undefined}
                      aria-selected={i === focus}
                      className={`sg-card${m ? ` is-${m === 'on' ? 'criminal' : 'innocent'}` : ''}${known ? ' is-known' : ''}${i === focus ? ' is-focus' : ''}${near.has(i) ? ' is-near' : ''}`}
                      onClick={() => {
                        if (disabled) return;
                        move(i);
                        toggle(i, tool);
                      }}
                      onFocus={() => setFocus(i)}
                    >
                      <span className="sg-name" aria-hidden>
                        {x.name}
                      </span>
                      <span className="sg-job" aria-hidden>
                        {x.job}
                      </span>
                      <span className="sg-mark" aria-hidden>
                        {known ? `Known ${markWord(m)}` : m === 'on' ? 'Criminal' : m === 'off' ? 'Innocent' : x.clue ? '“…”' : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          {/* the selected person's clue, close to the grid (screen readers hear it on the card) */}
          <p className="sg-selected" aria-hidden>
            <strong>{people[focus].name}</strong> <span className="sg-job">({people[focus].job})</span> {people[focus].clue ? `says “${people[focus].clue}”` : 'says nothing.'}
          </p>
        </div>
        <ol className="sg-clues" aria-label="What everyone says">
          {people.map((x, i) =>
            x.clue ? (
              // a click jumps to that person's card (the cards are the keyboard path)
              <li key={i} className={i === focus ? 'is-focus' : ''} onClick={() => !disabled && move(i)}>
                <span className="sg-who">{x.name}</span> <span className="sg-said">{x.clue}</span>
              </li>
            ) : null,
          )}
        </ol>
      </div>
      <div className="row-actions sg-tools">
        <div className="seg" role="radiogroup" aria-label="A tap marks people as">
          {(['on', 'off'] as const).map((t) => (
            <label key={t} className={`seg-btn${tool === t ? ' is-on' : ''}`}>
              <input type="radio" name={`${helpId}-tool`} checked={tool === t} onChange={() => setTool(t)} disabled={disabled} />
              {t === 'on' ? 'Criminal' : 'Innocent'}
            </label>
          ))}
        </div>
        <button type="button" className="btn btn-ghost" onClick={undo} disabled={disabled || !past.length} aria-keyshortcuts="Control+Z">
          Undo
        </button>
        <button type="button" className="btn btn-ghost" onClick={redo} disabled={disabled || !future.length} aria-keyshortcuts="Control+Y">
          Redo
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => commit(fixed.slice(), 'Every mark cleared.')} disabled={disabled || cells.every((m, i) => m === fixed[i])}>
          Clear all
        </button>
      </div>
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
    </div>
  );
}
