/**
 * `grid-rotate` input (pipes, 10.7): the board is one Tab stop with roving
 * focus; arrows, Home and End move, Enter or Space turns the tile clockwise
 * and B turns it back. Pointer: click or tap turns, right-click turns back.
 * Locked tiles and blocked cells can be visited but not turned. The core of
 * every pipe that is joined to the source is filled.
 */
import { useMemo, useRef, useState } from 'react';
import type { GridRotateInteraction, PipesVisual, PlayerResponse } from '../../engine/types';
import { judgeTurns, masksOf } from '../../engine/grids/pipes';
import { KIND_WORD, pointsText } from '../../engine/grids/pipesText';
import { plural, range } from '../../engine/util';
import { PipeTile } from '../render/Pipes';
import { gridMove, hit, useShortcutScope } from '../shortcuts';

interface Props {
  interaction: GridRotateInteraction;
  value: PlayerResponse | null;
  onChange(r: PlayerResponse | null): void;
  disabled: boolean;
}

export function PipesInput({ interaction: it, value, onChange, disabled }: Props) {
  const { rows, cols, tiles, source } = it;
  useShortcutScope(...(disabled ? [] : (['pipes', 'grid'] as const)));
  const start = useMemo(() => tiles.map((t) => t.rot as number), [tiles]);
  const turns = value?.type === 'grid-rotate' ? value.rotations : start;
  const g = useMemo(() => judgeTurns(it, turns), [it, turns]);
  const masks = masksOf(it, turns);
  const [focus, setFocus] = useState(source);
  const [said, setSaid] = useState('');
  const refs = useRef<(HTMLDivElement | null)[]>([]);

  const place = (i: number) => `row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}`;
  const count = (x: typeof g) => x.joined.filter(Boolean).length;
  const turn = (i: number, by: 1 | 3) => {
    if (disabled) return;
    const t = tiles[i];
    if (t.kind === 'blocked') return setSaid('Nothing can pass through this cell.');
    if (t.fixed) return setSaid('This tile is locked. It already lies right.');
    const next = turns.map((r, k) => (k === i ? (r + by) % 4 : r));
    onChange({ type: 'grid-rotate', rotations: next });
    const after = judgeTurns(it, next);
    setSaid(
      after.done
        ? 'Every tile is joined and nothing leaks. Submit your answer.'
        : `Turned ${place(i)}: it points ${pointsText(masksOf(it, next)[i])}. ${count(after)} of ${after.tiles} tiles are joined to the source.`,
    );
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
    } else if (hit(e, 'pipes.turn')) {
      e.preventDefault();
      turn(cur, 1);
    } else if (hit(e, 'pipes.back')) {
      e.preventDefault();
      turn(cur, 3);
    }
  };
  const label = (i: number) => {
    const t = tiles[i];
    const head = `Row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}`;
    if (t.kind === 'blocked') return `${head}, blocked`;
    return `${head}, ${i === source ? 'source, ' : ''}${KIND_WORD[t.kind]}, points ${pointsText(masks[i])}${t.fixed ? ', locked' : ''}, ${g.joined[i] ? 'joined' : 'not joined'}`;
  };

  return (
    <div className="pipes">
      <p className="pipes-count">
        <strong>
          {count(g)} of {g.tiles} tiles
        </strong>{' '}
        joined to the source, {plural(g.leaks.length, 'open end')}.
      </p>
      <div
        role="grid"
        aria-label={`Board of pipes, ${rows} rows by ${cols} columns`}
        aria-readonly={disabled || undefined}
        className="pipes-grid"
        style={{ ['--pp-cols' as string]: cols }}
        onKeyDown={onKeyDown}
      >
        {range(rows).map((r) => (
          <div role="row" className="pipes-row" key={r}>
            {range(cols).map((c) => {
              const i = r * cols + c;
              return (
                <div
                  key={i}
                  role="gridcell"
                  ref={(el) => {
                    refs.current[i] = el;
                  }}
                  tabIndex={i === focus ? 0 : -1}
                  aria-label={label(i)}
                  className={`pipes-cell${tiles[i].fixed ? ' is-fixed' : ''}`}
                  onFocus={() => setFocus(i)}
                  onClick={() => turn(i, 1)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    turn(i, 3);
                  }}
                >
                  <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
                    <PipeTile mask={masks[i]} joined={g.joined[i]} source={i === source} locked={!!tiles[i].fixed && tiles[i].kind !== 'blocked'} />
                  </svg>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="row-actions">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            onChange(null);
            setSaid('Started again.');
          }}
          disabled={disabled || value === null}
        >
          Start again
        </button>
      </div>
      <p className="pipes-status" aria-live="polite">
        {said || 'A pipe is filled once it is joined to the source.'}
      </p>
    </div>
  );
}

/** The board as the player turned it, for the result when time runs out. */
export function turnedBoard(it: GridRotateInteraction, rotations: number[]): PipesVisual {
  const locked = it.tiles.flatMap((t, i) => (t.fixed && t.kind !== 'blocked' ? [i] : []));
  return {
    kind: 'pipes',
    rows: it.rows,
    cols: it.cols,
    tiles: masksOf(it, rotations)
      .map((m) => (m ? m.toString(16) : '.'))
      .join(''),
    source: it.source,
    ...(locked.length ? { locked } : {}),
  };
}
