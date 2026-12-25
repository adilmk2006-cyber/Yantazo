/**
 * `grid-shade` input for boards with their own rules (12.2 Nurikabe): the
 * board is one Tab stop with roving focus; arrows, Home and End move; Space
 * shades a cell, X puts a dot in it (not shaded), Backspace clears it; Ctrl+Z
 * and Ctrl+Y undo and redo. A tap goes from shaded to dot to blank. The check
 * looks at the board only, never at the solution.
 */
import { useId, useMemo, useRef, useState } from 'react';
import type { GridShadeInteraction, MarkBoard, MarkedVisual, PlayerResponse } from '../../engine/types';
import type { ShadeMark } from '../../engine/grids/islands';
import { groups, judgeIslands, neighbours } from '../../engine/grids/islands';
import { plural, range } from '../../engine/util';
import { gridMove, hit, useShortcutScope } from '../shortcuts';
import { useUndo } from './useUndo';

interface Props {
  /** With a `board`. */
  interaction: GridShadeInteraction;
  value: PlayerResponse | null;
  onChange(r: PlayerResponse | null): void;
  disabled: boolean;
  /** The check starts on only when hints are allowed. */
  hintsEnabled?: boolean;
}

interface State {
  /** Cells that break a rule already. */
  bad: Set<number>;
  /** Numbers whose island is complete and closed. */
  full: Set<number>;
  summary: string;
}

/** What the marks alone say. */
function look(it: GridShadeInteraction, marks: readonly ShadeMark[]): State {
  const { clues, isle } = it.board as MarkBoard;
  const j = judgeIslands({ rows: it.rows, cols: it.cols, clues }, marks);
  const near = neighbours(it.rows, it.cols);
  const bad = new Set(j.pools.flat());
  const full = new Set<number>();
  // what may still become part of an island, and what certainly is
  const room = groups(near, (i) => marks[i] !== 'on');
  const sure = groups(near, (i) => marks[i] === 'off' || clues[i] !== null);
  clues.forEach((k, i) => {
    if (k === null) return;
    const mine = sure.list[sure.of[i]];
    const most = room.list[room.of[i]];
    if (mine.length > k || mine.some((x) => x !== i && clues[x] !== null) || most.length < k) bad.add(i);
    else if (most.length === k && most.filter((x) => clues[x] !== null).length === 1) full.add(i);
  });
  const noun = it.cellNoun ?? 'cell';
  const wrong = j.wrong.length;
  const summary = j.done
    ? `All ${j.target} cells of the ${noun} are in one part, and every number is right. Submit your answer.`
    : `${j.shaded} of ${j.target} cells shaded${j.parts > 1 ? `, in ${j.parts} parts` : ''}. ${wrong ? `${plural(wrong, 'number does', 'numbers do')} not have ${wrong === 1 ? 'its' : 'their'} ${isle} yet.` : `Every number has its ${isle}.`}`;
  return { bad, full, summary };
}

