// @vitest-environment jsdom
/**
 * UI tests for Venn diagrams (W24): the diagram names its groups and the
 * asked region, a typed count is accepted, and the answer diagram fills in
 * every region.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingVenn } from '../../engine/generators/wing/venn';
import { describeVenn } from '../../engine/curios/describe';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, Puzzle, VennVisual } from '../../engine/types';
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
      return buildPuzzle(wingVenn, `ui-venn-${d}-${k}`, d);
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no puzzle');
}

describe('Venn diagrams', () => {
  it('names the groups and the asked region; a typed count is accepted and every region is filled in', () => {
    const p = first(3);
    play(p);
    const v = (p.display.blocks[0] as { visual: VennVisual }).visual;
    const svg = screen.getByRole('img', { name: describeVenn(v) });
    expect(svg.getAttribute('aria-label')).toMatch(/asks about/);
    for (const s of v.sets) expect(svg.textContent).toContain(s);
    if (p.answer.type !== 'number') throw new Error('not a number');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: String(p.answer.value) } });
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
    const ans = p.explanation.answerVisual as VennVisual;
    const pic = screen.getByRole('img', { name: describeVenn(ans) });
    expect(pic.querySelectorAll('[data-region]').length).toBe(ans.counts!.length);
  });
});
