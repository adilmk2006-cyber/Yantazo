// @vitest-environment jsdom
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider, useGame } from './GameContext';
import { PuzzlePlayer } from './play/PuzzlePlayer';
import App from '../App';
import { ScreenBoundary } from './components/ScreenBoundary';
import { GENERATORS } from '../engine/generators';
import { buildPuzzle } from '../engine/registry';
import type { Puzzle } from '../engine/types';
import { RejectCandidate } from '../engine/util';
import { load, setStorageBackend } from '../state/storage';
import type { KeyValueStore } from '../state/storage';
import type { Profile } from '../state/progress';
import { todayString } from '../state/progress';
import { dailyRefs } from '../state/daily';
import { PREFIX } from '../state/storage';
import type { DailyRecord } from '../state/stores';
import { defaultConfig, loadConfig, openWingRooms, saveConfig } from './sessionConfig';
import { generatorsFor } from '../engine/registry';
import { CATEGORY_INFO } from '../engine/types';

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

function firstPuzzle(generator: string, difficulty: 1 | 2 | 3 | 4 = 1, interaction?: Puzzle['interaction']['type']): Puzzle {
  const def = GENERATORS.find((g) => g.id === generator)!;
  for (let i = 0; i < 200; i++) {
    try {
      const p = buildPuzzle(def, `ui-${i}`, difficulty);
      if (!interaction || p.interaction.type === interaction) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error(`no puzzle for ${generator}`);
}

function renderPlayer(puzzle: Puzzle, onNext = vi.fn()) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={puzzle} hintsEnabled timeLimitSec={null} replay={false} mode="endless" onNext={onNext} />
    </GameProvider>,
  );
  return onNext;
}

function radioFor(id: string): HTMLInputElement {
  return screen.getAllByRole('radio').find((r) => (r as HTMLInputElement).value === id) as HTMLInputElement;
}

beforeEach(() => {
  setStorageBackend(new MapStore());
  window.scrollTo = () => {};
});
afterEach(() => cleanup());

