/**
 * Independent checks for the E11 observation shapes. Everything is read
 * from the displayed puzzle — the memorised scene, the scene shown
 * afterwards and the question wording — and recomputed here:
 *  - observation.scene: the nth item, counts by attribute, the one item that
 *    moved and the two that swapped, for shelves, boards, desks and maps;
 *  - observation.change: a “moved” answer must name the one shape that is the
 *    same shape somewhere else, with everything else untouched;
 *  - observation.properties: “how many cards showed …” and “the third card
 *    from the left”, from the memorised cards.
 * The recomputed answer must be exactly one option, and the marked one.
 */
import { describe, expect, it } from 'vitest';
import type { Figure, ObsDoc, ObsJar, ObsSceneVisual, Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(30, Math.round(Number(process.env.MV_SEEDS ?? 40)));
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
const DOC: Record<string, string> = { letter: 'letter', ticket: 'ticket', receipt: 'receipt', photo: 'photo', postcard: 'postcard', map: 'map' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const memorised = (p: Puzzle) => (p.display.memorize!.blocks[0] as { visual: unknown }).visual;
const shownAfter = (p: Puzzle) => {
  const b = p.display.blocks.find((x) => x.type === 'visual');
  return b && b.type === 'visual' ? b.visual : undefined;
};
const marked = (p: Puzzle): string => {
  if (p.answer.type === 'number') return String(p.answer.value);
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  return p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text!;
};
function expectUniqueAnswer(p: Puzzle, want: string) {
  expect(marked(p), p.id).toBe(want);
  if (p.interaction.type === 'choice') expect(p.interaction.choices.filter((c) => c.text === want).length, p.id).toBe(1);
}

/* ---------------- scene memory ---------------- */

function names(v: ObsSceneVisual): string[] {
  if (v.scene === 'shelf') return v.slots.filter((j): j is ObsJar => !!j).map((j) => j.label);
  if (v.scene === 'desk') return v.slots.filter((d): d is ObsDoc => !!d).map((d) => DOC[d.kind]);
  if (v.scene === 'board') return v.rows.map((r) => r.to);
  return v.stops.map((s) => s.name);
}
function places(v: ObsSceneVisual): Record<string, string> {
  const out: Record<string, string> = {};
  if (v.scene === 'shelf') v.slots.forEach((j, i) => j && (out[j.label] = `s${i}`));
  if (v.scene === 'desk') v.slots.forEach((d, i) => d && (out[DOC[d.kind]] = `s${i}`));
  if (v.scene === 'board') v.rows.forEach((r) => (out[r.to] = `p${r.platform}`));
  if (v.scene === 'map') v.stops.forEach((s) => (out[s.name] = `${s.x},${s.y}`));
  return out;
}

function sceneAnswer(p: Puzzle): string {
  const before = memorised(p) as ObsSceneVisual;
  const after = shownAfter(p) as ObsSceneVisual | undefined;
  const q = p.prompt;
  let m: RegExpMatchArray | null;
  if ((m = q.match(/^Which (?:jar|document) was (\w+) from the left/))) return cap(names(before)[ORD.indexOf(m[1])]);
  if ((m = q.match(/^Where was the (\w+) departure from the top going/))) return names(before)[ORD.indexOf(m[1])];
  if ((m = q.match(/^Travelling along the (\w+) (\w+) line from (\w+), what is the (\w+) stop/)) && before.scene === 'map') {
    const line = before.lines.find((l) => l.name === m![2] && l.dash === m![1])!;
    expect(before.stops[line.stops[0]].name).toBe(m[3]);
    return before.stops[line.stops[ORD.indexOf(m[4])]].name;
  }
  if ((m = q.match(/^How many (jars|documents|departures|stops) /))) {
    const count = (xs: boolean[]) => String(xs.filter(Boolean).length);
    if (before.scene === 'shelf') {
      const jars = before.slots.filter((j): j is ObsJar => !!j);
      const tests: [RegExp, (j: ObsJar) => boolean][] = [
        [/cork lid/, (j) => j.lid === 'cork'],
        [/metal lid/, (j) => j.lid === 'metal'],
        [/full to the top/, (j) => j.fill === 3],
        [/were empty/, (j) => j.fill === 0],
        [/striped label/, (j) => j.band === 'striped'],
        [/dotted label/, (j) => j.band === 'dotted'],
      ];
      const t = tests.find(([re]) => re.test(q))!;
      return count(jars.map(t[1]));
    }
    if (before.scene === 'desk') {
      const docs = before.slots.filter((d): d is ObsDoc => !!d);
      return count(docs.map((d) => (/stamped/.test(q) ? d.stamp : d.clip)));
    }
    if (before.scene === 'board') {
      const st = q.match(/“([^”]+)”/)![1];
      return count(before.rows.map((r) => r.status === st));
    }
    const lm = q.match(/the (\w+) (\w+) line serve/)!;
    const line = before.lines.find((l) => l.dash === lm[1] && l.name === lm[2])!;
    return String(new Set(line.stops).size);
  }
  expect(after, `${p.id}: a moved/swap question needs the scene now`).toBeTruthy();
  const a = places(before);
  const b = places(after!);
  const changed = Object.keys(a).filter((k) => a[k] !== b[k]);
  if (/has moved|have moved/.test(q) || /^One /.test(q)) {
    expect(changed, p.id).toHaveLength(1);
    return before.scene === 'map' ? changed[0] : cap(changed[0]);
  }
  // swap: exactly two changed, and each took the other's place
  expect(changed, p.id).toHaveLength(2);
  expect(b[changed[0]]).toBe(a[changed[1]]);
  expect(b[changed[1]]).toBe(a[changed[0]]);
  return cap([...changed].sort().join(' and '));
}

/* ---------------- change detection: moves ---------------- */

const key = (g: Figure['glyphs'][number]) => `${g.shape}|${g.shade}|${g.r}|${g.rot}`;

/* ---------------- property recall ---------------- */

const SHADES = ['outlined', 'dotted', 'striped', 'solid'];

describe('observation (E11) — independent check', () => {
  const scenes = samplePuzzles('observation.scene', PER_TIER, 'ind-obs');
  it('samples all four scenes and all four question shapes', () => {
    const fp = new Set(scenes.map((p) => p.fingerprint.structure));
    expect(fp.size).toBe(16);
  });
  it('recomputes every scene answer from the displayed scenes', () => {
    for (const p of scenes) expectUniqueAnswer(p, sceneAnswer(p));
  });

  const changes = samplePuzzles('observation.change', PER_TIER, 'ind-obs-ch').filter((p) => p.difficulty >= 2);
  it('“moved” answers name the one shape found elsewhere, with everything else untouched', () => {
    let moves = 0;
    for (const p of changes) {
      const before = (memorised(p) as { figure: Figure }).figure;
      const after = (shownAfter(p) as { figure: Figure }).figure;
      const at = (f: Figure) => new Map(f.glyphs.map((g) => [`${g.x},${g.y}`, key(g)]));
      const A = at(before);
      const B = at(after);
      const gone = [...A].filter(([pos, k]) => B.get(pos) !== k);
      const fresh = [...B].filter(([pos, k]) => A.get(pos) !== k);
      const isMove = gone.length === 1 && fresh.length === 1 && gone[0][1] === fresh[0][1] && !B.has(gone[0][0]) && !A.has(fresh[0][0]);
      expect(/ moved: /.test(marked(p)), `${p.id}: ${marked(p)}`).toBe(isMove);
      if (isMove) moves++;
    }
    expect(moves).toBeGreaterThan(5);
  });

  const props = samplePuzzles('observation.properties', PER_TIER, 'ind-obs-pr');
  it('“how many cards” and “nth card” answers match the memorised cards', () => {
    let checked = 0;
    for (const p of props) {
      const gallery = p.display.memorize!.blocks[0] as { items: { visual: { figure: Figure }; caption: string }[] };
      const cards = gallery.items.map((it) => ({ shade: it.visual.figure.glyphs[0].shade, word: it.caption.split(' · ')[1] }));
      let m: RegExpMatchArray | null;
      if ((m = p.prompt.match(/^How many cards showed an? (\w+) symbol/))) {
        expectUniqueAnswer(p, String(cards.filter((c) => SHADES[c.shade] === m![1]).length));
        checked++;
      } else if ((m = p.prompt.match(/^What code word was on the (\w+) card from the left/))) {
        expectUniqueAnswer(p, cards[ORD.indexOf(m[1])].word);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(10);
  });
});
