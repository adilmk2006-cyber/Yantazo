// @vitest-environment jsdom
/** UI tests for the board of lights (10.6): keyboard, taking presses back, starting again, three states and the result. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingLights } from '../../engine/generators/wing/lights';
import { reachOf } from '../../engine/curios/lights';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, GridPressInteraction, Puzzle } from '../../engine/types';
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
afterEach(cleanup);

function board(d: Difficulty, want: (it: GridPressInteraction) => boolean = () => true) {
  for (let i = 0; i < 200; i++) {
    let p: Puzzle;
    try {
      p = buildPuzzle(wingLights, `ui-lights-${i}`, d);
    } catch (e) {
      if (e instanceof RejectCandidate) continue;
      throw e;
    }
    if (p.interaction.type === 'grid-press' && p.answer.type === 'grid-press' && want(p.interaction)) return { p, it: p.interaction, example: p.answer.example };
  }
  throw new Error('no board');
}
function play(p: Puzzle) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled={true} timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
}
const cells = () => screen.getAllByRole('gridcell');
const labels = () => cells().map((c) => c.getAttribute('aria-label')!);
const status = () => document.querySelector('.lights-status[aria-live="polite"]')!.textContent!;
const submit = () => screen.getByRole('button', { name: 'Submit answer' }) as HTMLButtonElement;
const key = (k: string, more = {}) => fireEvent.keyDown(document.activeElement!, { key: k, ...more });

describe('the board of lights', () => {
  it('is one tab stop with labels, and is solved from the keyboard', () => {
    const { p, it: b, example } = board(1);
    play(p);
    expect(screen.getByRole('grid', { name: `Board of lights, ${b.rows} rows by ${b.cols} columns` })).toBeTruthy();
    expect(cells().filter((c) => c.tabIndex === 0)).toHaveLength(1);
    expect(labels()).toEqual(b.lights.map((v, i) => `Row ${Math.floor(i / b.cols) + 1}, column ${(i % b.cols) + 1}, ${v ? 'on' : 'off'}`));
    act(() => cells()[0].focus());
    example.forEach((cell, k) => {
      key('Home', { ctrlKey: true });
      for (let r = 0; r < Math.floor(cell / b.cols); r++) key('ArrowDown');
      for (let c = 0; c < cell % b.cols; c++) key('ArrowRight');
      expect(document.activeElement).toBe(cells()[cell]);
      expect(submit().disabled).toBe(true);
      // the cells it would switch are outlined
      expect(cells().flatMap((c, i) => (c.classList.contains('is-reach') ? [i] : []))).toEqual(reachOf(b, cell));
      key(k % 2 ? 'Enter' : ' ');
    });
    expect(status()).toContain(`Every light is off. That took ${example.length} presses.`);
    fireEvent.click(submit());
    expect(screen.getByText('Correct!')).toBeTruthy();
    expect(screen.getByText(`Solved in ${example.length} presses (fewest: ${example.length})`)).toBeTruthy();
    expect(screen.getByText('Your presses, on the starting board')).toBeTruthy();
  });

  it('a longer solution counts, and the result says how many presses were needed', () => {
    const { p, example } = board(2);
    play(p);
    for (const c of [...example, 0, 0]) fireEvent.click(cells()[c]);
    fireEvent.click(submit());
    expect(screen.getByText('Correct!')).toBeTruthy();
    expect(screen.getByText(`Solved in ${example.length + 2} presses (fewest: ${example.length})`)).toBeTruthy();
  });

  it('takes presses back one by one and starts again', () => {
    const { p, it: b } = board(1);
    play(p);
    const before = labels();
    const back = () => screen.getByRole('button', { name: 'Take back a press' }) as HTMLButtonElement;
    expect(back().disabled).toBe(true);
    fireEvent.click(cells()[4]);
    const one = labels();
    expect(one[4]).toMatch(/, pressed once$/);
    for (const i of reachOf(b, 4)) expect(one[i].includes(', on')).toBe(b.lights[i] === 0);
    expect(status()).toMatch(/^Pressed row 2, column \d\. \d+ lights? (is|are) still on\.$/);
    fireEvent.click(cells()[4]);
    expect(labels()[4]).toMatch(/, pressed twice$/);
    act(() => cells()[0].focus());
    key('z', { ctrlKey: true });
    expect(labels()).toEqual(one);
    key('Backspace');
    expect(labels()).toEqual(before);
    fireEvent.click(cells()[1]);
    fireEvent.click(cells()[2]);
    fireEvent.click(screen.getByRole('button', { name: 'Start again' }));
    expect(labels()).toEqual(before);
    expect(status()).toMatch(/^Started again\./);
  });

  it('with three states a light goes from off to dim to bright to off, across joined edges too', () => {
    const { p, it: b } = board(4, (x) => x.states === 3);
    play(p);
    const word = (i: number) => /, (off|dim|bright)/.exec(labels()[i])![1];
    const start = b.lights.map((_, i) => word(i));
    expect(start).toEqual(b.lights.map((v) => ['off', 'dim', 'bright'][v]));
    fireEvent.click(cells()[0]);
    for (const i of reachOf(b, 0)) expect(word(i)).toBe(['dim', 'bright', 'off'][b.lights[i]]);
    cleanup();
    const wrapped = board(4, (x) => x.wrap);
    play(wrapped.p);
    fireEvent.click(cells()[0]);
    const changed = labels().flatMap((l, i) => (l.includes(', on') !== !!wrapped.it.lights[i] ? [i] : []));
    expect(changed).toEqual(reachOf(wrapped.it, 0));
    expect(changed).toHaveLength(5);
  });
});
