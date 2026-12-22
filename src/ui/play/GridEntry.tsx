/**
 * `grid-entry` input (sudoku, skyscrapers, KenKen …), following the contract
 * in docs/INTERACTIONS.md: the grid is one Tab stop with roving focus; arrows
 * move; the symbol keys enter; Backspace/Delete clear; N toggles notes;
 * Ctrl+Z / Ctrl+Y undo and redo. A palette of large buttons does the same for
 * pointer and touch. Every change is announced in a polite live region.
 *
 * The board is the static grid picture (boxes, cages, shading, diagonals,
 * edge clues) with a layer of focusable cells on top.
 */
import { useId, useMemo, useRef, useState } from 'react';
import type { GridEntryInteraction, PlayerResponse } from '../../engine/types';
import { clueRuns, gridConflicts, gridEntryVisual } from '../../engine/grids/entry';
import { blockText, describeEdges } from '../../engine/grids/describe';
import { NumGridView, numGridLayout } from '../render/NumGrid';
import { shapePath } from '../render/shapes';

type Cells = (string | null)[];
type Notes = string[][];
interface Snapshot {
  cells: Cells;
  notes: Notes;
}

export interface GridEntryProps {
  interaction: GridEntryInteraction;
  value: PlayerResponse | null;
  onChange(r: PlayerResponse | null): void;
  disabled: boolean;
  /** The conflict highlighter starts on only when hints are allowed. */
  hintsEnabled?: boolean;
}

/** Spoken description of one cell, e.g. "Row 2, column 3, empty, must be even, cage 7". */
export function gridCellLabel(it: GridEntryInteraction, cells: readonly (string | null)[], i: number, opts: { notes?: string[]; conflict?: boolean } = {}): string {
  const name = (s: string) => it.symbolNames[it.symbols.indexOf(s)] ?? s;
  const parts = [`Row ${Math.floor(i / it.cols) + 1}, column ${(i % it.cols) + 1}`];
  const block = it.blocked?.find((b) => b.cell === i);
  if (block) return `${parts[0]}, ${blockText(block) === 'black' ? 'black cell' : `${blockText(block)}`}`;
  const v = cells[i];
  if (it.givens[i] !== null) parts.push(`given ${name(it.givens[i]!)}`);
  else if (v !== null && v !== undefined) parts.push(name(v));
  else parts.push(opts.notes?.length ? `empty, notes ${opts.notes.map(name).join(' ')}` : 'empty');
  for (const m of it.marks ?? []) if (m.cells.includes(i)) parts.push(m.style === 'even' ? 'must be even' : 'on a diagonal');
  const cage = it.cages?.find((c) => c.cells.includes(i));
  if (cage) parts.push(`cage ${cage.label}`);
  if (it.edges) {
    const r = Math.floor(i / it.cols);
    const c = i % it.cols;
    if (r === 0 && it.edges.top[c] !== null) parts.push(`top clue ${it.edges.top[c]}`);
    if (r === it.rows - 1 && it.edges.bottom[c] !== null) parts.push(`bottom clue ${it.edges.bottom[c]}`);
    if (c === 0 && it.edges.left[r] !== null) parts.push(`left clue ${it.edges.left[r]}`);
    if (c === it.cols - 1 && it.edges.right[r] !== null) parts.push(`right clue ${it.edges.right[r]}`);
  }
  if (it.blocked) for (const run of clueRuns(it.rows, it.cols, it.blocked)) if (run.cells.includes(i)) parts.push(`${run.dir} total ${run.total} in ${run.cells.length} cells`);
  if (opts.conflict) parts.push('breaks a rule');
  return parts.join(', ');
}

function SymbolMark({ it, s, className }: { it: GridEntryInteraction; s: string; className?: string }) {
  const g = it.glyphs?.[s];
  if (g)
    return (
      <svg viewBox="-1.1 -1.1 2.2 2.2" className={`ge-glyph ${className ?? ''}`} aria-hidden="true" focusable="false">
        <path d={shapePath(g)} />
      </svg>
    );
  return (
    <span className={className} aria-hidden="true">
      {s}
    </span>
  );
}

