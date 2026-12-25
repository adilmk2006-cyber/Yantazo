// @vitest-environment jsdom
/** UI tests for drawing a loop (12.2): keyboard, tapping, right-click, undo, the number check, and a loop that does not fit. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingSlitherlink } from '../../engine/generators/wing/slitherlink';
import { shapeOf } from '../../engine/grids/slither';
import { buildPuzzle } from '../../engine/registry';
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

function board(d: Difficulty) {
  const p = buildPuzzle(wingSlitherlink, 'ui-loop-0', d);
  if (p.interaction.type !== 'grid-edges' || p.answer.type !== 'grid-edges') throw new Error('not a loop puzzle');
  return { p, it: p.interaction, goal: p.answer.edges, g: shapeOf(p.interaction.rows, p.interaction.cols) };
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
const side = (e: number) => document.querySelector(`[data-edge="${e}"]`)!;
const said = () => document.querySelector('.edges [aria-live="polite"]')!.textContent!;
const count = () => document.querySelector('.edges-count')!.textContent!;
const submit = () => screen.getByRole('button', { name: 'Submit answer' }) as HTMLButtonElement;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const key = (k: string, more = {}) => fireEvent.keyDown(document.activeElement!, { key: k, ...more });

describe('drawing a loop', () => {
  it('is one tab stop, and is solved from the keyboard', () => {
    const { p, it: b, goal, g } = board(1);
    play(p);
    expect(screen.getByRole('grid', { name: 'Board of numbers, 5 rows by 5 columns' })).toBeTruthy();
    expect(cells().filter((c) => c.tabIndex === 0)).toHaveLength(1);
    act(() => cells()[0].focus());
    const drawn = new Set<number>();
    for (let i = 0; i < b.clues.length; i++) {
      expect(document.activeElement).toBe(cells()[i]);
      g.sides[i].forEach((e, k) => {
        if (goal[e] && !drawn.has(e)) {
          key('wdsa'[k]);
          drawn.add(e);
        }
      });
      if (i % b.cols < b.cols - 1) key('ArrowRight');
      else {
        key('ArrowDown');
        key('Home');
      }
    }
    expect(count()).toBe('One closed loop, and every number has its lines. Submit your answer.');
    expect(said()).toContain('Line drawn on the ');
    fireEvent.click(submit());
    expect(screen.getByText('Correct!')).toBeTruthy();
    expect(screen.queryByText('Your lines')).toBeNull();
  });

  it('a tap goes from line to cross to blank, a right-click crosses out, and the label follows', () => {
    const { p, g } = board(1);
    play(p);
    const e = g.sides[6][1];
    expect(label(6)).toMatch(/^Row 2, column 2, (number \d|empty).*\. No lines\.$/);
    fireEvent.click(side(e));
    expect(label(6)).toContain('Lines: right.');
    expect(label(7)).toContain('Lines: left.');
    expect(document.querySelectorAll('.lp-line')).toHaveLength(1);
    fireEvent.click(side(e));
    expect(label(6)).toContain('No lines. Crossed out: right.');
    expect(document.querySelectorAll('.lp-cross')).toHaveLength(1);
    fireEvent.click(side(e));
    expect(label(6)).toMatch(/No lines\.$/);
    fireEvent.contextMenu(side(e));
    expect(label(6)).toContain('Crossed out: right.');
    fireEvent.contextMenu(side(e));
    expect(label(6)).toMatch(/No lines\.$/);
    // with a mouse the focus moves along, so the keyboard carries on from there
    expect(document.activeElement).toBe(cells()[6]);
  });

  it('undo, redo, clearing a cell and clearing the board', () => {
    const { p } = board(1);
    play(p);
    act(() => cells()[12].focus());
    const undo = () => screen.getByRole('button', { name: 'Undo' }) as HTMLButtonElement;
    expect(undo().disabled).toBe(true);
    key('w');
    key('a');
    expect(label(12)).toContain('Lines: top and left.');
    key('z', { ctrlKey: true });
    expect(label(12)).toContain('Lines: top.');
    expect(said()).toMatch(/^Undone\. 1 line drawn\./);
    key('y', { ctrlKey: true });
    expect(label(12)).toContain('Lines: top and left.');
    key('Backspace');
    expect(label(12)).toMatch(/No lines\.$/);
    press('Undo');
    expect(label(12)).toContain('Lines: top and left.');
    press('Clear board');
    expect(count()).toMatch(/^0 lines drawn\./);
    press('Undo');
    expect(label(12)).toContain('Lines: top and left.');
  });

  it('marks numbers that are complete or cannot fit, unless the check is off', () => {
    const { p, it: b, g } = board(1);
    const one = b.clues.indexOf(1);
    play(p);
    fireEvent.click(side(g.sides[one][0]));
    expect(label(one)).toContain('number 1, complete.');
    fireEvent.click(side(g.sides[one][1]));
    expect(label(one)).toContain('number 1, does not fit.');
    expect(cells()[one].textContent).toBe('1!');
    press('Check numbers: on');
    expect(label(one)).toMatch(/number 1\. Lines/);
    cleanup();
    play(p, { hintsEnabled: false });
    expect(screen.getByRole('button', { name: 'Check numbers: off' })).toBeTruthy();
  });

  it('only a closed loop can be submitted, and a wrong one is shown beside the solution', () => {
    const { p, it: b, g } = board(1);
    play(p);
    g.sides[0].slice(0, 3).forEach((e) => fireEvent.click(side(e)));
    expect(submit().disabled).toBe(true);
    fireEvent.click(side(g.sides[0][3]));
    expect(count()).toMatch(/^One closed loop, but \d+ numbers do not have their lines\.$/);
    fireEvent.click(submit());
    expect(screen.getByText('Not this time')).toBeTruthy();
    expect(screen.getByText('Your lines')).toBeTruthy();
    const n = b.clues.filter((k) => k !== null).length;
    expect(document.querySelector('.your-answer')!.textContent).toMatch(new RegExp(`one closed loop of 4 lines\\. \\d+ of ${n} numbers have their lines\\.$`));
    expect(document.querySelectorAll('.grid-compare .viz-loop')).toHaveLength(2);
  });

  it('shows an unfinished drawing when time runs out', () => {
    vi.useFakeTimers();
    const { p, g } = board(1);
    play(p, { timeLimitSec: 30 });
    fireEvent.click(side(g.sides[0][0]));
    act(() => void vi.advanceTimersByTime(31_000));
    expect(screen.getByText('Time’s up')).toBeTruthy();
    expect(screen.getByText('Your lines')).toBeTruthy();
    expect(document.querySelector('.your-answer')!.textContent).toContain('1 line, not one closed loop');
  });
});
