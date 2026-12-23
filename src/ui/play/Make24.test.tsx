// @vitest-environment jsdom
/**
 * UI tests for make-24 (W16): build a calculation with the keys and see the
 * live line, type one by keyboard (with * and /), get told why a calculation
 * is wrong, and pick the set that cannot make 24.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingMake24 } from '../../engine/generators/wing/make24';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, Puzzle } from '../../engine/types';
import type { GeneratorDef } from '../../engine/generator';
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

function find(def: GeneratorDef, d: Difficulty, mode: string): Puzzle {
  for (let k = 0; k < 200; k++) {
    try {
      const p = buildPuzzle(def, `ui-m24-${d}-${k}`, d);
      if ((p.hidden as { mode: string }).mode === mode) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error(`no ${mode} puzzle`);
}

function play(p: Puzzle) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled={true} timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
}

const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));

describe('make 24', () => {
  it('builds a calculation with the keys; the live line tracks numbers left and the value', () => {
    const p = find(wingMake24, 1, 'make');
    play(p);
    if (p.interaction.type !== 'expression') throw new Error('not an expression');
    const [a, b] = p.interaction.numbers;
    const keys = screen.getByRole('group', { name: 'Build the calculation' });
    fireEvent.click(within(keys).getByRole('button', { name: new RegExp(`^Add ${a}( |$)`) }));
    fireEvent.click(within(keys).getByRole('button', { name: 'Add plus' }));
    fireEvent.click(within(keys).getByRole('button', { name: new RegExp(`^Add ${b}( |$)`) }));
    const box = screen.getByRole('textbox', { name: 'Your calculation' }) as HTMLInputElement;
    expect(box.value).toBe(`${a} + ${b}`);
    const rest = [...p.interaction.numbers];
    rest.splice(rest.indexOf(a), 1);
    rest.splice(rest.indexOf(b), 1);
    expect(screen.getByText(`That makes ${a + b}; still to use: ${rest.join(', ')}.`)).toBeTruthy();
    fireEvent.click(within(keys).getByRole('button', { name: 'Delete the last sign' }));
    expect(box.value).toBe(`${a} +`);
  });

  it('a typed calculation with * and / counts when it is right', () => {
    const p = find(wingMake24, 4, 'make');
    play(p);
    if (p.answer.type !== 'expression') throw new Error('not an expression');
    const typed = p.answer.example.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
    fireEvent.change(screen.getByRole('textbox', { name: 'Your calculation' }), { target: { value: typed } });
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('a wrong calculation is marked wrong and says why', () => {
    const p = find(wingMake24, 2, 'make');
    play(p);
    if (p.interaction.type !== 'expression') throw new Error('not an expression');
    const ns = p.interaction.numbers;
    fireEvent.change(screen.getByRole('textbox', { name: 'Your calculation' }), { target: { value: `${ns[0]} + ${ns[1]}` } });
    expect(screen.getByText(/still to use/)).toBeTruthy();
    submit();
    expect(screen.getByText('Not this time')).toBeTruthy();
    expect(screen.getAllByText(/each once/).length).toBeGreaterThan(0);
  });

  it('“which set cannot make 24?” is a choice with a working for every set that can', () => {
    const p = find(wingMake24, 2, 'cannot');
    play(p);
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const correctId = p.answer.correct;
    const wrong = p.interaction.choices.find((c) => c.id !== correctId)!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${wrong.text}`) }));
    submit();
    const reason = p.explanation.alternatives.find((x) => x.choiceId === wrong.id)!.reason;
    expect(reason).toMatch(/= 24\.$/);
    expect(screen.getByText(reason, { exact: false })).toBeTruthy();
  });
});
