// @vitest-environment jsdom
/**
 * UI tests for hidden shapes (E5): every figure is described line by line
 * (dot names), and the answer marks the hidden shape with thick dashed lines.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { visualEmbedded } from '../../engine/generators/visual/embedded';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, LatticeVisual, Puzzle } from '../../engine/types';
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
  for (let k = 0; k < 200; k++) {
    try {
      return buildPuzzle(visualEmbedded, `ui-emb-${d}-${k}`, d);
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no puzzle');
}

describe('hidden shapes', () => {
  it('figures are described line by line; the right one is accepted and the shape is marked', () => {
    const p = first(2);
    play(p);
    const target = (p.display.blocks[0] as { visual: LatticeVisual }).visual;
    expect(screen.getByRole('img', { name: new RegExp(`^${target.segments.length} lines on a \\d × \\d grid of dots \\(columns A–`) })).toBeTruthy();
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const group = document.querySelector('fieldset.choices') as HTMLElement;
    expect(
      within(group)
        .getAllByRole('img')
        .every((img) => /^\d+ lines on a /.test(img.getAttribute('aria-label')!)),
    ).toBe(true);
    const idx = p.interaction.choices.findIndex((c) => c.id === (p.answer as { correct: string }).correct);
    fireEvent.click(within(group).getAllByRole('radio')[idx]);
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
    const answer = screen.getByRole('img', { name: /Marked: / });
    expect(answer.querySelectorAll('[data-highlight]').length).toBe(target.segments.length);
  });
});
