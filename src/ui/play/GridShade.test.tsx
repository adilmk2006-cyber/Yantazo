// @vitest-environment jsdom
/**
 * UI tests for the `grid-shade` interaction (W4 nonograms): keyboard-only
 * play, pointer painting, screen-reader labels and announcements, the line
 * check, undo / redo / clear, and the result view.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { GridShadeInput, lineState } from './GridShade';
import { wingNonogram } from '../../engine/generators/wing/nonogram';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, GridShadeInteraction, PlayerResponse, Puzzle } from '../../engine/types';
import { RejectCandidate } from '../../engine/util';
import { setStorageBackend } from '../../state/storage';
import type { KeyValueStore } from '../../state/storage';
import { useState } from 'react';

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
  // jsdom has no PointerEvent: a MouseEvent with a pointer id carries the coordinates the drag needs
  if (!('PointerEvent' in window)) {
    class PointerEventShim extends MouseEvent {
      pointerId: number;
      constructor(type: string, init: MouseEventInit & { pointerId?: number } = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 1;
      }
    }
    (window as unknown as { PointerEvent: typeof PointerEventShim }).PointerEvent = PointerEventShim;
  }
});
afterEach(() => cleanup());

function puzzle(d: Difficulty, i = 0): Puzzle {
  for (let k = i; k < i + 50; k++) {
    try {
      return buildPuzzle(wingNonogram, `ui-non-${d}-${k}`, d);
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no nonogram');
}

function play(p: Puzzle, hintsEnabled = true) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled={hintsEnabled} timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
  const area = screen.getByRole('region', { name: 'Your answer' });
  return { area, cells: within(area).getAllByRole('gridcell'), it: p.interaction as GridShadeInteraction, solution: p.answer.type === 'grid-shade' ? p.answer.solution : [] };
}

const label = (el: Element) => el.getAttribute('aria-label') ?? '';
const press = (key: string, init: Record<string, unknown> = {}) => fireEvent.keyDown(document.activeElement!, { key, ...init });
const live = (area: HTMLElement) => area.querySelector('.grid-shade [aria-live="polite"]')!.textContent;

describe('grid-shade input', () => {
  it('plays start to finish with the keyboard alone, and names the picture after solving', () => {
    const p = puzzle(1);
    const { area, cells, it, solution } = play(p);
    expect(within(area).getByRole('grid', { name: `Picture grid, ${it.rows} rows by ${it.cols} columns` })).toBeTruthy();
    expect(cells.filter((c) => c.tabIndex === 0)).toHaveLength(1);
    const submit = screen.getByRole('button', { name: 'Submit answer' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    act(() => cells[0].focus());
    for (let i = 0; i < cells.length; i++) {
      expect(document.activeElement).toBe(cells[i]);
      if (solution[i]) press(' ');
      else press('x');
      expect(label(cells[i])).toMatch(solution[i] ? /, filled$/ : /, crossed out$/);
      if (i % it.cols < it.cols - 1) press('ArrowRight');
      else if (i < cells.length - 1) {
        press('ArrowDown');
        press('Home');
      }
    }
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    expect(screen.getByText('Correct!')).toBeTruthy();
    expect(screen.getByText(p.explanation.answer)).toBeTruthy();
    // the solution picture is labelled with its name and plays the reveal
    const solved = document.querySelector('.grid-compare figure:last-child svg')!;
    expect(label(solved)).toMatch(new RegExp(`picture of ${p.explanation.answer.replace(/^The picture is |\.$/g, '')}\\.`));
    expect(solved.classList.contains('is-reveal')).toBe(true);
  });

  it('names the cells in the theme of the puzzle, also in the plural', () => {
    let p = puzzle(1);
    for (let i = 1; (p.interaction as GridShadeInteraction).cellNoun !== 'stitch'; i++) p = puzzle(1, i);
    const { area } = play(p);
    expect(area.querySelector('.input-instruction')!.textContent).toContain('a run of filled stitches in that row or column');
  });

  it('labels clues as row and column headers and cells by state, and announces changes', () => {
    const p = puzzle(2);
    const { area, cells, it } = play(p);
    const spoken = (c: number[]) => (c.length ? c.join(', ') : '0, empty');
    expect(within(area).getByRole('rowheader', { name: `Row 1 clue: ${spoken(it.rowClues[0])}` })).toBeTruthy();
    expect(within(area).getByRole('columnheader', { name: `Column 3 clue: ${spoken(it.colClues[2])}` })).toBeTruthy();
    expect(label(cells[it.cols + 2])).toBe('Row 2, column 3, blank');
    act(() => cells[it.cols + 2].focus());
    press(' ');
    expect(label(cells[it.cols + 2])).toBe('Row 2, column 3, filled');
    expect(live(area)).toBe('Filled row 2, column 3.');
    press(' ');
    expect(label(cells[it.cols + 2])).toBe('Row 2, column 3, blank');
    press('x');
    expect(label(cells[it.cols + 2])).toBe('Row 2, column 3, crossed out');
    press('Delete');
    expect(label(cells[it.cols + 2])).toBe('Row 2, column 3, blank');
  });

  it('undo, redo and clear grid', () => {
    const p = puzzle(1);
    const { area, cells } = play(p);
    act(() => cells[0].focus());
    press(' ');
    press('ArrowRight');
    press('x');
    expect(label(cells[1])).toMatch(/crossed out$/);
    press('z', { ctrlKey: true });
    expect(label(cells[1])).toMatch(/blank$/);
    press('y', { ctrlKey: true });
    expect(label(cells[1])).toMatch(/crossed out$/);
    fireEvent.click(within(area).getByRole('button', { name: 'Undo' }));
    fireEvent.click(within(area).getByRole('button', { name: 'Undo' }));
    expect(label(cells[0])).toMatch(/blank$/);
    fireEvent.click(within(area).getByRole('button', { name: 'Redo' }));
    expect(label(cells[0])).toMatch(/filled$/);
    fireEvent.click(within(area).getByRole('button', { name: 'Clear grid' }));
    expect(cells.every((c) => /blank$/.test(label(c)))).toBe(true);
  });

  it('pointer: a drag paints a run along its row with the chosen tool', () => {
    // a standalone input with a 5×5 interaction, so the pointer path is controlled
    const it: GridShadeInteraction = { type: 'grid-shade', rows: 5, cols: 5, rowClues: [[5], [1], [1], [1], [1]], colClues: [[1], [1], [5], [1], [1]] };
    let last: PlayerResponse | null = null;
    function Host() {
      const [v, setV] = useState<PlayerResponse | null>(null);
      last = v;
      return <GridShadeInput interaction={it} value={v} onChange={setV} disabled={false} />;
    }
    render(<Host />);
    const cells = screen.getAllByRole('gridcell');
    // jsdom has no layout: report the cell under the pointer by its index in clientX
    document.elementFromPoint = ((x: number) => cells[x]) as typeof document.elementFromPoint;
    const grid = screen.getByRole('grid');
    fireEvent.pointerDown(cells[0], { pointerId: 1, clientX: 0, clientY: 0 });
    for (const x of [1, 2, 3, 4]) fireEvent.pointerMove(grid, { pointerId: 1, clientX: x, clientY: 0 });
    fireEvent.pointerUp(grid, { pointerId: 1 });
    expect(cells.slice(0, 5).every((c) => /filled$/.test(label(c)))).toBe(true);
    expect(cells.slice(5).every((c) => /blank$/.test(label(c)))).toBe(true);
    expect((last as PlayerResponse | null)?.type).toBe('grid-shade');
    // the cross tool marks cells empty; the first row's line check now reads complete
    fireEvent.click(screen.getByRole('button', { name: 'Cross tool' }));
    fireEvent.pointerDown(cells[5], { pointerId: 2, clientX: 5, clientY: 0 });
    fireEvent.pointerUp(grid, { pointerId: 2 });
    expect(label(cells[5])).toMatch(/crossed out$/);
    expect(screen.getByRole('rowheader', { name: 'Row 1 clue: 5, complete' })).toBeTruthy();
    // one drag is one undo step
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(cells.every((c) => /blank$/.test(label(c)))).toBe(true);
  });

  it('the line check reads only the board: complete lines and lines that can no longer fit', () => {
    expect(lineState([2, 1], ['on', 'on', null, 'on', null])).toBe('done');
    expect(lineState([2, 1], ['on', 'on', 'on', null, null])).toBe('broken'); // a run of 3 against blocks of 2 and 1
    expect(lineState([2, 1], ['on', null, null, null, null])).toBeNull(); // could still fit
    expect(lineState([2], ['on', 'off', 'on', 'off', 'off'])).toBe('broken'); // two runs, one block
    expect(lineState([], ['off', 'off'])).toBe('done');
  });

  it('the line check starts off without hints and can be turned on', () => {
    const p = puzzle(1);
    const { area, cells, it } = play(p, false);
    const toggle = within(area).getByRole('button', { name: /^Check lines/ });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    // fill row 1 completely: if its clue is not 5, it breaks; with the check off nothing says so
    act(() => cells[0].focus());
    for (let c = 0; c < it.cols; c++) {
      press(' ');
      press('ArrowRight');
    }
    expect(label(within(area).getAllByRole('rowheader')[0])).not.toMatch(/complete|breaks/);
    fireEvent.click(toggle);
    const expected = it.rowClues[0].join() === String(it.cols) ? /, complete$/ : /, breaks its clue$/;
    expect(label(within(area).getAllByRole('rowheader')[0])).toMatch(expected);
  });

  it('a wrong picture gives partial credit and is crossed in the result beside the solution', () => {
    const p = puzzle(1, 3);
    const { cells, solution } = play(p);
    // shade exactly the solution except one filled cell
    const skip = solution.indexOf(true);
    solution.forEach((on, i) => {
      if (!on || i === skip) return;
      act(() => cells[i].focus());
      press(' ');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    expect(screen.getByText('Partly right')).toBeTruthy();
    expect(screen.getByText(`${solution.length - 1} of ${solution.length} cells right`)).toBeTruthy();
    expect(screen.getByText('Your picture (wrong cells crossed)')).toBeTruthy();
    const pics = [...document.querySelectorAll('.grid-compare svg[role="img"]')];
    expect(label(pics[0])).toContain(`Wrong cells: R${Math.floor(skip / 5) + 1}C${(skip % 5) + 1}.`);
  });

  it('big grids offer bigger cells', () => {
    const p = puzzle(3);
    const { area } = play(p);
    const zoom = within(area).getByRole('button', { name: /^Bigger cells/ });
    expect(zoom.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(zoom);
    expect(area.querySelector('.gs-scroll')!.classList.contains('is-zoomed')).toBe(true);
  });
});
