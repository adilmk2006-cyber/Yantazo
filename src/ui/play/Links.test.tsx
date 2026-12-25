// @vitest-environment jsdom
/** UI tests for maps of islands (12.2 Hashi): keyboard, tapping, crossings, undo, the number check, and a wrong map. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingHashi } from '../../engine/generators/wing/hashi';
import { buildPuzzle } from '../../engine/registry';
import { mapOf } from '../../engine/grids/links';
import type { Difficulty, Puzzle } from '../../engine/types';
import { setStorageBackend } from '../../state/storage';
import type { KeyValueStore } from '../../state/storage';

class MapStore implements KeyValueStore {
  map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  get length() {
    return this.map.size;
  }
}
beforeEach(() => {
  setStorageBackend(new MapStore());
  window.scrollTo = () => {};
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function map(d: Difficulty, ok: (p: Puzzle) => boolean = () => true) {
  for (let k = 0; k < 60; k++) {
    const p = buildPuzzle(wingHashi, `ui-links-${k}`, d);
    if (p.interaction.type !== 'island-links' || p.answer.type !== 'island-links') throw new Error('not a map');
    if (ok(p)) return { p, it: p.interaction, links: p.answer.links, m: mapOf(p.interaction) };
  }
  throw new Error('no such map');
}
function play(p: Puzzle, more: { hintsEnabled?: boolean; timeLimitSec?: number | null } = {}) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled={more.hintsEnabled ?? true} timeLimitSec={more.timeLimitSec ?? null} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
}
const cells = () => screen.getAllByRole('gridcell');
const label = (i: number) => cells()[i].getAttribute('aria-label')!;
const said = () => document.querySelector('.links [aria-live="polite"]')!.textContent!;
const count = () => document.querySelector('.links-count')!.textContent!;
const submit = () => screen.getByRole('button', { name: 'Submit answer' }) as HTMLButtonElement;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const key = (k: string, more = {}) => fireEvent.keyDown(document.activeElement!, { key: k, ...more });
const tap = (pair: number) => fireEvent.click(document.querySelector(`[data-pair="${pair}"]`)!);
const lines = () => document.querySelectorAll('.links-marks .lk-line').length;

describe('a map of islands', () => {
  it('is one tab stop, and is solved from the keyboard', () => {
    const { p, it: map1, links, m } = map(1);
    play(p);
    expect(screen.getByRole('grid', { name: new RegExp(`^Map with ${map1.islands.length} \\w+, 6 rows by 6 columns$`) })).toBeTruthy();
    expect(cells().filter((c) => c.tabIndex === 0)).toHaveLength(1);
    expect(submit().disabled).toBe(true);
    act(() => cells()[0].focus());
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        expect(document.activeElement).toBe(cells()[r * 6 + c]);
        m.pairs.forEach((q, k) => {
          if (map1.islands[q.a].at === r * 6 + c) for (let n = 0; n < links[k]; n++) key(q.across ? 'd' : 's');
        });
        if (c < 5) key('ArrowRight');
      }
      key('Home');
      key('ArrowDown');
    }
    expect(count()).toMatch(/^All \d+ \w+ are there, and everything hangs together\. Submit your answer\.$/);
    fireEvent.click(submit());
    expect(screen.getByText('Correct!')).toBeTruthy();
    expect(screen.queryByText('Your map')).toBeNull();
  });

  it('a tap between two islands goes from one bridge to two to none, and to one only next to a 1', () => {
    const { p, it: q, m } = map(1, (x) => mapOf(x.interaction as never).pairs.some((y) => [y.a, y.b].every((i) => (x.interaction as { islands: { n: number }[] }).islands[i].n > 1)));
    play(p);
    const k = m.pairs.findIndex((y) => q.islands[y.a].n > 1 && q.islands[y.b].n > 1);
    const a = q.islands[m.pairs[k].a].at;
    tap(k);
    expect(lines()).toBe(1);
    expect(said()).toMatch(/^1 \w+ between row \d, column \d and row \d, column \d\. 1 of \d+ \w+ drawn\./);
    expect(document.activeElement).toBe(cells()[a]);
    tap(k);
    expect(lines()).toBe(2);
    expect(label(a)).toMatch(new RegExp(`, \\w+ ${q.islands[m.pairs[k].a].n}, 2 \\w+.*: `));
    expect(label(m.pairs[k].cells[0])).toMatch(/, 2 \w+ (across|down)$/);
    tap(k);
    expect(lines()).toBe(0);
    const one = m.pairs.findIndex((y) => q.islands[y.a].n === 1 || q.islands[y.b].n === 1);
    tap(one);
    tap(one);
    expect(lines()).toBe(0);
  });

  it('says why nothing happens: no island there, no neighbour, or a bridge in the way', () => {
    const { p, it: q, m } = map(3, (x) => mapOf(x.interaction as never).crosses.some((y) => y.length > 0));
    play(p);
    const empty = cells().findIndex((_, i) => !q.islands.some((x) => x.at === i));
    act(() => cells()[empty].focus());
    key('d');
    expect(said()).toMatch(/^Go to an? \w+ first\./);
    const [i, way] = m.around.flatMap((x, n) => x.map((k, w) => [n, w, k])).find(([, , k]) => k < 0)!;
    act(() => cells()[q.islands[i].at].focus());
    key('wdsa'[way]);
    expect(said()).toMatch(/^There is no other \w+ (up|down|to the left|to the right)\./);
    const k = m.crosses.findIndex((y) => y.length > 0);
    tap(k);
    const other = m.pairs[m.crosses[k][0]];
    act(() => cells()[q.islands[other.a].at].focus());
    key(other.across ? 'd' : 's');
    expect(said()).toMatch(/^Another \w+ is in the way between /);
    expect(lines()).toBe(1);
  });

  it('undo, redo, clearing an island and clearing the map', () => {
    const { p, it: q, m } = map(1);
    play(p);
    tap(0);
    const at = q.islands[m.pairs[0].a].at;
    key('z', { ctrlKey: true });
    expect(lines()).toBe(0);
    expect(said()).toMatch(/^Undone\./);
    key('y', { ctrlKey: true });
    expect(lines()).toBe(1);
    expect(document.activeElement).toBe(cells()[at]);
    key('Backspace');
    expect(lines()).toBe(0);
    press('Undo');
    press('Clear map');
    expect(count()).toMatch(/^0 of \d+ \w+ drawn\. 0 of \d+ numbers are right\.$/);
    press('Undo');
    expect(lines()).toBe(1);
  });

  it('marks a number with too many bridges, unless the check is off', () => {
    const {
      p,
      it: q,
      m,
    } = map(1, (x) => mapOf(x.interaction as never).around.some((y, i) => (x.interaction as { islands: { n: number }[] }).islands[i].n === 1 && y.filter((k) => k >= 0).length > 1));
    play(p);
    const i = m.around.findIndex((y, n) => q.islands[n].n === 1 && y.filter((k) => k >= 0).length > 1);
    const two = m.around[i].filter((k) => k >= 0);
    tap(two[0]);
    expect(label(q.islands[i].at)).toMatch(/, 1 \w+, complete: /);
    tap(two[1]);
    expect(label(q.islands[i].at)).toMatch(/, 2 \w+, does not fit: /);
    expect(document.querySelectorAll('.lk-flag').length).toBeGreaterThan(0);
    press('Check numbers: on');
    expect(label(q.islands[i].at)).toMatch(/, 2 \w+: /);
    expect(document.querySelectorAll('.lk-flag')).toHaveLength(0);
    cleanup();
    play(p, { hintsEnabled: false });
    expect(screen.getByRole('button', { name: 'Check numbers: off' })).toBeTruthy();
  });

  it('shows a wrong map beside the solution', () => {
    const {
      p,
      links,
      it: q,
    } = map(1, (x) => {
      // a map where one pair could also take one bridge more
      const a = x.answer as { links: number[] };
      const it2 = x.interaction as { islands: { n: number }[] };
      return mapOf(x.interaction as never).pairs.some((y, k) => a.links[k] === 1 && [y.a, y.b].every((n) => it2.islands[n].n > 1));
    });
    play(p);
    const more = mapOf(q).pairs.findIndex((y, k) => links[k] === 1 && [y.a, y.b].every((n) => q.islands[n].n > 1));
    links.forEach((n, k) => {
      for (let t = 0; t < n + (k === more ? 1 : 0); t++) tap(k);
    });
    fireEvent.click(submit());
    expect(screen.getByText('Not this time')).toBeTruthy();
    expect(screen.getByText('Your map')).toBeTruthy();
    expect(document.querySelectorAll('.grid-compare .viz-links')).toHaveLength(2);
    expect(document.querySelector('.your-answer')!.textContent).toMatch(new RegExp(`${q.islands.length - 2} of ${q.islands.length} numbers are right`));
  });

  it('shows an unfinished map when time runs out', () => {
    vi.useFakeTimers();
    const { p } = map(1);
    play(p, { timeLimitSec: 30 });
    tap(0);
    act(() => void vi.advanceTimersByTime(31_000));
    expect(screen.getByText('Time’s up')).toBeTruthy();
    expect(screen.getByText('Your map')).toBeTruthy();
    expect(document.querySelector('.your-answer')!.textContent).toMatch(/ in \d+ groups\./);
  });
});
