/**
 * No-guess Minesweeper (10.5). The field is one Tab stop with roving focus:
 * arrows, Home and End move, Enter or Space opens, F puts up or takes down a
 * flag. Pointer: press to open, right-click or hold to flag, or choose the
 * flag tool. Pressing a number that has all its flags opens its other
 * neighbours. Only the player's moves are kept; the engine replays them. The
 * attempt ends by itself, on a mine or when every safe cell is open.
 */
import { useId, useMemo, useRef, useState } from 'react';
import type { MinefieldVisual, MinesInteraction, PlayerResponse } from '../../engine/types';
import type { MinePress, MinesGame } from '../../engine/grids/mines';
import { around, countMines, pathFrom, playMines, satisfied } from '../../engine/grids/mines';
import { stepText } from '../../engine/grids/minesText';
import { MineMark, MinefieldView } from '../render/Minefield';
import { gridMove, hit, useShortcutScope } from '../shortcuts';
import { plural, range } from '../../engine/util';

interface Props {
  interaction: MinesInteraction;
  /** Where the mines are, used only to have the engine replay the moves. */
  mines: number[];
  value: PlayerResponse | null;
  onChange(r: PlayerResponse | null): void;
  disabled: boolean;
}

/** How long a touch is held before it counts as a flag, and how far a finger may drift. */
const HOLD_MS = 450;
const DRIFT = 10;
/** Cells per row above which a phone cannot show them 40 pixels wide. */
const WIDE = 8;
const narrow = () => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 480px)').matches;

const place = (i: number, cols: number) => `row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}`;
function cellLabel(i: number, cols: number, state: string): string {
  const what = state === '#' ? 'closed' : state === 'F' ? 'flag' : state === 'X' ? 'mine' : state === '0' ? 'open, no mines around it' : `open, ${plural(Number(state), 'mine')} around it`;
  return `Row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}, ${what}`;
}

