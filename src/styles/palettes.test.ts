/**
 * The colour palettes (11.4): every palette gives a value to every variable,
 * text stays readable, and in the two safe palettes the colours that are
 * compared with each other stay apart for the eyes the palette is for.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Vision } from './colour';
import { apart, contrast, declared, mix, rgb } from './colour';

const read = (n: string) => readFileSync(new URL(`./${n}.css`, import.meta.url), 'utf8');
const sheet = read('tokens');
const root = declared(sheet, ':root');
const high = declared(sheet, "html[data-contrast='high']");
const PALETTES = {
  standard: declared(sheet, ":root,\nhtml[data-palette='standard']"),
  'red-green': declared(sheet, "html[data-palette='red-green']"),
  'blue-yellow': declared(sheet, "html[data-palette='blue-yellow']"),
};
const EYES: Record<Exclude<keyof typeof PALETTES, 'standard'>, Vision[]> = { 'red-green': ['protan', 'deutan'], 'blue-yellow': ['tritan'] };
const SAFE = Object.keys(EYES) as (keyof typeof EYES)[];

/** A palette's colour, following var() references. */
function colour(p: keyof typeof PALETTES, name: string): string {
  const v = PALETTES[p][`--${name}`];
  const ref = /^var\(--([\w-]+)\)$/.exec(v);
  return ref ? colour(p, ref[1]) : v;
}
/** The two colours of a set that are hardest to tell apart. */
function closest(p: keyof typeof PALETTES, names: string[], eyes: Vision[]): { d: number; pair: string } {
  let best = { d: Infinity, pair: '' };
  for (const [i, a] of names.entries())
    for (const b of names.slice(i + 1))
      for (const e of eyes) {
        const d = apart(rgb(colour(p, a)), rgb(colour(p, b)), e);
        if (d < best.d) best = { d, pair: `${p}: ${a} and ${b} (${e})` };
      }
  return best;
}

const ACCENTS = ['cyan', 'purple', 'amber', 'green', 'red', 'pink', 'blue', 'teal', 'gold', 'coral', 'lilac', 'mint', 'sky'];
const SHADES = ['shade-0', 'shade-1', 'shade-2', 'shade-3'];
const INKS = ['amber-ink', 'amber-ink-2', 'red-ink', 'green-ink', 'green-ink-2', 'purple-ink', 'cyan-ink', 'cyan-ink-2'];
const SWATCHES = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `swatch-${i}`);

