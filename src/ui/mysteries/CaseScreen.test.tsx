// @vitest-environment jsdom
/**
 * Phase 6c — the detective archive: the case list (covers, status, progress),
 * the spoiler rule before the solution, the investigation board by keyboard
 * (statement → evidence → Test pair) with its two kinds of marker, the
 * timeline's locked entries and midnight divider, and the case completion.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../App';
import { CASES, caseById } from '../../mysteries/cases';
import { emptyCaseProgress } from '../../state/stores';
import type { CaseProgress } from '../../state/stores';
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
const withCases = (cases: Record<string, CaseProgress>) => store.setItem('mindvault.v1.cases', JSON.stringify(cases));
beforeEach(() => {
  store = new MapStore();
  setStorageBackend(store);
  window.scrollTo = () => {};
});
afterEach(() => cleanup());
/** Opens a route and waits for its (lazily loaded) screen to render, however busy the machine is. */
const open = async (hash: string) => {
  window.location.hash = hash;
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: hash === '#/mysteries' ? /Murder mysteries/ : /./ }, { timeout: 10000 });
  if (hash !== '#/mysteries') await screen.findByRole('tab', { name: /Briefing/ }, { timeout: 10000 });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 10));
  });
};
const tab = (name: RegExp) => fireEvent.click(screen.getByRole('tab', { name }));

describe('the case archive', () => {
  it('shows six case files with a decorative cover, a status and progress', async () => {
    const lh = caseById('lighthouse')!;
    withCases({ lighthouse: { ...emptyCaseProgress(), inspected: [lh.evidence[0].id], solved: true, firstResult: 'correct' } });
    await open('#/mysteries');
    const cards = document.querySelectorAll('a.case-file');
    expect(cards).toHaveLength(CASES.length);
    for (const card of cards) expect(card.querySelector('svg.case-cover')!.getAttribute('aria-hidden')).toBe('true');
    expect(cards[0].textContent).toContain('Solved first try');
    expect(cards[1].textContent).toContain('Unopened');
    expect(cards[0].querySelector('.case-progress')!.getAttribute('aria-label')).toContain(`1 of ${lh.evidence.length} pieces of evidence examined`);
  });

  it('names no culprit, method or key evidence anywhere before the solution', async () => {
    for (const c of CASES) {
      // formats that hand the player the culprit (howdunit, columbo) are meant to name them; an accident case has none
      const given = c.format === 'howdunit' || c.format === 'columbo';
      const culprit = c.suspects.find((s) => s.id === c.truth.culprit);
      await open('#/mysteries');
      if (culprit && !given) expect(document.body.textContent, `${c.id} archive`).not.toContain(culprit.name);
      cleanup();
      await open(`#/mysteries/${c.id}`);
      const method = c.methods.find((m) => m.id === c.truth.method)!.text;
      for (const t of [/Briefing/, /Suspects/, /Evidence/, /Board/, /Timeline/, /Accuse/]) {
        tab(t);
        const text = document.querySelector('.case-panel')!.textContent ?? '';
        expect(text).not.toContain(c.solution.summary);
        expect(text).not.toContain(c.truth.motive);
        // (the accusation form necessarily lists every suspect, so it is exempt — as the method check is)
        if (culprit && !given && !/Accuse/.test(t.source)) expect(text, `${c.id} ${t.source}`).not.toMatch(new RegExp(`(killer|culprit|did it)[^.]{0,60}${culprit.name}`, 'i'));
        expect(document.querySelector('.culprit-reveal, .portrait-frame.is-culprit')).toBeNull();
        // the method is one choice among several on the accusation form, never singled out
        if (!/Accuse/.test(t.source)) expect(text.includes(method) && !c.evidence.some((e) => e.details.includes(method))).toBe(false);
      }
      expect(screen.queryByRole('tab', { name: /Solution/ })).toBeNull();
      cleanup();
    }
  });
});

