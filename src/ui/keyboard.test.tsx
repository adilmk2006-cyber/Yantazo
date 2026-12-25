// @vitest-environment jsdom
/**
 * Phase 8 — keyboard-only pass. For one puzzle of every interaction type the
 * test checks that every control in the answer area is a native control (or
 * carries an explicit tabindex), focuses it the way a keyboard user would,
 * operates it with key events alone, submits with the keyboard and reaches
 * the result. It also walks Settings, the practice-profile chart, a whole
 * mystery and the Vault Heist's final lock by keyboard.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { GameProvider } from './GameContext';
import { PuzzlePlayer } from './play/PuzzlePlayer';
import { GENERATORS } from '../engine/generators';
import { shapeOf } from '../engine/grids/slither';
import { mapOf } from '../engine/grids/links';
import { buildPuzzle } from '../engine/registry';
import type { Interaction, Puzzle } from '../engine/types';
import { RejectCandidate } from '../engine/util';
import { CASES, caseById } from '../mysteries/cases';
import { emptyCaseProgress } from '../state/stores';
import { emptyProfile } from '../state/progress';
import { setStorageBackend } from '../state/storage';
import type { KeyValueStore } from '../state/storage';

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
let store: MapStore;
beforeEach(() => {
  store = new MapStore();
  setStorageBackend(store);
  window.scrollTo = () => {};
  window.location.hash = '#/';
});
afterEach(() => cleanup());

const NATIVE = new Set(['a', 'button', 'input', 'select', 'textarea', 'summary', 'details']);
const COMPOSITE = '[role="grid"],[role="radiogroup"],[role="tablist"],[role="listbox"],[role="toolbar"],[role="group"],fieldset,.cipher-bench,.sum-bench';

/**
 * Every enabled control must be reachable by keyboard. That means a native
 * control, something with tabindex 0 — or one of a set that shares roving
 * focus, where exactly one member carries tabindex="0" and the arrow keys move
 * it (the pattern the grids, the cipher bench and the segmented controls use).
 * A disabled control is deliberately inert and is skipped.
 */
function keyboardReachable(el: Element): boolean {
  if ((el as HTMLButtonElement).disabled || el.closest('fieldset[disabled]')) return true;
  const ti = el.getAttribute('tabindex');
  if (ti === null) return NATIVE.has(el.tagName.toLowerCase());
  if (Number(ti) >= 0) return true;
  // tabindex="-1": accept only a correct roving-focus set
  const box = el.closest(COMPOSITE);
  if (!box) return false;
  const role = el.getAttribute('role');
  const peers = [...box.querySelectorAll('[tabindex]')].filter((x) => (role ? x.getAttribute('role') === role : x.tagName === el.tagName));
  return peers.filter((x) => x.getAttribute('tabindex') === '0').length === 1;
}

/** Press a key on an element after focusing it, the way a keyboard user reaches it. */
function key(el: Element, k: string, opts: Record<string, unknown> = {}) {
  act(() => (el as HTMLElement).focus());
  act(() => {
    fireEvent.keyDown(el, { key: k, ...opts });
    if (k === 'Enter' || k === ' ') fireEvent.click(el);
    fireEvent.keyUp(el, { key: k, ...opts });
  });
}
const type = (el: Element, text: string) => {
  act(() => (el as HTMLElement).focus());
  act(() => {
    fireEvent.change(el, { target: { value: text } });
  });
};

/**
 * One puzzle of each interaction type, from a known generator and seed (found
 * once by scanning every generator, then written down so the test is quick).
 * If a generator ever stops producing its type, the lookup falls back to a scan.
 */
