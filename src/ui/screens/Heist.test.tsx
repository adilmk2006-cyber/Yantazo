// @vitest-environment jsdom
/**
 * Vault Heist (Phase 5B, H7): a fixture heist played from the landing page to
 * the opened vault using the keyboard only — every step focuses a native
 * control (link, button, radio, select or text field) and operates it the way
 * a keyboard does (Enter on links and buttons, Space on radios, choosing in a
 * select, typing in a field). Along the way: a wrong answer trips the alarm
 * and a backup puzzle takes over, the map's list view and key ring update,
 * a wrong attempt at the final lock teaches something, and opening the vault
 * shows the summary and the flat bonus.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../App';
import { GENERATORS } from '../../engine/generators';
import { buildPuzzle, regeneratePuzzle } from '../../engine/registry';
import type { PuzzleRef } from '../../engine/types';
import { RejectCandidate } from '../../engine/util';
import { heistPlan, isoWeekId, nextWeekId, weekMetaType } from '../../state/heist';
import type { MetaType } from '../../engine/heist/meta';
import type { HeistRecord } from '../../state/heistPlay';
import { putHeist, emptyHeists, startHeist } from '../../state/heistPlay';
import { setStorageBackend } from '../../state/storage';
import type { KeyValueStore } from '../../state/storage';
import { SHAPE_NAMES } from '../../engine/heist/meta';
import { themeById } from '../../engine/content/heistThemes';

const themeName = (id: string) => themeById(id).name;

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

/** Choice puzzles to stand behind the doors (one per door, plus a backup for door 1). */
function choiceRefs(count: number): PuzzleRef[] {
  const ids = ['visual.matrix', 'logic.implication', 'spatial.rotation', 'visual.analogy', 'spatial.assembly', 'visual.oddone', 'spatial.cube', 'logic.syllogism'];
  const out: PuzzleRef[] = [];
  for (const id of ids) {
    const def = GENERATORS.find((g) => g.id === id)!;
    for (let k = 0; k < 80 && out.length < count; k++) {
      try {
        const p = buildPuzzle(def, `fixture-${id}-${k}`, 1);
        if (p.interaction.type === 'choice' && !p.display.memorize) {
          out.push({ generator: id, version: def.version, difficulty: 1, seed: p.seed });
          break;
        }
      } catch (e) {
        if (!(e instanceof RejectCandidate)) throw e;
      }
    }
  }
  return out;
}

let store: MapStore;
let fixture: HeistRecord;
/** This week's heist record, with the lock (and doors) of a week that has the given lock type, and choice puzzles behind its doors. */
function setup(type: MetaType) {
  store = new MapStore();
  setStorageBackend(store);
  window.scrollTo = () => {};
  let w = '2027-W01';
  while (weekMetaType(w) !== type) w = nextWeekId(w);
  const plan = heistPlan(w);
  const refs = choiceRefs(plan.stages.length + 1);
  expect(refs.length).toBe(plan.stages.length + 1);
  fixture = startHeist(
    { ...plan, id: isoWeekId(new Date()), practice: false, stages: plan.stages.map((s, i) => ({ ...s, ref: refs[i], backups: i === 0 ? [refs[plan.stages.length], refs[1]] : [refs[0], refs[1]] })) },
    1,
  );
  store.setItem('mindvault.v1.heists', JSON.stringify(putHeist(emptyHeists(), fixture)));
  window.location.hash = '#/heist';
}
afterEach(() => cleanup());

/* ---------------- keyboard helpers ---------------- */

function focusable(el: Element) {
  const tag = el.tagName.toLowerCase();
  expect(['a', 'button', 'input', 'select'].includes(tag), `${tag} is not a native control`).toBe(true);
  if (tag === 'a') expect(el.getAttribute('href')).toBeTruthy();
  expect((el as HTMLButtonElement).disabled ?? false).toBe(false);
  act(() => (el as HTMLElement).focus());
  expect(document.activeElement).toBe(el);
}
/** Enter on a link or button. */
function press(el: Element) {
  focusable(el);
  act(() => {
    fireEvent.keyDown(el, { key: 'Enter' });
    if (el.tagName.toLowerCase() === 'a') window.location.hash = (el as HTMLAnchorElement).getAttribute('href')!;
    else fireEvent.click(el);
    fireEvent.keyUp(el, { key: 'Enter' });
  });
}
/** Space on a radio button. */
function tick(el: HTMLInputElement) {
  focusable(el);
  act(() => {
    fireEvent.keyDown(el, { key: ' ' });
    fireEvent.click(el);
    fireEvent.keyUp(el, { key: ' ' });
  });
}
/** Choosing an option in a select with the arrow keys. */
function choose(el: HTMLSelectElement, value: string) {
  focusable(el);
  act(() => {
    fireEvent.keyDown(el, { key: 'ArrowDown' });
    fireEvent.change(el, { target: { value } });
  });
}
function typeIn(el: HTMLInputElement, text: string) {
  focusable(el);
  act(() => {
    fireEvent.change(el, { target: { value: text } });
  });
}
const settle = async () => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
};

