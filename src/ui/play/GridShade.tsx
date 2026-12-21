/**
 * `grid-shade` input (nonograms), following the contract in
 * docs/INTERACTIONS.md: the grid is one Tab stop with roving focus; arrows,
 * Home and End move; Space fills a cell, X crosses it out (marks it empty),
 * Backspace/Delete clear it; Ctrl+Z / Ctrl+Y undo and redo. Pointer: pick
 * the Fill or Cross tool, tap a cell, or drag along a row or column to paint
 * a run. Clues are real row and column headers, so screen readers announce
 * them while moving through the cells; every change is announced politely.
 */
import { useId, useMemo, useRef, useState } from 'react';
import type { GridShadeInteraction, PlayerResponse } from '../../engine/types';

type Mark = 'on' | 'off' | null;

export interface GridShadeProps {
  interaction: GridShadeInteraction;
  value: PlayerResponse | null;
  onChange(r: PlayerResponse | null): void;
  disabled: boolean;
  /** The line-check aid starts on only when hints are allowed. */
  hintsEnabled?: boolean;
}

const runs = (marks: readonly Mark[]) => {
  const out: number[] = [];
  let run = 0;
  for (const m of marks) {
    if (m === 'on') run++;
    else if (run) {
      out.push(run);
      run = 0;
    }
  }
  if (run) out.push(run);
  return out;
};

/**
 * What the board alone says about a line: 'done' when its filled runs equal
 * the clue, 'broken' when they can no longer fit it (too many filled cells, a
 * run longer than any block, or more runs than blocks), otherwise null.
 * Never solution information.
 */
export function lineState(clue: readonly number[], marks: readonly Mark[]): 'done' | 'broken' | null {
  const got = runs(marks);
  if (got.join() === clue.join()) return 'done';
  const filled = marks.filter((m) => m === 'on').length;
  const total = clue.reduce((a, b) => a + b, 0);
  if (filled > total || got.length > clue.length || got.some((g) => g > Math.max(0, ...clue))) return 'broken';
  if (!marks.includes(null) && got.join() !== clue.join()) return 'broken';
  return null;
}

export function shadeCellLabel(i: number, cols: number, m: Mark): string {
  return `Row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}, ${m === 'on' ? 'filled' : m === 'off' ? 'crossed out' : 'blank'}`;
}