export function MarkBoardInput({ interaction: it, value, onChange, disabled, hintsEnabled = true }: Props) {
  const { rows, cols } = it;
  const board = it.board as MarkBoard;
  useShortcutScope(...(disabled ? [] : (['grid-shade', 'grid', 'grid-edit'] as const)));
  const blank = useMemo(() => new Array<ShadeMark>(rows * cols).fill(null), [rows, cols]);
  const marks: ShadeMark[] = value?.type === 'grid-shade' && value.cells.length === rows * cols ? value.cells : blank;
  const history = useUndo(marks, (cells) => onChange(cells.some((m) => m !== null) ? { type: 'grid-shade', cells } : null));
  const state = useMemo(() => look(it, marks), [it, marks]);
  const [focus, setFocus] = useState(0);
  const [checks, setChecks] = useState(hintsEnabled);
  const [said, setSaid] = useState('');
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const helpId = `mb-help-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const place = (i: number) => `row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}`;

  const set = (i: number, m: ShadeMark) => {
    if (disabled) return;
    if (board.clues[i] !== null) {
      setSaid(`The ${board.clues[i]} in ${place(i)} stays unshaded: it belongs to its ${board.isle}.`);
      return;
    }
    if (marks[i] === m) return;
    history.commit(marks.map((x, k) => (k === i ? m : x)));
    setSaid(`${m === 'on' ? 'Shaded' : m === 'off' ? 'Dot in' : 'Cleared'} ${place(i)}.`);
  };
  const toggle = (i: number, m: 'on' | 'off') => set(i, marks[i] === m ? null : m);
  const move = (i: number) => {
    setFocus(i);
    refs.current[i]?.focus();
  };
  const back = () => !disabled && history.undo() && setSaid('Undone.');
  const again = () => !disabled && history.redo() && setSaid('Redone.');

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const at = refs.current.findIndex((el) => el === e.target);
    const cur = at >= 0 ? at : focus;
    const to = gridMove(e, cur, rows, cols);
    if (to !== null) move(to);
    else if (hit(e, 'grid-edit.redo')) again();
    else if (hit(e, 'grid-edit.undo')) back();
    else if (hit(e, 'grid-shade.fill')) toggle(cur, 'on');
    else if (hit(e, 'grid-shade.cross')) toggle(cur, 'off');
    else if (hit(e, 'grid-edit.clear')) set(cur, null);
    else return;
    e.preventDefault();
  };

  const flag = (i: number) => (!checks ? null : state.bad.has(i) ? 'bad' : state.full.has(i) ? 'full' : null);
  const label = (i: number) => {
    const k = board.clues[i];
    const f = flag(i);
    const what = k !== null ? `number ${k}` : marks[i] === 'on' ? 'shaded' : marks[i] === 'off' ? 'dot, not shaded' : 'blank';
    return `Row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}, ${what}${f === 'full' ? ', complete' : f === 'bad' ? (k !== null ? ', does not fit' : ', in a full 2 by 2 square') : ''}`;
  };

  return (
    <div className="markboard">
      <p className="input-instruction" id={helpId}>
        Tap a cell to shade it, again to put a dot in it (not shaded), and once more to clear it. On a keyboard, the arrows move, Space shades, X puts a dot and Backspace clears.
      </p>
      <div
        role="grid"
        aria-label={`Board, ${rows} rows by ${cols} columns`}
        aria-describedby={helpId}
        aria-readonly={disabled || undefined}
        className="mb-grid"
        style={{ ['--mb-cols' as string]: cols }}
        onKeyDown={onKeyDown}
      >
        {range(rows).map((r) => (
          <div role="row" className="mb-row" key={r}>
            {range(cols).map((c) => {
              const i = r * cols + c;
              const f = flag(i);
              return (
                <div
                  key={i}
                  role="gridcell"
                  data-cell={i}
                  ref={(el) => {
                    refs.current[i] = el;
                  }}
                  tabIndex={disabled ? -1 : i === focus ? 0 : -1}
                  aria-label={label(i)}
                  className={`mb-cell${marks[i] === 'on' ? ' is-on' : ''}${f ? ` is-${f}` : ''}`}
                  onFocus={() => setFocus(i)}
                  onClick={() => {
                    if (disabled) return;
                    move(i);
                    set(i, marks[i] === null ? 'on' : marks[i] === 'on' ? 'off' : null);
                  }}
                >
                  {board.clues[i] !== null && <span aria-hidden>{board.clues[i]}</span>}
                  {marks[i] === 'off' && <span className="mb-dot" aria-hidden />}
                  {f === 'bad' && (
                    <span className="mb-flag" aria-hidden>
                      !
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mb-count">{state.summary}</p>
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
            setSaid('The board is empty again.');
          }}
          disabled={disabled || marks.every((m) => m === null)}
        >
          Clear board
        </button>
        <button type="button" className="btn btn-ghost" aria-pressed={checks} onClick={() => setChecks((v) => !v)} disabled={disabled}>
          Check rules: {checks ? 'on' : 'off'}
        </button>
      </div>
      <p className="sr-only" aria-live="polite">
        {said && `${said} ${state.summary}`}
      </p>
    </div>
  );
}

/** The board as the player left it, with the cells that differ from the solution crossed. */
export function markedBoard(it: GridShadeInteraction, solution: readonly boolean[], marks: readonly ShadeMark[]): MarkedVisual {
  const pick = (is: (m: ShadeMark, i: number) => boolean) => marks.flatMap((m, i) => (is(m, i) ? [i] : []));
  return {
    kind: 'marked',
    rows: it.rows,
    cols: it.cols,
    mark: 'shade',
    clues: it.board?.clues,
    on: pick((m) => m === 'on'),
    off: pick((m, i) => m === 'off' && !solution[i]),
    wrong: pick((m, i) => (m === 'on') !== solution[i]),
  };
}
