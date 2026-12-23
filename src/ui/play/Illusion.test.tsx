// @vitest-environment jsdom
/**
 * UI tests for illusions (W23): no rulers before answering; after answering
 * the measured picture shows rulers with the true sizes, and the reason for
 * a wrong pick quotes the measurement.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingIllusion } from '../../engine/generators/wing/illusion';
import { describeIllusion } from '../../engine/curios/describe';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, IllusionVisual, Puzzle } from '../../engine/types';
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
      return buildPuzzle(wingIllusion, `ui-ill-${d}-${k}`, d);
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no puzzle');
}

describe('illusions', () => {
  it('no rulers before answering; after a wrong pick, rulers show the true sizes and the reason quotes them', () => {
    const p = first(2);
    play(p);
    const v = (p.display.blocks[0] as { visual: IllusionVisual }).visual;
    const before = screen.getByRole('img', { name: describeIllusion(v) });
    expect(before.querySelector('.il-rulers')).toBeNull();
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const id = p.answer.correct;
    const wrong = p.interaction.choices.find((c) => c.id !== id)!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${wrong.text}`) }));
    submit();
    const after = screen.getByRole('img', { name: describeIllusion(p.explanation.answerVisual as IllusionVisual) });
    expect(after.classList.contains('is-measured')).toBe(true);
    expect(after.querySelectorAll('.il-ruler').length).toBe(2);
    const reason = p.explanation.alternatives.find((x) => x.choiceId === wrong.id)!.reason;
    expect(reason).toMatch(/^Measured: A is \d+ units/);
    expect(screen.getByText(reason, { exact: false })).toBeTruthy();
  });
});
