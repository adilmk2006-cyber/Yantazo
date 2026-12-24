// @vitest-environment jsdom
/**
 * Shared puzzles and friendly challenges in the UI (Phase 9.4): the share
 * button on results only, opening links (good, damaged, old, hostile), the
 * replay rule, a whole challenge between two players and back, building one
 * from a session, a Daily and the challenges page, and never a heist door.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../App';
import { buildPuzzle, getGenerator, regeneratePuzzle } from '../../engine/registry';
import type { Puzzle, PuzzleRef } from '../../engine/types';
import { RejectCandidate } from '../../engine/util';
import type { Challenge } from '../../state/challenges';
import { DAILY_SIZE, dailyRefs } from '../../state/daily';
import { heistPlan } from '../../state/heist';
import { startHeist } from '../../state/heistPlay';
import type { Profile } from '../../state/progress';
import { todayString } from '../../state/progress';
import { challengeCode, puzzleCode } from '../../state/share';
import { setStorageBackend } from '../../state/storage';
import type { KeyValueStore } from '../../state/storage';
import { saveConfig } from '../sessionConfig';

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
let copied: string[];
const put = (k: string, v: unknown) => store.setItem(`mindvault.v1.${k}`, JSON.stringify(v));
const get = <T,>(k: string) => JSON.parse(store.getItem(`mindvault.v1.${k}`) ?? 'null') as T;
const use = (s: MapStore) => {
  cleanup();
  store = s;
  setStorageBackend(s);
};
beforeEach(() => {
  use(new MapStore());
  window.scrollTo = () => {};
  copied = [];
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void copied.push(t) } });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const open = async (hash: string) => {
  cleanup();
  window.location.hash = hash;
  render(<App />);
  await settle();
};
const click = async (name: string | RegExp) => {
  await act(async () => fireEvent.click(screen.getByRole('button', { name })));
};
/** The route part of the last copied link. */
const lastRoute = () => copied[copied.length - 1].split('#')[1];

function choicePuzzles(n: number, tag: string): Puzzle[] {
  const out: Puzzle[] = [];
  for (const id of ['logic.implication', 'visual.matrix', 'spatial.rotation', 'logic.truth', 'visual.analogy']) {
    for (let i = 0; i < 60 && out.length < n; i++) {
      try {
        const p = buildPuzzle(getGenerator(id)!, `${tag}${i}`, 2);
        if (p.interaction.type === 'choice') {
          out.push(p);
          break;
        }
      } catch (e) {
        if (!(e instanceof RejectCandidate)) throw e;
      }
    }
  }
  expect(out).toHaveLength(n);
  return out;
}
const refOf = (p: PuzzleRef): PuzzleRef => ({ generator: p.generator, version: p.version, difficulty: p.difficulty, seed: p.seed });

/** Answers the puzzle on screen, right or wrong. */
async function answer(p: Puzzle, right: boolean) {
  const correct = p.answer.type === 'choice' ? p.answer.correct : '';
  const radio = screen.getAllByRole('radio').find((r) => ((r as HTMLInputElement).value === correct) === right)!;
  await act(async () => fireEvent.click(radio));
  await click(/Submit answer/);
}

