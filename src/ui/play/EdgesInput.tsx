/**
 * `grid-edges` input (Slitherlink, 12.2): the board is one Tab stop with
 * roving focus on the cells; arrows, Home and End move, and W, A, S and D
 * change the top, left, bottom and right side of the cell: a line, a cross,
 * then blank again. Backspace blanks all four; Ctrl+Z and Ctrl+Y undo and
 * redo. Pointer: tap near a side to change it, right-click to cross it out.
 */
import { useId, useMemo, useRef, useState } from 'react';
import type { GridEdgesInteraction, LoopVisual, PlayerResponse } from '../../engine/types';
import type { EdgeMark } from '../../engine/grids/slither';
import { judgeLoop, shapeOf } from '../../engine/grids/slither';
import { SIDE_WORD } from '../../engine/grids/slitherText';
import { listJoin, plural, range } from '../../engine/util';
import { CELL, LoopMarks } from '../render/LoopView';
import { gridMove, hit, useShortcutScope } from '../shortcuts';
import { useUndo } from './useUndo';

interface Props {
  interaction: GridEdgesInteraction;
  value: PlayerResponse | null;
  onChange(r: PlayerResponse | null): void;
  disabled: boolean;
  /** Checking the numbers starts on only when hints are allowed. */
  hintsEnabled?: boolean;
}
const next = (m: EdgeMark): EdgeMark => (m === null ? 'on' : m === 'on' ? 'off' : null);
const SAID = { on: 'Line drawn on', off: 'Crossed out:', none: 'Blank again:' };