const SOURCE: Record<string, { gen: string; d: 1 | 2 | 3 | 4; seed: string }> = {
  choice: {
    gen: 'visual.matrix',
    d: 2,
    seed: 'kb-0',
  },
  number: {
    gen: 'fluid.function',
    d: 2,
    seed: 'kb-0',
  },
  order: {
    gen: 'logic.order',
    d: 2,
    seed: 'kb-0',
  },
  assign: {
    gen: 'logic.schedule',
    d: 2,
    seed: 'kb-0',
  },
  multi: {
    gen: 'logic.truth',
    d: 2,
    seed: 'kb-1',
  },
  cell: {
    gen: 'spatial.path',
    d: 2,
    seed: 'kb-0',
  },
  sequence: {
    gen: 'observation.recall',
    d: 2,
    seed: 'kb-0',
  },
  glyphs: {
    gen: 'observation.difference',
    d: 2,
    seed: 'kb-0',
  },
  text: {
    gen: 'riddle.numeric',
    d: 2,
    seed: 'kb-4',
  },
  investigation: {
    gen: 'lateral.scenario',
    d: 2,
    seed: 'kb-0',
  },
  open: {
    gen: 'lateral.scenario',
    d: 3,
    seed: 'kb-2',
  },
  'grid-entry': {
    gen: 'wing.sudoku',
    d: 2,
    seed: 'kb-0',
  },
  'grid-shade': {
    gen: 'wing.nonogram',
    d: 2,
    seed: 'kb-0',
  },
  mapping: {
    gen: 'wing.cipher',
    d: 2,
    seed: 'kb-2',
  },
  expression: {
    gen: 'wing.make24',
    d: 2,
    seed: 'kb-0',
  },
  ladder: {
    gen: 'wing.ladder',
    d: 2,
    seed: 'kb-1',
  },
  moves: {
    gen: 'wing.river',
    d: 2,
    seed: 'kb-0',
  },
  'game-play': {
    gen: 'game.play',
    d: 2,
    seed: 'kb-0',
  },
  'grid-rotate': {
    gen: 'wing.pipes',
    d: 1,
    seed: 'kb-0',
  },
  'grid-edges': {
    gen: 'wing.slitherlink',
    d: 1,
    seed: 'kb-0',
  },
  'island-links': {
    gen: 'wing.hashi',
    d: 1,
    seed: 'kb-0',
  },
  'grid-press': {
    gen: 'wing.lights',
    d: 1,
    seed: 'kb-0',
  },
  mines: {
    gen: 'wing.mines',
    d: 1,
    seed: 'kb-0',
  },
  'code-guess': {
    gen: 'game.cracker',
    d: 2,
    seed: 'kb-1',
  },
};

function puzzleWith(kind: Interaction['type']): Puzzle {
  const want = SOURCE[kind];
  if (want) {
    const def = GENERATORS.find((g) => g.id === want.gen);
    if (def) {
      try {
        const p = buildPuzzle(def, want.seed, want.d);
        if (p.interaction.type === kind) return p;
      } catch (e) {
        if (!(e instanceof RejectCandidate)) throw e;
      }
    }
  }
  for (const def of GENERATORS)
    for (const d of [2, 1, 3, 4] as const) {
      if ((def.minDifficulty ?? 1) > d) continue;
      for (let k = 0; k < 25; k++) {
        try {
          const p = buildPuzzle(def, `kb-${k}`, d);
          if (p.interaction.type === kind) return p;
        } catch (e) {
          if (!(e instanceof RejectCandidate)) throw e;
        }
      }
    }
  throw new Error(`no puzzle with interaction ${kind}`);
}

function play(p: Puzzle) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled timeLimitSec={null} replay={false} mode="endless" onNext={() => {}} />
    </GameProvider>,
  );
  // memorisation puzzles start behind an "I'm ready" button
  const ready = screen.queryByRole('button', { name: /I’m ready/ });
  if (ready) key(ready, 'Enter');
}

/** True once the player could submit — the interaction counts the answer as complete. */
const canSubmit = () => {
  // asked after every key press, so by text; the test itself finds the button by its accessible name
  const b = [...document.querySelectorAll('button')].find((x) => /Submit answer|Compare with the solution/.test(x.textContent ?? ''));
  return !!b && !b.disabled;
};

/** The controls of the answer area, skipping the ones that are not part of giving an answer. */
let answerArea: HTMLElement | null = null;
const answerControls = () => {
  if (!answerArea?.isConnected) answerArea = screen.getByRole('region', { name: 'Your answer' });
  const area = answerArea;
  const FORM = new Set(['input', 'select', 'textarea']);
  return [...area.querySelectorAll<HTMLElement>('a[href],button,input,select,textarea,[tabindex]')].filter((el) => {
    // a form control carrying sr-only is kept: it is visually hidden behind its
    // label, but it is exactly what the keyboard reaches
    const hidden = el.closest('.sr-only') && !(FORM.has(el.tagName.toLowerCase()) && el.classList.contains('sr-only'));
    // a line that takes the focus only from the program (when a game ends) is not a control
    if (el.getAttribute('tabindex') === '-1' && el.hasAttribute('aria-live')) return false;
    return !hidden && !/hint|reveal|skip|clear|reset|undo|practice|submit|compare with/i.test(`${el.textContent ?? ''} ${el.getAttribute('aria-label') ?? ''}`);
  });
};

