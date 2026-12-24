// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../../App';
import { makeBackup, readBackup } from '../../state/backup';
import type { AttemptRecord } from '../../state/progress';
import { emptyProfile, recordAttempt, rollProfile } from '../../state/progress';
import type { Slices } from '../../state/slices';
import { SLICE_KEYS, cleanSlices } from '../../state/slices';
import type { KeyValueStore } from '../../state/storage';
import { PREFIX, setStorageBackend } from '../../state/storage';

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

const attempt: AttemptRecord = {
  ref: { generator: 'logic.truthtellers', version: 1, difficulty: 2, seed: 'a' },
  category: 'logic',
  family: 'Truth-tellers',
  title: 'Two Doors',
  difficulty: 2,
  outcome: 'correct',
  score: 1,
  hintsUsed: 0,
  timeMs: 1000,
  replay: false,
  mode: 'endless',
};
function withSolves(n: number, extra: Record<string, unknown> = {}): Slices {
  let profile = emptyProfile(new Date(2020, 0, 1).getTime());
  for (let i = 0; i < n; i++) profile = recordAttempt(profile, attempt).profile;
  return cleanSlices({ profile, ...extra });
}

let store: MapStore;
const stored = () => Object.fromEntries(SLICE_KEYS.map((k) => [k, store.map.has(PREFIX + k) ? (JSON.parse(store.map.get(PREFIX + k)!) as unknown) : undefined]));
const seed = (s: Slices) => SLICE_KEYS.forEach((k) => store.map.set(PREFIX + k, JSON.stringify(s[k])));

function open(path: string) {
  window.location.hash = `#${path}`;
  render(<App />);
}
async function choose(text: string, name = 'backup.json') {
  const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
  await act(async () => {
    fireEvent.change(input, { target: { files: [new File([text], name, { type: 'application/json' })] } });
    await new Promise((r) => setTimeout(r, 30));
  });
  return screen.findByRole('dialog');
}

