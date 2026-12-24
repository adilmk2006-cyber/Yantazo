/**
 * Independent ground truth for `riddle.whatami` (v2).
 *
 * Works only from the displayed riddle and the raw tables in
 * `content/things.ts` — none of the generator's helpers. Each sentence of the
 * riddle is looked up in the tables' own wording (an attribute sentence is
 * read within the kind the riddle names), then every one of the table's
 * things is tested with this file's own reading of the value strings:
 * "a/b" might be either, "a+b" is both, "~" marks an arguable extra, "?" might
 * be anything, a second kind uses that kind's listed attributes, and a pun
 * fits the things it lists as having or possibly having the part. Exactly one
 * thing may fit, it must be the marked answer, every clue must be plainly
 * true of it, and every wrong option must plainly fail a clue its reason
 * quotes. Neither the riddle nor the hints may name the answer.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { KIND_CLUES, PUNS, THINGS, VALUE_CLUES } from '../../content/things';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(15, Math.round(Number(process.env.MV_SEEDS ?? 40) / 2));
const SILENT = new Set(['?', 'other']); // values with no sentence: never clued

type Spec = { kind: string } | { kind: string; attr: string; value: string } | { pun: string };

const split = (raw: string | undefined) => (raw === undefined ? ['?'] : raw.split(/[/+]/).map((x) => x.replace(/~$/, '')));
const plain = (raw: string | undefined) => (raw === undefined || raw.includes('/') || raw.includes('?') ? [] : raw.split('+').filter((x) => !x.endsWith('~')));

function mightFit(t: (typeof THINGS)[number], s: Spec): boolean {
  if ('pun' in s) return PUNS[s.pun].has.includes(t.id) || (PUNS[s.pun].might ?? []).includes(t.id);
  const inKind = t.kind === s.kind;
  const alsoKind = Object.prototype.hasOwnProperty.call(t.alsoAttrs, s.kind);
  if (!('attr' in s)) return inKind || alsoKind;
  if (!inKind && !alsoKind) return false;
  const raw = inKind ? t.attrs[s.attr] : (t.alsoAttrs as Record<string, Record<string, string>>)[s.kind][s.attr];
  const vals = split(raw);
  return vals.includes('?') || vals.includes(s.value);
}

function plainlyFits(t: (typeof THINGS)[number], s: Spec): boolean {
  if ('pun' in s) return PUNS[s.pun].has.includes(t.id);
  if (t.kind !== s.kind) return false;
  return !('attr' in s) || plain(t.attrs[s.attr]).includes(s.value);
}

/** Reads the riddle back into clues, using the tables' wording only. */
function readRiddle(text: string): Spec[] {
  const sentences = text.match(/[^.?]+[.?]/g)!.map((x) => x.trim());
  const body = sentences.slice(0, -1); // the last sentence is the closing question
  const kindOf = new Map<string, string>();
  for (const [k, list] of Object.entries(KIND_CLUES)) for (const x of list) kindOf.set(x, k);
  const punOf = new Map<string, string>();
  for (const [k, p] of Object.entries(PUNS)) for (const x of p.clues) punOf.set(x, k);
  const kinds = body.filter((x) => kindOf.has(x)).map((x) => kindOf.get(x)!);
  expect(kinds.length, text).toBeLessThanOrEqual(1);
  const kind = kinds[0];
  return body.map((x) => {
    if (kindOf.has(x)) return { kind: kindOf.get(x)! };
    if (punOf.has(x)) return { pun: punOf.get(x)! };
    expect(kind, `attribute sentence without a kind: ${x} IN ${text}`).toBeTruthy();
    const hits: Spec[] = [];
    for (const [attr, vals] of Object.entries(VALUE_CLUES[kind])) for (const [value, list] of Object.entries(vals)) if (list.includes(x)) hits.push({ kind, attr, value });
    expect(hits.length, `sentence “${x}” within ${kind}`).toBe(1);
    return hits[0];
  });
}

const mentions = (text: string, words: string[]) => words.some((w) => new RegExp(`\\b${w.replace(/[-]/g, '\\-')}s?\\b`, 'i').test(text));

