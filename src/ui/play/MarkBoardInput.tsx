/**
 * `grid-shade` input for boards with their own rules (12.2 Nurikabe and Star
 * Battle): the board is one Tab stop with roving focus; arrows, Home and End
 * move; Space shades a cell or puts a star in it, X puts a dot in it (not
 * shaded, no star), Backspace clears it; Ctrl+Z and Ctrl+Y undo and redo. A
 * tap goes from shaded or star to dot to blank. The check looks at the board
 * only, never at the solution.
 */
import { useId, useMemo, useRef, useState } from 'react';
import type { GridShadeInteraction, MarkBoard, MarkedVisual, PlayerResponse } from '../../engine/types';
import type { ShadeMark } from '../../engine/grids/islands';
import { groups, judgeIslands, neighbours } from '../../engine/grids/islands';
import { judgeStars } from '../../engine/grids/stars';
import { areaLetter } from '../../engine/grids/starsText';
import { capitalize, plural, range } from '../../engine/util';
import { CELL, RegionLines, Star } from '../render/MarkedView';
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
  /** Cells that break a rule already: numbers, full squares, or stars in each other's way. */
  bad: Set<number>;
  /** Numbers whose island is complete and closed. */
  full: Set<number>;
  summary: string;
}

type Islands = Extract<MarkBoard, { kind: 'islands' }>;
type Stars = Extract<MarkBoard, { kind: 'stars' }>;

/** What the stars alone say. */
function lookAtStars(it: GridShadeInteraction, board: Stars, marks: readonly ShadeMark[]): State {
  const j = judgeStars({ size: it.rows, regions: board.regions }, marks);
  const star = it.cellNoun ?? 'star';
  const summary = j.done
    ? `All ${it.rows} ${star}s are in place, and none gets in the way of another. Submit your answer.`
    : `${j.stars} of ${it.rows} ${star}s placed.${j.clash.length ? ` ${j.clash.length} of them get in each other’s way: they touch or share a row, column or ${board.area}.` : ''}`;
  return { bad: new Set(j.clash), full: new Set(), summary };
}

/** What the marks alone say. */
function lookAtIslands(it: GridShadeInteraction, { clues, isle }: Islands, marks: readonly ShadeMark[]): State {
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

const look = (it: GridShadeInteraction, board: MarkBoard, marks: readonly ShadeMark[]) => (board.kind === 'stars' ? lookAtStars(it, board, marks) : lookAtIslands(it, board, marks));

export function MarkBoardInput({ interaction: it, value, onChange, disabled, hintsEnabled = true }: Props) {
  const { rows, cols } = it;
  const board = it.board as MarkBoard;
  const clue = (i: number) => (board.kind === 'islands' ? board.clues[i] : null);
  /** What a marked cell is called, and what happens to it. */
  const on = board.kind === 'stars' ? (it.cellNoun ?? 'star') : 'shaded';
  useShortcutScope(...(disabled ? [] : (['grid-shade', 'grid', 'grid-edit'] as const)));
  const blank = useMemo(() => new Array<ShadeMark>(rows * cols).fill(null), [rows, cols]);
  const marks: ShadeMark[] = value?.type === 'grid-shade' && value.cells.length === rows * cols ? value.cells : blank;
  const history = useUndo(marks, (cells) => onChange(cells.some((m) => m !== null) ? { type: 'grid-shade', cells } : null));
  const state = useMemo(() => look(it, board, marks), [it, board, marks]);
  const [focus, setFocus] = useState(0);
  const [checks, setChecks] = useState(hintsEnabled);
  const [said, setSaid] = useState('');
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const helpId = `mb-help-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const place = (i: number) => `row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}`;

  const set = (i: number, m: ShadeMark) => {
    if (disabled) return;
    if (board.kind === 'islands' && board.clues[i] !== null) {
      setSaid(`The ${board.clues[i]} in ${place(i)} stays unshaded: it belongs to its ${board.isle}.`);
      return;
    }
    if (marks[i] === m) return;
    history.commit(marks.map((x, k) => (k === i ? m : x)));
    setSaid(`${m === 'on' ? (board.kind === 'stars' ? `${capitalize(on)} in` : 'Shaded') : m === 'off' ? 'Dot in' : 'Cleared'} ${place(i)}.`);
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
    const k = clue(i);
    const f = flag(i);
    const what = k !== null ? `number ${k}` : marks[i] === 'on' ? on : marks[i] === 'off' ? (board.kind === 'stars' ? `dot, no ${on}` : 'dot, not shaded') : 'blank';
    const bad = k !== null ? ', does not fit' : board.kind === 'stars' ? `, in the way of another ${on}` : ', in a full 2 by 2 square';
    const area = board.kind === 'stars' ? `, ${board.area} ${areaLetter(board.regions[i])}` : '';
    return `Row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}${area}, ${what}${f === 'full' ? ', complete' : f === 'bad' ? bad : ''}`;
  };

  return (
    <div className="markboard">
      <p className="input-instruction" id={helpId}>
        {board.kind === 'stars'
          ? `Tap a cell to put a ${on} in it, again for a dot (no ${on} here), and once more to clear it. On a keyboard, the arrows move, Space puts a ${on}, X puts a dot and Backspace clears.`
          : 'Tap a cell to shade it, again to put a dot in it (not shaded), and once more to clear it. On a keyboard, the arrows move, Space shades, X puts a dot and Backspace clears.'}
      </p>
      <div className="mb-frame" style={{ ['--mb-cols' as string]: cols }}>
        <div role="grid" aria-label={`Board, ${rows} rows by ${cols} columns`} aria-describedby={helpId} aria-readonly={disabled || undefined} className="mb-grid" onKeyDown={onKeyDown}>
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
                    className={`mb-cell${marks[i] === 'on' && board.kind === 'islands' ? ' is-on' : ''}${f ? ` is-${f}` : ''}`}
                    onFocus={() => setFocus(i)}
                    onClick={() => {
                      if (disabled) return;
                      move(i);
                      set(i, marks[i] === null ? 'on' : marks[i] === 'on' ? 'off' : null);
                    }}
                  >
                    {clue(i) !== null && <span aria-hidden>{clue(i)}</span>}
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
        {board.kind === 'stars' && (
          <svg viewBox={`0 0 ${cols * CELL} ${rows * CELL}`} className="mb-overlay" aria-hidden focusable="false">
            <RegionLines rows={rows} cols={cols} regions={board.regions} />
            {marks.map((m, i) => (m === 'on' ? <Star key={i} at={i} cols={cols} bad={flag(i) === 'bad'} /> : null))}
          </svg>
        )}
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
    ...(it.board?.kind === 'stars' ? { mark: 'star', regions: it.board.regions } : { mark: 'shade', clues: it.board?.clues }),
    on: pick((m) => m === 'on'),
    off: pick((m, i) => m === 'off' && !solution[i]),
    wrong: pick((m, i) => (m === 'on') !== solution[i]),
  };
}
