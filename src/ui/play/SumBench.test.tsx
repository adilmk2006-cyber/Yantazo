// @vitest-environment jsdom
/**
 * UI tests for cryptarithms (W12): the number question (typed or picked),
 * and the sum workbench (a `mapping` interaction with a sum) — keyboard-only
 * entry with the box moving on by itself, given letters locked, a digit used
 * twice and a leading zero flagged, the column check, clearing, a wrong
 * table with partial credit, and the result view.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingCryptarithm } from '../../engine/generators/wing/cryptarithm';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, MappingInteraction, Puzzle } from '../../engine/types';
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

function puzzle(d: Difficulty, pick: (p: Puzzle) => boolean = () => true): Puzzle {
  for (let k = 0; k < 80; k++) {
    try {
      const p = buildPuzzle(wingCryptarithm, `ui-cry-${d}-${k}`, d);
      if (pick(p)) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no letter sum');
}

function play(p: Puzzle, hintsEnabled = true) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled={hintsEnabled} timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
  return screen.getByRole('region', { name: 'Your answer' });
}

const label = (el: Element) => el.getAttribute('aria-label') ?? '';
const box = (area: HTMLElement, L: string) => within(area).getByRole('textbox', { name: new RegExp(`^Digit for ${L}(,|$)`) }) as HTMLInputElement;
const solution = (p: Puzzle) => (p.answer.type === 'mapping' ? p.answer.solution : {});
const live = (area: HTMLElement) => area.querySelector('.sum-bench [aria-live="polite"]')!.textContent;

describe('number question', () => {
  it('shows the calculation in columns and takes the number typed', () => {
    const p = puzzle(1);
    play(p);
    const pic = document.querySelector('.viz-sum[role="img"]')!;
    expect(label(pic)).toMatch(/^[A-Z]+ (plus|minus|times) [A-Z]+( plus [A-Z]+)? equals [A-Z]+, written in columns\.$/);
    if (p.answer.type !== 'number') throw new Error('not a number question');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: String(p.answer.value) } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    expect(screen.getByText('Correct!')).toBeTruthy();
    // the answer is shown with every letter's digit
    const solved = document.querySelector('.result .viz-sum[role="img"]')!;
    expect(label(solved)).toContain(`(${p.answer.value})`);
  });

  it('a wrong pick from the four says why it is wrong', () => {
    const p = puzzle(2);
    play(p);
    fireEvent.click(screen.getByRole('button', { name: /multiple choice instead/ }));
    if (p.interaction.type !== 'number' || p.answer.type !== 'number') throw new Error('not a number question');
    const correctId = p.answer.fallbackCorrect;
    const wrong = p.interaction.fallback!.find((c) => c.id !== correctId)!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(wrong.text ?? '') }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    expect(screen.getByText('Not this time')).toBeTruthy();
    const reason = p.explanation.alternatives.find((x) => x.choiceId === wrong.id)!.reason;
    expect(screen.getByText(reason, { exact: false })).toBeTruthy();
  });
});

describe('sum workbench', () => {
  it('is filled by keyboard alone: each digit moves on to the next letter', () => {
    const p = puzzle(3);
    const area = play(p);
    const it = p.interaction as MappingInteraction;
    const sol = solution(p);
    const submit = screen.getByRole('button', { name: 'Submit answer' }) as HTMLButtonElement;
    act(() => box(area, it.from[0]).focus());
    for (let i = 0; i < it.from.length; i++) {
      const L = it.from[i];
      expect(document.activeElement).toBe(box(area, L));
      if (box(area, L).readOnly) {
        // a given letter is locked: typing over it only says so
        fireEvent.keyDown(document.activeElement!, { key: '0' });
        expect(live(area)).toBe(`${L} is given: ${it.given![L]}.`);
        fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
        continue;
      }
      expect(submit.disabled).toBe(true);
      fireEvent.keyDown(document.activeElement!, { key: sol[L] });
      expect(box(area, L).value).toBe(sol[L]);
      expect(live(area)).toBe(`${L} = ${sol[L]}.`);
    }
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('flags a digit used twice and a number starting with 0, in words', () => {
    const p = puzzle(3, (q) => {
      const it = q.interaction as MappingInteraction;
      return it.from.filter((L) => !(L in (it.given ?? {}))).length >= 3;
    });
    const area = play(p);
    const it = p.interaction as MappingInteraction;
    const open = it.from.filter((L) => !(L in (it.given ?? {})));
    const takenByGiven = new Set(Object.values(it.given ?? {}));
    const d = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].find((x) => !takenByGiven.has(x))!;
    fireEvent.keyDown(box(area, open[0]), { key: d });
    fireEvent.keyDown(box(area, open[1]), { key: d });
    expect(within(area).getByText(new RegExp(`${d} is used for both ${open[0]} and ${open[1]}: different letters need different digits\\.`))).toBeTruthy();
    expect(label(box(area, open[1]))).toContain(`${d} is also used for ${open[0]}`);
    expect(live(area)).toBe(`${open[1]} = ${d}. ${d} is also given to ${open[0]}.`);
    // the first letter of the result starts a number
    const sum = it.sum!;
    const lead = sum.result[0];
    if (!(lead in (it.given ?? {}))) {
      fireEvent.keyDown(box(area, lead), { key: '0' });
      expect(within(area).getByText(`${lead} starts a number, so it can’t be 0.`)).toBeTruthy();
      expect(label(box(area, lead))).toContain('a number cannot start with 0');
    }
  });

  it('Backspace clears, then steps back; arrows move; Clear all empties the table', () => {
    const p = puzzle(4);
    const area = play(p);
    const it = p.interaction as MappingInteraction;
    const open = it.from.filter((L) => !(L in (it.given ?? {})));
    const a = box(area, open[0]);
    act(() => a.focus());
    fireEvent.keyDown(a, { key: '7' });
    const next = document.activeElement as HTMLInputElement;
    expect(next).not.toBe(a);
    fireEvent.keyDown(next, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(a);
    fireEvent.keyDown(a, { key: 'Backspace' });
    expect(a.value).toBe('');
    expect(live(area)).toBe(`${open[0]} cleared.`);
    fireEvent.keyDown(a, { key: '7' });
    fireEvent.click(within(area).getByRole('button', { name: 'Clear all' }));
    expect(a.value).toBe('');
    expect(live(area)).toBe('Every digit cleared.');
  });

  it('the column check judges each column from the units leftwards, from the board only', () => {
    const p = puzzle(3, (q) => (q.interaction as MappingInteraction).sum!.op === '+');
    const area = play(p);
    const it = p.interaction as MappingInteraction;
    const sol = solution(p);
    const sum = it.sum!;
    const cols = () => [...area.querySelectorAll('ol[aria-label="Columns, from the units leftwards"] li')].map((li) => li.textContent);
    expect(cols()[0]).toBe('units not known yet');
    // the units column's letters, right
    const units = [...new Set([...sum.operands.map((w) => w[w.length - 1]), sum.result[sum.result.length - 1]])];
    for (const L of units) if (!box(area, L).readOnly) fireEvent.keyDown(box(area, L), { key: sol[L] });
    expect(cols()[0]).toBe('units adds up');
    // then one of them wrong
    const L = units.find((x) => !box(area, x).readOnly)!;
    fireEvent.keyDown(box(area, L), { key: String((Number(sol[L]) + 1) % 10) });
    expect(cols()[0]).toBe('units does not add up');
    // switched off, the check goes away
    fireEvent.click(within(area).getByRole('checkbox', { name: 'Check the columns' }));
    expect(cols()).toEqual([]);
  });

  it('starts switched off when hints are off', () => {
    const p = puzzle(3);
    const area = play(p, false);
    expect((within(area).getByRole('checkbox', { name: 'Check the columns' }) as HTMLInputElement).checked).toBe(false);
  });

  it('a wrong table gives partial credit and crosses the wrong digits beside the answer', () => {
    const p = puzzle(4);
    const area = play(p);
    const it = p.interaction as MappingInteraction;
    const sol = solution(p);
    const open = it.from.filter((L) => !(L in (it.given ?? {})));
    // all right except two letters swapped
    const [x, y] = open;
    for (const L of open) fireEvent.keyDown(box(area, L), { key: L === x ? sol[y] : L === y ? sol[x] : sol[L] });
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    expect(screen.getByText('Partly right')).toBeTruthy();
    expect(screen.getByText(`${open.length - 2} of ${open.length} letters right`)).toBeTruthy();
    expect(screen.getByText('Your digits (wrong digits crossed)')).toBeTruthy();
    const pics = [...document.querySelectorAll('.grid-compare .viz-sum[role="img"]')];
    expect(label(pics[0])).toContain(`Wrong: ${[x, y].sort((a, b) => it.from.indexOf(a) - it.from.indexOf(b)).join(', ')}.`);
    expect(label(pics[1])).not.toContain('Wrong:');
  });
});
