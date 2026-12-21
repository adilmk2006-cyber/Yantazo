/**
 * Accent colours must stay readable: every category accent needs WCAG AA
 * contrast (4.5:1, the text threshold) on each dark surface it is drawn on.
 * Colours are read from the stylesheet itself so later edits are checked.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_CATEGORIES } from '../engine/types';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8') + readFileSync(new URL('./global.css', import.meta.url), 'utf8');
const root = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')));
const token = (name: string): string => {
  const m = root.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`token --${name} not found`);
  return m[1];
};

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('category accents', () => {
  it('every category has an accent class, and each accent reaches AA on every surface', () => {
    const surfaces = ['bg', 'bg-2', 'panel', 'panel-2'].map(token);
    for (const c of ALL_CATEGORIES) {
      const rule = css.match(new RegExp(`\\.cat-${c} \\{\\s*--cat: var\\(--([a-z]+)\\);`));
      expect(rule, `.cat-${c}`).not.toBeNull();
      expect(css).toContain(`.chip-${c} {`);
      const accent = token(rule![1]);
      for (const s of surfaces) expect(contrast(accent, s), `${c} on ${s}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
