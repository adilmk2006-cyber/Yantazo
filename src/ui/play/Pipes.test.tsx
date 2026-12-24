// @vitest-environment jsdom
/** UI tests for the board of pipes (10.7): keyboard, turning back, locked and blocked cells, starting again and the result. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingPipes } from '../../engine/generators/wing/pipes';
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
  const p = buildPuzzle(wingPipes, 'ui-pipes-0', d);
  if (p.interaction.type !== 'grid-rotate' || p.answer.type !== 'grid-rotate') throw new Error('not a board of pipes');
  return { p, it: p.interaction, goal: p.answer.rotations };
}
function play(p: Puzzle, timeLimitSec: number | null = null) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled={true} timeLimitSec={timeLimitSec} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
}
const cells = () => screen.getAllByRole('gridcell');
const label = (i: number) => cells()[i].getAttribute('aria-label')!;
const points = (i: number) => /points ([a-z, ]+?)(?:, locked)?, (?:not )?joined$/.exec(label(i))![1];
const status = () => document.querySelector('.pipes-status[aria-live="polite"]')!.textContent!;
const submit = () => screen.getByRole('button', { name: 'Submit answer' }) as HTMLButtonElement;
const key = (k: string) => fireEvent.keyDown(document.activeElement!, { key: k });

describe('the board of pipes', () => {
  it('is one tab stop on the source, and is solved from the keyboard', () => {
    const { p, it: b, goal } = board(1);
    play(p);
    expect(screen.getByRole('grid', { name: `Board of pipes, ${b.rows} rows by ${b.cols} columns` })).toBeTruthy();
    expect(cells().flatMap((c, i) => (c.tabIndex === 0 ? [i] : []))).toEqual([b.source]);
    expect(label(b.source)).toMatch(/, source, .+, joined$/);
    act(() => cells()[0].focus());
    for (let i = 0; i < goal.length && submit().disabled; i++) {
      expect(document.activeElement).toBe(cells()[i]);
      const quarters = (goal[i] - b.tiles[i].rot + 4) % 4;
      if (quarters === 3) key('b');
      else for (let q = 0; q < quarters; q++) key(q % 2 ? ' ' : 'Enter');
      if (i % b.cols < b.cols - 1) key('ArrowRight');
      else {
        key('ArrowDown');
        key('Home');
      }
    }
    expect(status()).toBe('Every tile is joined and nothing leaks. Submit your answer.');
    expect(cells().every((c) => c.getAttribute('aria-label')!.endsWith(', joined'))).toBe(true);
    fireEvent.click(submit());
    expect(screen.getByText('Correct!')).toBeTruthy();
    expect(screen.queryByText('Your pipes')).toBeNull();
  });

  it('a click turns clockwise, a right-click turns back, and starting again restores the board', () => {
    const { p, it: b } = board(1);
    const i = b.tiles.findIndex((t) => t.kind === 'end');
    play(p);
    const before = cells().map((c) => c.getAttribute('aria-label'));
    const round = ['up', 'right', 'down', 'left'];
    const at = round.indexOf(points(i));
    fireEvent.click(cells()[i]);
    expect(points(i)).toBe(round[(at + 1) % 4]);
    expect(status()).toMatch(/^Turned row \d, column \d: it points (up|right|down|left)\. \d+ of 16 tiles are joined to the source\.$/);
    fireEvent.contextMenu(cells()[i]);
    fireEvent.contextMenu(cells()[i]);
    expect(points(i)).toBe(round[(at + 3) % 4]);
    fireEvent.click(screen.getByRole('button', { name: 'Start again' }));
    expect(cells().map((c) => c.getAttribute('aria-label'))).toEqual(before);
  });

  it('locked tiles and blocked cells explain themselves and do not turn', () => {
    const { p, it: b } = board(4);
    play(p);
    const locked = b.tiles.findIndex((t) => t.fixed && t.kind !== 'blocked');
    const blocked = b.tiles.findIndex((t) => t.kind === 'blocked');
    const was = points(locked);
    expect(label(locked)).toContain(', locked, ');
    fireEvent.click(cells()[locked]);
    expect(points(locked)).toBe(was);
    expect(status()).toBe('This tile is locked. It already lies right.');
    fireEvent.click(cells()[blocked]);
    expect(label(blocked)).toMatch(/, blocked$/);
    expect(status()).toBe('Nothing can pass through this cell.');
    expect((screen.getByRole('button', { name: 'Start again' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('an unfinished board cannot be submitted, but is shown beside the solution when time runs out', () => {
    vi.useFakeTimers();
    const { p, it: b } = board(1);
    play(p, 30);
    const i = b.tiles.findIndex((t) => t.kind === 'end');
    fireEvent.click(cells()[i]);
    const turnedTo = points(i);
    expect(submit().disabled).toBe(true);
    act(() => void vi.advanceTimersByTime(31_000));
    expect(document.querySelector('.result.tone-timeout')).toBeTruthy();
    // the unfinished board is shown beside the solution
    expect(screen.getByText(/^\d+ of 16 tiles joined to the source, \d+ open ends?\.$/)).toBeTruthy();
    const picture = (caption: string) => screen.getByText(caption).closest('figure')!.querySelector('[role="img"]')!.getAttribute('aria-label')!;
    const lie = (caption: string) => [...picture(caption).matchAll(/Row \d+: ([^.]+)\./g)].flatMap((m) => m[1].split('; '))[i];
    expect(lie('Your pipes')).toBe(`end pointing ${turnedTo}`);
    expect(lie('Solution')).toMatch(/^end pointing /);
  });
});
