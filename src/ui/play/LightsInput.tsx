/**
 * `grid-press` input (Lights Out, 10.6): the board is one Tab stop with
 * roving focus; arrows, Home and End move, Enter or Space presses the cell,
 * Backspace or Ctrl+Z takes the last press back. The cells a press would
 * switch are outlined around the cell you are on. Only the presses are kept.
 */
import { useMemo, useRef, useState } from 'react';
import type { GridPressInteraction, LightsVisual, PlayerResponse } from '../../engine/types';
import { lightCells, MOST_PRESSES, playLights, reachOf } from '../../engine/curios/lights';
import { plural, range } from '../../engine/util';
import { LightMark } from '../render/Lights';
import { gridMove, hit, useShortcutScope } from '../shortcuts';

interface Props {
  interaction: GridPressInteraction;
  value: PlayerResponse | null;
  onChange(r: PlayerResponse | null): void;
  disabled: boolean;
}

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

export function LightsInput({ interaction: it, value, onChange, disabled }: Props) {
  const { rows, cols } = it;
  useShortcutScope(...(disabled ? [] : (['grid-press', 'grid'] as const)));
  const presses: number[] = value?.type === 'grid-press' ? value.presses : [];
  const g = useMemo(() => playLights(it, it.lights, presses), [it, presses]);
  const cells = lightCells(it, g.lights);
  const [focus, setFocus] = useState(0);
  /** The cell whose shape is outlined: under the mouse, or with the focus. */
  const [near, setNear] = useState<number | null>(null);
  const [said, setSaid] = useState('');
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const reach = near === null || disabled ? [] : reachOf(it, near);

  const word = (x: string) => (x === '.' ? 'off' : x === 'o' ? 'dim' : it.states === 3 ? 'bright' : 'on');
  const place = (i: number) => `row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}`;
  const left = (n: number) => (n === 0 ? 'Every light is off.' : `${plural(n, 'light is', 'lights are')} still on.`);
  const put = (next: number[], what: string) => {
    onChange(next.length ? { type: 'grid-press', presses: next } : null);
    const after = playLights(it, it.lights, next);
    setSaid(`${what} ${left(after.on)}${after.on === 0 ? ` That took ${plural(next.length, 'press', 'presses')}. Submit your answer, or start again and look for fewer.` : ''}`);
  };
  const press = (i: number) => {
    if (disabled) return;
    if (presses.length >= MOST_PRESSES) return setSaid('That is a lot of presses. Start again to go on.');
    put([...presses, i], `Pressed ${place(i)}.`);
  };
  const undo = () => {
    if (disabled || !presses.length) return;
    put(presses.slice(0, -1), `Took back ${place(presses[presses.length - 1])}.`);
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
    } else if (hit(e, 'grid-press.press')) {
      e.preventDefault();
      press(cur);
    } else if (hit(e, 'grid-press.undo')) {
      e.preventDefault();
      undo();
    }
  };

  return (
    <div className="lights">
      <p className="lights-count">
        <strong>{plural(presses.length, 'press', 'presses')}</strong> so far, {g.on === 0 ? 'every light is off' : `${plural(g.on, 'light')} still on`}.
      </p>
      <div
        role="grid"
        aria-label={`Board of lights, ${rows} rows by ${cols} columns`}
        aria-readonly={disabled || undefined}
        className="lights-grid"
        style={{ ['--lt-cols' as string]: cols }}
        onKeyDown={onKeyDown}
        onPointerLeave={() => setNear(null)}
      >
        {range(rows).map((r) => (
          <div role="row" className="lights-row" key={r}>
            {range(cols).map((c) => {
              const i = r * cols + c;
              const n = g.presses[i];
              return (
                <div
                  key={i}
                  role="gridcell"
                  ref={(el) => {
                    refs.current[i] = el;
                  }}
                  tabIndex={i === focus ? 0 : -1}
                  aria-label={`Row ${r + 1}, column ${c + 1}, ${word(cells[i])}${n ? `, pressed ${times(n)}` : ''}`}
                  className={`lights-cell${reach.includes(i) ? ' is-reach' : ''}`}
                  onFocus={() => {
                    setFocus(i);
                    setNear(i);
                  }}
                  onBlur={() => setNear(null)}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setNear(i)}
                  onClick={() => press(i)}
                >
                  <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
                    <LightMark state={cells[i]} />
                  </svg>
                  {n > 0 && (
                    <span className="lights-n" aria-hidden="true">
                      {n}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="row-actions">
        <button type="button" className="btn btn-ghost" onClick={undo} disabled={disabled || !presses.length}>
          Take back a press
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => put([], 'Started again.')} disabled={disabled || !presses.length}>
          Start again
        </button>
      </div>
      <p className="lights-status" aria-live="polite">
        {said || 'The small number counts your presses of a cell.'}
      </p>
    </div>
  );
}

/** The starting board with the player's presses marked. */
export function pressedBoard(it: GridPressInteraction, presses: number[]): LightsVisual {
  const g = playLights(it, it.lights, presses);
  return { kind: 'lights', rows: it.rows, cols: it.cols, cells: lightCells(it, it.lights), presses: g.presses };
}