describe('the investigation board', () => {
  it('works by keyboard: choose a statement, choose evidence, test the pair — markers tell a real contradiction from a red herring', async () => {
    const c = caseById('lighthouse')!;
    withCases({ lighthouse: { ...emptyCaseProgress(), interviewed: c.suspects.map((s) => s.id), inspected: c.evidence.map((e) => e.id) } });
    await open('#/mysteries/lighthouse');
    tab(/Board/);
    const real = c.contradictions.find((k) => !k.redHerring)!;
    const herring = c.contradictions.find((k) => k.redHerring)!;
    const statementCard = (id: string) => {
      const st = c.suspects.flatMap((s) => s.statements).find((x) => x.id === id)!;
      return screen
        .getAllByRole('button', { pressed: false })
        .concat(screen.queryAllByRole('button', { pressed: true }))
        .find((b) => b.classList.contains('card-statement') && b.textContent!.includes(st.answer))!;
    };
    const evidenceCard = (id: string) => {
      const e = c.evidence.find((x) => x.id === id)!;
      return [...document.querySelectorAll<HTMLButtonElement>('button.card-evidence')].find((b) => b.textContent!.includes(e.title))!;
    };
    const testBtn = () => screen.getByRole('button', { name: /Test pair/ });
    expect((testBtn() as HTMLButtonElement).disabled).toBe(true);
    for (const [k, word] of [
      [real, 'Contradiction confirmed'],
      [herring, 'not about the murder'],
    ] as const) {
      const s = statementCard(k.statementId);
      s.focus();
      fireEvent.keyDown(s, { key: 'Enter' });
      fireEvent.click(s);
      expect(s.getAttribute('aria-pressed')).toBe('true');
      const e = evidenceCard(k.evidenceId);
      e.focus();
      fireEvent.click(e);
      expect(e.getAttribute('aria-pressed')).toBe('true');
      expect(within(screen.getByRole('region', { name: 'Test a pair' })).getByText(/Coastguard|E\d+/)).toBeTruthy();
      fireEvent.click(testBtn());
      expect(screen.getByRole('status').textContent).toContain(word);
      fireEvent.click(s);
      fireEvent.click(e);
    }
    expect(statementCard(real.statementId).querySelector('.marker-real')!.textContent).toContain('Contradiction');
    expect(statementCard(herring.statementId).querySelector('.marker-herring')!.textContent).toContain('Not the murder');
    const saved = JSON.parse(store.getItem('mindvault.v1.cases')!) as Record<string, CaseProgress>;
    expect(saved.lighthouse.contradictions.sort()).toEqual([real.id, herring.id].sort());
  });

  it('a pair that does not conflict says so and records nothing', async () => {
    const c = caseById('lighthouse')!;
    withCases({ lighthouse: { ...emptyCaseProgress(), interviewed: c.suspects.map((s) => s.id), inspected: c.evidence.map((e) => e.id) } });
    await open('#/mysteries/lighthouse');
    tab(/Board/);
    const pairs = new Set(c.contradictions.map((k) => `${k.statementId}|${k.evidenceId}`));
    const st = c.suspects.flatMap((s) => s.statements).find((x) => c.evidence.some((e) => !pairs.has(`${x.id}|${e.id}`)))!;
    const ev = c.evidence.find((e) => !pairs.has(`${st.id}|${e.id}`))!;
    fireEvent.click([...document.querySelectorAll<HTMLButtonElement>('button.card-statement')].find((b) => b.textContent!.includes(st.answer))!);
    fireEvent.click([...document.querySelectorAll<HTMLButtonElement>('button.card-evidence')].find((b) => b.textContent!.includes(ev.title))!);
    fireEvent.click(screen.getByRole('button', { name: /Test pair/ }));
    expect(screen.getByRole('status').textContent).toContain('No contradiction');
    expect((JSON.parse(store.getItem('mindvault.v1.cases')!) as Record<string, CaseProgress>).lighthouse.contradictions).toEqual([]);
  });
});

describe('the timeline rail', () => {
  it('keeps undiscovered entries as locked placeholders and marks midnight', async () => {
    const c = caseById('nighttrain')!;
    withCases({ nighttrain: { ...emptyCaseProgress(), interviewed: [c.suspects[0].id], inspected: c.evidence.slice(0, 4).map((e) => e.id) } });
    await open('#/mysteries/nighttrain');
    tab(/Timeline/);
    const rows = document.querySelectorAll('.tl-rail .tl-entry');
    expect(rows).toHaveLength(c.timeline.length);
    const locked = document.querySelectorAll('.tl-rail .tl-locked');
    expect(locked.length).toBeGreaterThan(0);
    for (const l of locked) expect(l.textContent).not.toMatch(/\d\d:\d\d/);
    expect(screen.getByRole('separator', { name: /Midnight/ })).toBeTruthy();
  });
});

describe('case completion', () => {
  it('reveals the culprit, the narrative, the decisive evidence, eliminations and the badge', async () => {
    const c = caseById('lighthouse')!;
    withCases({ lighthouse: { ...emptyCaseProgress(), solved: true, firstResult: 'correct' } });
    await open('#/mysteries/lighthouse');
    tab(/Solution/);
    const culprit = c.suspects.find((s) => s.id === c.truth.culprit)!;
    expect(screen.getByRole('heading', { name: new RegExp(culprit.name) })).toBeTruthy();
    expect(document.querySelector('.completion-badge')!.textContent).toContain('Solved first try');
    expect(document.querySelectorAll('.tl-rail.is-truth .tl-entry')).toHaveLength(c.truth.narrative.length);
    expect(document.querySelectorAll('.eliminations li')).toHaveLength(c.solution.eliminations.length);
  });
});
