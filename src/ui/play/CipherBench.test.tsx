// @vitest-environment jsdom
/**
 * UI tests for the cipher workbench (`mapping` with a bench, W7): solving by
 * keyboard alone through the letter table, typing the message instead,
 * screen-reader labels, roving focus, the clash warning, the Vigenère key
 * row, the shift dial, and the result view after a wrong answer.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingCipher } from '../../engine/generators/wing/cipher';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, MappingInteraction, Puzzle } from '../../engine/types';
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

/** The first puzzle of a mode at a tier. */
function puzzleOf(mode: string, d: Difficulty): Puzzle {
  for (let i = 0; i < 80; i++) {
    try {
      const p = buildPuzzle(wingCipher, `ui-${mode}-${i}`, d);
      if ((p.hidden as { mode: string }).mode === mode) return p;
    } catch {
      // rejected candidate: try the next seed
    }
  }
  throw new Error(`no ${mode} puzzle`);
}

function play(p: Puzzle) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
  const area = screen.getByRole('region', { name: 'Your answer' });
  const cells = within(area).queryAllByRole('textbox', { name: /^Word \d+, \d+(st|nd|rd|th) (letter|symbol): code / });
  return { area, cells };
}

const solution = (p: Puzzle) => (p.answer.type === 'mapping' ? p.answer.solution : {});
const symbolAt = (p: Puzzle, i: number) => (p.interaction as MappingInteraction).bench!.words.flat()[i];
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));

