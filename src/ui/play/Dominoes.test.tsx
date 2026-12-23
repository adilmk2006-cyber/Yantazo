// @vitest-environment jsdom
/**
 * UI tests for domino boards (W22): the board is labelled with its removed
 * squares and colour counts, shaded squares carry a pattern, and the answer
 * draws a covering (or marks the cut-off squares).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingDominoes } from '../../engine/generators/wing/dominoes';
import { describeBoard } from '../../engine/curios/describe';
import { buildPuzzle } from '../../engine/registry';
import type { BoardVisual, Difficulty, Puzzle } from '../../engine/types';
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
function find(d: Difficulty, want: RegExp): Puzzle {
  for (let k = 0; k < 400; k++) {
    try {
      const p = buildPuzzle(wingDominoes, `ui-dom-${d}-${k}`, d);
      if (p.interaction.type === 'choice' && p.answer.type === 'choice' && want.test(p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text!)) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no puzzle');
}
const pickRight = (p: Puzzle) => {
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
  const id = p.answer.correct;
  const right = p.interaction.choices.find((c) => c.id === id)!;
  fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${right.text!.replace(/[—]/g, '.')}`) }));
  submit();
};

describe('domino boards', () => {
  it('the board is labelled, shaded squares carry a pattern, and the answer draws a covering', () => {
    const p = find(1, /^Yes/);
    play(p);
    const v = (p.display.blocks[0] as { visual: BoardVisual }).visual;
    const svg = screen.getByRole('img', { name: describeBoard(v) });
    expect(svg.querySelectorAll('.bd-sq.is-dark rect[fill^="url("]').length).toBe(svg.querySelectorAll('.bd-sq.is-dark').length);
    expect(svg.querySelectorAll('.bd-hole').length).toBe(v.removed.length);
    pickRight(p);
    expect(screen.getByText('Correct!')).toBeTruthy();
    const ans = p.explanation.answerVisual as BoardVisual;
    expect(screen.getByRole('img', { name: describeBoard(ans) }).querySelectorAll('.bd-domino').length).toBe(ans.dominoes!.length);
  });

  it('a balanced but impossible board marks the cut-off squares in the answer', () => {
    const p = find(3, /colours balance/);
    play(p);
    pickRight(p);
    const ans = p.explanation.answerVisual as BoardVisual;
    const pic = screen.getByRole('img', { name: describeBoard(ans) });
    expect(pic.querySelectorAll('.bd-mark').length).toBe(ans.marked!.length);
    expect(pic.getAttribute('aria-label')).toMatch(/Cut off|cannot all be paired/);
  });
});
