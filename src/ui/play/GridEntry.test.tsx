// @vitest-environment jsdom
/**
 * UI tests for the `grid-entry` interaction (W1 mini sudoku): correct and
 * wrong answers, keyboard-only play, screen-reader labels and announcements,
 * notes / undo / redo / clearing, the conflict aid, and the result view.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingSudoku } from '../../engine/generators/wing/sudoku';
import { wingSkyscrapers } from '../../engine/generators/wing/skyscrapers';
import { wingKenken } from '../../engine/generators/wing/kenken';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, GridEntryInteraction, Puzzle } from '../../engine/types';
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

type H = { variant: string; theme: string; diagonal: boolean };
function find(d: Difficulty, pred: (h: H) => boolean): Puzzle {
  for (let i = 0; i < 400; i++) {
    try {
      const p = buildPuzzle(wingSudoku, `ui-${d}-${i}`, d);
      if (pred(p.hidden as unknown as H)) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no matching sudoku');
}

function play(p: Puzzle, hintsEnabled = true) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled={hintsEnabled} timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
  const area = screen.getByRole('region', { name: 'Your answer' });
  return { area, cells: within(area).getAllByRole('gridcell'), it: p.interaction as GridEntryInteraction, solution: p.answer.type === 'grid-entry' ? p.answer.solution : [] };
}

const keyOf = (it: GridEntryInteraction, s: string) => it.keys[it.symbols.indexOf(s)];
const label = (el: Element) => el.getAttribute('aria-label') ?? '';
const live = (area: HTMLElement) => area.querySelector('.grid-entry [aria-live="polite"]')!.textContent;
const press = (key: string, init: Record<string, unknown> = {}) => fireEvent.keyDown(document.activeElement!, { key, ...init });

describe('grid-entry input', () => {
  it('plays start to finish with the keyboard alone', () => {
    const p = find(1, (h) => h.theme === 'digits');
    const { area, cells, it, solution } = play(p);
    // one tab stop: the first empty cell
    const stops = cells.filter((c) => c.tabIndex === 0);
    expect(stops).toHaveLength(1);
    expect(cells.indexOf(stops[0])).toBe(it.givens.findIndex((g) => g === null));
    expect(within(area).getByRole('grid', { name: `Puzzle grid, ${it.rows} rows by ${it.cols} columns` })).toBeTruthy();
    const submit = screen.getByRole('button', { name: 'Submit answer' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);

    // walk the grid row by row from the top-left cell with arrow keys
    act(() => stops[0].focus());
    press('Home', { ctrlKey: true });
    expect(document.activeElement).toBe(cells[0]);
    let typedOnGiven = false;
    for (let i = 0; i < cells.length; i++) {
      expect(document.activeElement, `focus on cell ${i}`).toBe(cells[i]);
      expect(cells[i].tabIndex).toBe(0);
      if (it.givens[i] === null) press(keyOf(it, solution[i]));
      else if (!typedOnGiven) {
        typedOnGiven = true;
        press(keyOf(it, it.symbols.find((s) => s !== it.givens[i])!));
        expect(live(area)).toMatch(/is a given and cannot change/);
        expect(label(cells[i])).toContain(`given ${it.givens[i]}`);
      }
      if (i % it.cols < it.cols - 1) press('ArrowRight');
      else if (i < cells.length - 1) {
        press('ArrowDown');
        press('Home');
      }
    }
    expect(cells.filter((c) => c.tabIndex === 0)).toHaveLength(1);
    expect(area.querySelector('.grid-entry .input-instruction')!.textContent).toMatch(/Every cell is filled\.$/);
    expect(submit.disabled).toBe(false);
    act(() => submit.focus());
    fireEvent.click(submit);
    expect(screen.getByText('Correct!')).toBeTruthy();
    // result view: the player's grid beside the solution, nothing crossed
    expect(screen.getByText('Your grid')).toBeTruthy();
    expect(screen.getByText('Solution')).toBeTruthy();
    expect(screen.getByText(/all \d+ cells you filled are right/)).toBeTruthy();
  });

  it('a wrong cell gives partial credit and is crossed and named in the result', () => {
    const p = find(1, () => true);
    const { area, cells, it, solution } = play(p);
    const open = it.givens.map((g, i) => (g === null ? i : -1)).filter((i) => i >= 0);
    const bad = open[open.length - 1];
    const wrongSymbol = it.symbols.find((s) => s !== solution[bad])!;
    // pointer play this time: tap the cell, tap a palette button
    for (const i of open) {
      fireEvent.click(cells[i]);
      const s = i === bad ? wrongSymbol : solution[i];
      fireEvent.click(within(area).getByRole('button', { name: new RegExp(`^Enter ${it.symbolNames[it.symbols.indexOf(s)]}( \\(key .\\))?$`) }));
    }
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    expect(screen.getByText('Partly right')).toBeTruthy();
    expect(screen.getByText(`${open.length - 1} of ${open.length} cells correct`)).toBeTruthy();
    const name = `R${Math.floor(bad / it.cols) + 1}C${(bad % it.cols) + 1}`;
    expect(screen.getByText(new RegExp(`1 of ${open.length} cells are wrong or empty \\(${name}\\)`))).toBeTruthy();
    expect(screen.getByText('Your grid (wrong cells crossed)')).toBeTruthy();
    const pictures = [...document.querySelectorAll('.grid-compare svg[role="img"]')];
    expect(pictures).toHaveLength(2);
    expect(label(pictures[0])).toContain(`Wrong cells: ${name}.`);
    expect(label(pictures[1])).not.toContain('Wrong cells');
  });

  it('labels every cell for screen readers and announces each change', () => {
    const p = find(1, (h) => h.theme === 'digits' && h.variant === 'classic');
    const { area, cells, it, solution } = play(p);
    const given = it.givens.findIndex((g) => g !== null);
    const open = it.givens.findIndex((g) => g === null);
    const rc = (i: number) => `Row ${Math.floor(i / it.cols) + 1}, column ${(i % it.cols) + 1}`;
    expect(label(cells[given])).toBe(`${rc(given)}, given ${it.givens[given]}`);
    expect(cells[given].getAttribute('aria-readonly')).toBe('true');
    expect(label(cells[open])).toBe(`${rc(open)}, empty`);
    act(() => cells[open].focus());
    press(keyOf(it, solution[open]));
    expect(label(cells[open])).toBe(`${rc(open)}, ${solution[open]}`);
    expect(live(area)).toBe(`${solution[open]} in ${rc(open).toLowerCase()}.`);
    for (const s of it.symbols) expect(within(area).getByRole('button', { name: `Enter ${s}` }).getAttribute('aria-keyshortcuts')).toBe(s);
  });

  it('names the variant rules and the shape symbols in cell and button labels', () => {
    const parity = find(2, (h) => h.variant === 'parity');
    let { cells, it } = play(parity);
    const even = it.marks!.find((m) => m.style === 'even')!.cells;
    expect(label(cells[even[0]])).toMatch(/, must be even/);
    cleanup();

    const killer = find(4, (h) => h.variant === 'killer');
    ({ cells, it } = play(killer));
    const cage = it.cages![0];
    expect(label(cells[cage.cells[0]])).toMatch(new RegExp(`, cage ${cage.label}`));
    cleanup();

    const diagonal = find(2, (h) => h.variant === 'diagonal');
    ({ cells, it } = play(diagonal));
    expect(label(cells[0])).toMatch(/, on a diagonal/);
    cleanup();

    const gems = find(1, (h) => h.theme === 'gems' && h.variant === 'classic');
    const r = play(gems);
    expect(within(r.area).getByRole('button', { name: 'Enter circle (key 1)' })).toBeTruthy();
    const open = r.it.givens.findIndex((g) => g === null);
    const want = r.solution[open];
    act(() => r.cells[open].focus());
    press(keyOf(r.it, want));
    expect(label(r.cells[open])).toMatch(new RegExp(`, ${want}$`));
    // the drawn symbol is a shape, so its name must come from the label, not from text
    expect(r.cells[open].textContent).toBe('');
  });

  it('notes, undo, redo, erase and clear grid', () => {
    const p = find(1, (h) => h.theme === 'digits');
    const { area, cells, it } = play(p);
    const i = it.givens.findIndex((g) => g === null);
    const base = label(cells[i]);
    const undo = within(area).getByRole('button', { name: 'Undo' }) as HTMLButtonElement;
    const redo = within(area).getByRole('button', { name: 'Redo' }) as HTMLButtonElement;
    expect(undo.disabled && redo.disabled).toBe(true);
    act(() => cells[i].focus());
    press('n');
    expect(live(area)).toMatch(/Notes on/);
    expect(within(area).getByRole('button', { name: 'Notes: on' }).getAttribute('aria-pressed')).toBe('true');
    press('1');
    press('2');
    expect(label(cells[i])).toBe(base.replace('empty', 'empty, notes 1 2'));
    press('1');
    expect(label(cells[i])).toBe(base.replace('empty', 'empty, notes 2'));
    press('N');
    press('3');
    expect(label(cells[i])).toBe(base.replace('empty', '3'));
    press('z', { ctrlKey: true });
    expect(label(cells[i])).toBe(base.replace('empty', 'empty, notes 2'));
    expect(redo.disabled).toBe(false);
    press('y', { ctrlKey: true });
    expect(label(cells[i])).toBe(base.replace('empty', '3'));
    press('Backspace');
    expect(label(cells[i])).toBe(base.replace('empty', 'empty, notes 2'));
    press('Delete');
    expect(label(cells[i])).toBe(base);
    fireEvent.click(undo);
    expect(label(cells[i])).toBe(base.replace('empty', 'empty, notes 2'));
    // clear grid wipes entries back to the givens
    act(() => cells[i].focus());
    press('4');
    fireEvent.click(within(area).getByRole('button', { name: 'Clear grid' }));
    expect(label(cells[i])).toBe(base);
    expect(cells.filter((_, k) => it.givens[k] !== null).every((c) => label(c).includes('given'))).toBe(true);
  });

  it('highlights only rule conflicts already on the board, and starts off when hints are off', () => {
    const p = find(1, (h) => h.theme === 'digits' && h.variant === 'classic');
    let { area, cells, it, solution } = play(p);
    const toggle = () => within(area).getByRole('button', { name: /^Highlight conflicts/ });
    expect(toggle().getAttribute('aria-pressed')).toBe('true');
    // a wrong value that breaks no rule on the board is NOT flagged (no solution information)
    const groups = it.unique!;
    const clash = (i: number, s: string) => groups.some((g) => g.includes(i) && g.some((j) => j !== i && it.givens[j] === s));
    let quiet: [number, string] | null = null;
    for (let i = 0; i < cells.length && !quiet; i++)
      if (it.givens[i] === null) for (const s of it.symbols) if (s !== solution[i] && !clash(i, s)) quiet = [i, s];
    if (quiet) {
      act(() => cells[quiet![0]].focus());
      press(keyOf(it, quiet[1]));
      expect(label(cells[quiet[0]])).not.toMatch(/breaks a rule/);
      press('Backspace');
    }
    // a value repeating a given in its row is flagged on both cells
    const row = Math.floor(it.givens.findIndex((g, k) => g !== null && it.givens.slice(Math.floor(k / it.cols) * it.cols, Math.floor(k / it.cols) * it.cols + it.cols).includes(null)) / it.cols);
    const inRow = Array.from({ length: it.cols }, (_, c) => row * it.cols + c);
    const g = inRow.find((k) => it.givens[k] !== null)!;
    const e = inRow.find((k) => it.givens[k] === null)!;
    act(() => cells[e].focus());
    press(keyOf(it, it.givens[g]!));
    expect(label(cells[e])).toMatch(/breaks a rule$/);
    expect(label(cells[g])).toMatch(/breaks a rule$/);
    expect(within(area).getByText(/cells break a rule \(marked with !\)/)).toBeTruthy();
    cleanup();

    ({ area, cells, it, solution } = play(p, false));
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
    act(() => cells[e].focus());
    press(keyOf(it, it.givens[g]!));
    expect(label(cells[e])).not.toMatch(/breaks a rule/);
    fireEvent.click(toggle());
    expect(label(cells[e])).toMatch(/breaks a rule$/);
  });

  it('skyscrapers: edge cells name their clues, a clue list is read out, and a full line that breaks its clue is flagged', () => {
    let p: Puzzle | null = null;
    for (let i = 0; i < 200 && !p; i++) {
      try {
        const q = buildPuzzle(wingSkyscrapers, `ui-sky-${i}`, 1);
        const e = (q.interaction as GridEntryInteraction).edges!;
        if (e.left.some((x) => x !== null) && !(q.interaction as GridEntryInteraction).givens.some((g) => g !== null)) p = q;
      } catch (e) {
        if (!(e instanceof RejectCandidate)) throw e;
      }
    }
    const { area, cells, it } = play(p!);
    const e = it.edges!;
    const r = e.left.findIndex((x) => x !== null);
    expect(label(cells[r * it.cols])).toContain(`left clue ${e.left[r]}`);
    const top = e.top.findIndex((x) => x !== null);
    if (top >= 0) expect(label(cells[top])).toContain(`top clue ${e.top[top]}`);
    expect(area.querySelector('p.sr-only')!.textContent).toMatch(/^Edge clues — /);
    // fill row r with a Latin-valid order that shows the wrong number of heights from the left
    const want = Number(e.left[r]);
    const orders = [[1, 2, 3, 4], [4, 3, 2, 1], [2, 1, 4, 3], [1, 3, 2, 4], [3, 4, 1, 2]];
    const seen = (o: number[]) => o.filter((h, k) => o.slice(0, k).every((x) => x < h)).length;
    const bad = orders.find((o) => seen(o) !== want)!;
    bad.forEach((h, c) => {
      act(() => cells[r * it.cols + c].focus());
      press(String(h));
    });
    for (let c = 0; c < it.cols; c++) expect(label(cells[r * it.cols + c])).toMatch(/breaks a rule$/);
    // a fitting order is not flagged
    const good = orders.find((o) => seen(o) === want && (e.right[r] === null || seen(o.slice().reverse()) === Number(e.right[r])));
    if (good) {
      good.forEach((h, c) => {
        act(() => cells[r * it.cols + c].focus());
        press(String(h));
      });
      for (let c = 0; c < it.cols; c++) expect(label(cells[r * it.cols + c])).not.toMatch(/breaks a rule/);
    }
  });

  it('KenKen: cells name their cage, and a full cage that misses its target is flagged', () => {
    const p = buildPuzzle(wingKenken, 'ui-ken-1', 2);
    const { cells, it, solution } = play(p);
    const cage = it.cages!.find((c) => c.cells.length === 2 && /[+×]$/.test(c.label))!;
    for (const i of cage.cells) expect(label(cells[i])).toContain(`cage ${cage.label}`);
    // the right numbers: not flagged; a pair that breaks the target (but no row or column) is
    const [a, b] = cage.cells;
    act(() => cells[a].focus());
    press(solution[a]);
    act(() => cells[b].focus());
    press(solution[b]);
    expect(label(cells[a])).not.toMatch(/breaks a rule/);
    const n = it.rows;
    const target = Number(cage.label.slice(0, -1));
    const op = cage.label.slice(-1);
    for (let x = 1; x <= n; x++)
      for (let y = 1; y <= n; y++) {
        if (x === y || (op === '+' ? x + y === target : x * y === target)) continue;
        act(() => cells[a].focus());
        press(String(x));
        act(() => cells[b].focus());
        press(String(y));
        // judged only on this cage: the cells may also clash with others, so look for the cage's own flag on both
        expect(label(cells[a])).toMatch(/breaks a rule$/);
        expect(label(cells[b])).toMatch(/breaks a rule$/);
        return;
      }
  });

  it('revealing shows the solution picture without a player grid', () => {
    const p = find(1, () => true);
    play(p);
    fireEvent.click(screen.getByRole('button', { name: /Reveal answer/ }));
    const confirm = screen.queryByRole('button', { name: 'Reveal' });
    if (confirm) fireEvent.click(confirm);
    expect(screen.getByText('Answer revealed')).toBeTruthy();
    expect(document.querySelector('.grid-compare')).toBeNull();
    const pic = document.querySelector('.answer-visual svg[role="img"]')!;
    expect(label(pic)).toMatch(/^4 by 4 grid\. Row 1: /);
  });
});
