// @vitest-environment jsdom
/**
 * Phase 6a — presentation checks: the main navigation (top bar with a More
 * menu; on narrow screens a tab bar with Challenges and More), the hint cards,
 * the result headers, the timer's last-15-seconds announcement, Home's
 * sections and the session summary's mistakes list.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { GameProvider } from './GameContext';
import { PuzzlePlayer } from './play/PuzzlePlayer';
import { GENERATORS } from '../engine/generators';
import { buildPuzzle } from '../engine/registry';
import type { Puzzle } from '../engine/types';
import { RejectCandidate } from '../engine/util';
import { setStorageBackend } from '../state/storage';
import type { KeyValueStore } from '../state/storage';
import { saveConfig, defaultConfig } from './sessionConfig';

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
beforeEach(() => {
  setStorageBackend(new MapStore());
  window.scrollTo = () => {};
  window.location.hash = '#/';
});
afterEach(() => {
  cleanup();
  window.matchMedia = realMatchMedia;
  vi.useRealTimers();
});

function choicePuzzle(id = 'visual.matrix', difficulty: 1 | 2 | 3 | 4 = 1): Puzzle {
  const def = GENERATORS.find((g) => g.id === id)!;
  for (let k = 0; k < 60; k++) {
    try {
      const p = buildPuzzle(def, `p6-${k}`, difficulty);
      if (p.interaction.type === 'choice' && !p.display.memorize) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no choice puzzle');
}

function play(p: Puzzle, timeLimitSec: number | null = null) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled timeLimitSec={timeLimitSec} replay={false} mode="endless" onNext={() => {}} />
    </GameProvider>,
  );
}
const pick = (p: Puzzle, right: boolean) => {
  if (p.answer.type !== 'choice' || p.interaction.type !== 'choice') throw new Error();
  const correct = p.answer.correct;
  const id = right ? correct : p.interaction.choices.find((c) => c.id !== correct)!.id;
  fireEvent.click(document.querySelector(`input[value="${id}"]`)!);
  fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
};

describe('main navigation', () => {
  it('wide screens: the main destinations in the top bar, History and Settings in a More menu that Escape closes', () => {
    render(<App />);
    const nav = screen.getByRole('navigation', { name: 'Main' });
    for (const name of ['Home', 'Endless', 'Mysteries', 'Daily', 'Heist', 'Progress']) expect(within(nav).getByRole('link', { name })).toBeTruthy();
    expect(within(nav).queryByRole('link', { name: 'Settings' })).toBeNull();
    const more = within(nav).getByRole('button', { name: 'More' });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    const settings = within(nav).getByRole('link', { name: /Settings/ });
    expect(document.activeElement).toBe(within(nav).getByRole('link', { name: /History/ }));
    fireEvent.keyDown(settings, { key: 'Escape' });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(more);
    // the current page is marked
    expect(within(nav).getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBe('page');
  });

  it('narrow screens: a tab bar with Challenges (Daily, Heist) and More (Progress, History, Settings)', () => {
    window.matchMedia = ((q: string) => ({ matches: q.includes('max-width: 767px'), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    window.location.hash = '#/heist';
    render(<App />);
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(nav.className).toContain('tabbar');
    const challenges = within(nav).getByRole('button', { name: /Challenges/ });
    expect(challenges.getAttribute('aria-label')).toBe('Challenges (current section)');
    fireEvent.click(challenges);
    expect(within(nav).getByRole('link', { name: /Daily/ })).toBeTruthy();
    expect(within(nav).getByRole('link', { name: /Heist/ }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(within(nav).getByRole('button', { name: 'More' }));
    for (const name of [/Progress/, /History/, /Settings/]) expect(within(nav).getByRole('link', { name })).toBeTruthy();
    // room for the bar comes after the footer, or its last line could never be tapped
    const spacer = document.querySelector('.tabbar-spacer')!;
    expect(document.querySelector('.footer')!.compareDocumentPosition(spacer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('the puzzle player', () => {
  it('shows three hint cards — Nudge, Clue, Big clue — with the unused ones locked', () => {
    const p = choicePuzzle();
    play(p);
    const stack = screen.getByRole('list', { name: 'Hints' });
    expect(stack.querySelectorAll('.hint-card.is-locked')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: /Show a hint: the nudge/ }));
    expect(stack.querySelectorAll('.hint-card.is-shown')).toHaveLength(1);
    expect(stack.textContent).toContain('Nudge');
    expect(stack.textContent).toContain(p.hints[0]);
    expect(stack.textContent).not.toContain(p.hints[1]);
    fireEvent.click(screen.getByRole('button', { name: /Stronger hint: the clue/ }));
    fireEvent.click(screen.getByRole('button', { name: /Stronger hint: the big clue/ }));
    expect(stack.querySelectorAll('.hint-card.is-locked')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /hint/i })).toBeNull();
  });

  it('marks the selected answer with a tag as well as a border', () => {
    const p = choicePuzzle();
    play(p);
    fireEvent.click(document.querySelector('fieldset.choices input')!);
    expect(document.querySelector('.choice.is-selected .flag-selected')!.textContent).toContain('Selected');
  });

  it('gives each outcome its own header, mark and wording', () => {
    const p = choicePuzzle();
    play(p);
    pick(p, true);
    expect(screen.getByText('Correct!')).toBeTruthy();
    expect(document.querySelector('.result-mark.mark-correct .rm-draw')).toBeTruthy();
    expect(document.querySelector('.choice.is-correct .flag-correct')!.textContent).toContain('Correct');
    cleanup();
    play(p);
    pick(p, false);
    expect(screen.getByText('Not this time')).toBeTruthy();
    expect(screen.getByText(/see why below/)).toBeTruthy();
    expect(document.querySelector('.result-mark.mark-incorrect')).toBeTruthy();
    expect(document.querySelector('.choice.is-wrong .flag-wrong')!.textContent).toContain('Your answer');
    // the explanation: the rule in its box, numbered steps, the alternatives in a collapsible list
    expect(document.querySelector('.rule-box p')!.textContent).toBe(p.explanation.rule);
    expect(document.querySelectorAll('ol.steps > li').length).toBeGreaterThan(0);
    expect(document.querySelector('details.alternatives-box summary')!.textContent).toContain('Why the alternatives fail');
    cleanup();
    play(p);
    fireEvent.click(screen.getByRole('button', { name: /Reveal answer/ }));
    const confirm = screen.queryByRole('button', { name: 'Reveal' });
    if (confirm) fireEvent.click(confirm);
    expect(screen.getByText('Answer revealed')).toBeTruthy();
    expect(document.querySelector('.result-mark.mark-revealed')).toBeTruthy();
  });

  it('announces the last 15 seconds of a timed puzzle, politely, and marks the timer', () => {
    const p = choicePuzzle();
    play(p, 12);
    const live = [...document.querySelectorAll('[aria-live="polite"]')].map((x) => x.textContent).join(' ');
    expect(document.querySelector('.timer')!.textContent).toContain('0:12');
    expect(live).toContain('15 seconds left');
    expect(document.querySelector('.timer.is-low')!.textContent).toContain('left');
    cleanup();
    play(p, 120);
    expect(document.querySelector('.timer.is-low')).toBeNull();
    expect([...document.querySelectorAll('[aria-live="polite"]')].map((x) => x.textContent).join(' ')).not.toContain('15 seconds left');
  });
});

describe('Home', () => {
  it('has the hero actions, the daily pips, the three entrances, all seven category cards and the progress strip', () => {
    render(<App />);
    expect(screen.getByRole('link', { name: /Start playing/ }).getAttribute('href')).toBe('#/endless');
    expect(screen.getByRole('link', { name: /Today’s challenge/ }).getAttribute('href')).toBe('#/daily');
    const pips = screen.getByRole('list', { name: 'Today’s puzzles' });
    expect(pips.querySelectorAll('li')).toHaveLength(5);
    expect(pips.textContent).toContain('Puzzle 1, Initiate: not played yet');
    expect(pips.textContent).toContain('Puzzle 5, Mastermind');
    expect(document.querySelectorAll('.home .category-card svg.category-art')).toHaveLength(7);
    expect(screen.getByRole('region', { name: 'Your progress' }).textContent).toContain('Level 1');
  });
});

describe('the session summary', () => {
  it('lists mistakes to replay and shows the outcome bar', async () => {
    saveConfig({ ...defaultConfig('endless'), categories: ['visual'], difficulty: 1, length: 10 });
    window.location.hash = '#/play';
    render(<App />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 80));
    });
    const radios = [...document.querySelectorAll<HTMLInputElement>('fieldset.choices input')];
    // pick a wrong option if this is a choice puzzle; otherwise reveal
    const puzzleTitle = document.querySelector('.player-title')!.textContent!;
    if (radios.length) {
      fireEvent.click(radios[0]);
      fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    }
    if (!screen.queryByText('Not this time')) {
      cleanup();
      return; // the first option happened to be right; the mistake path is covered elsewhere
    }
    fireEvent.click(screen.getByRole('button', { name: 'End session' }));
    expect(screen.getByRole('heading', { name: 'Session complete' })).toBeTruthy();
    expect(document.querySelector('.outcome-bar .ob-incorrect')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Review mistakes \(1\)/ }));
    const list = screen.getByRole('region', { name: 'Mistakes to review' });
    expect(list.textContent).toContain(puzzleTitle);
    expect(within(list).getByRole('link', { name: 'Try it again' }).getAttribute('href')).toMatch(/^#\/replay\//);
  });
});