describe('puzzle player', () => {
  it('accepts the correct choice, shows the full explanation and records progress', () => {
    const puzzle = firstPuzzle('logic.truth', 2, 'choice');
    const onNext = renderPlayer(puzzle);
    const correct = puzzle.answer.type === 'choice' ? puzzle.answer.correct : '';
    const submit = screen.getByRole('button', { name: /Submit answer/ }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.click(radioFor(correct));
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);

    expect(screen.getByText('Correct!')).toBeTruthy();
    for (const heading of ['Why', 'Step by step', 'Why the alternatives fail', 'Skills practised']) expect(screen.getByRole('heading', { name: heading })).toBeTruthy();
    expect(screen.getByText(puzzle.explanation.answer)).toBeTruthy();

    const profile = load<Profile | null>('profile', null);
    expect(profile?.categories.logic.correct).toBe(1);
    expect(profile?.totalSolved).toBe(1);

    fireEvent.click(screen.getByRole('button', { name: /Next puzzle/ }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('marks a wrong choice and still explains the answer', () => {
    const puzzle = firstPuzzle('logic.implication', 2, 'choice');
    renderPlayer(puzzle);
    const correct = puzzle.answer.type === 'choice' ? puzzle.answer.correct : '';
    const wrong = screen.getAllByRole('radio').find((r) => (r as HTMLInputElement).value !== correct) as HTMLInputElement;
    fireEvent.click(wrong);
    fireEvent.click(screen.getByRole('button', { name: /Submit answer/ }));
    expect(screen.getByText('Not this time')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Step by step' })).toBeTruthy();
    expect(load<Profile | null>('profile', null)?.categories.logic.attempts).toBe(1);
  });

  it('gives progressive hints, one at a time, up to three', () => {
    const puzzle = firstPuzzle('visual.matrix', 2);
    renderPlayer(puzzle);
    fireEvent.click(screen.getByRole('button', { name: /Show a hint/ }));
    expect(screen.getByText(puzzle.hints[0])).toBeTruthy();
    expect(screen.queryByText(puzzle.hints[1])).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Stronger hint/ }));
    fireEvent.click(screen.getByRole('button', { name: /Stronger hint/ }));
    expect(screen.getByText(puzzle.hints[2])).toBeTruthy();
    expect(screen.queryByRole('button', { name: /hint/i })).toBeNull();
  });

  it('asks before revealing, then ends the attempt as not solved', () => {
    const puzzle = firstPuzzle('spatial.rotation', 2, 'choice');
    renderPlayer(puzzle);
    fireEvent.click(screen.getByRole('button', { name: /Reveal answer/ }));
    const dialog = screen.getByRole('alertdialog', { name: 'Confirm reveal' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep trying' }));
    expect(screen.queryByText('Answer revealed')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Reveal answer/ }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Reveal' }));
    expect(screen.getByText('Answer revealed')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Submit answer/ })).toBeNull();
    const stats = load<Profile | null>('profile', null)!.categories.spatial;
    expect(stats.reveals).toBe(1);
    expect(stats.correct).toBe(0);
  });

  it('accepts a typed answer that matches an accepted wording', () => {
    const puzzle = firstPuzzle('riddle.letters', 2, 'text');
    renderPlayer(puzzle);
    const answer = puzzle.answer.type === 'text' ? puzzle.answer.canonical : '';
    fireEvent.change(screen.getByRole('textbox'), { target: { value: `  ${answer.toLowerCase()} ` } });
    fireEvent.click(screen.getByRole('button', { name: /Submit answer/ }));
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('offers self-comparison for unrecognised free text instead of silently failing it', () => {
    const puzzle = firstPuzzle('riddle.whatami', 2, 'text');
    renderPlayer(puzzle);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'qqzz nothing like it' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit answer/ }));
    expect(screen.getByText('Not recognised as an accepted answer')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /It was different/ }));
    expect(screen.getByText('Not this time')).toBeTruthy();
  });

  it('can switch a free-text puzzle to multiple choice', () => {
    const puzzle = firstPuzzle('fluid.equations', 2, 'number');
    renderPlayer(puzzle);
    fireEvent.click(screen.getByRole('button', { name: /multiple choice instead/ }));
    const correct = puzzle.answer.type === 'number' ? puzzle.answer.fallbackCorrect! : '';
    fireEvent.click(radioFor(correct));
    fireEvent.click(screen.getByRole('button', { name: /Submit answer/ }));
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('hides an observation scene after the memorise phase', () => {
    vi.useFakeTimers();
    try {
      const puzzle = firstPuzzle('observation.recall', 1);
      renderPlayer(puzzle);
      expect(screen.getByText(puzzle.display.memorize!.instruction)).toBeTruthy();
      act(() => {
        vi.advanceTimersByTime(puzzle.display.memorize!.exposureMs + 1500);
      });
      expect(screen.queryByText(puzzle.display.memorize!.instruction)).toBeNull();
      expect(screen.getByRole('button', { name: /Submit answer/ })).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the solving clock', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const player = (limit: number | null) => {
    render(
      <GameProvider>
        <PuzzlePlayer puzzle={firstPuzzle('fluid.equations', 1)} hintsEnabled timeLimitSec={limit} replay={false} mode="endless" onNext={() => {}} />
      </GameProvider>,
    );
  };
  const timedOut = () => document.querySelector('.result.tone-timeout') !== null;
  /** The timer ticks four times a second; React may draw after every tick or only after many. */
  const everyTick = (ms: number) => {
    for (let t = 0; t < ms; t += 250) act(() => void vi.advanceTimersByTime(250));
  };
  const allAtOnce = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

  it.each([
    ['drawn after every tick', everyTick],
    ['many ticks drawn together', allAtOnce],
  ])('a 30 second limit is 30 real seconds (%s)', (_, pass) => {
    player(30);
    pass(29_000);
    expect(timedOut()).toBe(false);
    pass(1_250);
    expect(timedOut()).toBe(true);
  });

  it('shows real seconds', () => {
    player(null);
    everyTick(24_000);
    expect(document.querySelector('.player')!.textContent).toContain('0:24');
    allAtOnce(41_000);
    expect(document.querySelector('.player')!.textContent).toContain('1:05');
  });
});

describe('app shell', () => {
  it('renders the home screen with both parts of the game', () => {
    window.location.hash = '#/';
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: /MINDVAULT/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Endless Reasoning/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Murder Mysteries/ })).toBeTruthy();
    expect(screen.getByText(/not an IQ score/)).toBeTruthy();
  });

  it('navigates to the mystery campaign and opens a case', async () => {
    window.location.hash = '#/mysteries';
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: /Murder mysteries/ })).toBeTruthy();
    expect(screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.includes('/mysteries/')).length).toBeGreaterThanOrEqual(6);
    act(() => {
      window.location.hash = '#/mysteries/lighthouse';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(await screen.findByRole('heading', { level: 1, name: /Keeper of Gull Rock/ })).toBeTruthy();
  });

  it('records a wrong first accusation separately, then solves the case', async () => {
    window.location.hash = '#/mysteries/lighthouse';
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: /Keeper of Gull Rock/ });
    fireEvent.click(screen.getByRole('tab', { name: /Accuse/ }));
    const culprits = screen.getByRole('radiogroup', { name: 'Culprit' });
    const pick = (value: string) =>
      fireEvent.click(
        within(culprits)
          .getAllByRole('radio')
          .find((r) => (r as HTMLInputElement).value === value)!,
      );
    const dialogs: string[] = [];
    const accuse = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Make the accusation' }));
      // past the thin-evidence warning, a confirmation dialog names what is at stake
      const d = screen.queryByRole('dialog');
      if (d) {
        dialogs.push(d.textContent ?? '');
        fireEvent.click(within(d).getByRole('button', { name: /^Accuse / }));
      }
    };

    pick(
      within(culprits)
        .getAllByRole('radio')
        .map((r) => (r as HTMLInputElement).value)
        .find((v) => v !== 'silas')!,
    );
    fireEvent.click(screen.getByRole('radio', { name: /brass telescope/ }));
    accuse();
    // Accusing before investigating triggers a warning first.
    expect(screen.getByRole('alert').textContent).toMatch(/interviewed 0 of/);
    accuse();
    expect(dialogs[0]).toMatch(/This is your first accusation in this case/);
    expect(screen.getByRole('heading', { name: /The case collapses/ })).toBeTruthy();

    pick('silas');
    accuse();
    accuse();
    expect(dialogs[1]).toMatch(/first accusation is already recorded/);
    expect(screen.getByRole('heading', { name: /Case solved/ })).toBeTruthy();
    const cases = load<Record<string, { solved: boolean; firstResult: string }>>('cases', {});
    expect(cases.lighthouse.solved).toBe(true);
    expect(cases.lighthouse.firstResult).toBe('incorrect');
    expect(load<Profile | null>('profile', null)?.mysteriesSolved).toBe(1);
  });

  it('starts an endless session from the setup screen', async () => {
    window.location.hash = '#/endless';
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect((screen.getByRole('button', { name: /Start session/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText('Logic & Deduction'));
    fireEvent.click(screen.getByRole('button', { name: /Start session/ }));
    expect(await screen.findByRole('button', { name: /Submit answer|Compare with the solution/ }, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Pause/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Skip/ })).toBeTruthy();
    // pausing hides the puzzle and takes it out of keyboard reach
    const content = document.querySelector('.play-content')!;
    expect(content.hasAttribute('inert')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /Pause/ }));
    expect(content.hasAttribute('inert')).toBe(true);
    fireEvent.click(screen.getAllByRole('button', { name: /Resume/ })[0]);
    expect(content.hasAttribute('inert')).toBe(false);
  });
});

