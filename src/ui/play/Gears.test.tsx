// @vitest-environment jsdom
/**
 * UI tests for gears (W21): the picture is labelled with every gear and
 * link, the driver's direction is written in words, and the answer picture
 * marks every gear's direction (and speed) in words.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingGears } from '../../engine/generators/wing/gears';
import { describeGears } from '../../engine/curios/describe';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, GearsVisual, Puzzle } from '../../engine/types';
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
      const p = buildPuzzle(wingGears, `ui-gear-${d}-${k}`, d);
      if (re.test(p.prompt)) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error(`no puzzle for ${re}`);
}

describe('gears', () => {
  it('the picture names every gear and link, and the driver says which way it turns', () => {
    const p = findQ(2, /Which way does gear/);
    play(p);
    const v = (p.display.blocks[0] as { visual: GearsVisual }).visual;
    const svg = screen.getByRole('img', { name: describeGears(v) });
    expect(svg.querySelectorAll('[data-gear]').length).toBe(v.gears.length);
    expect(svg.querySelector('[data-gear="A"]')!.getAttribute('data-turn')).toBe('cw');
    expect(svg.textContent).toContain('clockwise');
  });

  it('a typed speed counts, and the answer picture writes every gear’s direction and speed', () => {
    const p = findQ(3, /How many turns a minute/);
    play(p);
    if (p.answer.type !== 'number') throw new Error('not a number');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: String(p.answer.value) } });
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
    const ans = p.explanation.answerVisual as GearsVisual;
    const pic = screen.getByRole('img', { name: describeGears(ans) });
    expect(pic.textContent).toContain(`${p.answer.value} a minute`);
  });
});