describe('sharing a puzzle', () => {
  it('offers the link only once the puzzle is over, and the link opens the same puzzle', async () => {
    const [p] = choicePuzzles(1, 'a');
    await open(`#/p/${puzzleCode(p)}`);
    expect(screen.getByText(/A puzzle shared with you/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: p.title })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Share puzzle/ })).toBeNull();
    await answer(p, true);
    await click(/Share puzzle/);
    const dialog = screen.getByRole('dialog', { name: 'Share this puzzle' });
    expect(dialog.textContent).toContain('does not include the answer or your result');
    await act(async () => fireEvent.click(within(dialog).getByRole('button', { name: /Copy link/ })));
    expect(lastRoute()).toBe(`/p/${puzzleCode(p)}`);
    expect(copied[0]).toMatch(/^http/);
    const profile = get<Profile>('profile');
    expect(profile.categories[p.category]).toMatchObject({ attempts: 1, correct: 1 });
    expect(profile.xp).toBe(20); // tier 2, no hints, no multiplier
  });
  it('a puzzle already played counts as a replay', async () => {
    const [p] = choicePuzzles(1, 'b');
    await open(`#/p/${puzzleCode(p)}`);
    await answer(p, false);
    expect(screen.queryByText(/counts as a replay/)).toBeNull(); // not while the first attempt is on screen
    await open(`#/p/${puzzleCode(p)}`);
    expect(screen.getByText(/counts as a replay/)).toBeTruthy();
    await answer(p, true);
    const profile = get<Profile>('profile');
    expect(profile.categories[p.category]).toMatchObject({ attempts: 1, correct: 0, replay: { attempts: 1, correct: 1 } });
  });
  it('explains damaged, old and hostile links without breaking', async () => {
    const [p] = choicePuzzles(1, 'c');
    await open(`#/p/${puzzleCode(p).slice(0, -2)}`);
    expect(screen.getByRole('alert').textContent).toMatch(/incomplete or damaged/);
    await open(`#/p/${puzzleCode({ ...refOf(p), version: p.version + 1 })}`);
    expect(screen.getByRole('alert').textContent).toBe('This puzzle came from a different version of MINDVAULT and can’t be opened here.');
    await open(`#/p/${'A'.repeat(5000)}`);
    expect(screen.getByRole('alert').textContent).toMatch(/too long/);
    for (const hash of ['#/p/%', '#/p/%E0%A4%A', '#/p/', '#/p', '#/challenge/%', '#/challenge/<img src=x>', '#/p/abc/def']) {
      await open(hash);
      expect(screen.getByRole('heading', { level: 1 }).textContent, hash).toMatch(/can’t be opened/);
    }
    expect(store.getItem('mindvault.v1.challenges')).toBeNull();
  });
  it('without a clipboard the link is selected for copying by hand', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    const [p] = choicePuzzles(1, 'd');
    await open(`#/p/${puzzleCode(p)}`);
    await answer(p, true);
    await click(/Share puzzle/);
    await click(/Copy link/);
    expect(screen.getByRole('dialog').textContent).toMatch(/The link is selected/);
    expect((screen.getByLabelText('Link to this puzzle') as HTMLInputElement).value).toContain('#/p/');
  });
});

describe('a challenge between two players', () => {
  it('goes there and back: same puzzles, results hidden until the end, compared side by side', async () => {
    const ps = choicePuzzles(3, 'e');
    // Ada has played three puzzles and picks two of them
    const ada = new MapStore();
    use(ada);
    put(
      'recent',
      ps.map((p, i) => ({
        ref: refOf(p),
        title: p.title,
        family: p.family,
        category: p.category,
        outcome: i === 1 ? 'incorrect' : 'correct',
        hintsUsed: i,
        timeMs: 60_000 + i * 1000,
        at: i,
        replay: false,
      })),
    );
    await open('#/challenge');
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(3);
    fireEvent.click(boxes[0]); // newest first: leaves out the third puzzle
    fireEvent.change(screen.getByLabelText(/Your nickname/), { target: { value: 'Ada <b>' } });
    await click(/Make the challenge link/);
    await click(/Copy link/);
    const there = lastRoute();
    expect(get<Challenge[]>('challenges')).toHaveLength(1);
    expect(screen.getAllByText(/results are taken on trust/).length).toBeGreaterThan(0);

    // opening her own link shows it as hers
    await open(`#${there}`);
    expect(screen.getByRole('heading', { level: 1, name: 'Your challenge' })).toBeTruthy();
    expect(document.body.textContent).toContain('1 of 2 solved. No reply yet');

    // Ben opens it
    const ben = new MapStore();
    use(ben);
    await open(`#${there}`);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ada b challenges you');
    expect(document.querySelector('.challenge-screen')!.textContent).not.toMatch(/Solved|Missed|1:01/); // no spoilers
    expect(store.getItem('mindvault.v1.challenges')).toBeNull(); // nothing is saved by looking
    await click(/Start the challenge/);
    const order = [ps[1], ps[0]];
    expect(screen.getByText('Challenge from Ada b')).toBeTruthy();
    await answer(order[0], true);
    // a reload half-way keeps the first result
    await open(`#${there}`);
    await click(/Continue with puzzle 2/);
    await answer(order[1], true);
    await click(/Compare results/);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('You and Ada b');
    expect(screen.getByRole('status', { name: '' }).textContent).toBe('You finish ahead, with more puzzles solved.');
    const table = screen.getByRole('table');
    expect([...table.querySelectorAll('thead th')].map((t) => t.textContent)).toEqual(['Puzzle', 'You', 'Ada b']);
    const cells = [...table.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent));
    expect(cells[0][0]).toMatch(/Solved0 hints/);
    expect(cells[0][1]).toBe(' Missed1 hint · 1:01');
    expect(cells[1][1]).toBe(' Solved0 hints · 1:00');
    expect(table.querySelector('tfoot')!.textContent).toMatch(/2 of 2 solved.*1 of 2 solved/);
    // each puzzle was a normal first attempt: 20 XP each, no multiplier
    expect(get<Profile>('profile').xp).toBe(40);
    fireEvent.change(screen.getByLabelText(/Your nickname/), { target: { value: 'Ben' } });
    await click(/Copy link/);
    const back = lastRoute();

    // Ada opens the reply
    use(ada);
    await open(`#${back}`);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('You and Ben');
    expect(document.querySelector('.challenge-verdict')!.textContent).toBe('Ben finishes ahead, with more puzzles solved.');
    await click('Keep this result');
    expect(get<Challenge[]>('challenges')).toMatchObject([{ role: 'sent', nick: 'Ben', me: 'Ada b' }]);
    await open('#/challenge');
    const item = screen.getByRole('link', { name: /You and Ben/ });
    expect(item.textContent).toContain('You 1, Ben 2 of 2');
    // and Ben's list has it from his side
    use(ben);
    await open('#/challenge');
    expect(screen.getByRole('link', { name: /From Ada b/ }).textContent).toContain('You 2, Ada b 1 of 2');
  });
  it('a skipped puzzle ends its turn and is shown as skipped', async () => {
    const [p] = choicePuzzles(1, 'f');
    const code = challengeCode({ kind: 'challenge', nick: '', refs: [refOf(p)], results: [{ outcome: 'correct', hints: 0, secs: 9 }] });
    await open(`#/challenge/${code}`);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('A friend challenges you');
    await click(/Start the challenge/);
    await click(/Skip/);
    expect(document.querySelector('.challenge-verdict')!.textContent).toBe('Your friend finishes ahead, with more puzzles solved.');
    expect(screen.getByRole('table').textContent).toContain('Skipped');
  });
  it('from a pasted link, and a friendly message for other text', async () => {
    const [p] = choicePuzzles(1, 'g');
    await open('#/challenge');
    expect(screen.getByText(/no puzzles to send yet/)).toBeTruthy();
    const box = screen.getByLabelText('Paste a puzzle or challenge link');
    fireEvent.change(box, { target: { value: 'hello' } });
    await click('Open');
    expect(screen.getByRole('alert').textContent).toMatch(/no MINDVAULT link/);
    fireEvent.change(box, { target: { value: `look: https://x.example/#/p/${puzzleCode(p)} !` } });
    await click('Open');
    await settle();
    expect(screen.getByText(/A puzzle shared with you/)).toBeTruthy();
  });
});

