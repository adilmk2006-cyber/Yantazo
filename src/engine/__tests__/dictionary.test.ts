/** The shared dictionary (W7, later W12/W17/W18): size, content and the message deck it must cover. */
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { dictionary, displayWords, isWord } from '../content/dictionary';
import { composeMessage, MESSAGES, TEMPLATE_WORDS } from '../content/messages';
import { createRng } from '../rng';

describe('dictionary', () => {
  it('has 3,000–6,000 headwords and stays under 40 KB gzipped', () => {
    const d = dictionary();
    expect(d.heads.length).toBeGreaterThanOrEqual(3000);
    expect(d.heads.length).toBeLessThanOrEqual(6000);
    const src = readFileSync(new URL('../content/dictionary.ts', import.meta.url));
    expect(gzipSync(src, { level: 9 }).length).toBeLessThan(40 * 1024);
  });

  it('holds plain lowercase words only', () => {
    for (const w of dictionary().all) expect(w, w).toMatch(/^[a-z]+$/);
  });

  it('knows common words, both spellings, inflections and irregular forms — and rejects made-up ones', () => {
    for (const w of ['a', 'i', 'the', 'key', 'keys', 'crossed', 'hidden', 'children', 'went', 'colour', 'color', 'harbour', 'tuesday', 'tuesdays', 'stopped', 'tries', 'happier']) expect(isWord(w), w).toBe(true);
    for (const w of ['zzz', 'runned', 'childs', 'qwerty', 'goed']) expect(isWord(w), w).toBe(false);
    expect(isWord('KEYS')).toBe(true);
  });

  it('never offers a sensitive word for display, though membership still knows it', () => {
    const shown = new Set(displayWords());
    for (const w of ['kill', 'gun', 'guns', 'murder', 'drunk']) {
      expect(isWord(w), w).toBe(true);
      expect(shown.has(w), w).toBe(false);
    }
    expect(shown.has('cat')).toBe(true);
    expect(displayWords({ headsOnly: true }).length).toBeLessThan(shown.size);
  });

  it('covers every word of every cipher message, authored or composed', () => {
    for (const m of MESSAGES) for (const w of m.split(' ')) expect(isWord(w), `${w} in "${m}"`).toBe(true);
    for (const w of TEMPLATE_WORDS) expect(isWord(w), w).toBe(true);
    for (let i = 0; i < 300; i++) {
      const m = composeMessage(createRng(`compose-${i}`));
      for (const w of m.split(' ')) expect(isWord(w), `${w} in "${m}"`).toBe(true);
    }
    expect(new Set(MESSAGES).size).toBe(MESSAGES.length);
  });
});
