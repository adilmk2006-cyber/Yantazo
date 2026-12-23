// @vitest-environment jsdom
/**
 * UI test for the odd one out (v2): panels made of lines (crossings, closed
 * loops) are described line by line for screen readers, and the odd panel
 * is accepted.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { visualOddOne } from '../../engine/generators/visual/oddone';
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
function first(d: Difficulty, principle: string): Puzzle {
  for (let k = 0; k < 300; k++) {
    try {
      const p = buildPuzzle(visualOddOne, `ui-odd-${d}-${k}`, d);
      if ((p.hidden as { principle: string }).principle === principle) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no puzzle');
}

describe('odd one out — line panels', () => {
  it('line panels are described line by line; the odd panel is accepted', () => {
    const p = first(3, 'crossings');
    play(p);
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const group = document.querySelector('fieldset.choices') as HTMLElement;
    const imgs = within(group).getAllByRole('img');
    expect(imgs.length).toBe(p.interaction.choices.length);
    for (const img of imgs) expect(img.getAttribute('aria-label')).toMatch(/^\d straight lines: from \(\d+, \d+\) to \(\d+, \d+\)/);
    const idx = p.interaction.choices.findIndex((c) => c.id === (p.answer as { correct: string }).correct);
    fireEvent.click(within(group).getAllByRole('radio')[idx]);
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
  });
});
