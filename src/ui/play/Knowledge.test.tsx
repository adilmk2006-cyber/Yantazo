// @vitest-environment jsdom
/**
 * UI tests for common-knowledge puzzles (G5): the candidates are a table
 * with row headers, the dialogue a list in order, and the result shows the
 * table of candidates crossed out line by line.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { gameKnowledge } from '../../engine/generators/games/knowledge';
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

function play(p: Puzzle) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled={true} timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
}

const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
function first(d: Difficulty): Puzzle {
  for (let k = 0; k < 50; k++) {
    try {
      return buildPuzzle(gameKnowledge, `ui-know-${d}-${k}`, d);
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no puzzle');
}

describe('who knows what', () => {
  it('candidates as a table, dialogue in order, and a crossing-out table in the result', () => {
    const p = first(3);
    play(p);
    const tables = screen.getAllByRole('table');
    expect(within(tables[0]).getAllByRole('rowheader').length).toBe((p.display.blocks[0] as { rows: string[][] }).rows.length);
    const lines = (p.display.blocks[1] as { items: string[] }).items;
    expect(screen.getByText(lines[0])).toBeTruthy();
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const id = p.answer.correct;
    const right = p.interaction.choices.find((c) => c.id === id)!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${right.text}`) }));
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
    const result = screen.getAllByRole('table').at(-1)!;
    expect(within(result).getAllByText('✗ out').length).toBe(p.explanation.table!.rows.length - 1);
  });
});
