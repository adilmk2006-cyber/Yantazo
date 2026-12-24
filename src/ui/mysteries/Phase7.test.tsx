// @vitest-environment jsdom
/**
 * Phase 7 — new mystery mechanics in the interface: presenting evidence to a
 * suspect to unlock a statement (and a statement turning up new evidence),
 * the means / motive / opportunity notebook filling itself from what has
 * been found, the floor plan, and the accusation form for each case format.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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
const withCase = (id: string, p: Partial<CaseProgress>) => store.setItem('mindvault.v1.cases', JSON.stringify({ [id]: { ...emptyCaseProgress(), ...p } }));
beforeEach(() => {
  store = new MapStore();
  setStorageBackend(store);
  window.scrollTo = () => {};
});
afterEach(() => cleanup());
const open = async (id: string) => {
  window.location.hash = `#/mysteries/${id}`;
  render(<App />);
  await screen.findByRole('tab', { name: /Briefing/ }, { timeout: 10000 });
};
const tab = (name: RegExp) => fireEvent.click(screen.getByRole('tab', { name }));
const saved = () => (JSON.parse(store.getItem('mindvault.v1.cases')!) as Record<string, CaseProgress>)[Object.keys(JSON.parse(store.getItem('mindvault.v1.cases')!))[0]];

describe('presenting evidence', () => {
  it('a locked statement stays hidden until its evidence is shown to that suspect', async () => {
    const c = caseById('chalet')!;
    const locked = c.suspects.flatMap((s) => s.statements.map((x) => ({ s, x }))).find(({ x }) => x.unlock)!;
    withCase('chalet', { interviewed: c.suspects.map((s) => s.id), inspected: c.evidence.map((e) => e.id) });
    await open('chalet');
    tab(/Suspects/);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(locked.s.name) }));
    const file = document.querySelector('.suspect-file')!;
    expect(file.textContent).not.toContain(locked.x.answer);
    // showing the wrong item changes nothing
    const other = c.evidence.find((e) => e.id !== locked.x.unlock!.evidence)!;
    fireEvent.change(screen.getByRole('combobox', { name: 'Evidence to show' }), { target: { value: other.id } });
    fireEvent.click(screen.getByRole('button', { name: /Show it to/ }));
    expect(screen.getByRole('status').textContent).toMatch(/nothing to add/);
    expect(document.querySelector('.suspect-file')!.textContent).not.toContain(locked.x.answer);
    // the right one opens the new answer
    fireEvent.change(screen.getByRole('combobox', { name: 'Evidence to show' }), { target: { value: locked.x.unlock!.evidence } });
    fireEvent.click(screen.getByRole('button', { name: /Show it to/ }));
    expect(screen.getByRole('status').textContent).toMatch(/has more to say/);
    expect(document.querySelector('.suspect-file')!.textContent).toContain(locked.x.answer);
    expect(saved().presented).toContain(`${locked.s.id}:${locked.x.unlock!.evidence}`);
  });

  it('evidence that a statement turns up is hidden until that statement is heard', async () => {
    const c = caseById('radio')!;
    const hidden = c.evidence.find((e) => e.unlock)!;
    const teller = c.suspects.find((s) => s.statements.some((x) => x.id === hidden.unlock!.statement))!;
    withCase('radio', { interviewed: c.suspects.filter((s) => s.id !== teller.id).map((s) => s.id) });
    await open('radio');
    tab(/Evidence/);
    expect(document.querySelector('.evidence-room')!.textContent).not.toContain(hidden.title);
    expect(document.querySelector('.evidence-room')!.textContent).toMatch(/more item.* may turn up/);
    tab(/Suspects/);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(teller.name) }));
    tab(/Evidence/);
    expect(document.querySelector('.evidence-room')!.textContent).toContain(hidden.title);
  });
});

describe('the notebook', () => {
  it('shows nothing before anything is found, then fills itself from the evidence', async () => {
    const c = caseById('chalet')!;
    withCase('chalet', {});
    await open('chalet');
    tab(/Notebook/);
    const table = () => document.querySelector('.nb-table')!;
    expect(table().querySelectorAll('tbody tr')).toHaveLength(c.suspects.length);
    expect(document.querySelector('.nb-window')!.textContent).toMatch(/not fixed yet/);
    expect(table().querySelectorAll('.nb-unknown').length).toBe(c.suspects.length * 3);
    cleanup();
    // with the forensic report and the alibi evidence examined, the window and two alibis are known
    withCase('chalet', { interviewed: ['ingrid'], inspected: ['coroner', 'cook', 'axe'] });
    await open('chalet');
    tab(/Notebook/);
    expect(document.querySelector('.nb-window')!.textContent).toMatch(/between 23:20 and 00:20/);
    const ingrid = [...table().querySelectorAll('tbody tr')].find((r) => r.textContent!.includes('Ingrid'))!;
    expect(ingrid.textContent).toContain('Verified at main lounge');
    expect(ingrid.textContent).toContain('Accounted for throughout');
    expect(ingrid.textContent).toContain(c.suspects.find((s) => s.id === 'ingrid')!.motive);
    const theo = [...table().querySelectorAll('tbody tr')].find((r) => r.textContent!.includes('Theo'))!;
    expect(theo.textContent).toContain('Unaccounted for: 23:20–00:20');
    expect(theo.textContent).toMatch(/Interview them to find out/);
  });
});

describe('the floor plan', () => {
  it('draws the rooms, marks the scene and places people by evidence and by claim', async () => {
    const c = caseById('chalet')!;
    withCase('chalet', { interviewed: ['ingrid'], inspected: ['cook'] });
    await open('chalet');
    tab(/Floor plan/);
    const svg = screen.getByRole('img', { name: /Plan of/ });
    expect(svg.querySelectorAll('.fp-room')).toHaveLength(c.floorPlan!.rooms.length);
    expect(svg.querySelector('.fp-room.is-scene')!.textContent).toContain('Sauna hut');
    expect(svg.querySelectorAll('.fp-token.is-established').length).toBeGreaterThan(0);
    expect(svg.querySelectorAll('.fp-token.is-claimed').length).toBeGreaterThan(0);
    expect(document.querySelector('.fp-list')!.textContent).toContain('Main lounge');
  });
  it('is offered only by cases that have a plan', async () => {
    withCase('lighthouse', {});
    await open('lighthouse');
    expect(screen.queryByRole('tab', { name: /Floor plan/ })).toBeNull();
  });
});

describe('case formats', () => {
  it('howdunit and columbo name the culprit and ask for the method instead', async () => {
    for (const id of ['hospital', 'chess']) {
      const c = caseById(id)!;
      withCase(id, { interviewed: c.suspects.map((s) => s.id), inspected: c.evidence.map((e) => e.id) });
      await open(id);
      tab(/Accuse/);
      expect(screen.queryByRole('radiogroup', { name: 'Culprit' })).toBeNull();
      expect(document.querySelector('.given-culprit')!.textContent).toContain(c.suspects.find((s) => s.id === c.truth.culprit)!.name);
      // the method step is open straight away
      fireEvent.click(screen.getByRole('radio', { name: new RegExp(c.methods.find((m) => m.id === c.truth.method)!.text.slice(0, 24)) }));
      fireEvent.click(screen.getByRole('button', { name: 'Make the accusation' }));
      const d1 = screen.queryByRole('dialog');
      if (!d1) fireEvent.click(screen.getByRole('button', { name: 'Make the accusation' }));
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Accuse / }));
      expect(screen.getByRole('heading', { name: /Case solved/ })).toBeTruthy();
      cleanup();
    }
  });

  it('two-culprits takes exactly two suspects and is wrong with only one', async () => {
    const c = caseById('radio')!;
    const both = c.truth.culprits!;
    withCase('radio', { interviewed: c.suspects.map((s) => s.id), inspected: c.evidence.map((e) => e.id) });
    await open('radio');
    tab(/Accuse/);
    const group = screen.getByRole('group', { name: /Culprits/ });
    const box = (id: string) =>
      within(group)
        .getAllByRole('checkbox')
        .find((b) => (b as HTMLInputElement).value === id)! as HTMLInputElement;
    fireEvent.click(box(both[0]));
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(c.methods.find((m) => m.id === c.truth.method)!.text.slice(0, 20)) }));
    expect((screen.getByRole('button', { name: 'Make the accusation' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(box(both[1]));
    // a third cannot be added
    const other = c.suspects.find((s) => !both.includes(s.id))!;
    expect(box(other.id).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Make the accusation' }));
    if (!screen.queryByRole('dialog')) fireEvent.click(screen.getByRole('button', { name: 'Make the accusation' }));
    const d = screen.getByRole('dialog');
    expect(d.textContent).toContain('and');
    fireEvent.click(within(d).getByRole('button', { name: /^Accuse / }));
    expect(screen.getByRole('heading', { name: /Case solved/ })).toBeTruthy();
    expect(saved().accusations[0].culprit.split('+').sort()).toEqual([...both].sort());
  });

  it('the accident format offers "nobody" and accepts it with the accidental explanation', async () => {
    const c = caseById('cruise')!;
    withCase('cruise', { interviewed: c.suspects.map((s) => s.id), inspected: c.evidence.map((e) => e.id) });
    await open('cruise');
    tab(/Accuse/);
    const group = screen.getByRole('radiogroup', { name: 'Culprit' });
    const nobody = within(group)
      .getAllByRole('radio')
      .find((r) => (r as HTMLInputElement).value === '')!;
    fireEvent.click(nobody);
    fireEvent.click(screen.getByRole('radio', { name: /slipped on the wet deck/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Make the accusation' }));
    if (!screen.queryByRole('dialog')) fireEvent.click(screen.getByRole('button', { name: 'Make the accusation' }));
    const d = screen.getByRole('dialog');
    expect(within(d).getByRole('button', { name: 'Rule it not murder' })).toBeTruthy();
    fireEvent.click(within(d).getByRole('button', { name: 'Rule it not murder' }));
    expect(screen.getByRole('heading', { name: /Case solved/ })).toBeTruthy();
    cleanup();
    // naming a suspect in an accident case is wrong
    withCase('cruise', { interviewed: c.suspects.map((s) => s.id), inspected: c.evidence.map((e) => e.id) });
    await open('cruise');
    tab(/Accuse/);
    fireEvent.click(
      within(screen.getByRole('radiogroup', { name: 'Culprit' }))
        .getAllByRole('radio')
        .find((r) => (r as HTMLInputElement).value === c.suspects[0].id)!,
    );
    fireEvent.click(screen.getByRole('radio', { name: /pushed over the rail/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Make the accusation' }));
    if (!screen.queryByRole('dialog')) fireEvent.click(screen.getByRole('button', { name: 'Make the accusation' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Accuse / }));
    expect(screen.getByRole('heading', { name: /The case collapses/ })).toBeTruthy();
  });

  it('every case says which format it is, and the archive still hides the answers', async () => {
    for (const c of CASES) {
      withCase(c.id, {});
      await open(c.id);
      const brief = document.querySelector('.case-folder')!.textContent ?? '';
      expect(brief).toMatch(/Whodunit|Howdunit|Accident or murder|Two culprits|Prove it/);
      // the briefing lists every suspect, so no one is singled out — except where the format gives the culprit away on purpose
      const culprit = c.suspects.find((s) => s.id === c.truth.culprit);
      if (culprit && c.format !== 'howdunit' && c.format !== 'columbo') {
        for (const s of c.suspects) expect(brief, `${c.id} should name every suspect or none`).toContain(s.name);
        expect(brief, c.id).not.toMatch(new RegExp(`(killer|culprit|did it)[^.]*${culprit.name}`, 'i'));
      } else if (culprit) {
        expect(brief, c.id).toMatch(new RegExp(`(killer|Who did it)[^.]*${culprit.name}`));
      }
      cleanup();
    }
  });
});
