// @vitest-environment jsdom
/**
 * UI tests for truels (G4): the picture names each player with their hit
 * chance and firing order; the answer picture adds each one's chance of
 * winning; a wrong pick explains with the chances.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { gameTruel } from '../../engine/generators/games/truel';
import { describeDuel } from '../../engine/games/describe';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, DuelVisual, Puzzle } from '../../engine/types';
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
      const p = buildPuzzle(gameTruel, `ui-tru-${d}-${k}`, d);
      if (/What should/.test(p.prompt)) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no puzzle');
}

describe('truels', () => {
  it('names players, chances and order; a wrong pick explains with exact chances; the answer adds survival chances', () => {
    const p = first(1);
    play(p);
    const v = (p.display.blocks[0] as { visual: DuelVisual }).visual;
    const svg = screen.getByRole('img', { name: describeDuel(v) });
    expect(svg.getAttribute('aria-label')).toMatch(/fires first/);
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const id = p.answer.correct;
    const wrong = p.interaction.choices.find((c) => c.id !== id)!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${wrong.text!.replace(/[()/]/g, '\\$&')}`) }));
    submit();
    const reason = p.explanation.alternatives.find((x) => x.choiceId === wrong.id)!.reason;
    expect(reason).toMatch(/\d+\/\d+/);
    expect(screen.getByText(reason, { exact: false })).toBeTruthy();
    const ans = p.explanation.answerVisual as DuelVisual;
    expect(screen.getByRole('img', { name: describeDuel(ans) }).textContent).toContain('survives');
  });
});