export function GridShadeInput({ interaction: it, value, onChange, disabled, hintsEnabled = true }: GridShadeProps) {
  const size = it.rows * it.cols;
  const cells: Mark[] = value?.type === 'grid-shade' && value.cells.length === size ? value.cells : new Array(size).fill(null);
  const [past, setPast] = useState<Mark[][]>([]);
  const [future, setFuture] = useState<Mark[][]>([]);
  const [focus, setFocus] = useState(0);
  const [tool, setTool] = useState<'on' | 'off'>('on');
  const [checks, setChecks] = useState(hintsEnabled);
  const [zoom, setZoom] = useState(false);
  const [said, setSaid] = useState('');
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const drag = useRef<{ target: Mark; start: number; axis: 'row' | 'col' | null; snapshot: Mark[] } | null>(null);
  const helpId = `gs-help-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const noun = it.cellNoun ?? 'cell';

  const where = (i: number) => `row ${Math.floor(i / it.cols) + 1}, column ${(i % it.cols) + 1}`;
  const rowMarks = (r: number) => cells.slice(r * it.cols, (r + 1) * it.cols);
  const colMarks = (c: number) => Array.from({ length: it.rows }, (_, r) => cells[r * it.cols + c]);
  const rowState = useMemo(() => Array.from({ length: it.rows }, (_, r) => (checks ? lineState(it.rowClues[r], rowMarks(r)) : null)), [checks, cells]); // eslint-disable-line react-hooks/exhaustive-deps
  const colState = useMemo(() => Array.from({ length: it.cols }, (_, c) => (checks ? lineState(it.colClues[c], colMarks(c)) : null)), [checks, cells]); // eslint-disable-line react-hooks/exhaustive-deps
  const filled = cells.filter((m) => m === 'on').length;

  const commit = (next: Mark[], message: string, snapshot: Mark[] = cells) => {
    setPast((p) => [...p.slice(-199), snapshot]);
    setFuture([]);
    onChange({ type: 'grid-shade', cells: next });
    setSaid(message);
  };
  const setCell = (i: number, m: Mark) => {
    if (disabled || cells[i] === m) return;
    const next = cells.slice();
    next[i] = m;
    commit(next, `${m === 'on' ? 'Filled' : m === 'off' ? 'Crossed out' : 'Cleared'} ${where(i)}.`);
  };
  const toggle = (i: number, m: 'on' | 'off') => setCell(i, cells[i] === m ? null : m);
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
  const move = (to: number) => {
    setFocus(to);
    refs.current[to]?.focus();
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
    else if (e.key === 'End') to = mod ? size - 1 : r * it.cols + it.cols - 1;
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
    if (e.key === ' ' || k === 'f') {
      e.preventDefault();
      toggle(cur, 'on');
    } else if (k === 'x') {
      e.preventDefault();
      toggle(cur, 'off');
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      setCell(cur, null);
    }
  };

  // Pointer painting: the first cell decides the state; the run follows the row or column the pointer takes.
  const cellAt = (x: number, y: number) => {
    const el = document.elementFromPoint?.(x, y)?.closest?.('[data-cell]');
    return el ? Number(el.getAttribute('data-cell')) : -1;
  };
  const paint = (i: number) => {
    const d = drag.current;
    if (!d || i < 0) return;
    const sameRow = Math.floor(i / it.cols) === Math.floor(d.start / it.cols);
    const sameCol = i % it.cols === d.start % it.cols;
    if (!d.axis && i !== d.start) d.axis = sameRow ? 'row' : sameCol ? 'col' : null;
    if (i !== d.start && !(d.axis === 'row' ? sameRow : d.axis === 'col' ? sameCol : false)) return;
    // fill every cell between the start and here along the chosen line
    const a = d.start;
    const step = d.axis === 'col' ? it.cols : 1;
    const lo = Math.min(a, i);
    const hi = Math.max(a, i);
    const next = d.snapshot.slice();
    for (let j = lo; j <= hi; j += step) next[j] = d.target;
    onChange({ type: 'grid-shade', cells: next });
  };
  const onPointerDown = (e: React.PointerEvent, i: number) => {
    if (disabled) return;
    e.preventDefault();
    (e.target as Element).releasePointerCapture?.(e.pointerId);
    const target: Mark = cells[i] === tool ? null : tool;
    drag.current = { target, start: i, axis: null, snapshot: cells.slice() };
    setFocus(i);
    refs.current[i]?.focus();
    paint(i);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    paint(cellAt(e.clientX, e.clientY));
  };
  const endDrag = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const changed = cells.filter((m, j) => m !== d.snapshot[j]).length;
    if (!changed) return;
    setPast((p) => [...p.slice(-199), d.snapshot]);
    setFuture([]);
    setSaid(`${d.target === 'on' ? 'Filled' : d.target === 'off' ? 'Crossed out' : 'Cleared'} ${changed} ${noun}${changed === 1 ? '' : 's'}.`);
  };

  const clueText = (clue: number[]) => (clue.length ? clue.join(' ') : '0');
  const spoken = (clue: number[]) => (clue.length ? clue.join(', ') : '0, empty');
  const longest = Math.max(1, ...it.rowClues.map((c) => clueText(c).length));
  const tallest = Math.max(1, ...it.colClues.map((c) => Math.max(1, c.length)));

  return (
    <div className="grid-shade">
      <p className="input-instruction" id={helpId}>
        Each number is a run of filled {noun}s in that row or column, in order, with at least one gap between runs. Space fills, X crosses out, Backspace clears, arrows move; or tap and drag with the tool below. {filled} filled so far.
      </p>
      <div className={`gs-scroll${zoom ? ' is-zoomed' : ''}`}>
        <div
          role="grid"
          aria-label={`Picture grid, ${it.rows} rows by ${it.cols} columns`}
          aria-describedby={helpId}
          aria-readonly={disabled || undefined}
          className="gs-grid"
          style={{ ['--gs-cols' as string]: it.cols, ['--gs-clue-w' as string]: `${longest * 0.62 + 1}em`, ['--gs-clue-h' as string]: `${tallest * 1.05 + 0.6}em` }}
          onKeyDown={onKeyDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={endDrag}
        >
          <div role="row" className="gs-row gs-head">
            <div role="columnheader" className="gs-corner" aria-label="Clues" />
            {it.colClues.map((clue, c) => (
              <div role="columnheader" key={c} className={`gs-colclue${colState[c] ? ` is-${colState[c]}` : ''}`} aria-label={`Column ${c + 1} clue: ${spoken(clue)}${colState[c] === 'done' ? ', complete' : colState[c] === 'broken' ? ', breaks its clue' : ''}`}>
                {(clue.length ? clue : [0]).map((n, k) => (
                  <span key={k} aria-hidden="true">
                    {n}
                  </span>
                ))}
                {colState[c] === 'broken' && <span className="gs-flag" aria-hidden="true">!</span>}
              </div>
            ))}
          </div>
          {Array.from({ length: it.rows }, (_, r) => (
            <div role="row" className="gs-row" key={r}>
              <div role="rowheader" className={`gs-rowclue${rowState[r] ? ` is-${rowState[r]}` : ''}`} aria-label={`Row ${r + 1} clue: ${spoken(it.rowClues[r])}${rowState[r] === 'done' ? ', complete' : rowState[r] === 'broken' ? ', breaks its clue' : ''}`}>
                {rowState[r] === 'broken' && <span className="gs-flag" aria-hidden="true">!</span>}
                <span aria-hidden="true">{clueText(it.rowClues[r])}</span>
              </div>
              {Array.from({ length: it.cols }, (_, c) => {
                const i = r * it.cols + c;
                const m = cells[i];
                return (
                  <div
                    key={i}
                    role="gridcell"
                    data-cell={i}
                    ref={(el) => {
                      refs.current[i] = el;
                    }}
                    tabIndex={disabled ? -1 : i === focus ? 0 : -1}
                    aria-label={shadeCellLabel(i, it.cols, m)}
                    aria-selected={i === focus}
                    className={`gs-cell${m === 'on' ? ' is-on' : m === 'off' ? ' is-off' : ''}${i === focus ? ' is-focus' : ''}${(c + 1) % 5 === 0 && c < it.cols - 1 ? ' edge-r' : ''}${(r + 1) % 5 === 0 && r < it.rows - 1 ? ' edge-b' : ''}`}
                    onPointerDown={(e) => onPointerDown(e, i)}
                    onFocus={() => setFocus(i)}
                  >
                    {m === 'off' && (
                      <span className="gs-x" aria-hidden="true">
                        ×
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="row-actions gs-tools" role="group" aria-label="Painting tools">
        <button type="button" className={`btn btn-ghost${tool === 'on' ? ' is-on' : ''}`} aria-pressed={tool === 'on'} onClick={() => setTool('on')} disabled={disabled}>
          Fill tool
        </button>
        <button type="button" className={`btn btn-ghost${tool === 'off' ? ' is-on' : ''}`} aria-pressed={tool === 'off'} onClick={() => setTool('off')} disabled={disabled}>
          Cross tool
        </button>
        <button type="button" className="btn btn-ghost" onClick={undo} disabled={disabled || !past.length} aria-keyshortcuts="Control+Z">
          Undo
        </button>
        <button type="button" className="btn btn-ghost" onClick={redo} disabled={disabled || !future.length} aria-keyshortcuts="Control+Y">
          Redo
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => commit(new Array(size).fill(null), 'Grid cleared.')} disabled={disabled || cells.every((m) => m === null)}>
          Clear grid
        </button>
        <button type="button" className="btn btn-ghost" aria-pressed={checks} onClick={() => setChecks((v) => !v)} disabled={disabled}>
          Check lines: {checks ? 'on' : 'off'}
        </button>
        {it.cols > 8 && (
          <button type="button" className="btn btn-ghost" aria-pressed={zoom} onClick={() => setZoom((z) => !z)}>
            Bigger cells: {zoom ? 'on' : 'off'}
          </button>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
    </div>
  );
}