describe('cipher workbench', () => {
  it('solves a Caesar code by keyboard alone: one tab stop, every copy fills, Submit is correct', () => {
    const p = puzzleOf('caesar-known', 1);
    const { cells } = play(p);
    const sol = solution(p);
    expect(cells.length).toBe((p.interaction as MappingInteraction).bench!.words.flat().length);
    expect(cells.filter((c) => c.tabIndex === 0), 'the code text is one tab stop').toHaveLength(1);
    expect(cells[0].getAttribute('aria-label')).toMatch(/^Word 1, 1st letter: code [A-Z]$/);
    // type each cell's letter by key; cells of the same code letter fill together
    cells.forEach((cell, i) => {
      if ((cell as HTMLInputElement).value) return;
      act(() => cell.focus());
      fireEvent.keyDown(cell, { key: sol[symbolAt(p, i)].toLowerCase() });
    });
    cells.forEach((cell, i) => expect((cell as HTMLInputElement).value, `cell ${i}`).toBe(sol[symbolAt(p, i)]));
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('moves with the arrow keys, Home and End, and Backspace clears a letter everywhere', () => {
    const p = puzzleOf('caesar', 2);
    const { cells } = play(p);
    act(() => cells[0].focus());
    fireEvent.keyDown(cells[0], { key: 'ArrowRight' });
    expect(document.activeElement).toBe(cells[1]);
    expect(cells[1].tabIndex).toBe(0);
    expect(cells[0].tabIndex).toBe(-1);
    fireEvent.keyDown(cells[1], { key: 'End' });
    expect(document.activeElement).toBe(cells[cells.length - 1]);
    fireEvent.keyDown(cells[cells.length - 1], { key: 'Home' });
    expect(document.activeElement).toBe(cells[0]);
    // fill the first code letter, then clear it with Backspace (via the input's own change)
    fireEvent.keyDown(cells[0], { key: 'q' });
    const same = cells.filter((_, i) => symbolAt(p, i) === symbolAt(p, 0));
    for (const c of same) expect((c as HTMLInputElement).value).toBe('Q');
    fireEvent.change(cells[0], { target: { value: '' } });
    for (const c of same) expect((c as HTMLInputElement).value).toBe('');
    // Backspace on an empty box steps back
    act(() => cells[2].focus());
    fireEvent.keyDown(cells[2], { key: 'Backspace' });
    expect(document.activeElement).toBe(cells[1]);
  });

  it('keeps given letters fixed and warns, in words, when one letter is used for two code symbols', () => {
    const p = puzzleOf('symbols', 3);
    const { cells } = play(p);
    const it = p.interaction as MappingInteraction;
    const givenIdx = cells.findIndex((c) => / given$/.test(c.getAttribute('aria-label')!));
    expect(givenIdx).toBeGreaterThanOrEqual(0);
    const givenSym = symbolAt(p, givenIdx);
    expect((cells[givenIdx] as HTMLInputElement).value).toBe(it.given![givenSym]);
    expect(cells[givenIdx].getAttribute('aria-label')).toMatch(/: code [a-z ]+, given$/);
    fireEvent.keyDown(cells[givenIdx], { key: 'z' });
    expect((cells[givenIdx] as HTMLInputElement).value).toBe(it.given![givenSym]);
    // give an open symbol the same letter as the given one
    const open = cells.findIndex((_, i) => !(symbolAt(p, i) in it.given!));
    act(() => cells[open].focus());
    fireEvent.keyDown(cells[open], { key: it.given![givenSym].toLowerCase() });
    expect(cells[open].getAttribute('aria-label')).toMatch(/, [A-Z] is also used for another code symbol$/);
    expect(cells[givenIdx].getAttribute('aria-label')).toMatch(/is also used for another code symbol$/);
  });

  it('accepts the typed message instead of the table — any case, with or without spaces', () => {
    const p = puzzleOf('keyword', 3);
    const { area } = play(p);
    const box = within(area).getByRole('textbox', { name: 'Or type the whole message' });
    const plain = p.answer.type === 'mapping' ? p.answer.text!.canonical : '';
    fireEvent.change(box, { target: { value: plain.toLowerCase().replace(/ /g, '') } });
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('shows a wrong table beside the solution, the wrong letters crossed and named', () => {
    const p = puzzleOf('caesar', 2);
    const { cells } = play(p);
    const sol = solution(p);
    const firstSym = symbolAt(p, 0);
    const wrongLetter = sol[firstSym] === 'Z' ? 'Y' : 'Z';
    cells.forEach((cell, i) => {
      if ((cell as HTMLInputElement).value) return;
      act(() => cell.focus());
      fireEvent.keyDown(cell, { key: symbolAt(p, i) === firstSym ? wrongLetter : sol[symbolAt(p, i)] });
    });
    submit();
    expect(screen.queryByText('Correct!')).toBeNull();
    expect(screen.getByText(/the letters below — 1 of \d+ are wrong or empty/)).toBeTruthy();
    const mine = screen.getByText(/Your decoding \(wrong letters crossed\)/).closest('figure')!;
    expect(within(mine).getByRole('img').getAttribute('aria-label')).toContain(`(wrong: ${firstSym})`);
    expect(mine.querySelectorAll('.cv-cell.is-wrong').length).toBe(cells.filter((_, i) => symbolAt(p, i) === firstSym).length);
    expect(screen.getByText('Solution')).toBeTruthy();
  });

  it('Vigenère: the key row decodes the message live, and the right key is correct', () => {
    const p = puzzleOf('vigenere', 4);
    const { area } = play(p);
    const key = (p.hidden as { key: string }).key;
    const boxes = within(area).getAllByRole('textbox', { name: /^Key letter \d$/ });
    expect(boxes).toHaveLength(key.length);
    boxes.forEach((b, i) => fireEvent.change(b, { target: { value: key[i].toLowerCase() } }));
    const plain = p.answer.type === 'mapping' ? p.answer.text!.canonical : '';
    expect(within(area).getByRole('img', { name: `Code text with the key so far: ${plain}` })).toBeTruthy();
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('the shift dial is a keyboard slider that says which letters line up', () => {
    const p = puzzleOf('caesar', 2);
    const { area } = play(p);
    const dial = within(area).getByRole('slider');
    expect(dial.getAttribute('aria-valuenow')).toBe('0');
    act(() => dial.focus());
    fireEvent.keyDown(dial, { key: 'ArrowRight' });
    fireEvent.keyDown(dial, { key: 'ArrowRight' });
    fireEvent.keyDown(dial, { key: 'ArrowRight' });
    expect(dial.getAttribute('aria-valuenow')).toBe('3');
    expect(dial.getAttribute('aria-valuetext')).toBe('Shift 3: code D is plain A, code E is plain B, code F is plain C');
    fireEvent.keyDown(dial, { key: 'ArrowLeft' });
    expect(dial.getAttribute('aria-valuenow')).toBe('2');
    fireEvent.click(within(area).getByRole('button', { name: 'Turn the dial on one place' }));
    expect(dial.getAttribute('aria-valuenow')).toBe('3');
  });
});
