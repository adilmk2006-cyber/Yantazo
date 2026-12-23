/**
 * Independent ground truth for `visual.oddone` (v2). The rule is identified
 * from the explanation's wording; the property it names is recomputed for
 * every panel from the figure data with this file's own geometry (mirror
 * reflections about four axes, a containment test, segment crossings,
 * joined line ends, dot and side counts, turning and mirroring glyphs), and
 * exactly the marked panel must be the one that differs.
 */
import { describe, expect, it } from 'vitest';
import type { Figure, Glyph, Puzzle } from '../../types';
import { shapeInfo } from '../../visual/shapes';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(10, Math.round(Number(process.env.MV_SEEDS ?? 40) / 4));
const dot = (g: Glyph) => g.r <= 5;
const r1 = (x: number) => Math.round(x * 10) / 10;
const SIDES: Record<string, number> = { triangle: 3, square: 4, pentagon: 5, hexagon: 6 };

function glyphSig(g: Glyph): string {
  const info = shapeInfo(g.shape);
  const rot = ((g.rot % info.period) + info.period) % info.period;
  return `${g.shape}:${r1(g.x)},${r1(g.y)}:${g.r}:${rot}:${!info.achiral && g.mirror ? 1 : 0}:${g.shade}`;
}
const sig = (gs: Glyph[]) => gs.map(glyphSig).sort().join(';');
const turned = (gs: Glyph[], k: number) =>
  gs.map((g) => {
    const t = (k * Math.PI) / 4;
    const dx = g.x - 50;
    const dy = g.y - 50;
    return { ...g, x: r1(50 + dx * Math.cos(t) - dy * Math.sin(t)), y: r1(50 + dx * Math.sin(t) + dy * Math.cos(t)), rot: g.rot + k };
  });
const flipped = (gs: Glyph[]) => gs.map((g) => ({ ...g, x: r1(100 - g.x), rot: -g.rot, mirror: !g.mirror }));

function mirrorLines(f: Figure): number {
  const gs = f.glyphs;
  const s0 = sig(gs);
  const maps: ((x: number, y: number) => [number, number])[] = [(x, y) => [100 - x, y], (x, y) => [x, 100 - y], (x, y) => [y, x], (x, y) => [100 - y, 100 - x]];
  return maps.filter((m) => sig(gs.map((g) => ({ ...g, x: r1(m(g.x, g.y)[0]), y: r1(m(g.x, g.y)[1]) }))) === s0).length;
}
function crossings(f: Figure): number {
  const ls = f.lines ?? [];
  const o = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
  let n = 0;
  for (let i = 0; i < ls.length; i++)
    for (let j = i + 1; j < ls.length; j++) {
      const a = ls[i];
      const b = ls[j];
      const d1 = o(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1);
      const d2 = o(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2);
      const d3 = o(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1);
      const d4 = o(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2);
      if (d1 * d2 < 0 && d3 * d4 < 0) n++;
    }
  return n;
}
function loops(f: Figure): number {
  const ls = f.lines ?? [];
  const groups: Set<string>[] = [];
  for (const l of ls) {
    const ends = [`${Math.round(l.x1)},${Math.round(l.y1)}`, `${Math.round(l.x2)},${Math.round(l.y2)}`];
    const hit = groups.filter((g) => ends.some((e) => g.has(e)));
    const merged = new Set<string>(ends);
    for (const g of hit) for (const e of g) merged.add(e);
    for (const g of hit) groups.splice(groups.indexOf(g), 1);
    groups.push(merged);
  }
  return groups.length;
}
function inside(f: Figure): boolean {
  const big = f.glyphs.find((g) => g.r >= 30)!;
  const d = f.glyphs.find(dot)!;
  const sides = SIDES[big.shape] ?? 0;
  const inner = sides ? big.r * Math.cos(Math.PI / sides) : big.r;
  return Math.hypot(d.x - big.x, d.y - big.y) + d.r < inner;
}

