// @vitest-environment jsdom
/** UI tests for boards with their own rules (12.2 Nurikabe and Star Battle): keyboard, tapping, undo, the rule check, and a wrong board. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingNurikabe } from '../../engine/generators/wing/nurikabe';
import { wingStarBattle } from '../../engine/generators/wing/starbattle';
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
  const p = buildPuzzle(wingNurikabe, 'ui-marks-0', d);
  if (p.interaction.type !== 'grid-shade' || p.interaction.board?.kind !== 'islands' || p.answer.type !== 'grid-shade') throw new Error('not a marked board');
  return { p, rows: p.interaction.rows, cols: p.interaction.cols, clues: p.interaction.board.clues, sea: p.answer.solution };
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
const said = () => document.querySelector('.markboard [aria-live="polite"]')!.textContent!;
const count = () => document.querySelector('.mb-count')!.textContent!;
const submit = () => screen.getByRole('button', { name: 'Submit answer' }) as HTMLButtonElement;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const key = (k: string, more = {}) => fireEvent.keyDown(document.activeElement!, { key: k, ...more });

describe('a board with numbered islands', () => {
  it('is one tab stop, and is solved from the keyboard', () => {
    const { p, rows, cols, sea } = board(1);
    play(p);
    expect(screen.getByRole('grid', { name: 'Board, 5 rows by 5 columns' })).toBeTruthy();
    expect(cells().filter((c) => c.tabIndex === 0)).toHaveLength(1);
    expect(submit().disabled).toBe(true);
    act(() => cells()[0].focus());
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        expect(document.activeElement).toBe(cells()[r * cols + c]);
        if (sea[r * cols + c]) key(' ');
        else key('x');
        if (c < cols - 1) key('ArrowRight');
      }
      key('Home');
      key('ArrowDown');
    }
    expect(count()).toMatch(/^All \d+ cells of the \w+ are in one part, and every number is right\. Submit your answer\.$/);
    fireEvent.click(submit());
    expect(screen.getByText('Correct!')).toBeTruthy();
    expect(screen.queryByText('Your board')).toBeNull();
  });

  it('a tap goes from shaded to dot to blank, and a number stays as it is', () => {
    const { p, clues } = board(1);
    play(p);
    const i = clues.findIndex((k) => k === null);
    fireEvent.click(cells()[i]);
    expect(label(i)).toMatch(/, shaded/);
    expect(document.activeElement).toBe(cells()[i]);
    fireEvent.click(cells()[i]);
    expect(label(i)).toMatch(/, dot, not shaded$/);
    fireEvent.click(cells()[i]);
    expect(label(i)).toMatch(/, blank$/);
    const n = clues.findIndex((k) => k !== null);
    fireEvent.click(cells()[n]);
    expect(label(n)).toMatch(new RegExp(`, number ${clues[n]}`));
    expect(said()).toMatch(new RegExp(`^The ${clues[n]} in row \\d, column \\d stays unshaded: it belongs to its \\w+\\.`));
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveProperty('disabled', false);
  });

  it('undo, redo, clearing a cell and clearing the board', () => {
    const { p, clues } = board(1);
    play(p);
    const i = clues.findIndex((k) => k === null);
    act(() => cells()[i].focus());
    key('f');
    expect(label(i)).toMatch(/, shaded/);
    key('z', { ctrlKey: true });
    expect(label(i)).toMatch(/, blank$/);
    expect(said()).toMatch(/^Undone\./);
    key('Z', { ctrlKey: true, shiftKey: true });
    expect(label(i)).toMatch(/, shaded/);
    key('Backspace');
    expect(label(i)).toMatch(/, blank$/);
    press('Undo');
    press('Clear board');
    expect(count()).toMatch(/^0 of \d+ cells shaded\./);
    press('Undo');
    expect(label(i)).toMatch(/, shaded/);
  });

  it('marks a full square and a number that no longer fits, unless the check is off', () => {
    const { p, rows, cols, clues } = board(2);
    play(p);
    const free = (i: number) => clues[i] === null;
    const at = Array.from({ length: rows * cols }, (_, i) => i).find((i) => i % cols < cols - 1 && i < (rows - 1) * cols && [i, i + 1, i + cols, i + cols + 1].every(free))!;
    for (const i of [at, at + 1, at + cols, at + cols + 1]) fireEvent.click(cells()[i]);
    expect(label(at)).toMatch(/, shaded, in a full 2 by 2 square$/);
    expect(cells()[at].textContent).toBe('!');
    press('Check rules: on');
    expect(label(at)).toMatch(/, shaded$/);
    press('Check rules: off');
    press('Clear board');
    // shut a number in that needs more cells
    const n = clues.findIndex((k) => k !== null && k > 1);
    const near = [n % cols ? n - 1 : -1, n % cols < cols - 1 ? n + 1 : -1, n - cols, n + cols].filter((i) => i >= 0 && i < rows * cols);
    near.filter(free).forEach((i) => fireEvent.click(cells()[i]));
    expect(label(n)).toMatch(new RegExp(`, number ${clues[n]}, does not fit$`));
    cleanup();
    play(p, { hintsEnabled: false });
    expect(screen.getByRole('button', { name: 'Check rules: off' })).toBeTruthy();
  });

  it('shows a wrong board beside the solution, with the wrong cells crossed', () => {
    const { p, sea } = board(1);
    play(p);
    const shaded = sea.flatMap((x, i) => (x ? [i] : []));
    shaded.slice(1).forEach((i) => fireEvent.click(cells()[i]));
    fireEvent.click(submit());
    expect(screen.getByText('Not this time')).toBeTruthy();
    expect(screen.getByText('Your board (wrong cells crossed)')).toBeTruthy();
    expect(document.querySelectorAll('.grid-compare .viz-marked')).toHaveLength(2);
    expect(document.querySelectorAll('.grid-compare .mk-wrong')).toHaveLength(1);
    expect(document.querySelector('.your-answer')!.textContent).toContain(`the board below — 1 of ${sea.length} cells differ`);
  });

  it('shows an unfinished board when time runs out', () => {
    vi.useFakeTimers();
    const { p, sea } = board(1);
    play(p, { timeLimitSec: 30 });
    fireEvent.click(cells()[sea.indexOf(true)]);
    act(() => void vi.advanceTimersByTime(31_000));
    expect(screen.getByText('Time’s up')).toBeTruthy();
    expect(screen.getByText('Your board (wrong cells crossed)')).toBeTruthy();
  });
});

function stars(d: Difficulty) {
  const p = buildPuzzle(wingStarBattle, 'ui-stars-0', d);
  if (p.interaction.type !== 'grid-shade' || p.interaction.board?.kind !== 'stars' || p.answer.type !== 'grid-shade') throw new Error('not a board of stars');
  return { p, n: p.interaction.rows, regions: p.interaction.board.regions, star: p.interaction.cellNoun!, area: p.interaction.board.area, solution: p.answer.solution };
}

describe('a board of stars', () => {
  it('is one tab stop, and is solved from the keyboard', () => {
    const { p, n, solution, star, area, regions } = stars(1);
    play(p);
    expect(screen.getByRole('grid', { name: 'Board, 5 rows by 5 columns' })).toBeTruthy();
    expect(cells().filter((c) => c.tabIndex === 0)).toHaveLength(1);
    expect(label(0)).toBe(`Row 1, column 1, ${area} A, blank`);
    act(() => cells()[0].focus());
    let placed = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const i = r * n + c;
        expect(document.activeElement).toBe(cells()[i]);
        // it can only be submitted with all stars on the board
        expect(submit().disabled).toBe(placed < n);
        key(solution[i] ? ' ' : 'x');
        if (solution[i]) placed++;
        expect(label(i)).toBe(`Row ${r + 1}, column ${c + 1}, ${area} ${'ABCDE'[regions[i]]}, ${solution[i] ? star : `dot, no ${star}`}`);
        if (c < n - 1) key('ArrowRight');
      }
      key('Home');
      key('ArrowDown');
    }
    expect(count()).toBe(`All 5 ${star}s are in place, and none gets in the way of another. Submit your answer.`);
    expect(document.querySelectorAll('.mb-overlay .mk-star')).toHaveLength(5);
    fireEvent.click(submit());
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('shows the regions with borders and letters', () => {
    const { p, n, regions } = stars(3);
    play(p);
    expect([...document.querySelectorAll('.mb-overlay .mk-letter')].map((x) => x.textContent)).toEqual([...'ABCDEFG']);
    const borders = regions.reduce((a, r, i) => a + Number(i % n < n - 1 && regions[i + 1] !== r) + Number(i < n * (n - 1) && regions[i + n] !== r), 0);
    expect(document.querySelector('.mb-overlay .mk-region')!.getAttribute('d')!.match(/M/g)).toHaveLength(borders);
  });

  it('marks stars that get in each other’s way, unless the check is off', () => {
    const { p, star, area } = stars(1);
    play(p);
    fireEvent.click(cells()[0]);
    expect(label(0)).toMatch(new RegExp(`, ${star}$`));
    expect(said()).toMatch(new RegExp(`^${star[0].toUpperCase()}${star.slice(1)} in row 1, column 1\\. 1 of 5 ${star}s placed\\.$`));
    fireEvent.click(cells()[6]); // touches it at the corner
    expect(label(0)).toMatch(new RegExp(`, ${star}, in the way of another ${star}$`));
    expect(count()).toBe(`2 of 5 ${star}s placed. 2 of them get in each other’s way: they touch or share a row, column or ${area}.`);
    expect(document.querySelectorAll('.mk-star.is-bad')).toHaveLength(2);
    expect(cells()[0].textContent).toBe('!');
    press('Check rules: on');
    expect(label(0)).toMatch(new RegExp(`, ${star}$`));
    expect(document.querySelectorAll('.mk-star.is-bad')).toHaveLength(0);
    fireEvent.click(cells()[6]);
    expect(label(6)).toMatch(new RegExp(`, dot, no ${star}$`));
    press('Undo');
    expect(label(6)).toMatch(new RegExp(`, ${star}$`));
  });

  it('shows a wrong board beside the solution, with the wrong cells crossed', () => {
    const { p, solution, n } = stars(2);
    play(p);
    const right = solution.flatMap((x, i) => (x ? [i] : []));
    [...right.slice(1), solution.indexOf(false)].forEach((i) => fireEvent.click(cells()[i]));
    fireEvent.click(submit());
    expect(screen.getByText('Not this time')).toBeTruthy();
    expect(screen.getByText('Your board (wrong cells crossed)')).toBeTruthy();
    expect(document.querySelectorAll('.grid-compare .viz-marked')).toHaveLength(2);
    expect(document.querySelectorAll('.grid-compare .mk-star')).toHaveLength(2 * n);
    expect(document.querySelectorAll('.grid-compare .mk-wrong')).toHaveLength(2);
  });
});
