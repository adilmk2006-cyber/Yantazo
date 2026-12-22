// @vitest-environment jsdom
/**
 * UI tests for Kakuro clue cells in the grid-entry input (W9): what screen
 * readers hear for clue cells and open cells, that a clue cell takes no
 * digit, the conflict aid on run totals, and the result view.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingKakuro } from '../../engine/generators/wing/kakuro';
import { buildPuzzle } from '../../engine/registry';
import type { GridEntryInteraction } from '../../engine/types';
import { clueRuns } from '../../engine/grids/entry';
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
afterEach(() => cleanup());

function play() {
  const p = buildPuzzle(wingKakuro, 'ui-kakuro-1', 1);
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
  const area = screen.getByRole('region', { name: 'Your answer' });
  return { p, it: p.interaction as GridEntryInteraction, area, cells: within(area).getAllByRole('gridcell') };
}

describe('Kakuro clue cells', () => {
  it('clue cells say their totals; open cells say the runs they belong to', () => {
    const { it, cells } = play();
    for (const b of it.blocked!) {
      const label = cells[b.cell].getAttribute('aria-label')!;
      if (b.across === undefined && b.down === undefined) expect(label).toMatch(/, black cell$/);
      else {
        expect(label).toMatch(/, clue /);
        if (b.across !== undefined) expect(label).toContain(`across ${b.across}`);
        if (b.down !== undefined) expect(label).toContain(`down ${b.down}`);
      }
    }
    for (const run of clueRuns(it.rows, it.cols, it.blocked!))
      for (const c of run.cells) expect(cells[c].getAttribute('aria-label')).toContain(`${run.dir} total ${run.total} in ${run.cells.length} cells`);
  });

  it('a clue cell takes no digit, and the grid stays one tab stop', () => {
    const { it, area, cells } = play();
    expect(cells.filter((c) => c.tabIndex === 0)).toHaveLength(1);
    const clue = it.blocked!.find((b) => b.across !== undefined || b.down !== undefined)!;
    act(() => cells[clue.cell].focus());
    fireEvent.keyDown(cells[clue.cell], { key: '5' });
    expect(area.querySelector('.grid-entry [aria-live="polite"]')!.textContent).toMatch(/is a clue cell and takes no digit/);
    expect(cells[clue.cell].textContent).toBe('');
  });

  it('the conflict aid flags a run that overshoots its total', () => {
    const { it, cells } = play();
    const run = clueRuns(it.rows, it.cols, it.blocked!).find((r) => r.total < 9 + 8)!;
    // two 9s overshoot any total below 17 — and repeat a digit as well
    for (const c of run.cells.slice(0, 2)) {
      act(() => cells[c].focus());
      fireEvent.keyDown(cells[c], { key: '9' });
    }
    expect(cells[run.cells[0]].getAttribute('aria-label')).toMatch(/breaks a rule$/);
  });

  it('a filled-in wrong answer is shown crossed beside the solution', () => {
    const { p, it, cells } = play();
    const sol = p.answer.type === 'grid-entry' ? p.answer.solution : [];
    const open = it.givens.map((g, i) => (g === null ? i : -1)).filter((i) => i >= 0);
    open.forEach((i, k) => {
      act(() => cells[i].focus());
      // every cell right except the first
      fireEvent.keyDown(cells[i], { key: k === 0 ? String((Number(sol[i]) % 9) + 1) : sol[i] });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    expect(screen.queryByText('Correct!')).toBeNull();
    expect(screen.getByText(/the grid below — 1 of \d+ cells are wrong or empty/)).toBeTruthy();
    expect(screen.getByText(/Your grid/)).toBeTruthy();
  });
});
