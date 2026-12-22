// @vitest-environment jsdom
/**
 * UI tests for the suspect grid (W11, a `grid-shade` interaction with
 * people): keyboard-only play, screen-reader labels and announcements, the
 * person known from the start, pointer play with the tool, undo / redo /
 * clear, a wrong answer with partial credit, and the result view.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingSuspects } from '../../engine/generators/wing/suspects';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, GridShadeInteraction, Puzzle } from '../../engine/types';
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

function puzzle(d: Difficulty, i = 0): Puzzle {
  for (let k = i; k < i + 50; k++) {
    try {
      return buildPuzzle(wingSuspects, `ui-sus-${d}-${k}`, d);
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no suspect grid');
}

function play(p: Puzzle) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled={true} timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
  const area = screen.getByRole('region', { name: 'Your answer' });
  const it = p.interaction as GridShadeInteraction;
  const solution = p.answer.type === 'grid-shade' ? p.answer.solution : [];
  const start = it.fixed!.findIndex((m) => m !== null);
  return { area, cards: within(area).getAllByRole('gridcell'), it, solution, start };
}

const label = (el: Element) => el.getAttribute('aria-label') ?? '';
const press = (key: string, init: Record<string, unknown> = {}) => fireEvent.keyDown(document.activeElement!, { key, ...init });
const live = (area: HTMLElement) => area.querySelector('.suspect-grid [aria-live="polite"]')!.textContent;

describe('suspect grid', () => {
  it('plays start to finish with the keyboard alone', () => {
    const p = puzzle(1);
    const { area, cards, it, solution, start } = play(p);
    expect(within(area).getByRole('grid', { name: `The people, ${it.rows} rows by ${it.cols} columns` })).toBeTruthy();
    expect(cards.filter((c) => c.tabIndex === 0)).toHaveLength(1);
    const submit = screen.getByRole('button', { name: 'Submit answer' }) as HTMLButtonElement;
    act(() => cards[0].focus());
    for (let i = 0; i < cards.length; i++) {
      expect(document.activeElement).toBe(cards[i]);
      // the answer can't be sent until everyone is marked
      expect(submit.disabled).toBe(true);
      if (i !== start) {
        press(solution[i] ? 'c' : 'i');
        expect(label(cards[i])).toMatch(solution[i] ? /Marked criminal\.$/ : /Marked innocent\.$/);
      }
      if (i % it.cols < it.cols - 1) press('ArrowRight');
      else if (i < cards.length - 1) {
        press('ArrowDown');
        press('Home');
      }
    }
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    expect(screen.getByText('Correct!')).toBeTruthy();
    expect(screen.getByText(p.explanation.answer)).toBeTruthy();
    // the answer is shown as labelled cards
    const answer = document.querySelector('.viz-persons[role="img"]')!;
    expect(label(answer)).toMatch(new RegExp(`^${it.rows} by ${it.cols} grid of people\\. Row 1: `));
    expect(label(answer)).not.toContain('(wrong)');
  });

  it('labels each card with name, job, clue and mark, and announces changes', () => {
    const p = puzzle(2);
    const { area, cards, it, start } = play(p);
    const i = start === 0 ? 1 : 0;
    const x = it.people![i];
    const says = x.clue ? `Says: “${x.clue}”` : 'Says nothing.';
    expect(label(cards[i])).toBe(`Row 1, column ${i + 1}: ${x.name}, ${x.job}. ${says} Not marked yet.`);
    act(() => cards[i].focus());
    press('c');
    expect(label(cards[i])).toBe(`Row 1, column ${i + 1}: ${x.name}, ${x.job}. ${says} Marked criminal.`);
    expect(live(area)).toBe(`${x.name}: criminal.`);
    press('c');
    expect(label(cards[i])).toMatch(/Not marked yet\.$/);
    expect(live(area)).toBe(`${x.name}: not marked.`);
    press('i');
    expect(label(cards[i])).toMatch(/Marked innocent\.$/);
    press('Backspace');
    expect(label(cards[i])).toMatch(/Not marked yet\.$/);
    // the instructions say how many are marked
    expect(within(area).getByText(/0 criminals, 1 innocent, \d+ not marked\./)).toBeTruthy();
  });

  it('the person known from the start is shown and locked', () => {
    const p = puzzle(3);
    const { area, cards, it, start } = play(p);
    const known = it.fixed![start] === 'on' ? 'criminal' : 'innocent';
    expect(label(cards[start])).toMatch(new RegExp(`Known to be ${known}\\.$`));
    expect(cards[start].getAttribute('aria-readonly')).toBe('true');
    expect(cards[start].textContent).toContain(`Known ${known}`);
    act(() => cards[start].focus());
    press(known === 'criminal' ? 'i' : 'c');
    press('Backspace');
    expect(label(cards[start])).toMatch(new RegExp(`Known to be ${known}\\.$`));
    expect(live(area)).toBe(`${it.people![start].name} is already known to be ${known}.`);
  });

  it('taps use the chosen tool; a second tap clears; undo, redo and clear all', () => {
    const p = puzzle(1, 2);
    const { area, cards, start } = play(p);
    const a = start === 0 ? 1 : 0;
    const b = start === 2 ? 3 : 2;
    fireEvent.click(cards[a]);
    expect(label(cards[a])).toMatch(/Marked criminal\.$/);
    fireEvent.click(within(area).getByRole('radio', { name: 'Innocent' }));
    fireEvent.click(cards[b]);
    expect(label(cards[b])).toMatch(/Marked innocent\.$/);
    fireEvent.click(cards[b]);
    expect(label(cards[b])).toMatch(/Not marked yet\.$/);
    fireEvent.click(within(area).getByRole('button', { name: 'Undo' }));
    expect(label(cards[b])).toMatch(/Marked innocent\.$/);
    fireEvent.click(within(area).getByRole('button', { name: 'Redo' }));
    expect(label(cards[b])).toMatch(/Not marked yet\.$/);
    act(() => cards[b].focus());
    press('c');
    press('z', { ctrlKey: true });
    expect(label(cards[b])).toMatch(/Not marked yet\.$/);
    press('y', { ctrlKey: true });
    expect(label(cards[b])).toMatch(/Marked criminal\.$/);
    fireEvent.click(within(area).getByRole('button', { name: 'Clear all' }));
    expect(label(cards[a])).toMatch(/Not marked yet\.$/);
    expect(label(cards[b])).toMatch(/Not marked yet\.$/);
    expect(label(cards[start])).toMatch(/Known to be/);
  });

  it('focus moves the highlighted clue and outlines the neighbours (diagonals included)', () => {
    const p = puzzle(2, 1);
    const { area, cards, it } = play(p);
    const centre = it.cols + 1; // row 2, column 2: eight neighbours
    act(() => cards[centre].focus());
    expect([...area.querySelectorAll('.sg-card.is-near')]).toHaveLength(8);
    const x = it.people![centre];
    expect(area.querySelector('.sg-selected')!.textContent).toBe(`${x.name} (${x.job}) ${x.clue ? `says “${x.clue}”` : 'says nothing.'}`);
    act(() => cards[0].focus());
    expect([...area.querySelectorAll('.sg-card.is-near')]).toHaveLength(3);
    // a click on a clue in the list moves to that person's card
    const speakers = it.people!.map((y, i) => (y.clue ? i : -1)).filter((i) => i >= 0);
    const last = speakers[speakers.length - 1];
    fireEvent.click(within(area).getByRole('list', { name: 'What everyone says' }).querySelectorAll('li')[speakers.length - 1]);
    expect(document.activeElement).toBe(cards[last]);
  });

  it('a wrong answer gives partial credit over the people to mark, and crosses the wrong marks in the result', () => {
    const p = puzzle(1, 4);
    const { cards, solution, start, it } = play(p);
    // everyone right except the first criminal the player had to find, marked innocent
    const wrong = solution.findIndex((c, i) => c && i !== start);
    solution.forEach((c, i) => {
      if (i === start) return;
      act(() => cards[i].focus());
      press(i === wrong ? 'i' : c ? 'c' : 'i');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    const open = solution.length - 1;
    expect(screen.getByText('Partly right')).toBeTruthy();
    expect(screen.getByText(`${open - 1} of ${open} people right`)).toBeTruthy();
    expect(screen.getByText('Your marks (wrong marks crossed)')).toBeTruthy();
    const pics = [...document.querySelectorAll('.grid-compare [role="img"]')];
    const name = it.people![wrong].name;
    expect(label(pics[0])).toContain(`${name} (${it.people![wrong].job}), innocent (wrong)`);
    expect(label(pics[1])).toContain(`${name} (${it.people![wrong].job}), criminal;`.replace(/;$/, ''));
    expect(screen.getByText(new RegExp(`1 of ${open} are marked wrongly \\(${name}\\), each marked with a cross\\.`))).toBeTruthy();
  });
});