/** The property each rule's wording names. */
function propertyFor(rule: string): (f: Figure) => string | number | boolean {
  if (/lines? of symmetry/.test(rule)) return mirrorLines;
  if (/number of dots equals the number of sides/.test(rule)) return (f) => f.glyphs.filter(dot).length === SIDES[f.glyphs.find((g) => g.r >= 30)!.shape];
  if (/(an even|an odd) number of dots/.test(rule)) return (f) => f.glyphs.filter(dot).length % 2;
  if (/dot is (inside|outside)/.test(rule)) return inside;
  if (/cross each other/.test(rule)) return crossings;
  if (/closed loop|separate closed loops/.test(rule)) return loops;
  if (/two shapes of the same kind/.test(rule))
    return (f) => {
      const kinds = f.glyphs.filter((g) => !dot(g)).map((g) => g.shape);
      return kinds.length === 3 && new Set(kinds).size === 2;
    };
  if (/largest shape is the only solid/.test(rule))
    return (f) => {
      const main = f.glyphs.filter((g) => !dot(g));
      const max = Math.max(...main.map((g) => g.r));
      return main.filter((g) => g.r === max).length === 1 && main.filter((g) => g.shade === 3).length === 1 && main.find((g) => g.r === max)!.shade === 3;
    };
  if (/mirror-symmetric about a vertical line/.test(rule)) return (f) => sig(flipped(f.glyphs)) === sig(f.glyphs);
  if (/same arrangement, only rotated/.test(rule)) return (f) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => sig(turned(f.glyphs, k))).sort()[0];
  throw new Error(`unknown rule: ${rule}`);
}

function check(p: Puzzle) {
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  const figs = p.interaction.choices.map((c) => (c.visual as { figure: Figure }).figure);
  const prop = propertyFor(p.explanation.rule);
  const vals = figs.map((f) => String(prop(f)));
  const counts = new Map<string, number>();
  for (const v of vals) counts.set(v, (counts.get(v) ?? 0) + 1);
  const ci = p.interaction.choices.findIndex((c) => c.id === (p.answer as { correct: string }).correct);
  if (/same arrangement, only rotated/.test(p.explanation.rule)) {
    // the odd one is a mirror image: no turn of it matches the others, but a turn of its mirror does
    const others = figs.filter((_, i) => i !== ci);
    const base = sig(others[0].glyphs);
    for (const f of others) expect([0, 1, 2, 3, 4, 5, 6, 7].some((k) => sig(turned(f.glyphs, k)) === base)).toBe(true);
    expect([0, 1, 2, 3, 4, 5, 6, 7].some((k) => sig(turned(figs[ci].glyphs, k)) === base)).toBe(false);
    expect([0, 1, 2, 3, 4, 5, 6, 7].some((k) => sig(turned(flipped(figs[ci].glyphs), k)) === base)).toBe(true);
    return;
  }
  expect(counts.size).toBe(2);
  expect(counts.get(vals[ci])).toBe(1);
  // the value the rule states must be the one the other panels share
  const shared = vals.find((_, i) => i !== ci)!;
  const rule = p.explanation.rule;
  const num = (w: string) => (({ no: 0, one: 1, once: 1, two: 2, three: 3, four: 4 }) as Record<string, number>)[w] ?? Number(w);
  let m: RegExpExecArray | null;
  if ((m = /has (?:exactly )?(no|one|\d+) lines? of symmetry/.exec(rule))) expect(shared).toBe(String(num(m[1])));
  if ((m = /has an? (even|odd) number of dots/.exec(rule))) expect(shared).toBe(m[1] === 'even' ? '0' : '1');
  if ((m = /the dot is (inside|outside)/.exec(rule))) expect(shared).toBe(String(m[1] === 'inside'));
  if ((m = /cross each other (exactly once|exactly (\d+) times)/.exec(rule))) expect(shared).toBe(m[2] ?? '1');
  if (/form one closed loop/.test(rule)) expect(shared).toBe('1');
  if (/form two separate closed loops/.test(rule)) expect(shared).toBe('2');
}

describe('visual.oddone — independent check', () => {
  const puzzles = samplePuzzles('visual.oddone', PER_TIER, 'ind-odd');
  it('samples every tier and at least eight rule families', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    expect(new Set(puzzles.map((p) => (p.hidden as { principle: string }).principle)).size).toBeGreaterThanOrEqual(8);
  });
  for (const p of puzzles) it(`${p.id}: exactly the marked panel breaks the stated rule`, () => check(p));
});
