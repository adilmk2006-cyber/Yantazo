// @vitest-environment jsdom
/** Mistake reviews in the UI (Phase 9.6): from a miss to a due card on Home, a round of reviews, the toggle, a retired generator and the Progress section. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../../App';
import { buildPuzzle, getGenerator } from '../../engine/registry';
import type { Puzzle } from '../../engine/types';
import { dayNumber } from '../../state/dates';
import type { Profile } from '../../state/progress';
import type { ReviewDeck, ReviewItem } from '../../state/review';
import { puzzleCode } from '../../state/share';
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
let store: MapStore;
const put = (k: string, v: unknown) => store.setItem(`mindvault.v1.${k}`, JSON.stringify(v));
const get = <T,>(k: string) => JSON.parse(store.getItem(`mindvault.v1.${k}`) ?? 'null') as T;
beforeEach(() => {
  store = new MapStore();
  setStorageBackend(store);
  window.scrollTo = () => {};
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
/** Waits for the next screen, and for the spinner to go when a review puzzle is being looked for. */
const settle = async () => {
  await act(async () => void (await new Promise((r) => setTimeout(r, 60))));
  await waitFor(() => expect(document.querySelector('.generating')).toBeNull(), { timeout: 5000 });
};
const open = async (hash: string) => {
  cleanup();
  window.location.hash = hash;
  render(<App />);
  await settle();
};
const click = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole('button', { name })));
const reveal = async () => {
  await click(/Reveal answer/);
  await click('Reveal');
};
const today = dayNumber();
const puzzle = (): Puzzle => {
  for (let i = 0; ; i++) {
    try {
      return buildPuzzle(getGenerator('visual.matrix')!, `rv${i}`, 1);
    } catch {
      /* rejected candidate */
    }
  }
};
const item = (over: Partial<ReviewItem> = {}): ReviewItem => {
  const p = puzzle();
  return { generator: p.generator, structure: p.fingerprint.structure, category: p.category, difficulty: 1, due: today, step: 1, seen: p.fingerprint.key, ...over };
};

/** Solves the puzzle on screen by reading which one it is from the recorded history. */
async function solve() {
  const last = get<{ g: string; d: 1 | 2 | 3 | 4; seed: string }[]>('history').at(-1)!;
  const p = buildPuzzle(getGenerator(last.g)!, last.seed, last.d);
  const right = p.answer.type === 'choice' ? p.answer.correct : '';
  await act(async () => void fireEvent.click(screen.getAllByRole('radio').find((r) => (r as HTMLInputElement).value === right)!));
  await click(/Submit answer/);
}

describe('from a mistake to a review', () => {
  it('a revealed first attempt goes in the deck; its replay and a skip do not', async () => {
    const p = puzzle();
    await open(`#/p/${puzzleCode(p)}`);
    await reveal();
    const deck = get<ReviewDeck>('review');
    expect(deck.items).toMatchObject([{ generator: 'visual.matrix', structure: p.fingerprint.structure, due: today + 1, step: 1, seen: p.fingerprint.key }]);
    await open(`#/p/${puzzleCode(p)}`); // now a replay
    await reveal();
    expect(get<ReviewDeck>('review')).toEqual(deck);
    await open('#/');
    expect(screen.queryByText(/Review \(/)).toBeNull(); // not due before tomorrow
    expect(screen.getByText(/Try again:/)).toBeTruthy();
  });
  it('with the setting off nothing is added or offered, and the deck is kept', async () => {
    put('settings', { reviewMistakes: false });
    put('review', { items: [item()], mastered: 2 });
    await open(`#/p/${puzzleCode(puzzle())}`);
    await reveal();
    expect(get<ReviewDeck>('review').items).toHaveLength(1);
    expect(get<ReviewDeck>('review').items[0].due).toBe(today);
    await open('#/');
    expect(screen.queryByText(/Review \(/)).toBeNull();
    await open('#/review');
    expect(screen.getByText(/turned off in Settings/)).toBeTruthy();
    await open('#/settings');
    fireEvent.click(screen.getByRole('switch', { name: /Bring back puzzles I got wrong/ }));
    await open('#/');
    expect(screen.getByText('Review (1 due)')).toBeTruthy();
  });
});

describe('a round of reviews', () => {
  it('plays each due item as a new puzzle, says when it returns, and replaces "Try again" on Home', async () => {
    // the review draws its puzzles from a random seed, and about one seed in ten finds nothing of the same structure
    vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation((a) => {
      (a as Uint8Array).fill(5);
      return a;
    });
    put('review', {
      items: [item(), item({ generator: 'logic.implication', structure: 'gone', category: 'logic', due: today - 3, step: 3 }), item({ structure: 'later', due: today + 5 })],
      mastered: 0,
    });
    await open('#/');
    expect(screen.queryByText(/Try again:/)).toBeNull();
    fireEvent.click(screen.getByText('Review (2 due)'));
    await settle();
    expect(screen.getByText('Puzzle 1 of 2')).toBeTruthy();
    expect(screen.getByText(/A similar puzzle · third review/)).toBeTruthy(); // longest waiting first; no such structure any more
    await reveal();
    expect(screen.getByText('It comes back tomorrow.')).toBeTruthy();
    await click(/Next review/);
    await settle();
    expect(screen.getByText(/A new puzzle of a kind you missed · first review/)).toBeTruthy();
    await solve();
    expect(screen.getByText('It comes back in 3 days.')).toBeTruthy();
    const deck = get<ReviewDeck>('review');
    expect(deck.items).toHaveLength(3); // the missed review updated its own item and added no other
    expect(deck.items.map((i) => [i.step, i.due - today])).toEqual([
      [2, 3],
      [1, 1],
      [1, 5],
    ]);
    const p = get<Profile>('profile');
    expect(p.categories.visual).toMatchObject({ attempts: 1, correct: 1 });
    expect(p.xp).toBe(10); // normal XP for the first tier
    await click(/Finish the review/);
    expect(screen.getByRole('heading', { level: 1, name: 'Review done' })).toBeTruthy();
    expect(screen.getByText('1 of 2 solved.')).toBeTruthy();
    expect(document.body.textContent).toContain('3 puzzles are in your deck');
  });
  it('the last step masters it', async () => {
    put('review', { items: [item({ step: 4 })], mastered: 6 });
    await open('#/review');
    await solve();
    expect(screen.getByText(/^Mastered:/)).toBeTruthy();
    expect(get<ReviewDeck>('review')).toEqual({ items: [], mastered: 7 });
    await open('#/dashboard');
    const section = screen.getByRole('region', { name: 'Mistake review' });
    expect(within(section).getByText('Mistakes mastered').nextElementSibling!.textContent).toBe('7');
    expect(within(section).queryByRole('link')).toBeNull();
  });
  it('skipping leaves it due and moves on; a retired generator is dropped', async () => {
    put('review', { items: [item(), item({ generator: 'visual.retired', due: today - 1 })], mastered: 0 });
    await open('#/review');
    await settle();
    expect(screen.getByText('Puzzle 2 of 2')).toBeTruthy();
    expect(get<ReviewDeck>('review').items).toHaveLength(1);
    await click(/Skip/);
    expect(screen.getByText(/The puzzles you skipped are still due/)).toBeTruthy();
    expect(get<ReviewDeck>('review').items).toMatchObject([{ due: today, step: 1 }]);
  });
  it('explains an empty deck', async () => {
    await open('#/review');
    expect(screen.getByText(/Your review deck is empty/)).toBeTruthy();
  });
});
