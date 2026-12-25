// @vitest-environment jsdom
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { GENERATORS } from '../engine/generators';
import { buildPuzzle } from '../engine/registry';
import type { Puzzle } from '../engine/types';
import { RejectCandidate } from '../engine/util';
import { setStorageBackend } from '../state/storage';
import { GameProvider } from './GameContext';
import { PuzzlePlayer } from './play/PuzzlePlayer';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import type { Scope } from './shortcuts';
import { SCOPES, SHORTCUTS, gridMove, hit, isTyping, keyLabel, setShortcutsOpen } from './shortcuts';

beforeEach(() => {
  const map = new Map<string, string>();
  setStorageBackend({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) });
  window.scrollTo = () => {};
  window.location.hash = '#/';
});
afterEach(() => {
  cleanup();
  act(() => setShortcutsOpen(false));
});

function puzzle(id: string, d: 1 | 2 | 3 | 4, ok: (p: Puzzle) => boolean = () => true): Puzzle {
  const def = GENERATORS.find((g) => g.id === id)!;
  for (let i = 0; i < 200; i++)
    try {
      const p = buildPuzzle(def, `keys-${i}`, d);
      if (ok(p)) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  throw new Error(`no ${id}`);
}
const play = (p: Puzzle) =>
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled timeLimitSec={null} replay={false} mode="endless" onNext={() => {}} />
      <ShortcutsDialog />
    </GameProvider>,
  );
const dialog = () => screen.queryByRole('dialog', { name: 'Keyboard shortcuts' });
const press = (key: string, target: Element | Window = document.body, more = {}) => fireEvent.keyDown(target, { key, bubbles: true, ...more });
const listed = () => [...dialog()!.querySelectorAll('[data-shortcut]')].map((e) => e.getAttribute('data-shortcut'));
const idsOf = (...scopes: Scope[]) => SHORTCUTS.filter((s) => scopes.includes(s.scope)).map((s) => s.id);

