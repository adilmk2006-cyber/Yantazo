// @vitest-environment jsdom
/**
 * UI tests for syllogisms (E1): premises as a numbered list, and a result
 * whose Venn diagram hatches the regions the premises rule out and crosses
 * the ones that must hold someone — described in words for screen readers.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { logicSyllogism } from '../../engine/generators/logic/syllogism';
import { describeVenn } from '../../engine/curios/describe';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, Puzzle, VennVisual } from '../../engine/types';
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
function first(d: Difficulty, test: (p: Puzzle) => boolean): Puzzle {
  for (let k = 0; k < 200; k++) {
    try {
      const p = buildPuzzle(logicSyllogism, `ui-syl-${d}-${k}`, d);
      if (test(p)) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no puzzle');
}

describe('syllogisms', () => {
  it('a right answer shows the diagram: ruled-out regions hatched, occupied ones crossed, all described', () => {
    const p = first(2, (x) => !!x.explanation.answerVisual && ((x.explanation.answerVisual as VennVisual).marks ?? []).includes('some'));
    play(p);
    expect(screen.getByRole('heading', { name: 'Premises' })).toBeTruthy();
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const id = p.answer.correct;
    const right = p.interaction.choices.find((c) => c.id === id)!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${right.text!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }));
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
    const v = p.explanation.answerVisual as VennVisual;
    const svg = screen.getByRole('img', { name: describeVenn(v) });
    expect(svg.querySelectorAll('[data-mark="empty"]').length).toBe(v.marks!.filter((m) => m === 'empty').length);
    expect(svg.querySelectorAll('[data-mark="some"]').length).toBe(v.marks!.filter((m) => m === 'some').length);
    expect(describeVenn(v)).toMatch(/Someone must be in: /);
  });
});