let blobs: Blob[];
let names: string[];
beforeEach(() => {
  store = new MapStore();
  setStorageBackend(store);
  window.scrollTo = () => {};
  blobs = [];
  names = [];
  URL.createObjectURL = (b: Blob | MediaSource) => {
    blobs.push(b as Blob);
    return 'blob:x';
  };
  URL.revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    names.push(this.download);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const readBlob = (b: Blob) =>
  new Promise<string>((res) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.readAsText(b);
  });

describe('exporting', () => {
  it('downloads a dated file that reads back as the current progress', async () => {
    const state = withSolves(4);
    seed(state);
    open('/settings');
    fireEvent.click(screen.getByRole('button', { name: 'Export progress' }));
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(/^mindvault-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const r = readBackup(await readBlob(blobs[0]));
    // opening the app saves the weeks and months that have finished, so the file has those too
    expect(r.ok && r.checksumOk && r.data.profile).toEqual(rollProfile(state.profile));
    expect(await screen.findByText('Backup file created')).toBeTruthy();
  });
});

describe('importing', () => {
  it('previews, asks for confirmation, then replaces storage and memory together', async () => {
    seed(withSolves(2));
    const incoming = withSolves(11, { settings: { textSize: 'xlarge' }, cases: { 'x-case': { notes: { a: 'hello' } } }, meta: { backupDay: 9000 } });
    open('/settings');
    const dialog = await choose(makeBackup(incoming, new Date(2027, 1, 3, 12)));
    expect(dialog.textContent).toContain('3 February 2027');
    const row = within(dialog).getByRole('row', { name: /Puzzles solved/ });
    expect(
      within(row)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['11', '2']);
    // nothing has changed yet, and a safety copy of the current progress can be saved
    expect((stored().profile as { totalSolved: number }).totalSolved).toBe(2);
    fireEvent.click(within(dialog).getByRole('button', { name: /Save a copy of my current progress first/ }));
    const copy = readBackup(await readBlob(blobs[0]));
    expect(copy.ok && copy.summary.solved).toBe(2);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    const confirm = await screen.findByRole('dialog', { name: /Replace all progress/ });
    expect((stored().profile as { totalSolved: number }).totalSolved).toBe(2);
    fireEvent.click(within(confirm).getByRole('button', { name: 'Replace everything' }));
    // everything as in the file; its owner has played already, so the first-time tour is not offered
    expect(stored()).toEqual(JSON.parse(JSON.stringify({ ...incoming, meta: { ...incoming.meta, tour: 'done' } })));
    expect(document.documentElement.dataset.textSize).toBe('xlarge');
    // later changes build on the imported data, not on what was in memory before
    fireEvent.click(screen.getByRole('switch', { name: /High contrast/ }));
    expect(stored().settings).toMatchObject({ textSize: 'xlarge', highContrast: true });
    expect(stored().profile).toEqual(JSON.parse(JSON.stringify(incoming.profile)));
    act(() => {
      window.location.hash = '#/dashboard';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    await waitFor(() => expect(document.body.textContent).toContain('11'));
    expect((stored().profile as { totalSolved: number }).totalSolved).toBe(11);
  });

  it('cancelling at any step changes nothing', async () => {
    seed(withSolves(2));
    open('/settings');
    const before = JSON.stringify([...store.map]);
    const text = makeBackup(withSolves(5));
    let d = await choose(text);
    fireEvent.click(within(d).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    d = await choose(text);
    fireEvent.click(within(d).getByRole('button', { name: 'Continue' }));
    fireEvent.keyDown(await screen.findByRole('dialog', { name: /Replace all/ }), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(JSON.stringify([...store.map])).toBe(before);
  });

  it('warns about an edited file and shows its text as plain text', async () => {
    open('/settings');
    const f = JSON.parse(makeBackup(withSolves(3))) as { app: string; data: Record<string, unknown> };
    f.app = '<b>9</b>';
    f.data['<img src=x>'] = 1;
    const d = await choose(JSON.stringify(f));
    expect(d.textContent).toContain('This file was edited or damaged');
    fireEvent.click(within(d).getByRole('button', { name: /Import anyway/ }));
    const p = await screen.findByRole('dialog', { name: /Restore this backup/ });
    expect(p.textContent).toContain('<b>9</b>');
    expect(p.textContent).toContain('<img src=x>');
    expect(p.querySelector('img, b')).toBeNull();
  });

  it('shows imported puzzle titles and notes as plain text', async () => {
    const ref = { generator: 'no.such', version: 1, difficulty: 1, seed: 'q' };
    const evil = '<img src=x onerror=alert(1)>';
    seed(withSolves(1, { recent: [{ ref, title: evil, family: evil, category: 'logic', outcome: 'incorrect' }], saved: [{ ref, title: evil, family: evil, category: 'logic' }] }));
    open('/history');
    await waitFor(() => expect(document.body.textContent).toContain(evil));
    expect(document.querySelector('main img')).toBeNull();
  });

  it('refuses wrong, damaged and oversize files with a friendly message', async () => {
    seed(withSolves(2));
    open('/settings');
    const before = JSON.stringify([...store.map]);
    const texts: [string, RegExp][] = [
      ['not json', /damaged or is not a backup/],
      ['{"hello":1}', /not a MINDVAULT backup/],
      [' '.repeat(5 * 1024 * 1024 + 1), /larger than 5 MB/],
    ];
    for (const [text, msg] of texts) {
      const d = await choose(text);
      expect(d.textContent).toMatch(msg);
      expect(d.textContent).toContain('Your progress has not changed.');
      fireEvent.click(within(d).getByRole('button', { name: 'Close' }));
    }
    expect(JSON.stringify([...store.map])).toBe(before);
  });
});

describe('the reminder', () => {
  it('shows on Home after 30 days, and not again once dismissed or switched off', () => {
    seed(withSolves(3));
    open('/');
    const card = screen.getByRole('complementary', { name: 'Back up your progress?' });
    fireEvent.click(within(card).getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('complementary', { name: 'Back up your progress?' })).toBeNull();
    cleanup();
    open('/');
    expect(screen.queryByRole('complementary', { name: 'Back up your progress?' })).toBeNull();
    cleanup();
    store.map.delete(`${PREFIX}meta`);
    store.map.set(`${PREFIX}settings`, JSON.stringify({ backupReminder: false }));
    open('/');
    expect(screen.queryByRole('complementary', { name: 'Back up your progress?' })).toBeNull();
  });
  it('exporting from the reminder also settles it', () => {
    seed(withSolves(3));
    open('/');
    fireEvent.click(within(screen.getByRole('complementary', { name: 'Back up your progress?' })).getByRole('button', { name: 'Export progress' }));
    expect(names).toHaveLength(1);
    expect(screen.queryByRole('complementary', { name: 'Back up your progress?' })).toBeNull();
  });
});
