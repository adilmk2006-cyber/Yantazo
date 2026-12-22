// @vitest-environment jsdom
/**
 * UI test for W6: the cards are real checkboxes (keyboard and screen-reader
 * friendly) drawn as cards, and the result view marks the right cards after
 * the classic mistake.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingWason } from '../../engine/generators/wing/wason';
import { buildPuzzle } from '../../engine/registry';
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

describe('Wason cards', () => {
  it('are checkboxes drawn as cards; the classic mistake (P and Q) is marked against the right cards', () => {
    const p = buildPuzzle(wingWason, 'ui-wason-1', 2);
    render(
      <GameProvider>
        <PuzzlePlayer puzzle={p} hintsEnabled timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
      </GameProvider>,
    );
    const area = screen.getByRole('region', { name: 'Your answer' });
    expect(area.querySelector('fieldset.choices-cards')).not.toBeNull();
    const boxes = within(area).getAllByRole('checkbox');
    expect(boxes).toHaveLength(4);
    // P is the one card that must be turned on the antecedent side; Q is the trap
    const h = p.hidden as { cards: { side: 'a' | 'b'; value: string }[] };
    const correct = p.answer.type === 'multi' ? p.answer.correct : [];
    const pId = h.cards.map((c, k) => (c.side === 'a' && correct.includes(`c${k}`) ? `c${k}` : null)).find(Boolean)!;
    const qId = h.cards.map((c, k) => (c.side === 'b' && !correct.includes(`c${k}`) ? `c${k}` : null)).find(Boolean)!;
    fireEvent.click(boxes.find((b) => (b as HTMLInputElement).value === pId)!);
    fireEvent.click(boxes.find((b) => (b as HTMLInputElement).value === qId)!);
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    expect(screen.queryByText('Correct!')).toBeNull();
    // the explanation names the cards to turn and why the trap card is not needed
    expect(screen.getByText(p.explanation.answer)).toBeTruthy();
    expect(screen.getAllByText(/turning this card is the classic mistake/).length).toBeGreaterThan(0);
  });
});
