// @vitest-environment jsdom
/**
 * UI tests for playing against the computer (G7): every control is a radio
 * button or button, the computer's reply is announced in a live region, a
 * perfect game wins, and a slip loses with partial credit shown.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { gamePlay } from '../../engine/generators/games/play';
import { options } from '../../engine/games/play';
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
function first(d: Difficulty, kind: string): Puzzle {
  for (let k = 0; k < 200; k++) {
    try {
      const p = buildPuzzle(gamePlay, `ui-play-${d}-${k}`, d);
      if (p.interaction.type === 'game-play' && p.interaction.spec.kind === kind) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no puzzle');
}
const status = () => document.querySelector('.gp-status[aria-live="polite"]')!.textContent!;

describe('playing against the computer', () => {
  it('a perfect race: replies are announced, and the win is accepted', () => {
    const p = first(1, 'race');
    play(p);
    if (p.answer.type !== 'game-play') throw new Error('not game-play');
    expect(status()).toMatch(/^Your move: total \d+\.$/);
    expect(screen.getByRole('button', { name: 'Make move' }).hasAttribute('disabled')).toBe(true);
    p.answer.line.forEach(([, t], i) => {
      fireEvent.click(screen.getByRole('radio', { name: `Add ${t}` }));
      fireEvent.click(screen.getByRole('button', { name: `Make move: add ${t}` }));
      if (p.answer.type === 'game-play' && i < p.answer.line.length - 1) expect(status()).toMatch(/^You add \d+\. The computer adds \d+\. Now total \d+ — your move\.$/);
    });
    expect(status()).toMatch(/You win!$/);
    // the controls are gone, so the keyboard waits at the outcome
    expect(document.activeElement?.className).toBe('gp-status');
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('Nim: heap then amount; a slip is punished and the score says how many moves were good', () => {
    const p = first(3, 'nim');
    play(p);
    if (p.interaction.type !== 'game-play') throw new Error('not game-play');
    const spec = p.interaction.spec;
    // a first move that hands the computer a winning position
    const bad = options(spec, spec.heaps).find(([i, t]) => {
      const hs = spec.heaps.map((h, j) => (j === i ? h - t : h));
      return hs.reduce((a, b) => a ^ b, 0) !== 0;
    })!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^Heap ${'ABCD'[bad[0]]} `) }));
    fireEvent.click(screen.getByRole('radio', { name: `Take ${bad[1]}` }));
    fireEvent.click(screen.getByRole('button', { name: `Make move: take ${bad[1]} from heap ${'ABCD'[bad[0]]}` }));
    expect(status()).toMatch(/The computer takes \d+ from heap [A-D]/);
    // keep taking one from the first heap that has any, until the game ends
    for (let guard = 0; guard < 40 && !/wins|win!/.test(status()); guard++) {
      const heap = screen.getAllByRole('radio').find((r) => !(r as HTMLInputElement).disabled)!;
      fireEvent.click(heap);
      fireEvent.click(screen.getByRole('radio', { name: 'Take 1' }));
      fireEvent.click(screen.getByRole('button', { name: /^Make move: take 1/ }));
    }
    expect(status()).toMatch(/The computer wins\.$/);
    submit();
    expect(screen.getByText('Not this time')).toBeTruthy();
    expect(screen.getByText(/of your moves left the computer a losing position\.$/)).toBeTruthy();
  });
});