export function GridEntryInput({ interaction: it, value, onChange, disabled, hintsEnabled = true }: GridEntryProps) {
  const size = it.rows * it.cols;
  const cells: Cells = value?.type === 'grid-entry' && value.cells.length === size ? value.cells : it.givens;
  const [notes, setNotes] = useState<Notes>(() => Array.from({ length: size }, () => []));
  const [past, setPast] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  const [focus, setFocus] = useState(() => Math.max(0, it.givens.findIndex((g) => g === null)));
  const [notesMode, setNotesMode] = useState(false);
  const [showConflicts, setShowConflicts] = useState(hintsEnabled);
  const [said, setSaid] = useState('');
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const helpId = `ge-help-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const structure = useMemo(() => gridEntryVisual(it, it.givens.map(() => null)), [it]);
  const blocked = useMemo(() => new Set((it.blocked ?? []).map((b) => b.cell)), [it]);
  const layout = numGridLayout(structure);
  const conflicts = useMemo(() => (showConflicts ? gridConflicts(it, cells) : new Set<number>()), [showConflicts, it, cells]);
  const left = it.givens.reduce((n, g, i) => n + (g === null && cells[i] === null ? 1 : 0), 0);
  const name = (s: string) => it.symbolNames[it.symbols.indexOf(s)] ?? s;
  const where = (i: number) => `row ${Math.floor(i / it.cols) + 1}, column ${(i % it.cols) + 1}`;

  const commit = (next: Snapshot, message: string) => {
    setPast((p) => [...p.slice(-199), { cells, notes }]);
    setFuture([]);
    setNotes(next.notes);
    if (next.cells !== cells) onChange({ type: 'grid-entry', cells: next.cells });
    setSaid(message);
  };

  const enter = (i: number, s: string) => {
    if (disabled) return;
    if (it.givens[i] !== null) {
      setSaid(`${where(i)} ${blocked.has(i) ? 'is a clue cell and takes no digit' : 'is a given and cannot change'}.`);
      return;
    }
    if (notesMode) {
      const has = notes[i].includes(s);
      const list = has ? notes[i].filter((x) => x !== s) : [...notes[i], s].sort((a, b) => it.symbols.indexOf(a) - it.symbols.indexOf(b));
      commit({ cells, notes: notes.map((n, k) => (k === i ? list : n)) }, `Note ${name(s)} ${has ? 'removed from' : 'added to'} ${where(i)}.`);
      return;
    }
    if (cells[i] === s) return;
    const next = cells.slice();
    next[i] = s;
    commit({ cells: next, notes }, `${name(s)} in ${where(i)}.${left === 1 && cells[i] === null ? ' Every cell is filled.' : ''}`);
  };

  const clear = (i: number) => {
    if (disabled || it.givens[i] !== null) return;
    if (cells[i] !== null) {
      const next = cells.slice();
      next[i] = null;
      commit({ cells: next, notes }, `${where(i)} cleared.`);
    } else if (notes[i].length) {
      commit({ cells, notes: notes.map((n, k) => (k === i ? [] : n)) }, `Notes cleared from ${where(i)}.`);
    }
  };

  const restore = (s: Snapshot) => {
    setNotes(s.notes);
    if (s.cells !== cells) onChange({ type: 'grid-entry', cells: s.cells });
  };
  const undo = () => {
    const s = past[past.length - 1];
    if (!s || disabled) return;
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [...f, { cells, notes }]);
    restore(s);
    setSaid('Undone.');
  };
  const redo = () => {
    const s = future[future.length - 1];
    if (!s || disabled) return;
    setFuture((f) => f.slice(0, -1));
    setPast((p) => [...p, { cells, notes }]);
    restore(s);
    setSaid('Redone.');
  };
  const clearAll = () => {
    if (disabled) return;
    commit({ cells: it.givens.slice(), notes: notes.map(() => []) }, 'Grid cleared back to the givens.');
  };
  const toggleNotes = () => {
    setNotesMode((m) => !m);
    setSaid(notesMode ? 'Notes off: keys enter answers.' : 'Notes on: keys add or remove pencil marks.');
  };

  const move = (to: number) => {
    setFocus(to);
    refs.current[to]?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    // the cell the key was pressed on (state can lag a focus change by a render)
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
    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      clear(cur);
      return;
    }
    const idx = it.keys.findIndex((x) => x.toLowerCase() === k);
    if (idx >= 0) {
      e.preventDefault();
      enter(cur, it.symbols[idx]);
    } else if (k === 'n') {
      e.preventDefault();
      toggleNotes();
    }
  };

  const noteCols = Math.ceil(Math.sqrt(it.symbols.length));
  // cells carrying a cage label in their corner: their value sits a little lower
  const labelled = new Set((it.cages ?? []).map((c) => Math.min(...c.cells)));
  const pct = (x: number, of: number) => `${(x / of) * 100}%`;

  return (
    <div className="grid-entry">
      <p className="input-instruction" id={helpId}>
        Select a cell, then type a symbol or use the buttons. Arrow keys move, Backspace clears, N switches notes, Ctrl+Z undoes. {left === 0 ? 'Every cell is filled.' : `${left} cell${left === 1 ? '' : 's'} left.`}
      </p>
      {it.edges && describeEdges(it.edges) && <p className="sr-only">{describeEdges(it.edges)}</p>}
      {/* about 90 px a cell at most, so small grids do not balloon */}
      <div className="ge-board" style={{ aspectRatio: `${layout.W} / ${layout.H}`, width: `min(100%, ${Math.round(Math.min(420, (layout.W / layout.S) * 90))}px)` }}>
        <div aria-hidden="true" className="ge-underlay">
          <NumGridView v={structure} size="lg" label="" />
        </div>
        <div
          role="grid"
          aria-label={`Puzzle grid, ${it.rows} rows by ${it.cols} columns`}
          aria-describedby={helpId}
          aria-readonly={disabled || undefined}
          className={`ge-grid${notesMode ? ' is-notes' : ''}`}
          style={{ left: pct(layout.m, layout.W), top: pct(layout.m, layout.H), width: pct(it.cols * layout.S, layout.W), height: pct(it.rows * layout.S, layout.H) }}
          onKeyDown={onKeyDown}
        >
          {Array.from({ length: it.rows }, (_, r) => (
            <div role="row" className="ge-row" key={r}>
              {Array.from({ length: it.cols }, (_, c) => {
                const i = r * it.cols + c;
                const given = it.givens[i] !== null;
                const isBlock = blocked.has(i);
                const v = isBlock ? null : cells[i];
                const bad = conflicts.has(i);
                return (
                  <div
                    key={i}
                    role="gridcell"
                    ref={(el) => {
                      refs.current[i] = el;
                    }}
                    tabIndex={disabled ? -1 : i === focus ? 0 : -1}
                    aria-label={gridCellLabel(it, cells, i, { notes: notes[i], conflict: bad })}
                    aria-readonly={given || undefined}
                    aria-selected={i === focus}
                    className={`ge-cell${given ? ' is-given' : ''}${isBlock ? ' is-blocked' : ''}${i === focus ? ' is-focus' : ''}${bad ? ' is-conflict' : ''}${labelled.has(i) ? ' has-label' : ''}`}
                    onClick={() => !disabled && move(i)}
                    onFocus={() => setFocus(i)}
                  >
                    {v !== null ? (
                      <SymbolMark it={it} s={v} className="ge-value" />
                    ) : notes[i].length ? (
                      <span className="ge-notes" style={{ gridTemplateColumns: `repeat(${noteCols}, 1fr)` }} aria-hidden="true">
                        {it.symbols.map((s) => (
                          <span key={s} className="ge-note">
                            {notes[i].includes(s) ? <SymbolMark it={it} s={s} /> : null}
                          </span>
                        ))}
                      </span>
                    ) : null}
                    {bad && (
                      <span className="ge-bad" aria-hidden="true">
                        !
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="ge-palette" role="group" aria-label={notesMode ? 'Pencil marks' : 'Symbols'}>
        {it.symbols.map((s, k) => (
          <button
            type="button"
            key={s}
            className="ge-key"
            onClick={() => enter(focus, s)}
            disabled={disabled}
            aria-keyshortcuts={it.keys[k]}
            aria-label={`${notesMode ? 'Note' : 'Enter'} ${it.symbolNames[k]}${it.keys[k] !== it.symbols[k] ? ` (key ${it.keys[k]})` : ''}`}
          >
            <SymbolMark it={it} s={s} />
            {it.glyphs && <span className="ge-key-hint" aria-hidden="true">{it.keys[k]}</span>}
          </button>
        ))}
        <button type="button" className="ge-key ge-erase" onClick={() => clear(focus)} disabled={disabled} aria-keyshortcuts="Backspace">
          Erase
        </button>
      </div>
      <div className="row-actions ge-tools">
        <button type="button" className="btn btn-ghost" onClick={toggleNotes} aria-pressed={notesMode} disabled={disabled} aria-keyshortcuts="N">
          Notes: {notesMode ? 'on' : 'off'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={undo} disabled={disabled || !past.length} aria-keyshortcuts="Control+Z">
          Undo
        </button>
        <button type="button" className="btn btn-ghost" onClick={redo} disabled={disabled || !future.length} aria-keyshortcuts="Control+Y">
          Redo
        </button>
        <button type="button" className="btn btn-ghost" onClick={clearAll} disabled={disabled || cells.every((x, i) => x === it.givens[i])}>
          Clear grid
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setShowConflicts((s) => !s)} aria-pressed={showConflicts} disabled={disabled}>
          Highlight conflicts: {showConflicts ? 'on' : 'off'}
        </button>
      </div>
      {showConflicts && conflicts.size > 0 && (
        <p className="input-instruction ge-conflict-note">
          <span aria-hidden="true">!</span> {conflicts.size} cell{conflicts.size === 1 ? ' breaks' : 's break'} a rule (marked with !).
        </p>
      )}
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
    </div>
  );
}