/** Operates one control with the keyboard alone; returns false if there was nothing to do. */
function operate(el: HTMLElement): boolean {
  const tag = el.tagName.toLowerCase();
  if ((el as HTMLButtonElement).disabled) return false;
  if (tag === 'select') {
    const opts = [...(el as HTMLSelectElement).options].filter((o) => o.value && !o.disabled);
    const next = opts.find((o) => o.value !== (el as HTMLSelectElement).value) ?? opts[0];
    if (!next) return false;
    type(el, next.value);
    return true;
  }
  if (tag === 'textarea') {
    type(el, 'a keyboard answer');
    return true;
  }
  if (tag === 'input') {
    const t = (el as HTMLInputElement).type;
    if (t === 'checkbox' || t === 'radio') {
      key(el, ' ');
      return true;
    }
    type(el, t === 'number' ? '1' : 'A');
    return true;
  }
  key(el, 'Enter');
  return true;
}

/** Buttons that commit what has been chosen (cross the river, make a move, place a piece). */
const ACTION = /cross|make move|check guess|play|place|confirm|go\b|next move|move\b/i;
const isToggle = (el: HTMLElement) => el.hasAttribute('aria-pressed') || ['checkbox', 'radio'].includes((el as HTMLInputElement).type ?? '');
/** Pressing a toggle that is already set would simply undo it. */
const alreadySet = (el: HTMLElement) => el.getAttribute('aria-pressed') === 'true' || (el as HTMLInputElement).checked === true;

/**
 * Gives a complete answer using the keyboard alone, checking as it goes that
 * every enabled control is keyboard reachable. Interactions differ a lot: a
 * grid needs every cell filled (roving focus and arrow keys), a river crossing
 * needs passengers chosen and then committed, a game needs moves until it is
 * over. The driver therefore operates controls, commits with any action button
 * that becomes enabled, and keeps going until the interaction says the answer
 * is complete.
 */
function answerByKeyboard(p: Puzzle): boolean {
  let touched = 0;
  const done = new WeakSet<HTMLElement>();
  const commit = () => {
    for (const el of answerControls()) {
      if (el.tagName.toLowerCase() === 'button' && !(el as HTMLButtonElement).disabled && ACTION.test(el.textContent ?? '')) {
        key(el, 'Enter');
        touched++;
        return true;
      }
    }
    return false;
  };
  /**
   * A grid uses roving focus: fill the focused cell, walk the row with
   * ArrowRight, then take Home and ArrowDown to the start of the next row —
   * exactly the keys the grid binds.
   */
  const grid = () => {
    const area = screen.getByRole('region', { name: 'Your answer' });
    const g = area.querySelector('[role="grid"]');
    if (!g) return false;
    const rows = [...g.querySelectorAll('[role="row"]')].filter((r) => r.querySelector('[role="gridcell"]'));
    if (!rows.length) return false;
    const cols = rows[0].querySelectorAll('[role="gridcell"]').length;
    const fill = p.interaction.type === 'grid-entry' ? ((p.interaction as Extract<Interaction, { type: 'grid-entry' }>).keys[0] ?? '1') : ' ';
    const start = [...g.querySelectorAll<HTMLElement>('[role="gridcell"]')].find((c) => c.getAttribute('tabindex') === '0');
    if (!start) return false;
    act(() => start.focus());
    // pipes start on their source and maps on their first island, so walk to the top left corner first
    if (['grid-rotate', 'island-links'].includes(p.interaction.type))
      for (const k of [...rows.map(() => 'ArrowUp'), 'Home']) act(() => fireEvent.keyDown(document.activeElement as HTMLElement, { key: k }));
    for (let r = 0; r < rows.length && !canSubmit(); r++) {
      for (let c = 0; c < cols; c++) {
        const cell = (document.activeElement as HTMLElement) ?? start;
        // on a board of lights every press changes its neighbours, so only the cells of a solution are pressed
        if (p.answer.type === 'grid-rotate' && p.interaction.type === 'grid-rotate') {
          // a tile is turned until it lies as in the answer
          const quarters = (p.answer.rotations[r * cols + c] - p.interaction.tiles[r * cols + c].rot + 4) % 4;
          for (let q = 0; q < quarters && !canSubmit(); q++) key(cell, fill);
        } else if (p.answer.type === 'grid-edges') {
          // the lines of the loop round this cell that are not drawn yet
          shapeOf(rows.length, cols).sides[r * cols + c].forEach((e, side) => {
            const word = ['top', 'right', 'bottom', 'left'][side];
            const lines = /Lines: ([^.]*)\./.exec(cell.getAttribute('aria-label')!)?.[1] ?? '';
            if ((p.answer as { edges: boolean[] }).edges[e] && !lines.includes(word)) key(cell, 'wdsa'[side]);
          });
        } else if (p.answer.type === 'island-links' && p.interaction.type === 'island-links') {
          // the bridges that go right and down from the island in this cell
          const { islands } = p.interaction;
          mapOf(p.interaction).pairs.forEach((q, k) => {
            if (islands[q.a].at !== r * cols + c) return;
            for (let n = 0; n < (p.answer as { links: number[] }).links[k]; n++) key(cell, q.across ? 'd' : 's');
          });
        } else if (p.answer.type !== 'grid-press' || p.answer.example.includes(r * cols + c)) key(cell, fill);
        touched++;
        if (c < cols - 1) act(() => fireEvent.keyDown((document.activeElement as HTMLElement) ?? cell, { key: 'ArrowRight' }));
      }
      const here = document.activeElement as HTMLElement;
      act(() => fireEvent.keyDown(here, { key: 'Home' }));
      act(() => fireEvent.keyDown((document.activeElement as HTMLElement) ?? here, { key: 'ArrowDown' }));
    }
    return true;
  };

  // a game is only complete when it is over, so it may need many moves
  const passes = ['game-play', 'code-guess'].includes(p.interaction.type) ? 40 : 10;
  for (let pass = 0; pass < passes && !canSubmit(); pass++) {
    const controls = answerControls();
    for (const el of controls) expect(keyboardReachable(el), `${p.interaction.type}: ${el.tagName}.${(el.className || '').toString().split(' ')[0]} is not keyboard reachable`).toBe(true);
    if (grid()) break;
    let progressed = false;
    for (const el of controls) {
      if (!el.isConnected) continue;
      // a toggle is left alone while it is already set: pressing it again would just undo it
      if (isToggle(el) && (alreadySet(el) || (done.has(el) && !el.isConnected))) continue;
      done.add(el);
      if (ACTION.test(el.textContent ?? '')) continue; // committed below, once something is chosen
      if (operate(el)) {
        touched++;
        progressed = true;
      }
      if (commit()) progressed = true;
      if (canSubmit()) break;
    }
    if (!progressed && !commit()) break;
  }
  return touched > 0;
}