describe('every palette is complete', () => {
  it('defines exactly the same variables, all with a value', () => {
    const names = Object.keys(PALETTES.standard).sort();
    expect(names).toEqual([...ACCENTS, ...SHADES, 'chart-main', 'chart-compare', 'viz-highlight', 'viz-select', 'viz-wrong', ...INKS, ...SWATCHES].map((n) => `--${n}`).sort());
    for (const p of SAFE) expect(Object.keys(PALETTES[p]).sort(), p).toEqual(names);
    for (const p of Object.keys(PALETTES) as (keyof typeof PALETTES)[]) for (const n of names) expect(colour(p, n.slice(2)), `${p} ${n}`).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('covers every colour that the category classes and the right and wrong marks use', () => {
    const css = ['global', 'components', 'mysteries', 'visuals', 'player', 'screens', 'home', 'setup', 'shell', 'animate'].map(read).join('\n');
    const used = new Set([...css.matchAll(/var\(--([\w-]+)/g)].map((m) => m[1]));
    for (const n of [...ACCENTS, 'shade-0', 'chart-main', 'viz-wrong']) expect(used.has(n), n).toBe(true);
    for (const [, n] of css.matchAll(/(?<=\n)\.cat-(?!mixed)[a-z]+ \{\s*--cat: var\(--([\w-]+)\)/g)) expect(PALETTES.standard, n).toHaveProperty(`--${n}`);
    // Nothing that a palette or high contrast sets is set by both, so they combine.
    for (const n of Object.keys(high)) expect(PALETTES.standard, n).not.toHaveProperty(n);
    // No sheet has a colour of its own that a palette could not reach.
    expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/#[0-9a-f]{3,8}\b(?=[^{]*;)/i);
  });
});

describe('text stays readable in every palette', () => {
  it('accents and tints reach AA on every surface, also with high contrast', () => {
    for (const p of Object.keys(PALETTES) as (keyof typeof PALETTES)[])
      for (const s of ['--bg', '--bg-2', '--panel', '--panel-2'])
        for (const surface of [root[s], high[s] ?? root[s]])
          for (const n of [...ACCENTS, ...SHADES, ...INKS]) expect(contrast(rgb(colour(p, n)), rgb(surface)), `${p} ${n} on ${s}`).toBeGreaterThanOrEqual(4.5);
  });

  it('tints reach AA on a wash of their own colour, and swatches stand out from the card', () => {
    for (const p of Object.keys(PALETTES) as (keyof typeof PALETTES)[]) {
      for (const n of INKS) {
        const wash = mix(rgb(colour(p, n.replace(/-ink.*/, ''))), 0.2, rgb(root['--panel-2']));
        expect(contrast(rgb(colour(p, n)), wash), `${p} ${n}`).toBeGreaterThanOrEqual(4.5);
      }
      for (const n of SWATCHES) expect(contrast(rgb(colour(p, n)), rgb(root['--panel-2'])), `${p} ${n}`).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('the safe palettes keep colours apart', () => {
  const MARKS = ['green', 'red', 'amber', 'cyan'];
  const MAIN = ['cyan', 'purple', 'amber', 'pink', 'green', 'blue', 'teal'];
  const ROOMS = ['gold', 'coral', 'lilac', 'mint', 'sky'];
  const SETS: [string, string[], number][] = [
    ['right, wrong, highlight and selected', MARKS, 0.16],
    ['the four shades', SHADES, 0.16],
    ['the chart lines', ['chart-main', 'chart-compare'], 0.24],
    ['the main categories', MAIN, 0.085],
    ['the Wing rooms and games', ROOMS, 0.085],
    ['the named swatches', SWATCHES, 0.08],
  ];
  for (const [what, names, least] of SETS)
    it(what, () => {
      for (const p of SAFE) {
        const safe = closest(p, names, EYES[p]);
        expect(safe.d, safe.pair).toBeGreaterThanOrEqual(least);
        // …further apart than the standard colours are for the same eyes
        expect(safe.d, what).toBeGreaterThan(closest('standard', names, EYES[p]).d);
        // and still different to everybody else
        const usual = closest(p, names, ['usual']);
        expect(usual.d, usual.pair).toBeGreaterThanOrEqual(0.08);
      }
    });

  it('the measure itself tells known cases apart', () => {
    expect(apart(rgb('#000000'), rgb('#ffffff'), 'usual')).toBeCloseTo(1, 2);
    expect(apart(rgb('#7aa6ff'), rgb('#7aa6ff'), 'deutan')).toBe(0);
    // red and olive: far apart to most people, nearly the same with a red-green deficiency
    expect(apart(rgb('#c43b2f'), rgb('#7c6f12'), 'usual')).toBeGreaterThan(0.15);
    expect(apart(rgb('#c43b2f'), rgb('#7c6f12'), 'deutan')).toBeLessThan(0.08);
    // the same pair stays apart for someone who confuses blue and yellow
    expect(apart(rgb('#c43b2f'), rgb('#7c6f12'), 'tritan')).toBeGreaterThan(0.12);
  });
});

describe('parchment has the same palettes', () => {
  const paper = read('parchment');
  const base = declared(paper, '.is-parchment');
  const inks = [...ACCENTS, ...INKS].map((n) => `--${n}`).sort();
  it.each(SAFE)('%s: every ink, readable on every paper, marks and categories apart', (p) => {
    const own = declared(paper, `html[data-palette='${p}'] .is-parchment`);
    expect(Object.keys(own).sort()).toEqual(inks);
    for (const n of inks) {
      expect(base, n).toHaveProperty(n);
      for (const s of ['--bg', '--bg-2', '--panel', '--panel-2', '--panel-ink']) expect(contrast(rgb(own[n]), rgb(base[s])), `${n} on ${s}`).toBeGreaterThanOrEqual(4.5);
    }
    const marks = ['--green', '--red', '--amber', '--cyan'];
    for (const [i, a] of marks.entries()) for (const b of marks.slice(i + 1)) for (const e of EYES[p]) expect(apart(rgb(own[a]), rgb(own[b]), e), `${a} and ${b} (${e})`).toBeGreaterThanOrEqual(0.16);
  });
});