function check(p: Puzzle) {
  const text = (p.display.blocks[0] as { text: string }).text;
  const specs = readRiddle(text);
  const fit = THINGS.filter((t) => specs.every((s) => mightFit(t, s)));
  expect(
    fit.map((t) => t.id),
    `${p.id}: ${text}`,
  ).toHaveLength(1);
  const answer = fit[0];
  if (p.answer.type !== 'text') throw new Error('text answer expected');
  expect(p.answer.accepted, p.id).toEqual(answer.accepted);
  for (const s of specs) expect(plainlyFits(answer, s), `${p.id}: ${JSON.stringify(s)} is not plainly true of ${answer.id}`).toBe(true);
  expect(mentions(text, answer.accepted), `${p.id} names its answer`).toBe(false);
  for (const h of p.hints) expect(mentions(h, answer.accepted), `${p.id} hint names the answer: ${h}`).toBe(false);
  // multiple-choice fallback
  if (p.interaction.type !== 'text') throw new Error('text interaction expected');
  const options = p.interaction.fallback!;
  const correct = options.find((o) => o.id === (p.answer as { fallbackCorrect?: string }).fallbackCorrect)!;
  expect(correct.text!.toLowerCase(), p.id).toBe(answer.name.toLowerCase());
  for (const o of options.filter((x) => x !== correct)) {
    const t = THINGS.find((x) => x.name.toLowerCase() === o.text!.toLowerCase())!;
    expect(t, o.text).toBeTruthy();
    const reason = p.explanation.alternatives.find((a) => a.label.endsWith(o.label) || a.label.includes(`Option ${o.label}`))?.reason ?? '';
    const quoted = reason.match(/“([^”]+)”/)?.[1];
    expect(quoted, `${p.id}: reason for ${o.text}`).toBeTruthy();
    // the quoted clue must be one of the riddle's, and the option must plainly fail it
    const sentences = text.match(/[^.?]+[.?]/g)!.map((x) => x.trim());
    const at = sentences.indexOf(`${quoted}.`);
    expect(at, `${p.id}: “${quoted}” is not in the riddle`).toBeGreaterThanOrEqual(0);
    expect(mightFit(t, specs[at]), `${p.id}: ${o.text} does fit “${quoted}”`).toBe(false);
  }
}

describe('riddle.whatami — independent check', () => {
  it('the table has at least 200 things, and the table alone singles out at least 200 of them', () => {
    expect(THINGS.length).toBeGreaterThanOrEqual(200);
    let identifiable = 0;
    for (const t of THINGS) {
      const specs: Spec[] = [];
      if (t.kind !== 'misc') {
        specs.push({ kind: t.kind });
        for (const attr of Object.keys(VALUE_CLUES[t.kind])) for (const value of plain(t.attrs[attr])) if (VALUE_CLUES[t.kind][attr][value]) specs.push({ kind: t.kind, attr, value });
      }
      for (const [k, pn] of Object.entries(PUNS)) if (pn.has.includes(t.id)) specs.push({ pun: k });
      if (THINGS.filter((x) => specs.every((s) => mightFit(x, s))).length === 1) identifiable++;
    }
    expect(identifiable).toBeGreaterThanOrEqual(200);
  });

  it('every value in the table is either worded or deliberately silent', () => {
    for (const t of THINGS) {
      if (t.kind === 'misc') continue;
      expect(Object.keys(t.attrs).sort(), t.id).toEqual(Object.keys(VALUE_CLUES[t.kind]).sort());
      for (const [attr, raw] of Object.entries(t.attrs)) for (const v of split(raw)) if (!SILENT.has(v)) expect(VALUE_CLUES[t.kind][attr][v], `${t.id}.${attr}=${v}`).toBeTruthy();
    }
    const ids = new Set(THINGS.map((t) => t.id));
    for (const [k, p] of Object.entries(PUNS)) for (const id of [...p.has, ...(p.might ?? [])]) expect(ids.has(id), `${k}: ${id}`).toBe(true);
  });

  const puzzles = samplePuzzles('riddle.whatami', PER_TIER, 'ind-wai');
  it('samples every tier and every mode', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    expect(new Set(puzzles.map((p) => (p.hidden as { mode: string }).mode)).size).toBe(3);
  });
  it('every sampled riddle has exactly one answer in the whole table', () => {
    for (const p of puzzles) check(p);
  });
  it('every clue is needed (dropping any non-kind clue lets a second thing in)', () => {
    for (const p of puzzles) {
      const specs = readRiddle((p.display.blocks[0] as { text: string }).text);
      const mode = (p.hidden as { mode: string }).mode;
      for (let i = 0; i < specs.length; i++) {
        const s = specs[i];
        if (!('pun' in s) && !('attr' in s)) continue;
        if ('pun' in s && mode === 'mixed' && specs.filter((x) => 'pun' in x).length === 1) continue;
        const rest = specs.filter((_, j) => j !== i);
        expect(THINGS.filter((t) => rest.every((r) => mightFit(t, r))).length, `${p.id}: clue ${i} is not needed`).toBeGreaterThan(1);
      }
    }
  });
});