describe('where a challenge can start', () => {
  it('a finished session', async () => {
    // logic only: a random memory puzzle would start with "I'm ready" and no Reveal button
    saveConfig({ section: 'endless', categories: ['logic'], difficulty: 1, length: null, timed: false, timerSeconds: 120, hints: true });
    await open('#/play');
    await screen.findByRole('button', { name: /Reveal answer/ }, { timeout: 5000 });
    await click(/Reveal answer/);
    await click('Reveal');
    await click(/End session/);
    await click(/Challenge a friend/);
    expect(within(screen.getByRole('dialog', { name: 'Challenge a friend' })).getAllByRole('checkbox')).toHaveLength(1);
  });
  it('a finished Daily, with hints and times', async () => {
    const date = todayString();
    const refs = dailyRefs(date);
    put('daily', [
      { date, results: ['correct', 'correct', 'skipped', 'revealed', 'incorrect'], completed: true, xp: 10, refs, detail: [{ h: 1, t: 61 }, { h: 0, t: 5 }, null, { h: 2, t: 90 }, { h: 0, t: 7 }] },
    ]);
    await open('#/daily');
    await click(/Challenge a friend/);
    const dialog = screen.getByRole('dialog', { name: 'Challenge a friend' });
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(DAILY_SIZE - 1); // the skipped one was not played
    expect(dialog.textContent).toContain('1 hint · 1:01');
    expect(dialog.textContent).toContain('4 chosen');
  });
  it('Home links to it, and the doors of a heist are never offered', async () => {
    const rec = startHeist(heistPlan('2027-W09'), 11);
    const door = regeneratePuzzle(rec.stages[0].ref)!;
    const [p] = choicePuzzles(1, 'h');
    const entry = (q: Puzzle, mode?: string) => ({ ref: refOf(q), title: q.title, family: q.family, category: q.category, outcome: 'correct', hintsUsed: 0, timeMs: 1000, at: 1, replay: false, mode });
    const [other] = choicePuzzles(1, 'i');
    put('heists', { weekly: [rec], practice: null });
    put('recent', [entry(door), entry(other, 'heist'), entry(p)]);
    await open('#/');
    fireEvent.click(screen.getByRole('link', { name: /Challenge a friend/ }));
    await settle();
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(document.querySelector('.pick-list')!.textContent).toContain(p.title);
  });
});