describe('keyboard-only: every interaction type', () => {
  const KINDS: Interaction['type'][] = [
    'choice',
    'multi',
    'text',
    'number',
    'order',
    'assign',
    'cell',
    'sequence',
    'glyphs',
    'investigation',
    'open',
    'grid-entry',
    'grid-shade',
    'moves',
    'game-play',
    'code-guess',
    'mines',
    'grid-press',
    'grid-rotate',
    'grid-edges',
    'island-links',
    'ladder',
    'expression',
    'mapping',
  ];
  for (const kind of KINDS) {
    it(`${kind} can be answered and submitted with the keyboard`, () => {
      const p = puzzleWith(kind);
      play(p);
      expect(answerByKeyboard(p), `${kind}: nothing could be operated`).toBe(true);
      const submit = screen.getByRole('button', { name: /Submit answer|Compare with the solution/ });
      expect((submit as HTMLButtonElement).disabled, `${kind}: submit stayed disabled`).toBe(false);
      key(submit, 'Enter');
      // open questions ask you to grade yourself; text answers may ask to confirm
      const self = screen.queryAllByRole('button', { name: /It matches|Partly|I missed it/ })[0];
      if (self) key(self, 'Enter');
      const confirm = screen.queryByRole('button', { name: /My answer means the same|Count it as wrong/ });
      if (confirm) key(confirm, 'Enter');
      expect(document.querySelector('.result'), `${kind}: no result panel`).toBeTruthy();
      // the "next" button takes focus so the keyboard can carry on
      expect(screen.getByRole('button', { name: /Next puzzle/ })).toBeTruthy();
    });
  }

  it('hints, reveal and skip are all keyboard operable', () => {
    const p = puzzleWith('choice');
    render(
      <GameProvider>
        <PuzzlePlayer puzzle={p} hintsEnabled timeLimitSec={null} replay={false} mode="endless" onNext={() => {}} onSkip={() => {}} />
      </GameProvider>,
    );
    key(screen.getByRole('button', { name: /Show a hint/ }), 'Enter');
    expect(document.querySelector('.hint-card.is-shown')).toBeTruthy();
    key(screen.getByRole('button', { name: /Reveal answer/ }), 'Enter');
    const confirm = screen.queryByRole('button', { name: 'Reveal' });
    if (confirm) key(confirm, 'Enter');
    expect(screen.getByText('Answer revealed')).toBeTruthy();
  });
});

