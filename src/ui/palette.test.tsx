// @vitest-environment jsdom
/** The colour palette setting (11.4): chosen in Settings, put on <html>, saved, and safe with old data. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { setStorageBackend } from '../state/storage';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../state/stores';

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
  delete document.documentElement.dataset.palette;
});
afterEach(() => cleanup());
const open = async (hash: string) => {
  window.location.hash = hash;
  render(<App />);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
};
const applied = () => document.documentElement.dataset.palette;

describe('the colour palette setting', () => {
  it('starts as Standard, changes the page at once, and is saved and applied again', async () => {
    await open('#/settings');
    expect(applied()).toBe('standard');
    const group = await screen.findByRole('radiogroup', { name: 'Colour palette' });
    expect(
      within(group)
        .getAllByRole('radio')
        .map((r) => r.textContent),
    ).toEqual(['Standard', 'Red-green safe', 'Blue-yellow safe']);
    fireEvent.click(within(group).getByRole('radio', { name: 'Red-green safe' }));
    expect(applied()).toBe('red-green');
    // by keyboard as well
    fireEvent.keyDown(within(group).getByRole('radio', { name: 'Red-green safe' }), { key: 'ArrowRight' });
    expect(applied()).toBe('blue-yellow');
    expect(JSON.parse(store.get('mindvault.v1.settings')!)).toMatchObject({ palette: 'blue-yellow' });
    cleanup();
    delete document.documentElement.dataset.palette;
    await open('#/');
    expect(applied()).toBe('blue-yellow');
  });

  it('works together with high contrast', async () => {
    store.set('mindvault.v1.settings', JSON.stringify({ ...DEFAULT_SETTINGS, palette: 'red-green', highContrast: true }));
    await open('#/');
    expect(applied()).toBe('red-green');
    expect(document.documentElement.dataset.contrast).toBe('high');
  });

  it('the sample names each colour in words', async () => {
    await open('#/settings');
    const sample = await screen.findByRole('list', { name: 'Sample of this palette' });
    expect(
      within(sample)
        .getAllByRole('listitem')
        .map((li) => li.textContent?.trim()),
    ).toEqual(['Right', 'Wrong', 'Highlighted', 'Selected']);
  });

  it('old and damaged settings load as Standard', () => {
    const { palette: _new, ...old } = { ...DEFAULT_SETTINGS, textSize: 'large' as const, mysteryStyle: 'parchment' as const };
    expect(sanitizeSettings(old)).toEqual({ ...old, palette: 'standard' });
    for (const junk of ['Red-green', 1, true, null, {}, ['red-green']]) expect(sanitizeSettings({ palette: junk })!.palette).toBe('standard');
    for (const p of ['standard', 'red-green', 'blue-yellow'] as const) expect(sanitizeSettings({ palette: p })!.palette).toBe(p);
  });
});
