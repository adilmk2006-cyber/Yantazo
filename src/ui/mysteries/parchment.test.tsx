// @vitest-environment jsdom
/**
 * The parchment style (11.3): off by default, only on the mystery screens,
 * never with high contrast, saved safely, and every ink readable (AA) on
 * every paper. The colours are read from the stylesheets themselves.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../App';
import { CASES } from '../../mysteries/cases';
import { setStorageBackend } from '../../state/storage';
import type { Settings } from '../../state/stores';
import { DEFAULT_SETTINGS, emptyCaseProgress, sanitizeSettings } from '../../state/stores';
import { contrast, mix, rgb } from '../contrast';
import { roomLines } from './FloorPlanView';

const css = (name: string) => readFileSync(`src/styles/${name}.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const parchment = css('parchment');
/** The declarations of the first rule with exactly this selector. */
function tokens(sheet: string, selector: string): Record<string, string> {
  const at = sheet.indexOf(`${selector} {`);
  if (at < 0) throw new Error(`No rule ${selector}`);
  const body = sheet.slice(sheet.indexOf('{', at) + 1, sheet.indexOf('\n}', at));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}
const paper = tokens(parchment, '.is-parchment');
const base = tokens(css('tokens'), ':root');

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  setStorageBackend({
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => void store.set(k, v),
    removeItem: (k) => void store.delete(k),
    key: (i) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  });
  window.scrollTo = () => {};
});
afterEach(() => cleanup());
const open = async (hash: string, settings: Partial<Settings> = {}) => {
  store.set('mindvault.v1.settings', JSON.stringify({ ...DEFAULT_SETTINGS, ...settings }));
  window.location.hash = hash;
  render(<App />);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
};
const sheets = () => document.querySelectorAll('.is-parchment');

