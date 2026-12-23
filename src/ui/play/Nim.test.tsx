// @vitest-environment jsdom
/**
 * UI tests for take-away games (G1): the heaps picture (labelled, one row
 * per heap with the right count), a typed count of winning moves, and a
 * wrong move whose reason names the opponent’s reply.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { gameNim } from '../../engine/generators/games/nim';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, HeapsVisual, Puzzle } from '../../engine/types';
import { describeHeaps } from '../../engine/games/describe';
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
function findQ(d: Difficulty, q: string): Puzzle {
  for (let k = 0; k < 300; k++) {
    try {
      const p = buildPuzzle(gameNim, `ui-nim-${q}-${d}-${k}`, d);
      if ((p.hidden as { question: string }).question === q) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error(`no ${q} puzzle`);
}

describe('take-away games', () => {
  it('the heaps picture is labelled and draws each heap with its count', () => {
    const p = findQ(2, 'move');
    play(p);
    const v = p.display.blocks.find((b) => b.type === 'visual')!;
    if (v.type !== 'visual' || v.visual.kind !== 'heaps') throw new Error('no heaps');
    const hv = v.visual as HeapsVisual;
    const svg = screen.getByRole('img', { name: describeHeaps(hv) });
    const rows = [...svg.querySelectorAll('[data-heap]')];
    expect(rows.map((r) => Number(r.getAttribute('data-count')))).toEqual(hv.heaps);
    rows.forEach((r, i) => expect(r.querySelectorAll('.hp-item').length).toBe(hv.heaps[i]));
    expect(screen.getByText('Both players play perfectly and know the rules.')).toBeTruthy();
  });

  it('a typed count of winning moves counts', () => {
    const p = findQ(3, 'count');
    play(p);
    if (p.answer.type !== 'number') throw new Error('not a number');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: String(p.answer.value) } });
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('a wrong move says how the opponent replies', () => {
    const p = findQ(2, 'move');
    play(p);
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const correctId = p.answer.correct;
    const wrong = p.interaction.choices.find((c) => c.id !== correctId)!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${wrong.text}`) }));
    submit();
    expect(screen.getByText('Not this time')).toBeTruthy();
    const reason = p.explanation.alternatives.find((x) => x.choiceId === wrong.id)!.reason;
    expect(reason).toMatch(/your opponent can/);
    expect(screen.getByText(reason, { exact: false })).toBeTruthy();
  });
});