describe('the shortcuts dialog', () => {
  it('opens with ? and closes with ?, Escape or the button', () => {
    render(<App />);
    expect(dialog()).toBeNull();
    press('?');
    expect(dialog()).toBeTruthy();
    press('?', dialog()!);
    expect(dialog()).toBeNull();
    press('?');
    press('Escape', dialog()!);
    expect(dialog()).toBeNull();
    press('?');
    fireEvent.click(within(dialog()!).getByRole('button', { name: 'Close' }));
    expect(dialog()).toBeNull();
  });

  it('opens from the footer and from Settings, and closes on leaving the page', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }));
    expect(dialog()).toBeTruthy();
    act(() => {
      window.location.hash = '#/settings';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(dialog()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show shortcuts' }));
    expect(dialog()).toBeTruthy();
  });

  it('lists the global shortcuts, plus exactly those of the parts on screen', () => {
    render(<App />);
    press('?');
    expect(listed()).toEqual(idsOf('global'));
    cleanup();
    const cases: [Puzzle, Scope[]][] = [
      [puzzle('wing.sudoku', 1), ['grid-entry', 'grid', 'grid-edit']],
      [puzzle('wing.nonogram', 1), ['grid-shade', 'grid', 'grid-edit']],
      [puzzle('wing.suspects', 1), ['suspect-grid', 'grid', 'grid-edit']],
      [puzzle('wing.mines', 1), ['mines', 'grid']], // nothing to undo in a minefield
      [puzzle('wing.pipes', 1), ['pipes', 'grid']],
      [puzzle('wing.slitherlink', 1), ['grid-edges', 'grid', 'grid-edit']],
      [puzzle('wing.nurikabe', 1), ['grid-shade', 'grid', 'grid-edit']],
      [puzzle('wing.starbattle', 1), ['grid-shade', 'grid', 'grid-edit']],
      [puzzle('wing.hashi', 1), ['island-links', 'grid', 'grid-edit']],
      [puzzle('wing.lights', 1, (p) => p.interaction.type === 'grid-press'), ['grid-press', 'grid']],
      [puzzle('wing.cryptarithm', 3, (p) => p.interaction.type === 'mapping'), ['sum-bench']],
      [puzzle('wing.cipher', 1, (p) => p.interaction.type === 'mapping'), ['cipher']],
    ];
    for (const [p, scopes] of cases) {
      play(p);
      press('?');
      const got = listed();
      for (const s of ['grid-entry', 'grid-shade', 'suspect-grid', 'mines', 'grid-press', 'pipes', 'grid-edges', 'island-links', 'grid', 'grid-edit', 'sum-bench', 'cipher'] as const) {
        const want = scopes.includes(s);
        for (const id of idsOf(s)) expect(got.includes(id), `${p.generator}: ${id}`).toBe(want);
      }
      for (const id of idsOf('global')) expect(got).toContain(id);
      cleanup();
      act(() => setShortcutsOpen(false));
    }
  });

  it('prints each entry’s own keys and description, with the keys spelled out for screen readers', () => {
    play(puzzle('wing.sudoku', 1));
    press('?');
    const undo = dialog()!.querySelector('[data-shortcut="grid-edit.undo"]')!;
    expect(undo.querySelector('dd')!.textContent).toBe('Undo');
    expect([...undo.querySelectorAll('kbd')].map((k) => k.textContent)).toEqual(['Ctrl', 'Z']);
    expect(undo.querySelector('.sr-only')!.textContent).toBe('Control + Z');
    for (const el of dialog()!.querySelectorAll('[data-shortcut]')) {
      const s = SHORTCUTS.find((x) => x.id === el.getAttribute('data-shortcut'))!;
      expect(el.querySelector('dd')!.textContent).toBe(s.text);
    }
  });

  it('never opens while typing, on top of another dialog, or with a modifier key', () => {
    render(
      <div>
        <App />
        <input aria-label="field" />
        <textarea aria-label="area" />
        <select aria-label="list" />
        <input type="checkbox" aria-label="box" />
      </div>,
    );
    for (const name of ['field', 'area', 'list']) {
      press('?', screen.getByLabelText(name));
      expect(dialog(), name).toBeNull();
    }
    press('?', document.body, { ctrlKey: true });
    expect(dialog()).toBeNull();
    press('?', screen.getByLabelText('box'));
    expect(dialog()).toBeTruthy();
    press('Escape', dialog()!);
    act(() => {
      window.location.hash = '#/settings';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    fireEvent.click(screen.getByRole('button', { name: /Reset all progress/ }));
    press('?', screen.getByRole('dialog'));
    expect(dialog()).toBeNull();
  });

  it('does not fire inside the letter boxes and digit boxes', () => {
    play(puzzle('wing.cryptarithm', 3, (p) => p.interaction.type === 'mapping'));
    const box = document.querySelector('.sum-bench input')!;
    press('?', box);
    expect(dialog()).toBeNull();
    cleanup();
    play(puzzle('wing.cipher', 1, (p) => p.interaction.type === 'mapping'));
    const letters = document.querySelector('.cipher-bench input')!;
    expect(isTyping(letters)).toBe(true);
    press('?', letters);
    expect(dialog()).toBeNull();
  });
});

describe('the registry', () => {
  it('has unique ids that start with their scope, and no key twice in one scope', () => {
    expect(new Set(SHORTCUTS.map((s) => s.id)).size).toBe(SHORTCUTS.length);
    for (const s of SHORTCUTS) {
      expect(s.id.startsWith(`${s.scope}.`)).toBe(true);
      expect(s.scope in SCOPES).toBe(true);
      expect(s.keys.length > 0 || 'typed' in s).toBe(true);
    }
    for (const scope of Object.keys(SCOPES)) {
      const keys = SHORTCUTS.filter((s) => s.scope === scope).flatMap((s) => [...s.keys] as string[]);
      expect(new Set(keys).size, scope).toBe(keys.length);
    }
  });

  it('matches keys the way the grids always did', () => {
    expect(hit({ key: 'F' }, 'grid-shade.fill')).toBe(true);
    expect(hit({ key: 'f', ctrlKey: true }, 'grid-shade.fill')).toBe(false);
    expect(hit({ key: 'z', ctrlKey: true }, 'grid-edit.undo')).toBe(true);
    expect(hit({ key: 'z', metaKey: true }, 'grid-edit.undo')).toBe(true);
    expect(hit({ key: 'Z', ctrlKey: true, shiftKey: true }, 'grid-edit.undo')).toBe(false);
    expect(hit({ key: 'Z', ctrlKey: true, shiftKey: true }, 'grid-edit.redo')).toBe(true);
    expect(hit({ key: 'z' }, 'grid-edit.undo')).toBe(false);
    expect(keyLabel('grid-edit.undo')).toBe('Ctrl+Z');
    // a 3 × 4 grid, from cell 5 (row 2, column 2) and from the corners
    const go = (key: string, cur: number, ctrlKey = false) => gridMove({ key, ctrlKey }, cur, 3, 4);
    expect(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].map((k) => go(k, 5))).toEqual([1, 9, 4, 6, 4, 7]);
    expect(['ArrowUp', 'ArrowLeft'].map((k) => go(k, 0))).toEqual([0, 0]);
    expect(['ArrowDown', 'ArrowRight'].map((k) => go(k, 11))).toEqual([11, 11]);
    expect([go('Home', 5, true), go('End', 5, true), go('a', 5)]).toEqual([0, 11, null]);
  });

  it('is the only place that names a key: no component compares e.key itself', () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
    const bad: string[] = [];
    for (const f of files('src/ui').filter((x) => /\.tsx?$/.test(x) && !/\.test\./.test(x) && !x.endsWith('shortcuts.ts')))
      readFileSync(f, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (/\bkey\s*===\s*['"]/.test(line) && /\be(v|vent)?\.key/.test(line)) bad.push(`${f}:${i + 1}`);
        });
    expect(bad).toEqual([]);
  });

  it('every shortcut that the app handles is used by a component', () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
    const code = files('src/ui')
      .filter((x) => /\.tsx?$/.test(x) && !/\.test\./.test(x))
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n');
    for (const s of SHORTCUTS) if (!('native' in s) && !('typed' in s)) expect(code.includes(`(e, '${s.id}')`), s.id).toBe(true);
  });
});
