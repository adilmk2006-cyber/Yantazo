/**
 * `island-links` input (Hashi, 12.2): the map is one Tab stop with roving
 * focus on its cells; arrows, Home and End move; on an island W, A, S and D
 * change the bridges up, left, down and right: one, two, none. Backspace
 * takes away all bridges of an island; Ctrl+Z and Ctrl+Y undo and redo.
 * Pointer: tap between two islands. A bridge that would cross another one is
 * refused with a message.
 */
import { useId, useMemo, useRef, useState } from 'react';
import type { IslandLinksInteraction, LinksVisual, PlayerResponse } from '../../engine/types';
import { judgeLinks, mapOf } from '../../engine/grids/links';
import { listJoin, plural, range } from '../../engine/util';
import { CELL, LinkMarks } from '../render/LinksView';
import { gridMove, hit, useShortcutScope } from '../shortcuts';
import { useUndo } from './useUndo';

interface Props {
  interaction: IslandLinksInteraction;
  value: PlayerResponse | null;
  onChange(r: PlayerResponse | null): void;
  disabled: boolean;
  /** Checking the numbers starts on only when hints are allowed. */
  hintsEnabled?: boolean;
}
const WAYS = ['up', 'right', 'down', 'left'];

export function LinksInput({ interaction: it, value, onChange, disabled, hintsEnabled = true }: Props) {
  const { rows, cols, islands, nouns } = it;
  useShortcutScope(...(disabled ? [] : (['island-links', 'grid', 'grid-edit'] as const)));
  const m = useMemo(() => mapOf(it), [it]);
  const none = useMemo(() => m.pairs.map(() => 0), [m]);
  const links = value?.type === 'island-links' && value.links.length === m.pairs.length ? value.links : none;
  const history = useUndo(links, (x) => onChange(x.some((k) => k > 0) ? { type: 'island-links', links: x } : null));
  const state = useMemo(() => judgeLinks(it, links), [it, links]);
  const [focus, setFocus] = useState(islands[0].at);
  const [checks, setChecks] = useState(hintsEnabled);
  const [said, setSaid] = useState('');
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const helpId = `il-help-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const isle = useMemo(() => new Map(islands.map((x, i) => [x.at, i])), [islands]);
  const place = (cell: number) => `row ${Math.floor(cell / cols) + 1}, column ${(cell % cols) + 1}`;
  const count = (n: number) => (n ? plural(n, nouns.link) : `no ${nouns.link}`);
  const summary = state.done
    ? `All ${state.total} ${nouns.link}s are there, and everything hangs together. Submit your answer.`
    : `${state.built} of ${state.total} ${nouns.link}s drawn. ${state.right} of ${islands.length} numbers are right${state.built ? `, and the ${nouns.isle}s are in ${plural(state.groups, 'group')}` : ''}.`;

  const set = (k: number) => {
    if (disabled) return;
    const { a, b } = m.pairs[k];
    const ends = `${place(islands[a].at)} and ${place(islands[b].at)}`;
    const wall = m.crosses[k].find((q) => links[q] > 0);
    if (wall !== undefined && !links[k]) {
      setSaid(`Another ${nouns.link} is in the way between ${ends}.`);
      return;
    }
    const n = (links[k] + 1) % (Math.min(2, islands[a].n, islands[b].n) + 1);
    history.commit(links.map((x, i) => (i === k ? n : x)));
    setSaid(`${n ? plural(n, nouns.link) : `No ${nouns.link}`} between ${ends}.`);
  };
  const focusOn = (cell: number) => {
    setFocus(cell);
    refs.current[cell]?.focus();
  };
  const clear = (i: number) => {
    const mine = m.around[i].filter((k) => k >= 0 && links[k] > 0);
    if (!mine.length) return;
    history.commit(links.map((x, k) => (mine.includes(k) ? 0 : x)));
    setSaid(`No ${nouns.link}s at ${place(islands[i].at)}.`);
  };
  const back = () => !disabled && history.undo() && setSaid('Undone.');
  const again = () => !disabled && history.redo() && setSaid('Redone.');

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const at = refs.current.findIndex((el) => el === e.target);
    const cur = at >= 0 ? at : focus;
    const to = gridMove(e, cur, rows, cols);
    const way = [hit(e, 'island-links.up'), hit(e, 'island-links.right'), hit(e, 'island-links.down'), hit(e, 'island-links.left')].indexOf(true);
    const i = isle.get(cur);
    if (to !== null) focusOn(to);
    else if (hit(e, 'grid-edit.redo')) again();
    else if (hit(e, 'grid-edit.undo')) back();
    else if (way >= 0) {
      if (i === undefined) setSaid(`Go to ${/^[aeiou]/.test(nouns.isle) ? 'an' : 'a'} ${nouns.isle} first.`);
      else if (m.around[i][way] < 0) setSaid(`There is no other ${nouns.isle} ${WAYS[way].replace('right', 'to the right').replace('left', 'to the left')}.`);
      else set(m.around[i][way]);
    } else if (hit(e, 'grid-edit.clear')) {
      if (i !== undefined) clear(i);
    } else return;
    e.preventDefault();
  };

  const status = islands.map((x, i): 'done' | 'bad' | null => {
    if (!checks) return null;
    if (state.has[i] === x.n) return 'done';
    // what the pairs could still take, with the bridges as they are
    const room = m.around[i].reduce((sum, k) => {
      if (k < 0) return sum;
      if (!links[k] && m.crosses[k].some((q) => links[q] > 0)) return sum;
      return sum + Math.min(2, islands[m.pairs[k].a].n, islands[m.pairs[k].b].n);
    }, 0);
    return state.has[i] > x.n || room < x.n ? 'bad' : null;
  });
  const label = (cell: number) => {
    const i = isle.get(cell);
    const where = `Row ${Math.floor(cell / cols) + 1}, column ${(cell % cols) + 1}`;
    if (i === undefined) {
      const over = m.pairs.findIndex((p, k) => links[k] > 0 && p.cells.includes(cell));
      return `${where}, ${over < 0 ? 'empty' : `${plural(links[over], nouns.link)} ${m.pairs[over].across ? 'across' : 'down'}`}`;
    }
    const dirs = WAYS.flatMap((d, way) => {
      const k = m.around[i][way];
      if (k < 0) return [];
      const other = islands[m.pairs[k].a === i ? m.pairs[k].b : m.pairs[k].a];
      return [`${d} ${links[k]} to the ${other.n} in ${m.pairs[k].across ? `column ${(other.at % cols) + 1}` : `row ${Math.floor(other.at / cols) + 1}`}`];
    });
    const st = status[i];
    return `${where}, ${nouns.isle} ${islands[i].n}, ${count(state.has[i])}${st === 'done' ? ', complete' : st === 'bad' ? ', does not fit' : ''}: ${listJoin(dirs)}.`;
  };

  /** The parts of the map that stand for a pair: every cell between its ends, shared with a pair that crosses there. */
  const areas = m.pairs.flatMap((p, k) =>
    p.cells.flatMap((cell) => {
      const [x, y] = [(cell % cols) * CELL, Math.floor(cell / cols) * CELL];
      const q = m.crosses[k].find((o) => m.pairs[o].cells.includes(cell));
      const mid = `${x + CELL / 2},${y + CELL / 2}`;
      const corners = [`${x},${y}`, `${x + CELL},${y}`, `${x + CELL},${y + CELL}`, `${x},${y + CELL}`];
      if (q === undefined || links[k] > 0) return [{ k, key: `${k}-${cell}`, points: corners.join(' ') }];
      if (links[q] > 0) return [];
      const [a, b, c, d] = corners;
      return (
        p.across
          ? [
              [a, d],
              [b, c],
            ]
          : [
              [a, b],
              [d, c],
            ]
      ).map((side, j) => ({ k, key: `${k}-${cell}-${j}`, points: `${side.join(' ')} ${mid}` }));
    }),
  );

  return (
    <div className="links">
      <p className="input-instruction" id={helpId}>
        Tap between two {nouns.isle}s: once for one {nouns.link}, twice for two, and again for none. On a keyboard, the arrows move over the map, and on {/^[aeiou]/.test(nouns.isle) ? 'an' : 'a'}{' '}
        {nouns.isle} W, A, S and D do the same up, left, down and right.
      </p>
      <div className="links-board" style={{ ['--lk-cols' as string]: cols }}>
        <div
          role="grid"
          aria-label={`Map with ${islands.length} ${nouns.isle}s, ${rows} rows by ${cols} columns`}
          aria-describedby={helpId}
          aria-readonly={disabled || undefined}
          className="links-grid"
          onKeyDown={onKeyDown}
        >
          {range(rows).map((r) => (
            <div role="row" className="links-row" key={r}>
              {range(cols).map((c) => {
                const cell = r * cols + c;
                return (
                  <div
                    key={cell}
                    role="gridcell"
                    ref={(el) => {
                      refs.current[cell] = el;
                    }}
                    tabIndex={disabled ? -1 : cell === focus ? 0 : -1}
                    aria-label={label(cell)}
                    className={`links-cell${isle.has(cell) ? ' is-isle' : ''}`}
                    onFocus={() => setFocus(cell)}
                  />
                );
              })}
            </div>
          ))}
        </div>
        <svg viewBox={`0 0 ${cols * CELL} ${rows * CELL}`} className="links-marks" aria-hidden focusable="false">
          <LinkMarks cols={cols} islands={islands} spans={drawnLinks(it, links).spans} state={status} />
          {!disabled &&
            areas.map(({ k, key, points }) => (
              <polygon
                key={key}
                points={points}
                data-pair={k}
                className="lk-area"
                onClick={() => {
                  focusOn(islands[m.pairs[k].a].at);
                  set(k);
                }}
              />
            ))}
          {!disabled &&
            islands.map(({ at }) => (
              <rect key={at} x={(at % cols) * CELL} y={Math.floor(at / cols) * CELL} width={CELL} height={CELL} data-island={at} className="lk-area is-isle" onClick={() => focusOn(at)} />
            ))}
        </svg>
      </div>
      <p className="links-count">{summary}</p>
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
            history.commit(none);
            setSaid(`All ${nouns.link}s are gone.`);
          }}
          disabled={disabled || links.every((x) => !x)}
        >
          Clear map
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

/** The map with a set of bridges, for the board itself and for the result. */
export function drawnLinks(it: IslandLinksInteraction, links: readonly number[]): LinksVisual {
  const spans = mapOf(it).pairs.flatMap((p, k) => (links[k] ? [{ from: it.islands[p.a].at, to: it.islands[p.b].at, n: links[k] }] : []));
  return { kind: 'links', rows: it.rows, cols: it.cols, islands: it.islands, spans };
}