describe('the parchment colours', () => {
  const INKS = ['ink', 'ink-2', 'muted', 'cyan', 'purple', 'amber', 'green', 'red', 'pink', 'blue', 'teal', 'gold', 'coral', 'lilac', 'mint', 'sky'].map((n) => `--${n}`);
  const TINT_INKS = Object.keys(paper).filter((n) => /-ink(-2)?$/.test(n) && !/^--(panel|viz)-/.test(n));
  const PAPERS = ['--bg', '--bg-2', '--panel', '--panel-2', '--panel-ink'];

  it('every ink reads at AA (4.5:1) on every paper, and on a light wash of its own colour', () => {
    expect(TINT_INKS.length).toBeGreaterThanOrEqual(8);
    for (const ink of [...INKS, ...TINT_INKS])
      for (const p of PAPERS) {
        expect(contrast(rgb(paper[ink]), rgb(paper[p])), `${ink} on ${p}`).toBeGreaterThanOrEqual(4.5);
        if (p !== '--bg-2') expect(contrast(rgb(paper[ink]), mix(rgb(paper[ink]), 0.1, rgb(paper['--panel']))), `${ink} on its wash`).toBeGreaterThanOrEqual(4.5);
      }
  });

  it('buttons keep readable white text, and strong lines and the cork stand out', () => {
    for (const b of ['--brand-a', '--brand-b']) expect(contrast(rgb(base['--white']), rgb(paper[b])), b).toBeGreaterThanOrEqual(4.5);
    for (const p of ['--panel', '--panel-ink', '--bg']) expect(contrast(rgb(paper['--line-2']), rgb(paper[p])), `outline on ${p}`).toBeGreaterThanOrEqual(3);
    const cork = tokens(parchment, '.is-parchment .corkboard')['--cork'];
    expect(contrast(rgb(paper['--ink']), rgb(cork))).toBeGreaterThanOrEqual(4.5);
  });

  it('gives a paper value to every colour that the mystery styles use', () => {
    const used = new Set([...css('mysteries').matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
    const colour = (n: string) => /^#|^var\(--(line|muted|ink|cyan|amber|red|green)/.test(base[n] ?? '');
    // The drawings of the covers have their own sepia set; white stays white.
    const kept = new Set(['--white', '--black', '--board-light', '--board-dark']);
    const missing = [...used].filter((n) => colour(n) && !(n in paper) && !kept.has(n));
    expect(missing).toEqual([]);
    for (const n of Object.keys(paper)) if (!n.startsWith('--paper-')) expect(base, n).toHaveProperty(n);
  });

  it('is only ever switched on by its class, and loads nothing from outside', () => {
    const rules = parchment.replace(/@media[^{]*\{/g, '').match(/^[ ]*[^\s{}@][^{}]*(?=\{)/gm)!;
    expect(rules.length).toBeGreaterThan(30);
    for (const r of rules) for (const sel of r.split(',')) expect(sel.trim()).toMatch(/^(\.screen)?\.is-parchment\b/);
    for (const [, url] of parchment.matchAll(/url\("?([^")]+)/g)) expect(url).toMatch(/^data:image\/svg\+xml,/);
    expect(parchment).not.toMatch(/@import|@font-face/);
  });
});

describe('where parchment shows', () => {
  it('is off by default', async () => {
    expect(DEFAULT_SETTINGS.mysteryStyle).toBe('vault');
    await open('#/mysteries');
    await screen.findByRole('heading', { name: /murder mysteries/i });
    expect(sheets()).toHaveLength(0);
  });

  it('covers the list and every tab of every case', async () => {
    await open('#/mysteries', { mysteryStyle: 'parchment' });
    await screen.findByRole('heading', { name: /murder mysteries/i });
    expect(document.querySelectorAll('.screen.mysteries.is-parchment')).toHaveLength(1);
    expect(document.querySelectorAll('.is-parchment .case-card')).toHaveLength(CASES.length);
    cleanup();
    for (const c of CASES) {
      store.set('mindvault.v1.cases', JSON.stringify({ [c.id]: { ...emptyCaseProgress(), inspected: c.evidence.map((e) => e.id), solved: true, firstResult: 'correct' } }));
      await open(`#/mysteries/${c.id}`, { mysteryStyle: 'parchment' });
      await screen.findByRole('heading', { level: 1, name: c.title });
      const root = document.querySelector('.screen.case-screen.is-parchment')!;
      const tabs = within(root as HTMLElement).getAllByRole('tab');
      expect(tabs.map((t) => t.textContent).join(' '), c.id).toMatch(/Notebook/);
      for (const t of tabs) {
        fireEvent.click(t);
        expect(root.contains(screen.getByRole('tabpanel')), `${c.id} ${t.textContent}`).toBe(true);
      }
      cleanup();
    }
  }, 30_000);

  it('shows on no other screen', async () => {
    for (const hash of ['#/', '#/endless', '#/curiosities', '#/daily', '#/heist', '#/dashboard', '#/history', '#/settings']) {
      await open(hash, { mysteryStyle: 'parchment' });
      await screen.findByRole('heading', { level: 1 });
      expect(sheets(), hash).toHaveLength(0);
      cleanup();
    }
  });

  it('gives way to high contrast', async () => {
    for (const hash of ['#/mysteries', `#/mysteries/${CASES[0].id}`]) {
      await open(hash, { mysteryStyle: 'parchment', highContrast: true });
      await screen.findByRole('heading', { level: 1 });
      expect(sheets(), hash).toHaveLength(0);
      cleanup();
    }
  });
});

describe('the setting', () => {
  it('old and damaged settings load as Vault', () => {
    const { mysteryStyle: _new, ...old } = { ...DEFAULT_SETTINGS, highContrast: true, textSize: 'large' as const };
    expect(sanitizeSettings(old)).toEqual({ ...old, mysteryStyle: 'vault' });
    for (const junk of ['Parchment', 1, true, null, {}, ['parchment']]) expect(sanitizeSettings({ mysteryStyle: junk })!.mysteryStyle).toBe('vault');
    expect(sanitizeSettings({ mysteryStyle: 'parchment' })!.mysteryStyle).toBe('parchment');
  });

  it('is chosen on the Settings screen, saved, and says when high contrast overrides it', async () => {
    await open('#/settings');
    const group = await screen.findByRole('radiogroup', { name: 'Mystery style' });
    fireEvent.click(within(group).getByRole('radio', { name: 'Parchment' }));
    expect(JSON.parse(store.get('mindvault.v1.settings')!)).toMatchObject({ mysteryStyle: 'parchment' });
    expect(screen.queryByText(/High contrast is on/)).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: /high contrast/i }));
    expect(screen.queryAllByText(/High contrast is on, so they keep the Vault style/)).toHaveLength(1);
  });
});

describe('floor plan labels', () => {
  it('break between words when the room is narrow or carries the SCENE mark', () => {
    expect(roomLines('Officials’ corridor', 70, false)).toEqual(['Officials’', 'corridor']);
    expect(roomLines('Compartment 7', 120, true)).toEqual(['Compartment', '7']);
    expect(roomLines('Compartment 8', 120, false)).toEqual(['Compartment 8']);
  });

  it('keep every word of every room, and fit the room', () => {
    for (const c of CASES)
      for (const r of c.floorPlan?.rooms ?? []) {
        const lines = roomLines(r.name, r.w, r.id === c.floorPlan!.scene);
        expect(lines.join(' ')).toBe(r.name);
        expect(lines.length * 13 + 4, `${c.id} ${r.name}`).toBeLessThanOrEqual(r.h);
        for (const l of lines) expect(l.length * 6.2 + 6, `${c.id} ${l}`).toBeLessThanOrEqual(r.w);
      }
  });
});
