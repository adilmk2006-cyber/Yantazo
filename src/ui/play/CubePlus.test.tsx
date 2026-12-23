// @vitest-environment jsdom
/**
 * UI tests for cube puzzles, part 2 (E3): letter nets and letter cubes are
 * described in words (each letter's turn, and where its top points), and a
 * shape that cannot fold shows the two squares that collide.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { spatialCubePlus } from '../../engine/generators/spatial/cubeplus';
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
function first(d: Difficulty, mode: string): Puzzle {
  for (let k = 0; k < 200; k++) {
    try {
      const p = buildPuzzle(spatialCubePlus, `ui-cube-${d}-${k}`, d);
      if ((p.hidden as { mode: string }).mode === mode) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no puzzle');
}

describe('cubes in motion', () => {
  it('letter net and letter cubes are described in words; the right cube is accepted', () => {
    const p = first(4, 'letters');
    play(p);
    expect(screen.getByRole('img', { name: /^Cube net, row by row from the top: [FGJLPR] in column \d, (upright|turned|upside down)/ })).toBeTruthy();
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const group = document.querySelector('fieldset.choices') as HTMLElement;
    const cubes = within(group).getAllByRole('img', { name: /^Cube showing [FGJLPR] on top \(its top points (towards|away from) the [FGJLPR]\)/ });
    expect(cubes.length).toBe(4);
    const radios = within(group).getAllByRole('radio');
    const idx = p.interaction.choices.findIndex((c) => c.id === (p.answer as { correct: string }).correct);
    fireEvent.click(radios[idx]);
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('a shape that cannot fold: the result marks the two squares that land on the same face', () => {
    const p = first(1, 'notnet');
    play(p);
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const group = document.querySelector('fieldset.choices') as HTMLElement;
    expect(within(group).getAllByRole('img', { name: /^An unlabelled shape of 6 squares$/ }).length).toBe(4);
    const idx = p.interaction.choices.findIndex((c) => c.id === (p.answer as { correct: string }).correct);
    fireEvent.click(within(group).getAllByRole('radio')[idx]);
    submit();
    const marked = screen.getByRole('img', { name: /2 marked squares would land on the same face/ });
    expect(marked.querySelectorAll('.net-mark').length).toBe(2);
  });
});
