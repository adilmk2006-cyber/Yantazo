// @vitest-environment jsdom
/**
 * UI tests for W10 magic squares in the grid-entry input: the line-total
 * conflict aid when the total is stated, and — when it is not — that only
 * full lines that disagree are flagged (the aid never gives the total away).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingMagic } from '../../engine/generators/wing/magic';
import { buildPuzzle } from '../../engine/registry';
import type { GridEntryInteraction, Puzzle } from '../../engine/types';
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

function find(mode: string, d: 1 | 2): Puzzle {
  for (let i = 0; i < 60; i++) {
    const p = buildPuzzle(wingMagic, `ui-magic-${i}`, d);
    if ((p.hidden as { mode: string }).mode === mode) return p;
  }
  throw new Error(`no ${mode}`);
}

function play(p: Puzzle) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
  const area = screen.getByRole('region', { name: 'Your answer' });
  return { it: p.interaction as GridEntryInteraction, cells: within(area).getAllByRole('gridcell') };
}

const type = (cell: HTMLElement, key: string) => {
  act(() => cell.focus());
  fireEvent.keyDown(cell, { key });
};

describe('magic squares in the grid', () => {
  it('with the total stated, a full line that misses it is flagged', () => {
    const p = find('fill3', 1);
    const { it, cells } = play(p);
    const sol = p.answer.type === 'grid-entry' ? p.answer.solution : [];
    // fill a line that has an empty cell with the wrong number in that cell
    const line = it.lines!.cells.find((l) => l.some((i) => it.givens[i] === null))!;
    const gaps = line.filter((i) => it.givens[i] === null);
    gaps.forEach((i, k) => type(cells[i], k === 0 ? String(it.symbols.find((s) => s !== sol[i] && !it.givens.includes(s))) : sol[i]));
    expect(cells[gaps[0]].getAttribute('aria-label')).toMatch(/breaks a rule$/);
  });

  it('with the total left open, a single full line is never flagged — only full lines that disagree', () => {
    const p = find('open3', 2);
    const { it, cells } = play(p);
    expect(it.lines!.total).toBeUndefined();
    const sol = p.answer.type === 'grid-entry' ? p.answer.solution : [];
    // the right numbers everywhere: nothing flagged at any point
    it.givens.forEach((g, i) => {
      if (g !== null) return;
      type(cells[i], sol[i]);
      expect(cells[i].getAttribute('aria-label'), `cell ${i}`).not.toMatch(/breaks a rule/);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    expect(screen.getByText('Correct!')).toBeTruthy();
  });
});
