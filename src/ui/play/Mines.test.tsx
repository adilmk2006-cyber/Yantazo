// @vitest-environment jsdom
/**
 * UI tests for the minefield (10.5): keyboard, right-click, held touch and
 * the flag tool, opening from a satisfied number, both ways an attempt ends,
 * and the path shown after a mine.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingMines } from '../../engine/generators/wing/mines';
import { around, countMines, safePresses } from '../../engine/grids/mines';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, Puzzle } from '../../engine/types';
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
const realMatchMedia = window.matchMedia;
// jsdom has no pointer events; this one keeps the position and the kind of pointer
window.PointerEvent ??= class extends MouseEvent {
  pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerType = init.pointerType ?? '';
  }
} as unknown as typeof window.PointerEvent;
beforeEach(() => {
  setStorageBackend(new MapStore());
  window.scrollTo = () => {};
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.matchMedia = realMatchMedia;
});

function field(d: Difficulty, seed = 'ui-mines-0') {
  const p = buildPuzzle(wingMines, seed, d);
  if (p.interaction.type !== 'mines' || p.answer.type !== 'mines') throw new Error('not a minefield');
  const it = p.interaction;
  const mines = p.answer.mines;
  return { p, it, mines, numbers: countMines(it.rows, it.cols, mines), near: around(it.rows, it.cols) };
}
function play(p: Puzzle) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled={true} timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
}
const cells = () => screen.getAllByRole('gridcell');
const label = (i: number) => cells()[i].getAttribute('aria-label')!;
const status = () => document.querySelector('.mines-status[aria-live="polite"]')!.textContent!;
const submit = () => screen.getByRole('button', { name: 'Submit answer' }) as HTMLButtonElement;

describe('the minefield', () => {
  it('is one tab stop with labels, and a whole field can be opened from the keyboard', () => {
    const { p, it: m, mines } = field(1);
    play(p);
    expect(screen.getByRole('grid', { name: `Minefield, ${m.rows} rows by ${m.cols} columns` })).toBeTruthy();
    expect(cells().filter((c) => c.tabIndex === 0)).toHaveLength(1);
    expect(submit().disabled).toBe(true);
    act(() => cells()[0].focus());
    const key = (k: string) => fireEvent.keyDown(document.activeElement!, { key: k });
    for (let i = 0; i < m.rows * m.cols; i++) {
      expect(document.activeElement).toBe(cells()[i]);
      if (mines.includes(i)) {
        key('f');
        if (!submit().disabled) break;
        expect(label(i)).toMatch(/, flag$/);
        key(' '); // a flag protects the cell
        expect(label(i)).toMatch(/, flag$/);
      } else {
        key(i % 2 ? 'Enter' : ' ');
        expect(label(i)).toMatch(/, open, (no mines|\d mines?) around it$/);
      }
      if (!submit().disabled) break;
      if (i % m.cols < m.cols - 1) key('ArrowRight');
      else {
        key('ArrowDown');
        key('Home');
      }
    }
    expect(status()).toBe('Every safe cell is open. Submit your answer.');
    fireEvent.click(submit());
    expect(screen.getByText('Correct!')).toBeTruthy();
    expect(screen.queryByText('What logic allowed')).toBeNull();
  });

  it('a mine ends the attempt, and the result shows what logic allowed', () => {
    const { p, it: m, mines } = field(2);
    play(p);
    fireEvent.click(cells()[mines[0]]);
    expect(label(mines[0])).toMatch(/, mine$/);
    expect(status()).toMatch(/^That was a mine, at row \d+, column \d+\. Submit to see what logic allowed\.$/);
    // the field is closed: another press changes nothing
    const next = cells().findIndex((c) => c.getAttribute('aria-label')!.endsWith(', closed'));
    fireEvent.click(cells()[next]);
    expect(label(next)).toMatch(/, closed$/);
    fireEvent.click(submit());
    expect(screen.getByText('Not this time')).toBeTruthy();
    const path = screen.getByRole('region', { name: 'What logic allowed' });
    expect(within(path).getAllByRole('listitem').length).toBeGreaterThan(0);
    const drawn = within(path).getByRole('img').getAttribute('aria-label')!;
    expect(drawn).toContain('closed, certainly safe');
    expect(drawn).not.toContain('mine that was opened');
    expect(screen.getByRole('img', { name: /mine that was opened/ })).toBeTruthy();
    expect(m.total).toBe(mines.length);
  });

  it('right-click and the flag tool put up flags; the count follows', () => {
    const { p, it: m, mines } = field(1);
    play(p);
    fireEvent.contextMenu(cells()[mines[0]]);
    expect(label(mines[0])).toMatch(/, flag$/);
    expect(status()).toMatch(new RegExp(`^Flag on row \\d, column \\d\\. 1 flag for ${m.total} mines\\.$`));
    fireEvent.click(screen.getByRole('button', { name: 'Place flags' }));
    fireEvent.pointerDown(cells()[mines[1]], { pointerType: 'mouse' });
    fireEvent.click(cells()[mines[1]]);
    expect(document.querySelector('.mines-count')!.textContent).toMatch(new RegExp(`^${m.total} mines, 2 flags placed, \\d+ safe cells to open\\.$`));
    fireEvent.click(cells()[mines[1]]);
    expect(label(mines[1])).toMatch(/, closed$/);
  });

  it('holding a touch flags the cell once, and the click after it does not open it', () => {
    vi.useFakeTimers();
    const { p, mines } = field(1);
    play(p);
    const cell = () => cells()[mines[0]];
    fireEvent.pointerDown(cell(), { pointerType: 'touch', clientX: 10, clientY: 10 });
    act(() => void vi.advanceTimersByTime(500));
    expect(label(mines[0])).toMatch(/, flag$/);
    fireEvent.contextMenu(cell()); // some phones send this as well
    expect(label(mines[0])).toMatch(/, flag$/);
    fireEvent.pointerUp(cell(), { pointerType: 'touch' });
    fireEvent.click(cell());
    expect(label(mines[0])).toMatch(/, flag$/);
    // a finger that moves away is scrolling, not holding
    const other = mines[1];
    fireEvent.pointerDown(cells()[other], { pointerType: 'touch', clientX: 10, clientY: 10 });
    fireEvent.pointerMove(cells()[other], { pointerType: 'touch', clientX: 40, clientY: 10 });
    act(() => void vi.advanceTimersByTime(500));
    expect(label(other)).toMatch(/, closed$/);
  });

  it('a number with all its flags opens its other neighbours', () => {
    const { p, it: m, mines, numbers, near } = field(1);
    const at = m.open.find((i) => numbers[i] > 0 && near[i].some((x) => !m.open.includes(x) && !mines.includes(x)))!;
    play(p);
    fireEvent.click(cells()[at]);
    expect(status()).toBe(`This number needs ${numbers[at]} ${numbers[at] === 1 ? 'flag' : 'flags'} around it before it opens its other neighbours.`);
    for (const x of near[at]) if (mines.includes(x)) fireEvent.contextMenu(cells()[x]);
    fireEvent.click(cells()[at]);
    for (const x of near[at]) if (!mines.includes(x)) expect(label(x)).toMatch(/, open, /);
    expect(near[at].filter((x) => mines.includes(x)).every((x) => /, flag$/.test(label(x)))).toBe(true);
  });

  it('on a phone a wide field starts with bigger cells, a narrow one has no such button', () => {
    window.matchMedia = ((q: string) => ({ matches: q.includes('max-width: 480px'), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    play(field(4).p);
    const zoom = screen.getByRole('button', { name: 'Bigger cells: on' });
    fireEvent.click(zoom);
    expect(screen.getByRole('button', { name: 'Bigger cells: off' })).toBeTruthy();
    cleanup();
    play(field(1).p);
    expect(screen.queryByRole('button', { name: /Bigger cells/ })).toBeNull();
  });

  it('opening the safe cells in any order wins', () => {
    const { p, it: m, mines } = field(3);
    play(p);
    for (const [i] of [...safePresses(m, mines)].reverse()) if (label(i).endsWith(', closed') && submit().disabled) fireEvent.click(cells()[i]);
    fireEvent.click(submit());
    expect(screen.getByText('Correct!')).toBeTruthy();
  });
});
