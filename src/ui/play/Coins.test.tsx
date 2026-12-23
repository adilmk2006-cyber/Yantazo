// @vitest-environment jsdom
/**
 * UI tests for the counterfeit coin (W19): each weighing drawn and written
 * out in words, a right pick, and the balance sandbox in the result — coins
 * moved by buttons, the fake chosen, the outcome announced.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingCoins } from '../../engine/generators/wing/coins';
import { describeScale } from '../../engine/curios/describe';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, Puzzle, ScaleVisual } from '../../engine/types';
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
      const p = buildPuzzle(wingCoins, `ui-coin-${d}-${k}`, d);
      if (re.test(p.prompt)) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error(`no puzzle for ${re}`);
}

describe('counterfeit coin', () => {
  it('each weighing is drawn with its result in words, and the right coin is accepted', () => {
    const p = findQ(2, /These weighings were made/);
    play(p);
    const scales = p.display.blocks.filter((b) => b.type === 'visual').map((b) => (b as { visual: ScaleVisual }).visual);
    for (const v of scales) expect(screen.getByRole('img', { name: describeScale(v) })).toBeTruthy();
    expect(screen.getAllByText(/^(Left pan down|Right pan down|Balanced)$/).length).toBe(scales.length);
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const correctId = p.answer.correct;
    const right = p.interaction.choices.find((c) => c.id === correctId)!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${right.text}`) }));
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('the sandbox moves coins with buttons and announces what the scale does', () => {
    const p = findQ(2, /These weighings were made/);
    play(p);
    fireEvent.click(screen.getByRole('button', { name: /Reveal answer/ }));
    const confirm = screen.queryByRole('button', { name: /^Reveal$|Yes, reveal/ });
    if (confirm) fireEvent.click(confirm);
    const box = screen.getByRole('region', { name: 'Try it on the scale' });
    const fake = p.explanation.sandbox!.fake;
    const other = fake.coin === 1 ? 2 : 1;
    fireEvent.click(within(box).getByRole('button', { name: `Coin ${fake.coin}: off the scale` }));
    expect(within(box).getByRole('button', { name: `Coin ${fake.coin}: on the left pan` })).toBeTruthy();
    for (let i = 0; i < 2; i++) fireEvent.click(within(box).getByRole('button', { name: new RegExp(`^Coin ${other}: `) }));
    expect(within(box).getByRole('button', { name: `Coin ${other}: on the right pan` })).toBeTruthy();
    expect(within(box).getByText(fake.heavy ? 'The left pan goes down.' : 'The right pan goes down.')).toBeTruthy();
    fireEvent.change(within(box).getByRole('combobox', { name: /Fake coin/ }), { target: { value: String(fake.coin === 3 ? 4 : 3) } });
    expect(within(box).getByText('The pans balance.')).toBeTruthy();
  });
});
