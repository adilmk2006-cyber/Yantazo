// @vitest-environment jsdom
/**
 * UI tests for word squares (W18): the blank row is read out as missing
 * letters, a typed word counts, and the answer grid fills the row.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingWords } from '../../engine/generators/wing/words';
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
function findQ(d: Difficulty, re: RegExp): Puzzle {
  for (let k = 0; k < 400; k++) {
    try {
      const p = buildPuzzle(wingWords, `ui-wrd-${d}-${k}`, d);
      if (re.test(p.prompt)) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error(`no puzzle for ${re}`);
}

describe('word squares', () => {
  it('the blank row is announced as missing letters, and a typed word counts', () => {
    const p = findQ(2, /blank/);
    play(p);
    expect(screen.getByRole('img', { name: /missing letter/ })).toBeTruthy();
    if (p.answer.type !== 'text') throw new Error('not typed');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: p.answer.canonical.toLowerCase() } });
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('a wrong word says which column it breaks', () => {
    const p = findQ(1, /blank/);
    play(p);
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const correctId = p.answer.correct;
    const wrong = p.interaction.choices.find((c) => c.id !== correctId)!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${wrong.text}`) }));
    submit();
    const reason = p.explanation.alternatives.find((x) => x.choiceId === wrong.id)!.reason;
    expect(reason).toMatch(/column \d/);
    expect(screen.getByText(reason, { exact: false })).toBeTruthy();
  });
});