describe('screen error boundary', () => {
  it('shows a recoverable message instead of a blank app, and resets on navigation', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Broken = () => {
      throw new Error('Failed to fetch dynamically imported module: /assets/x.js');
    };
    const { rerender } = render(
      <ScreenBoundary routeKey="mysteries/x">
        <Broken />
      </ScreenBoundary>,
    );
    expect(screen.getByRole('alert').textContent).toMatch(/could not be loaded/);
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy();
    rerender(
      <ScreenBoundary routeKey="">
        <p>home again</p>
      </ScreenBoundary>,
    );
    expect(screen.getByText('home again')).toBeTruthy();
    quiet.mockRestore();
  });
});

describe('daily challenge after an update', () => {
  it('shows a retired puzzle, keeps the stored set, and completes the day without it', () => {
    const today = todayString();
    const refs = dailyRefs(today).map((r, i) => (i === 1 ? { ...r, version: 999 } : r));
    const store = new MapStore();
    const stored: DailyRecord = { date: today, results: [null, null, null, null, null], completed: false, xp: 0, refs };
    store.setItem(`${PREFIX}daily`, JSON.stringify([stored]));
    setStorageBackend(store);
    window.location.hash = '#/daily';
    render(<App />);
    expect(screen.getAllByText('Retired by an update.')).toHaveLength(1);
    // play through: skip every puzzle that can still be played (a puzzle that opens with a
    // memorise phase only offers Skip after "I'm ready")
    for (let guard = 0; guard < 30; guard++) {
      const ready = screen.queryByRole('button', { name: /I’m ready/ });
      if (ready) {
        fireEvent.click(ready);
        continue;
      }
      const skip = screen.queryByRole('button', { name: /Skip/ });
      if (skip) {
        fireEvent.click(skip); // Skip moves straight on to the next daily puzzle
        continue;
      }
      const play = screen.queryAllByRole('button', { name: 'Play' });
      if (!play.length) break;
      fireEvent.click(play[0]);
    }
    const saved = load<DailyRecord[]>('daily', []).find((d) => d.date === today)!;
    expect(saved.refs).toEqual(refs);
    expect(saved.retired).toEqual([1]);
    expect(saved.results.filter(Boolean)).toHaveLength(4);
    expect(saved.completed).toBe(true);
    expect(load<Profile | null>('profile', null)?.daily.streak).toBe(1);
    expect(screen.getByText(/Every remaining puzzle is done today/)).toBeTruthy();
  });
});