export function EdgesInput({ interaction: it, value, onChange, disabled, hintsEnabled = true }: Props) {
  const { rows, cols, clues } = it;
  useShortcutScope(...(disabled ? [] : (['grid-edges', 'grid', 'grid-edit'] as const)));
  const g = shapeOf(rows, cols);
  const blank = useMemo(() => new Array<EdgeMark>(g.edges).fill(null), [g]);
  const marks: EdgeMark[] = value?.type === 'grid-edges' && value.edges.length === g.edges ? value.edges : blank;
  const history = useUndo(marks, (edges) => onChange(edges.some((m) => m !== null) ? { type: 'grid-edges', edges } : null));
  const state = useMemo(() => judgeLoop(it, marks), [it, marks]);
  const [focus, setFocus] = useState(0);
  const [checks, setChecks] = useState(hintsEnabled);
  const [said, setSaid] = useState('');
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const helpId = `ge-help-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const numbers = clues.filter((k) => k !== null).length;
  const closed = state.loops === 1 && state.loose.length === 0;
  const summary = closed
    ? state.wrong.length
      ? `One closed loop, but ${plural(state.wrong.length, 'number does', 'numbers do')} not have ${state.wrong.length === 1 ? 'its' : 'their'} lines.`
      : 'One closed loop, and every number has its lines. Submit your answer.'
    : `${plural(state.lines, 'line')} drawn. ${numbers - state.wrong.length} of ${numbers} numbers have their lines.`;
  const place = (i: number) => `row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}`;
  const set = (i: number, side: number, to?: EdgeMark) => {
    if (disabled) return;
    const e = g.sides[i][side];
    const m = to === undefined ? next(marks[e]) : marks[e] === to ? null : to;
    history.commit(marks.map((x, k) => (k === e ? m : x)));
    setSaid(`${SAID[m ?? 'none']} the ${SIDE_WORD[side]} side of ${place(i)}.`);
  };
  const focusOn = (i: number) => {
    setFocus(i);
    refs.current[i]?.focus();
  };
  const clearCell = (i: number) => {
    if (g.sides[i].every((e) => marks[e] === null)) return;
    history.commit(marks.map((x, k) => (g.sides[i].includes(k) ? null : x)));
    setSaid(`Blank again: all sides of ${place(i)}.`);
  };
  const back = () => !disabled && history.undo() && setSaid('Undone.');
  const again = () => !disabled && history.redo() && setSaid('Redone.');

  /** Which side a key stands for: 0 top, 1 right, 2 bottom, 3 left, or -1. */
  const sideOf = (e: React.KeyboardEvent) => [hit(e, 'grid-edges.top'), hit(e, 'grid-edges.right'), hit(e, 'grid-edges.bottom'), hit(e, 'grid-edges.left')].indexOf(true);
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const at = refs.current.findIndex((el) => el === e.target);
    const cur = at >= 0 ? at : focus;
    const to = gridMove(e, cur, rows, cols);
    const side = sideOf(e);
    if (to !== null) focusOn(to);
    else if (side >= 0) set(cur, side);
    else if (hit(e, 'grid-edit.redo')) again();
    else if (hit(e, 'grid-edit.undo')) back();
    else if (hit(e, 'grid-edit.clear')) clearCell(cur);
    else return;
    e.preventDefault();
  };

  const drawn = (i: number) => g.sides[i].filter((e) => marks[e] === 'on').length;
  const status = (i: number): 'done' | 'broken' | null => {
    const k = clues[i];
    if (!checks || k === null) return null;
    const open = g.sides[i].filter((e) => marks[e] === null).length;
    if (drawn(i) > k || drawn(i) + open < k) return 'broken';
    return drawn(i) === k ? 'done' : null;
  };
  const label = (i: number) => {
    const list = (m: EdgeMark) => SIDE_WORD.filter((_, k) => marks[g.sides[i][k]] === m);
    const [on, off] = [list('on'), list('off')];
    const st = status(i);
    return `${place(i).replace('r', 'R')}, ${clues[i] === null ? 'empty' : `number ${clues[i]}`}${st === 'done' ? ', complete' : st === 'broken' ? ', does not fit' : ''}. ${
      on.length ? `Lines: ${listJoin(on)}.` : 'No lines.'
    }${off.length ? ` Crossed out: ${listJoin(off)}.` : ''}`;
  };

  /** The area that belongs to one side of a cell: to the middle of the cells next to it. */
  const area = (e: number) => {
    const dot = (d: number) => [(d % (cols + 1)) * CELL, Math.floor(d / (cols + 1)) * CELL];
    const [[ax, ay], [bx, by]] = g.ends[e].map(dot);
    const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
    const flat = ay === by;
    const out = CELL * 0.4;
    const limit = (x: number, max: number) => (x < 0 ? -out : x > max ? max + out : x);
    const one = flat ? [mx, limit(my - CELL / 2, rows * CELL)] : [limit(mx - CELL / 2, cols * CELL), my];
    const two = flat ? [mx, limit(my + CELL / 2, rows * CELL)] : [limit(mx + CELL / 2, cols * CELL), my];
    return `${ax},${ay} ${one} ${bx},${by} ${two}`;
  };

  return (
    <div className="edges">
      <p className="input-instruction" id={helpId}>
        Tap a side of a cell to draw a line, again to cross it out, and once more to blank it. On a keyboard, the arrows move from cell to cell, and W, A, S and D do the same for the top, left, bottom
        and right side.
      </p>
      <div className="edges-board" style={{ ['--ge-cols' as string]: cols }}>
        <div role="grid" aria-label={`Board of numbers, ${rows} rows by ${cols} columns`} aria-describedby={helpId} aria-readonly={disabled || undefined} className="edges-grid" onKeyDown={onKeyDown}>
          {range(rows).map((r) => (
            <div role="row" className="edges-row" key={r}>
              {range(cols).map((c) => {
                const i = r * cols + c;
                const st = status(i);
                return (
                  <div
                    key={i}
                    role="gridcell"
                    ref={(el) => {
                      refs.current[i] = el;
                    }}
                    tabIndex={disabled ? -1 : i === focus ? 0 : -1}
                    aria-label={label(i)}
                    className={`edges-cell${st ? ` is-${st}` : ''}`}
                    onFocus={() => setFocus(i)}
                  >
                    {clues[i] !== null && <span aria-hidden>{clues[i]}</span>}
                    {st === 'broken' && (
                      <span className="edges-flag" aria-hidden>
                        !
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <svg viewBox={`0 0 ${cols * CELL} ${rows * CELL}`} className="edges-marks" aria-hidden focusable="false">
          <LoopMarks rows={rows} cols={cols} on={range(g.edges).filter((e) => marks[e] === 'on')} off={range(g.edges).filter((e) => marks[e] === 'off')} />
          {!disabled &&
            range(g.edges).map((e) => {
              const cell = g.cells[e].includes(focus) ? focus : g.cells[e][0];
              const side = g.sides[cell].indexOf(e);
              return (
                <polygon
                  key={e}
                  points={area(e)}
                  data-edge={e}
                  className="lp-area"
                  onClick={() => {
                    focusOn(cell);
                    set(cell, side);
                  }}
                  onContextMenu={(ev) => {
                    ev.preventDefault();
                    focusOn(cell);
                    set(cell, side, 'off');
                  }}
                />
              );
            })}
        </svg>
      </div>
      <p className="edges-count">{summary}</p>
      <div className="row-actions">
        <button type="button" className="btn btn-ghost" onClick={back} disabled={disabled || !history.canUndo} aria-keyshortcuts="Control+Z">
          Undo
        </button>
        <button type="button" className="btn btn-ghost" onClick={again} disabled={disabled || !history.canRedo} aria-keyshortcuts="Control+Y">
          Redo
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            history.commit(blank);
            setSaid('Every side is blank again.');
          }}
          disabled={disabled || marks.every((m) => m === null)}
        >
          Clear board
        </button>
        <button type="button" className="btn btn-ghost" aria-pressed={checks} onClick={() => setChecks((v) => !v)} disabled={disabled}>
          Check numbers: {checks ? 'on' : 'off'}
        </button>
      </div>
      <p className="sr-only" aria-live="polite">
        {said && `${said} ${summary}`}
      </p>
    </div>
  );
}

/** The board as the player left it, for the result. */
export function drawnLoop(it: GridEdgesInteraction, marks: readonly EdgeMark[]): LoopVisual {
  const of = (m: EdgeMark) => marks.flatMap((x, e) => (x === m ? [e] : []));
  return { kind: 'loop', rows: it.rows, cols: it.cols, clues: it.clues, on: of('on'), off: of('off') };
}