/** Answers the door's current puzzle by keyboard: the right option, or a wrong one. */
async function answerDoor(right: boolean) {
  const ref = (JSON.parse(store.getItem('mindvault.v1.heists')!) as { weekly: HeistRecord[] }).weekly[0];
  const i = ref.results.findIndex((r) => r.status !== 'solved' && r.status !== 'revealed');
  const r = ref.results[i];
  const puzzle = regeneratePuzzle(r.current === 0 ? ref.stages[i].ref : ref.stages[i].backups[r.current - 1])!;
  if (puzzle.interaction.type !== 'choice' || puzzle.answer.type !== 'choice') throw new Error('choice expected');
  const correct = puzzle.answer.correct;
  const pick = right ? correct : puzzle.interaction.choices.find((c) => c.id !== correct)!.id;
  const group = document.querySelector('fieldset.choices') as HTMLElement;
  tick(
    within(group)
      .getAllByRole('radio')
      .find((x) => (x as HTMLInputElement).value === pick) as HTMLInputElement,
  );
  press(screen.getByRole('button', { name: 'Submit answer' }));
  await settle();
  expect(screen.getAllByText(right ? /Correct/ : /Not this time|Incorrect|not correct/i).length).toBeGreaterThan(0);
  press(screen.getByRole('button', { name: 'Back to the map' }));
  await settle();
}

describe.each(['combo', 'route', 'word'] as MetaType[])('Vault Heist with a %s lock, by keyboard only', (type) => {
  beforeEach(() => setup(type));
  it('plays a fixture heist from the landing page to the opened vault', async () => {
    expect(fixture.meta.type).toBe(type);
    render(<App />);
    await settle();
    expect(screen.getByRole('heading', { name: /Vault Heist/ })).toBeTruthy();
    expect(screen.getByText(/doors cannot be skipped/)).toBeTruthy();
    press(screen.getByRole('button', { name: /Continue/ }));
    await settle();

    const n = fixture.stages.length;
    // door 1: a wrong answer trips the alarm, the backup takes over and earns the fragment
    press(screen.getByRole('link', { name: `Enter the ${fixture.stages[0].door}` }));
    await settle();
    expect(screen.getByText(/is sealed by this puzzle/)).toBeTruthy();
    await answerDoor(false);
    const list = () => document.querySelector('ol.heist-doors') as HTMLElement;
    expect(within(list()).getByText(/Alarm tripped/)).toBeTruthy();
    press(screen.getByRole('link', { name: 'Try backup puzzle 1 of 2' }));
    await settle();
    expect(screen.getByText(/A backup puzzle now seals/)).toBeTruthy();
    await answerDoor(true);
    expect(document.querySelector('.heist-keyring')!.textContent).toContain(fixture.fragments[0]);
    expect(document.querySelector('.heist-keyring')!.textContent).toContain('alarm tripped');

    // the other doors
    for (let i = 1; i < n; i++) {
      press(screen.getByRole('link', { name: `Enter the ${fixture.stages[i].door}` }));
      await settle();
      await answerDoor(true);
    }
    for (const f of fixture.fragments) expect(document.querySelector('.heist-keyring')!.textContent).toContain(f);
    // the map's picture is described, and the list view carries the same states
    expect(document.querySelector('svg.heist-map')!.getAttribute('aria-label')).toContain('the final vault, waiting');

    press(screen.getByRole('link', { name: 'Go to the final lock' }));
    await settle();
    const m = fixture.meta;
    const tryLock = () => press(screen.getByRole('button', { name: 'Try the lock' }));
    // one wrong attempt first: it teaches something and uses an attempt
    if (m.type === 'combo') {
      const dials = screen.getAllByRole('combobox') as HTMLSelectElement[];
      expect(dials).toHaveLength(m.length);
      dials.forEach((d, i) => choose(d, String(i === 0 ? (m.answer[0] + 1) % m.base : m.answer[i])));
      tryLock();
      expect(screen.getByText(/in the right place, and \d+ more/)).toBeTruthy();
      dials.forEach((d, i) => choose(d, String(m.answer[i])));
      expect(m.symbols === 'digits' || SHAPE_NAMES.includes(dials[0].selectedOptions[0].textContent as (typeof SHAPE_NAMES)[number])).toBe(true);
    } else if (m.type === 'route') {
      const slots = screen.getAllByRole('combobox') as HTMLSelectElement[];
      const order = m.answer.map((_, slot) => m.answer.indexOf(slot));
      const wrong = [order[1], order[0], ...order.slice(2)];
      slots.forEach((s, i) => choose(s, String(wrong[i])));
      tryLock();
      expect(screen.getByText(/That route breaks fragment|fits every fragment/)).toBeTruthy();
      slots.forEach((s, i) => choose(s, String(order[i])));
    } else {
      const field = screen.getByRole('textbox', { name: /The word/ }) as HTMLInputElement;
      typeIn(field, m.answer[1] + m.answer[0] + m.answer.slice(2));
      tryLock();
      expect(screen.getByText(/That breaks fragment/)).toBeTruthy();
      press(screen.getByRole('button', { name: 'Clear' }));
      // spell it with the letter tiles
      for (const ch of m.answer) press(screen.getAllByRole('button', { name: new RegExp(`^Add the letter ${ch} `) })[0]);
      expect(field.value).toBe(m.answer);
    }
    expect(screen.getByRole('heading', { name: /2 attempts left/ })).toBeTruthy();
    tryLock();
    await settle();

    expect(screen.getByRole('heading', { name: 'The vault is open' })).toBeTruthy();
    expect(screen.getByText('110 XP')).toBeTruthy();
    const saved = JSON.parse(store.getItem('mindvault.v1.heists')!) as { weekly: HeistRecord[] };
    expect(saved.weekly[0]).toMatchObject({ metaAttempts: 2, sealed: false, assisted: false });
    expect(saved.weekly[0].completedAt).not.toBeNull();
    const profile = JSON.parse(store.getItem('mindvault.v1.profile')!) as { heist: { opened: number }; achievements: Record<string, number> };
    expect(profile.heist.opened).toBe(1);
    expect(profile.achievements['first-heist']).toBeTruthy();
    // the alarm on door 1 rules out a clean job
    expect(profile.achievements['clean-job']).toBeFalsy();
  });
});

