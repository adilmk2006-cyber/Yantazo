/**
 * Accent colours must stay readable: every category accent needs WCAG AA
 * contrast (4.5:1, the text threshold) on each dark surface it is drawn on.
 * Colours are read from the stylesheet itself so later edits are checked.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_CATEGORIES } from '../engine/types';
import { contrast, declared, rgb } from './colour';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8') + readFileSync(new URL('./global.css', import.meta.url), 'utf8');
const root = { ...declared(css, ':root'), ...declared(css, ":root,\nhtml[data-palette='standard']") };
const token = (name: string) => rgb(root[`--${name}`]);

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