describe('Curiosity Wing plumbing', () => {
  it('shows the Wing in navigation and on Home only when a room is open', () => {
    const rooms = openWingRooms();
    window.location.hash = '#/';
    render(<App />);
    const nav = within(screen.getByRole('navigation', { name: 'Main' })).queryAllByRole('link', { name: /Curiosity Wing/ });
    const entrance = document.querySelector('a.entrance-wing');
    expect(nav).toHaveLength(rooms.length ? 1 : 0);
    expect(entrance !== null).toBe(rooms.length > 0);
    cleanup();
    window.location.hash = '#/curiosities';
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'The Curiosity Wing' })).toBeTruthy();
    if (rooms.length) for (const c of rooms) expect(screen.getByText(CATEGORY_INFO[c].name)).toBeTruthy();
    else expect(screen.getByText(/still being built/)).toBeTruthy();
  });

  it('offers a card per open room — illustration, families, keyboard toggle — and starts a session with the chosen rooms', () => {
    const rooms = openWingRooms();
    if (!rooms.length) return;
    window.sessionStorage.clear();
    window.location.hash = '#/curiosities?focus=' + rooms[0];
    render(<App />);
    const cards = rooms.map((c) => screen.getByRole('checkbox', { name: CATEGORY_INFO[c].name }));
    // the focus preset picks just that room
    expect(cards.map((c) => (c as HTMLInputElement).checked)).toEqual(rooms.map((_, i) => i === 0));
    for (const c of rooms) {
      const box = screen.getByRole('checkbox', { name: CATEGORY_INFO[c].name });
      const card = box.closest('label')!;
      // a drawn scene, hidden from screen readers; the description lists the open families
      expect(card.querySelector('svg.room-art')?.getAttribute('aria-hidden')).toBe('true');
      const about = document.getElementById(box.getAttribute('aria-describedby')!)!.textContent!;
      for (const g of generatorsFor(c)) expect(about).toContain(g.family);
    }
    // the selection is said in words, not only by the outline colour
    expect(cards[0].closest('label')!.textContent).toContain('In this session');
    fireEvent.click(cards[1]);
    expect(cards[1].closest('label')!.textContent).toContain('In this session');
    fireEvent.click(cards[0]);
    expect(cards[0].closest('label')!.textContent).toContain('Add this room');
    fireEvent.click(screen.getByRole('button', { name: /Start session/ }));
    expect(loadConfig('wing').categories).toEqual([rooms[1]]);
    expect(window.location.hash).toBe('#/curiosities/play');
  });

  it('shows the room accent and icon in the header of a Wing puzzle', async () => {
    const rooms = openWingRooms();
    if (!rooms.length) return;
    for (const room of rooms) {
      window.sessionStorage.clear();
      saveConfig({ ...defaultConfig('wing'), categories: [room], difficulty: 1 });
      window.location.hash = '#/curiosities/play';
      render(<App />);
      await screen.findByRole('button', { name: /Submit answer|Compare with the solution/ }, { timeout: 5000 });
      const article = document.querySelector('article.player')!;
      // the room's accent comes from its category class; the chip carries its icon and name
      expect(article.classList.contains(`cat-${room}`), room).toBe(true);
      const chip = article.querySelector(`.cat-chip.chip-${room}`)!;
      expect(chip.textContent).toContain(CATEGORY_INFO[room].short);
      expect(chip.querySelector('svg')).not.toBeNull();
      cleanup();
    }
  });

  it('keeps the Endless and Wing session settings apart', () => {
    window.sessionStorage.clear();
    saveConfig({ ...defaultConfig('endless'), categories: ['logic'], hints: false });
    saveConfig({ ...defaultConfig('wing'), difficulty: 4 });
    const endless = loadConfig('endless');
    const wing = loadConfig('wing');
    expect(endless.categories).toEqual(['logic']);
    expect(endless.hints).toBe(false);
    expect(endless.difficulty).toBe('adaptive');
    expect(wing.section).toBe('wing');
    expect(wing.difficulty).toBe(4);
    expect(wing.categories).toEqual(openWingRooms());
    // a Wing config can never smuggle in an Endless category, and vice versa
    window.sessionStorage.setItem('mindvault.wing-config', JSON.stringify({ categories: ['logic', 'visual'] }));
    expect(loadConfig('wing').categories.every((c) => openWingRooms().includes(c))).toBe(true);
  });
});

describe('deck state in the game context', () => {
  it('deals without repeats, stores only seed and position, and resets with the history', () => {
    const dealt: number[] = [];
    let reset: () => void = () => {};
    function Dealer() {
      const game = useGame();
      reset = game.resetHistory;
      return (
        <button type="button" onClick={() => dealt.push(game.decks.draw('test.pool.d1', 6, 1))}>
          deal
        </button>
      );
    }
    render(
      <GameProvider>
        <Dealer />
      </GameProvider>,
    );
    for (let i = 0; i < 6; i++) fireEvent.click(screen.getByRole('button', { name: 'deal' }));
    expect([...dealt].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    const saved = load<Record<string, Record<string, unknown>>>('decks', {});
    expect(Object.keys(saved)).toEqual(['test.pool.d1']);
    expect(Object.keys(saved['test.pool.d1']).sort()).toEqual(['position', 'seed', 'size', 'version']);
    expect(saved['test.pool.d1'].position).toBe(6);
    act(() => reset());
    expect(load<Record<string, unknown>>('decks', { x: 1 })).toEqual({});
  });
});