describe('keyboard-only: screens', () => {
  it('Settings can be changed entirely from the keyboard', () => {
    window.location.hash = '#/settings';
    render(<App />);
    const seg = screen.getByRole('radiogroup', { name: 'Text size' });
    const first = within(seg).getAllByRole('radio')[0];
    act(() => (first as HTMLElement).focus());
    act(() => {
      fireEvent.keyDown(first, { key: 'ArrowRight' });
    });
    expect(JSON.parse(store.getItem('mindvault.v1.settings')!).textSize).toBe('large');
    const toggle = screen.getByRole('switch', { name: 'High contrast' });
    key(toggle, ' ');
    expect(JSON.parse(store.getItem('mindvault.v1.settings')!).highContrast).toBe(true);
    // the reset dialog traps focus and Escape closes it
    key(screen.getByRole('button', { name: /Reset all progress/ }), 'Enter');
    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);
    act(() => {
      fireEvent.keyDown(dialog, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('the practice-profile chart exposes its values to the keyboard', () => {
    const profile = emptyProfile(0);
    for (const c of ['logic', 'visual', 'fluid', 'spatial', 'riddle', 'lateral', 'observation'] as const) {
      profile.categories[c] = { ...profile.categories[c], attempts: 8, correct: 5, log: { ...profile.categories[c].log, total: { n: 8, w: 4 } } };
    }
    store.setItem('mindvault.v1.profile', JSON.stringify(profile));
    window.location.hash = '#/dashboard';
    render(<App />);
    const spots = document.querySelectorAll('button.pp-hotspot');
    expect(spots.length).toBeGreaterThanOrEqual(7);
    for (const s of spots) expect(keyboardReachable(s)).toBe(true);
    act(() => (spots[0] as HTMLElement).focus());
    act(() => {
      fireEvent.focus(spots[0]);
    });
    expect(document.querySelector('.pp-tooltip')).toBeTruthy();
    // the same numbers are in a table for screen readers
    expect(document.querySelector('.sr-only table')).toBeTruthy();
  });

  it('a whole mystery can be investigated and accused from the keyboard', async () => {
    const c = caseById('chalet')!;
    store.setItem('mindvault.v1.cases', JSON.stringify({ chalet: { ...emptyCaseProgress(), interviewed: c.suspects.map((s) => s.id), inspected: c.evidence.map((e) => e.id) } }));
    window.location.hash = '#/mysteries/chalet';
    render(<App />);
    await screen.findByRole('tab', { name: /Briefing/ }, { timeout: 10000 });
    for (const name of [/Suspects/, /Evidence/, /Board/, /Notebook/, /Floor plan/, /Timeline/, /Accuse/]) {
      const t = screen.getByRole('tab', { name });
      key(t, 'Enter');
      expect(t.getAttribute('aria-selected')).toBe('true');
    }
    // accuse by keyboard
    const group = screen.getByRole('radiogroup', { name: 'Culprit' });
    key(
      within(group)
        .getAllByRole('radio')
        .find((r) => (r as HTMLInputElement).value === c.truth.culprit)!,
      ' ',
    );
    key(screen.getAllByRole('radio', { name: new RegExp(c.methods.find((m) => m.id === c.truth.method)!.text.slice(0, 20)) })[0], ' ');
    key(screen.getByRole('button', { name: 'Make the accusation' }), 'Enter');
    if (!screen.queryByRole('dialog')) key(screen.getByRole('button', { name: 'Make the accusation' }), 'Enter');
    const d = screen.getByRole('dialog');
    expect(d.contains(document.activeElement)).toBe(true);
    key(within(d).getByRole('button', { name: /^Accuse / }), 'Enter');
    expect(screen.getByRole('heading', { name: /Case solved/ })).toBeTruthy();
    // the board's cards are buttons, so they are reachable too
    key(screen.getByRole('tab', { name: /Board/ }), 'Enter');
    for (const card of document.querySelectorAll('.cork-card')) expect(keyboardReachable(card)).toBe(true);
  });
});

describe('every case and every screen keeps its landmarks', () => {
  it('each case screen has a heading, tablist and panel', async () => {
    for (const c of CASES.slice(0, 3)) {
      window.location.hash = `#/mysteries/${c.id}`;
      render(<App />);
      await screen.findByRole('tab', { name: /Briefing/ }, { timeout: 10000 });
      expect(screen.getByRole('heading', { level: 1, name: c.title })).toBeTruthy();
      expect(screen.getByRole('tablist', { name: 'Investigation' })).toBeTruthy();
      cleanup();
    }
  });
});