export function MinesInput({ interaction: it, mines, value, onChange, disabled }: Props) {
  const { rows, cols, total } = it;
  const moves: MinePress[] = value?.type === 'mines' ? value.moves : [];
  const numbers = useMemo(() => countMines(rows, cols, mines), [rows, cols, mines]);
  const near = around(rows, cols);
  const g = useMemo(() => playMines(it, mines, moves), [it, mines, moves]);
  const locked = disabled || g.over;
  useShortcutScope(...(locked ? [] : (['mines', 'grid'] as const)));
  const [focus, setFocus] = useState(it.open[0] ?? 0);
  const [tool, setTool] = useState<'open' | 'flag'>('open');
  // a slip of the finger would end the attempt, so a phone starts with cells that are big enough
  const [zoom, setZoom] = useState(() => cols > WIDE && narrow());
  const [said, setSaid] = useState('');
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null);
  /** A held touch has already put up its flag, so the click that follows it is ignored. */
  const held = useRef(false);
  const helpId = `mf-help-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const flags = g.flags.filter(Boolean).length;
  const toOpen = rows * cols - total - g.shown.filter(Boolean).length;
  const stateOf = (i: number) => (i === g.boom ? 'X' : g.shown[i] ? String(numbers[i]) : g.flags[i] ? 'F' : '#');

  const record = (i: number, kind: 0 | 1): MinesGame => {
    const next: MinePress[] = [...moves, [i, kind]];
    onChange({ type: 'mines', moves: next });
    return playMines(it, mines, next);
  };
  const flag = (i: number) => {
    if (locked || g.shown[i]) return;
    const after = record(i, 1);
    const n = after.flags.filter(Boolean).length;
    setSaid(`${after.flags[i] ? 'Flag on' : 'Flag taken off'} ${place(i, cols)}. ${plural(n, 'flag')} for ${plural(total, 'mine')}.`);
  };
  const press = (i: number) => {
    if (locked) return;
    if (g.flags[i]) return setSaid('There is a flag on this cell. Take it off before you open the cell.');
    if (g.shown[i] && !satisfied(near, numbers, g, i)) {
      const closed = near[i].some((x) => !g.shown[x] && !g.flags[x]);
      return setSaid(closed && numbers[i] ? `This number needs ${plural(numbers[i], 'flag')} around it before it opens its other neighbours.` : 'Nothing left to open around this cell.');
    }
    const after = record(i, 0);
    const opened = after.shown.filter(Boolean).length - g.shown.filter(Boolean).length;
    if (after.boom !== null) setSaid(`That was a mine, at ${place(after.boom, cols)}. Submit to see what logic allowed.`);
    else if (after.won) setSaid('Every safe cell is open. Submit your answer.');
    else setSaid(opened === 1 ? `${cellLabel(i, cols, String(numbers[i]))}.` : `Opened ${opened} cells.`);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const at = refs.current.findIndex((el) => el === e.target);
    const cur = at >= 0 ? at : focus;
    const to = gridMove(e, cur, rows, cols);
    if (to !== null) {
      e.preventDefault();
      setFocus(to);
      refs.current[to]?.focus();
    } else if (hit(e, 'mines.open')) {
      e.preventDefault();
      press(cur);
    } else if (hit(e, 'mines.flag')) {
      e.preventDefault();
      flag(cur);
    }
  };
  const letGo = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  };

  return (
    <div className="mines">
      <p className="mines-count">
        <strong>{plural(total, 'mine')}</strong>, {plural(flags, 'flag')} placed, {plural(Math.max(0, toOpen), 'safe cell')} to open.
      </p>
      <p className="input-instruction" id={helpId}>
        Press a cell to open it. Hold it, right-click it or press F to flag a mine.
      </p>
      <div className={`gs-scroll mines-scroll${zoom ? ' is-zoomed' : ''}`}>
        <div
          role="grid"
          aria-label={`Minefield, ${rows} rows by ${cols} columns`}
          aria-describedby={helpId}
          aria-readonly={locked || undefined}
          className="mines-grid"
          style={{ ['--mf-cols' as string]: cols }}
          onKeyDown={onKeyDown}
        >
          {range(rows).map((r) => (
            <div role="row" className="mines-row" key={r}>
              {range(cols).map((c) => {
                const i = r * cols + c;
                const s = stateOf(i);
                return (
                  <div
                    key={i}
                    role="gridcell"
                    ref={(el) => {
                      refs.current[i] = el;
                    }}
                    tabIndex={i === focus ? 0 : -1}
                    aria-label={cellLabel(i, cols, s)}
                    className={`mines-cell${s === '#' || s === 'F' ? ' is-closed' : ''}${s === 'X' ? ' is-boom' : ''}`}
                    onFocus={() => setFocus(i)}
                    onPointerDown={(e) => {
                      held.current = false;
                      letGo();
                      if (e.pointerType === 'mouse' || locked) return;
                      const timer = window.setTimeout(() => {
                        hold.current = null;
                        held.current = true;
                        flag(i);
                      }, HOLD_MS);
                      hold.current = { timer, x: e.clientX, y: e.clientY };
                    }}
                    onPointerMove={(e) => {
                      if (hold.current && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > DRIFT) letGo();
                    }}
                    onPointerUp={letGo}
                    onPointerCancel={letGo}
                    onPointerLeave={letGo}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (held.current) return; // the hold has already done it
                      held.current = hold.current !== null; // a touch may still send a click; a mouse does not
                      letGo();
                      flag(i);
                    }}
                    onClick={() => {
                      if (held.current) {
                        held.current = false;
                        return;
                      }
                      if (tool === 'flag' && !g.shown[i]) flag(i);
                      else press(i);
                    }}
                  >
                    {/[1-8]/.test(s) ? (
                      <span aria-hidden="true">{s}</span>
                    ) : (
                      <svg viewBox="0 0 10 10" aria-hidden="true" focusable="false">
                        <MineMark mark={s} />
                      </svg>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="row-actions gs-tools" role="group" aria-label="What a press does">
        <button type="button" className={`btn btn-ghost${tool === 'open' ? ' is-on' : ''}`} aria-pressed={tool === 'open'} onClick={() => setTool('open')} disabled={locked}>
          Open cells
        </button>
        <button type="button" className={`btn btn-ghost${tool === 'flag' ? ' is-on' : ''}`} aria-pressed={tool === 'flag'} onClick={() => setTool('flag')} disabled={locked}>
          Place flags
        </button>
        {cols > WIDE && (
          <button type="button" className="btn btn-ghost" aria-pressed={zoom} onClick={() => setZoom((z) => !z)}>
            Bigger cells: {zoom ? 'on' : 'off'}
          </button>
        )}
      </div>
      <p className="mines-status" aria-live="polite">
        {said}
      </p>
    </div>
  );
}

/** The field as the player left it, with every mine shown. */
export function finalField(it: MinesInteraction, mines: number[], moves: MinePress[]): MinefieldVisual {
  const g = playMines(it, mines, moves);
  const numbers = countMines(it.rows, it.cols, mines);
  const cells = numbers.map((n, i) => (i === g.boom ? 'X' : n < 0 ? 'M' : g.shown[i] ? String(n) : g.flags[i] ? 'W' : '#')).join('');
  return { kind: 'minefield', rows: it.rows, cols: it.cols, total: it.total, cells };
}

/** After a mine was opened: the certain steps that were there just before it. */
export function MinesPath({ interaction: it, mines, moves }: { interaction: MinesInteraction; mines: number[]; moves: MinePress[] }) {
  const g = playMines(it, mines, moves);
  if (g.boom === null) return null;
  const numbers = countMines(it.rows, it.cols, mines);
  const steps = pathFrom(it, numbers, g.before);
  const safe = new Set(steps.flatMap((s) => s.safe));
  const sure = new Set(steps.flatMap((s) => s.mines));
  const cells = numbers.map((n, i) => (g.before[i] ? String(n) : safe.has(i) ? 'S' : sure.has(i) ? 'D' : '#')).join('');
  return (
    <section className="mines-path" aria-labelledby="mines-path-title">
      <h4 id="mines-path-title">What logic allowed</h4>
      <p>This is the field just before you opened {place(g.boom, it.cols)}. A tick marks a cell that was certainly safe, and a dashed ring one that was certainly a mine. R2C3 is row 2, column 3.</p>
      <MinefieldView v={{ kind: 'minefield', rows: it.rows, cols: it.cols, total: it.total, cells }} />
      <ol className="steps">
        {steps.map((s, i) => (
          <li key={i}>{stepText(s, it.cols, numbers)}</li>
        ))}
      </ol>
    </section>
  );
}
