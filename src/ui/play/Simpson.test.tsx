// @vitest-environment jsdom
/**
 * UI tests for Simpson's paradox puzzles (W14): the table (caption, column
 * headers and — new — row headers, so a screen reader names the row with
 * each cell), the two statements at tier 3, a right answer and a wrong one
 * with its reason.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingSimpson } from '../../engine/generators/wing/simpson';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, Puzzle } from '../../engine/types';
import { RejectCandidate } from '../../engine/util';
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

function puzzle(d: Difficulty): Puzzle {
  for (let k = 0; k < 40; k++) {
    try {
      return buildPuzzle(wingSimpson, `ui-sim-${d}-${k}`, d);
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no Simpson puzzle');
}

function play(p: Puzzle) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled={true} timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
}

const pick = (p: Puzzle, right: boolean) => {
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice puzzle');
  const correctId = p.answer.correct;
  const c = p.interaction.choices.find((x) => (x.id === correctId) === right)!;
  fireEvent.click(screen.getByRole('radio', { name: new RegExp(c.text!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }));
  fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
  return c;
};

describe('Simpson puzzles', () => {
  it('the table has a caption, column headers and a header for each row', () => {
    const p = puzzle(1);
    play(p);
    const block = p.display.blocks.find((b) => b.type === 'table')!;
    if (block.type !== 'table') throw new Error('no table');
    const table = screen.getByRole('table', { name: block.caption });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(block.headers);
    expect(
      within(table)
        .getAllByRole('rowheader')
        .map((h) => h.textContent),
    ).toEqual(block.rows.map((r) => r[0]));
    // each data cell reads "a of b"
    expect(
      within(table)
        .getAllByRole('cell')
        .every((c) => /^\d+ of \d+$/.test(c.textContent ?? '')),
    ).toBe(true);
    pick(p, true);
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('tier 3 shows the two statements; a wrong pick says why', () => {
    const p = puzzle(3);
    play(p);
    const block = p.display.blocks.find((b) => b.type === 'statements')!;
    if (block.type !== 'statements') throw new Error('no statements');
    for (const s of block.items) expect(screen.getByText(s.text, { exact: false })).toBeTruthy();
    const wrong = pick(p, false);
    expect(screen.getByText('Not this time')).toBeTruthy();
    const reason = p.explanation.alternatives.find((a) => a.choiceId === wrong.id)!.reason;
    expect(screen.getByText(reason, { exact: false })).toBeTruthy();
  });

  it('tier 2 shows each group’s percentage beside its counts', () => {
    const p = puzzle(2);
    play(p);
    const cells = screen.getAllByRole('cell').map((c) => c.textContent ?? '');
    expect(cells.every((c) => /^\d+ of \d+ \(\d+%\)$/.test(c))).toBe(true);
  });
});
