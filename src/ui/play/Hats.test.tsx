// @vitest-environment jsdom
/**
 * UI tests for hat puzzles (G6): hidden hats show "?" and every person is
 * named; shown hats carry their colour letter; the result crosses out
 * arrangements in a table.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { gameHats } from '../../engine/generators/games/hats';
import { describeHats } from '../../engine/games/describe';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, HatsVisual, Puzzle } from '../../engine/types';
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
function first(d: Difficulty, shown = false): Puzzle {
  for (let k = 0; k < 200; k++) {
    try {
      const p = buildPuzzle(gameHats, `ui-hat-${d}-${k}`, d);
      if (/Who is the first to know/.test(p.prompt) === shown) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no puzzle');
}

describe('hat puzzles', () => {
  it('hidden hats show "?"; the right colour is accepted and the result crosses out arrangements', () => {
    const p = first(1);
    play(p);
    const v = (p.display.blocks[0] as { visual: HatsVisual }).visual;
    const svg = screen.getByRole('img', { name: describeHats(v) });
    expect(svg.querySelectorAll('[data-person]').length).toBe(v.people.length);
    expect((svg.textContent!.match(/\?/g) ?? []).length).toBe(v.people.length);
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const id = p.answer.correct;
    const right = p.interaction.choices.find((c) => c.id === id)!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${right.text}`) }));
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
    expect(screen.getAllByText('✗ out').length).toBeGreaterThan(0);
  });

  it('shown hats carry their colour letter', () => {
    const p = first(4, true);
    play(p);
    const v = (p.display.blocks[0] as { visual: HatsVisual }).visual;
    const svg = screen.getByRole('img', { name: describeHats(v) });
    for (const person of v.people) expect(svg.querySelector(`[data-person="${person.name}"]`)!.textContent).toContain(v.colours[person.hat!].letter);
  });
});