describe('Vault Heist on the Home page', () => {
  beforeEach(() => setup('combo'));
  it('shows the Heist card next to the Daily card', async () => {
    window.location.hash = '#/';
    render(<App />);
    await settle();
    const card = document.querySelector('.heist-card') as HTMLElement;
    expect(card.textContent).toMatch(/Vault Heist/);
    expect(card.textContent).toMatch(/doors and a final lock/);
    expect(card.previousElementSibling?.className).toContain('daily-card');
  });
});

describe('a heist that was started before an update', () => {
  it('opens a door whose puzzle and backups all have a new version', async () => {
    setup('combo');
    const old = (r: PuzzleRef) => ({ ...r, version: r.version - 1 });
    const before: HeistRecord = { ...fixture, stages: fixture.stages.map((s) => ({ ...s, ref: old(s.ref), backups: s.backups.map(old) })) };
    store.setItem('mindvault.v1.heists', JSON.stringify(putHeist(emptyHeists(), before)));
    window.location.hash = `#/heist/${fixture.id}/door`;
    render(<App />);
    await settle();
    expect(document.querySelector('.player')).toBeTruthy();
    expect(document.querySelector('.heist-frame')!.textContent).toContain('so a replacement stands in');
    const saved = (JSON.parse(store.getItem('mindvault.v1.heists')!) as { weekly: HeistRecord[] }).weekly.find((x) => x.id === fixture.id)!;
    expect(saved.stages[0]).toEqual(fixture.stages[0]);
    expect(saved.stages[1]).toEqual(before.stages[1]);
  });
});

describe('a heist stage only counts accepted answers', () => {
  it('offers no self-assessed credit for an unrecognised text answer', async () => {
    const { PuzzlePlayer } = await import('../play/PuzzlePlayer');
    const { GameProvider } = await import('../GameContext');
    setStorageBackend(new MapStore());
    const def = GENERATORS.find((g) => g.id === 'riddle.whatami')!;
    let p = null;
    for (let k = 0; k < 40 && !p; k++) {
      try {
        p = buildPuzzle(def, `strict${k}`, 2);
      } catch (e) {
        if (!(e instanceof RejectCandidate)) throw e;
      }
    }
    render(
      <GameProvider>
        <PuzzlePlayer puzzle={p!} hintsEnabled={true} timeLimitSec={null} replay={false} mode="heist" strict onNext={() => {}} />
      </GameProvider>,
    );
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'qqzz nothing like it' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit answer/ }));
    expect(screen.getByText('Not recognised as an accepted answer')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /My answer means the same/ })).toBeNull();
    expect(screen.getByText(/only an accepted answer opens the door/)).toBeTruthy();
  });
});

describe('starting this week’s heist from nothing', () => {
  it('says it is preparing, then stores the real plan and shows its map', async () => {
    const { waitFor } = await import('@testing-library/react');
    const store2 = new MapStore();
    setStorageBackend(store2);
    window.scrollTo = () => {};
    window.location.hash = '#/heist';
    render(<App />);
    await settle();
    const week = isoWeekId(new Date());
    const plan = heistPlan(week);
    expect(screen.getByRole('heading', { name: themeName(plan.theme) })).toBeTruthy();
    press(screen.getByRole('button', { name: /^Start/ }));
    expect(screen.getByText('Preparing this week’s heist…')).toBeTruthy();
    await waitFor(() => expect(document.querySelector('svg.heist-map')).toBeTruthy(), { timeout: 20000 });
    const saved = JSON.parse(store2.getItem('mindvault.v1.heists')!) as { weekly: HeistRecord[] };
    expect(saved.weekly[0].id).toBe(week);
    expect(saved.weekly[0].stages.map((s) => s.ref)).toEqual(plan.stages.map((s) => s.ref));
    expect(saved.weekly[0].meta).toEqual(plan.meta);
  }, 30000);
});
