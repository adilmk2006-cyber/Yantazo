// @vitest-environment jsdom
/**
 * UI tests for the code lock (10.4): guesses are built from buttons or the
 * number keys, the marks are announced and listed in words, the attempt ends
 * by itself, and the result shows how many codes were left after each guess.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { gameCracker } from '../../engine/generators/games/cracker';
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

function lock(d: Difficulty) {
  for (let k = 0; k < 200; k++) {
    try {
      const p = buildPuzzle(gameCracker, `ui-code-${d}-${k}`, d);
      if (p.interaction.type === 'code-guess' && p.answer.type === 'code-guess') return { p, it: p.interaction, code: p.answer.code, line: p.answer.line };
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no puzzle');
}
function play(p: Puzzle) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled={true} timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
}
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const status = () => document.querySelector('.cg-status[aria-live="polite"]')!.textContent!;
const slots = () => screen.getAllByRole('button', { name: /^Position \d: / }).map((b) => b.getAttribute('aria-label')!.split(': ')[1]);
const guess = (symbols: string[], g: number[]) => {
  g.forEach((s) => fireEvent.click(button(symbols[s])));
  fireEvent.click(button('Check guess'));
};

describe('the code lock', () => {
  it('a good game: marks are announced and listed, the code is accepted, the result counts what was left', () => {
    const { p, it: lk, line } = lock(1);
    play(p);
    expect(status()).toBe(`${lk.limit} guesses left.`);
    expect(button('Check guess').disabled).toBe(true);
    expect(button('Submit answer').disabled).toBe(true);
    line.forEach((g, i) => {
      guess(lk.symbols, g);
      if (i < line.length - 1)
        expect(status()).toMatch(new RegExp(`^Guess ${i + 1}: ${g.map((s) => lk.symbols[s]).join(', ')} earned \\d exact, \\d misplaced\\. ${lk.limit - i - 1} guess(es)? left\\.$`));
    });
    expect(status()).toMatch(new RegExp(`^Cracked in ${line.length} guesses: `));
    const log = within(screen.getByRole('list', { name: 'Your guesses so far' })).getAllByRole('listitem');
    expect(log).toHaveLength(line.length);
    expect(log[0].querySelector('.sr-only')!.textContent).toMatch(/: \d exact, \d misplaced$/);
    // the lock is closed: nothing more can be entered
    expect(screen.queryByRole('button', { name: 'Check guess' })).toBeNull();
    fireEvent.click(button('Submit answer'));
    expect(screen.getByText('Correct!')).toBeTruthy();
    const board = p.explanation.answerVisual!;
    if (board.kind !== 'code-board') throw new Error('no board');
    const mine = screen.getAllByRole('img', { name: /^Guess 1: / })[0].getAttribute('aria-label')!;
    for (const r of board.rows) expect(mine).toContain(`${r.left} ${r.left === 1 ? 'code fits' : 'codes fit'}`);
    expect(screen.getByText('Your guesses, and how many codes still fitted after each')).toBeTruthy();
  });

  it('running out of guesses ends the attempt as wrong, without giving the code away before it is submitted', () => {
    const { p, it: lk, code } = lock(2);
    play(p);
    const wrong = [...code.slice(1), code[0]];
    for (let i = 0; i < lk.limit; i++) {
      expect(button('Submit answer').disabled).toBe(true);
      guess(lk.symbols, wrong);
    }
    expect(status()).toMatch(/No guesses left\. Submit to see the code\.$/);
    fireEvent.click(button('Submit answer'));
    expect(screen.queryByText('Correct!')).toBeNull();
    expect(screen.getByText('Not this time')).toBeTruthy();
    expect(screen.getByText(p.explanation.answer)).toBeTruthy();
  });

  it('works from the number keys and Backspace, and moves on to the next empty position', () => {
    const { p, it: lk, code } = lock(1);
    play(p);
    const bench = document.querySelector('.cg-palette button') as HTMLElement;
    const press = (key: string) => act(() => void fireEvent.keyDown(document.activeElement === document.body ? bench : document.activeElement!, { key }));
    act(() => bench.focus());
    press('1');
    press('2');
    expect(slots().slice(0, 2)).toEqual([lk.symbols[0], lk.symbols[1]]);
    press('Backspace');
    press('Backspace');
    expect(slots().every((s) => s === 'empty')).toBe(true);
    press('9'); // not a symbol of this lock
    expect(slots().every((s) => s === 'empty')).toBe(true);
    for (const s of code) press(String(s + 1));
    expect(slots()).toEqual(code.map((s) => lk.symbols[s]));
    fireEvent.click(button('Check guess'));
    expect(status()).toMatch(/^Cracked in 1 guess: /);
  });

  it('without repeats, a symbol already used cannot be placed again; with repeats it can', () => {
    const a = lock(1);
    play(a.p);
    fireEvent.click(button(a.it.symbols[0]));
    expect(button(a.it.symbols[0]).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button(a.it.symbols[0]));
    expect(slots().filter((s) => s === a.it.symbols[0])).toHaveLength(1);
    // the place can be chosen again and changed
    fireEvent.click(button(/^Position 1: /));
    fireEvent.click(button(a.it.symbols[1]));
    expect(slots()[0]).toBe(a.it.symbols[1]);
    cleanup();
    const b = lock(3);
    play(b.p);
    for (let i = 0; i < b.it.length; i++) fireEvent.click(button(b.it.symbols[0]));
    expect(slots()).toEqual(Array(b.it.length).fill(b.it.symbols[0]));
    expect(button('Check guess').disabled).toBe(false);
  });

  it('keeps the keyboard in the lock after a guess', () => {
    const { p, it: lk, line } = lock(2);
    play(p);
    guess(lk.symbols, line[0]);
    expect(document.activeElement?.closest('.cg-palette')).toBeTruthy();
  });

  it('waits at the outcome after the last guess, whether it was right or the guesses ran out', () => {
    const { p, it: lk, code } = lock(2);
    play(p);
    guess(lk.symbols, code);
    expect(document.activeElement?.className).toBe('cg-status');
    expect(document.activeElement?.textContent).toMatch(/^Cracked in 1 guess: /);
    cleanup();
    play(p);
    for (let i = 0; i < lk.limit; i++) guess(lk.symbols, [...code.slice(1), code[0]]);
    expect(document.activeElement?.className).toBe('cg-status');
    expect(document.activeElement?.textContent).toMatch(/No guesses left/);
  });
});
