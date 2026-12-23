// @vitest-environment jsdom
/**
 * UI tests for word ladders (W17): type rungs and see the letter-change marks,
 * a different valid ladder is accepted, a non-word is named on the result,
 * and the "must" question is a choice with reasons.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingLadder } from '../../engine/generators/wing/ladder';
import { buildPuzzle } from '../../engine/registry';
import { shortestLadders } from '../../engine/codes/ladder';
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
      const p = buildPuzzle(def, `ui-lad-${d}-${k}`, d);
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
const box = (i: number) => screen.getByRole('textbox', { name: new RegExp(`^Word after step ${i}(,|$)`) }) as HTMLInputElement;

describe('word ladders', () => {
  it('typed rungs are marked by how many letters changed (text and symbol, not colour)', () => {
    const p = find(wingLadder, 1, 'build');
    play(p);
    if (p.interaction.type !== 'ladder' || p.answer.type !== 'ladder') throw new Error('not a ladder');
    const ex = p.answer.example;
    fireEvent.change(box(1), { target: { value: ex[1].toUpperCase() } });
    expect(box(1).value).toBe(ex[1]);
    expect(box(1).getAttribute('aria-label')).toBe('Word after step 1, one letter changed');
    expect(screen.getByText('one letter changed')).toBeTruthy();
    fireEvent.change(box(2), { target: { value: p.interaction.to } });
    expect(box(2).getAttribute('aria-label')).toMatch(/letters changed|one letter changed/);
    expect(screen.getByRole('list', { name: `Ladder from ${p.interaction.from.toUpperCase()} to ${p.interaction.to.toUpperCase()}` })).toBeTruthy();
  });

  it('any valid ladder counts — here a different one from the example when there is one', () => {
    let p: Puzzle | null = null;
    for (let k = 0; k < 60 && !p; k++) {
      try {
        const q = buildPuzzle(wingLadder, `ui-lad-many-${k}`, 2);
        if (q.interaction.type === 'ladder' && (q.hidden as { count: number }).count > 1) p = q;
      } catch (e) {
        if (!(e instanceof RejectCandidate)) throw e;
      }
    }
    if (!p || p.interaction.type !== 'ladder' || p.answer.type !== 'ladder') throw new Error('no puzzle');
    const ex = p.answer.example;
    const other = shortestLadders(p.interaction.from, p.interaction.to).find((l) => l.join() !== ex.join())!;
    play(p);
    other.slice(1, -1).forEach((w, i) => fireEvent.change(box(i + 1), { target: { value: w } }));
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('a rung that is not a word is named on the result', () => {
    const p = find(wingLadder, 1, 'build');
    play(p);
    if (p.interaction.type !== 'ladder' || p.answer.type !== 'ladder') throw new Error('not a ladder');
    const ex = p.answer.example;
    const fake = ex[1].slice(0, -1) + 'q';
    fireEvent.change(box(1), { target: { value: fake } });
    ex.slice(2, -1).forEach((w, i) => fireEvent.change(box(i + 2), { target: { value: w } }));
    submit();
    expect(screen.getByText('Not this time')).toBeTruthy();
    expect(screen.getAllByText(new RegExp(`${fake.toUpperCase()} (is not in the word list|→)`)).length).toBeGreaterThan(0);
  });

  it('“which word must every shortest ladder pass?” is a choice whose wrong options say why', () => {
    const p = find(wingLadder, 3, 'must');
    play(p);
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const correctId = p.answer.correct;
    const wrong = p.interaction.choices.find((c) => c.id !== correctId)!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${wrong.text}`) }));
    submit();
    const reason = p.explanation.alternatives.find((x) => x.choiceId === wrong.id)!.reason;
    expect(reason).toMatch(/steps? from/);
    expect(screen.getByText(reason, { exact: false })).toBeTruthy();
  });
});
