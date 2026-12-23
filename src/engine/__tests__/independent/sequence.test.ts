/**
 * Independent ground truth for `visual.sequence` (v2), for the single-shape,
 * orbit and count layouts (the ones the v2 recipes use). Features are read
 * from each drawn figure — number of shapes, shape kind, shading, size,
 * turn (mod 8) and, on the ring, the position by its angle about the centre —
 * and each feature's missing value is predicted with this file's own
 * hypotheses: constant, cycles of 2, 3 or 4 (only once a repeat is visible),
 * and steady steps (mod 8 for turns and ring positions). Every prediction
 * must be unique, and exactly the marked option must match them all.
 */
import { describe, expect, it } from 'vitest';
import type { Figure, Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(12, Math.round(Number(process.env.MV_SEEDS ?? 40) / 3));
type Features = Record<string, number | string>;

function features(f: Figure, layout: 'orbit' | 'count' | 'single'): Features {
  const g = f.glyphs;
  const main = g[0];
  const out: Features = { count: g.length, shape: main.shape, shade: main.shade };
  if (layout === 'orbit') {
    // the turning shape sits in the centre; a small marker travels round the ring
    const centre = g.find((x) => x.r > 8)!;
    const marker = g.find((x) => x.r <= 8)!;
    const a = Math.atan2(marker.x - 50, -(marker.y - 50));
    Object.assign(out, { shape: centre.shape, shade: centre.shade });
    out.pos = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
    out.rot = ((centre.rot % 8) + 8) % 8;
  } else if (layout === 'single') {
    out.size = main.r;
    out.rot = ((main.rot % 8) + 8) % 8;
  }
  return out;
}

function predict(vals: (number | string | null)[], missing: number, cyclic: boolean, numeric: boolean): Set<string> {
  const out = new Set<string>();
  const known = vals.map((_, i) => i).filter((i) => i !== missing);
  if (known.every((i) => vals[i] === vals[known[0]])) out.add(String(vals[known[0]]));
  for (const p of [2, 3, 4]) {
    if (!known.some((i) => known.some((j) => j > i && (j - i) % p === 0))) continue;
    if (!known.every((i) => known.every((j) => i % p !== j % p || vals[i] === vals[j]))) continue;
    const anchor = known.find((i) => i % p === missing % p);
    if (anchor !== undefined) out.add(String(vals[anchor]));
  }
  if (numeric) {
    const a = vals[known[0]] as number;
    const b = vals[known[1]] as number;
    const gap = known[1] - known[0];
    for (let step = -8; step <= 8; step++) {
      const at = (i: number) => (cyclic ? (((a + step * (i - known[0])) % 8) + 8) % 8 : a + step * (i - known[0]));
      if (gap && known.every((i) => at(i) === vals[i])) out.add(String(at(missing)));
    }
    void b;
  }
  return out;
}

function check(p: Puzzle): boolean {
  const seq = p.display.blocks.find((b) => b.type === 'sequence');
  if (!seq || seq.type !== 'sequence') throw new Error('no sequence');
  const figs = seq.items.map((it) => (it && it.kind === 'figure' ? it.figure : null));
  const missing = figs.indexOf(null);
  const shown = figs.filter((f): f is Figure => !!f);
  const grid = shown.some((f) => f.glyphs.length > 1 && f.frame !== 'ring8' && new Set(f.glyphs.map((g) => g.shape)).size >= 1 && f.frame === 'grid3');
  if (grid || shown.some((f) => f.frame === 'grid3')) return false; // grid patterns march around the slot ring: not covered here
  const layout = shown.some((f) => f.frame === 'ring8' || f.glyphs.some((x) => x.r <= 8 && Math.hypot(x.x - 50, x.y - 50) > 30))
    ? 'orbit'
    : shown.some((f) => f.glyphs.length > 1)
      ? 'count'
      : 'single';
  const feats = figs.map((f) => (f ? features(f, layout) : null));
  const keys = Object.keys(feats.find(Boolean)!);
  const want: Features = {};
  for (const k of keys) {
    const vals = feats.map((f) => (f ? f[k] : null));
    const preds = predict(vals, missing, k === 'rot' || k === 'pos', typeof vals.find((v) => v !== null) === 'number');
    expect(preds.size, `${p.id}: ${k} is ambiguous (${[...preds].join(', ')})`).toBe(1);
    want[k] = [...preds][0];
  }
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  const ok = p.interaction.choices.map((c) => {
    const f = features((c.visual as { figure: Figure }).figure, layout);
    return keys.every((k) => String(f[k]) === want[k]);
  });
  expect(ok.filter(Boolean).length, p.id).toBe(1);
  expect(ok[p.interaction.choices.findIndex((c) => c.id === (p.answer as { correct: string }).correct)]).toBe(true);
  return true;
}

describe('visual.sequence — independent check', () => {
  const puzzles = samplePuzzles('visual.sequence', PER_TIER, 'ind-seq');
  it('samples every tier and every v2 recipe', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    expect(new Set(puzzles.map((p) => (p.hidden as { recipe?: string }).recipe).filter(Boolean)).size).toBe(3);
  });
  it('checks most of the sample (grid patterns aside)', () => {
    expect(puzzles.filter((p) => check(p)).length).toBeGreaterThan(puzzles.length / 2);
  });
});
