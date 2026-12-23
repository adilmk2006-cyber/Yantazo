// @vitest-environment jsdom
/**
 * UI tests for block stacks (E4): the stack is drawn back to front with every
 * cube's three faces and labelled floor edges, its description does not give
 * the heights away, and counts and views are answered as usual.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { spatialBlocks } from '../../engine/generators/spatial/blocks';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, Puzzle, StackVisual } from '../../engine/types';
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
      const p = buildPuzzle(spatialBlocks, `ui-blocks-${d}-${k}`, d);
      if ((p.hidden as { mode: string }).mode === mode) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no puzzle');
}

describe('block stacks', () => {
  it('draws every cube with three faces, labels the floor, and accepts the right count', () => {
    const p = first(2, 'count');
    play(p);
    const v = (p.display.blocks[0] as { visual: StackVisual }).visual;
    const svg = screen.getByRole('img', { name: /^A stack of cubes on a 3 × 3 floor, seen from the front-right corner\./ });
    expect(svg.getAttribute('aria-label')).not.toMatch(/\d+ cubes/);
    const cubes = svg.querySelectorAll('[data-cube]');
    expect(cubes.length).toBe(v.heights.flat().reduce((a, b) => a + b, 0));
    cubes.forEach((c) => expect(c.querySelectorAll('polygon').length).toBe(3));
    expect(svg.textContent).toContain('FRONT');
    expect(svg.textContent).toContain('RIGHT');
    if (p.answer.type !== 'number') throw new Error('not a number');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: String(p.answer.value) } });
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('a view question offers pictures, and the right one is accepted', () => {
    const p = first(2, 'view');
    play(p);
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const group = document.querySelector('fieldset.choices') as HTMLElement;
    const idx = p.interaction.choices.findIndex((c) => c.id === (p.answer as { correct: string }).correct);
    fireEvent.click(within(group).getAllByRole('radio')[idx]);
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
  });
});
