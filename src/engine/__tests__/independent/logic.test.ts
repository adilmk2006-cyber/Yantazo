/**
 * Independent checks for logic.truth and logic.implication: the statements
 * are parsed from the TEXT the player reads and every case is re-evaluated
 * by brute force, so a wording slip or an evaluator bug both fail here.
 */
import { describe, expect, it } from 'vitest';
import { listItems, samplePuzzles } from './helpers';

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 };

/* ------------------------------------------------------------------ */
/* Truth-tellers and liars                                               */
/* ------------------------------------------------------------------ */

type World = { honest: boolean[]; culprit: number };
type Claim = (w: World) => boolean;

function parseStatement(text: string, speaker: number, names: string[]): Claim {
  const who = (s: string) => {
    if (s === 'I' || s === 'me') return speaker;
    const i = names.indexOf(s);
    if (i < 0) throw new Error(`unknown person "${s}" in "${text}"`);
    return i;
  };
  const P = '(I|me|[A-Z][a-z]+)';
  const rules: [RegExp, (m: RegExpMatchArray) => Claim][] = [
    [new RegExp(`^${P} (?:am|is) a liar\\.$`), (m) => (w) => !w.honest[who(m[1])]],
    [new RegExp(`^${P} always tells? the truth\\.$`), (m) => (w) => w.honest[who(m[1])]],
    [new RegExp(`^${P} and ${P} are the same type\\.$`), (m) => (w) => w.honest[who(m[1])] === w.honest[who(m[2])]],
    [new RegExp(`^${P} and ${P} are different types\\.$`), (m) => (w) => w.honest[who(m[1])] !== w.honest[who(m[2])]],
    [/^Exactly (one|two|three|four) of us (?:is a liar|are liars)\.$/, (m) => (w) => w.honest.filter((h) => !h).length === NUMBER_WORDS[m[1]]],
    [new RegExp(`^At least one of ${P} and ${P} is a liar\\.$`), (m) => (w) => !w.honest[who(m[1])] || !w.honest[who(m[2])]],
    [new RegExp(`^${P} and ${P} both tell the truth\\.$`), (m) => (w) => w.honest[who(m[1])] && w.honest[who(m[2])]],
    [new RegExp(`^If ${P} tells? the truth, then so (?:do I|does ([A-Z][a-z]+))\\.$`), (m) => (w) => !w.honest[who(m[1])] || w.honest[m[2] ? who(m[2]) : speaker]],
    [/^I did not take it\.$/, () => (w) => w.culprit !== speaker],
    [new RegExp(`^${P} took it\\.$`), (m) => (w) => w.culprit === who(m[1])],
    [new RegExp(`^${P} did not take it\\.$`), (m) => (w) => w.culprit !== who(m[1])],
    [new RegExp(`^It was either ${P} or ${P}\\.$`), (m) => (w) => w.culprit === who(m[1]) || w.culprit === who(m[2])],
  ];
  for (const [re, make] of rules) {
    const m = text.match(re);
    if (m) return make(m);
  }
  throw new Error(`unparsed statement "${text}"`);
}

describe('logic.truth, re-solved from the statements as written', () => {
  it('knights and knaves: exactly one consistent world, and its liars are the answer', () => {
    const puzzles = samplePuzzles('logic.truth', 60).filter((p) => p.interaction.type === 'multi');
    expect(puzzles.length).toBeGreaterThan(80);
    for (const p of puzzles) {
      const block = p.display.blocks[0];
      if (block.type !== 'statements' || p.interaction.type !== 'multi' || p.answer.type !== 'multi') throw new Error('unexpected shape');
      const names = block.items.map((s) => s.speaker);
      const claims = block.items.map((s, i) => parseStatement(s.text, i, names));
      const worlds: boolean[][] = [];
      for (let mask = 0; mask < 1 << names.length; mask++) {
        const honest = names.map((_, i) => !!((mask >> i) & 1));
        if (claims.every((c, i) => c({ honest, culprit: -1 }) === honest[i])) worlds.push(honest);
      }
      expect(worlds.length, p.id).toBe(1);
      const liars = names.filter((_, i) => !worlds[0][i]);
      const picked = p.interaction.choices.filter((c) => p.answer.type === 'multi' && p.answer.correct.includes(c.id)).map((c) => c.text);
      expect(picked.sort(), p.id).toEqual(liars.sort());
      expect(liars.length).toBeGreaterThan(0);
    }
  });

  it('one culprit: exactly one suspect makes the stated number of statements true', () => {
    const puzzles = samplePuzzles('logic.truth', 60).filter((p) => p.interaction.type === 'choice');
    expect(puzzles.length).toBeGreaterThan(80);
    for (const p of puzzles) {
      const block = p.display.blocks[0];
      if (block.type !== 'statements' || p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected shape');
      const names = block.items.map((s) => s.speaker);
      const claims = block.items.map((s, i) => parseStatement(s.text, i, names));
      const oneTrue = /Exactly one of them is telling the truth\./.test(p.prompt);
      const oneFalse = /Exactly one of them is lying\./.test(p.prompt);
      expect(oneTrue !== oneFalse, p.prompt).toBe(true);
      const want = oneTrue ? 1 : names.length - 1;
      const culprits = names.filter((_, c) => claims.filter((cl) => cl({ honest: [], culprit: c })).length === want);
      expect(culprits.length, p.id).toBe(1);
      const answer = p.interaction.choices.find((c) => p.answer.type === 'choice' && c.id === p.answer.correct)!;
      expect(answer.text).toBe(culprits[0]);
    }
  });
});

/* ------------------------------------------------------------------ */
/* Logical implication                                                  */
/* ------------------------------------------------------------------ */

// Every phrase the puzzles use, written out here: [variable, value].
const PHRASES: Record<string, [string, boolean]> = {
  'the alarm is ringing': ['alarm', true],
  'the alarm is silent': ['alarm', false],
  'the guard is awake': ['guard', true],
  'the guard is asleep': ['guard', false],
  'the east door is open': ['door', true],
  'the east door is shut': ['door', false],
  'the lights are on': ['lights', true],
  'the lights are off': ['lights', false],
  'the dog is barking': ['dog', true],
  'the dog is quiet': ['dog', false],
  'it is raining': ['rain', true],
  'it is dry': ['rain', false],
  'the safe is locked': ['safe', true],
  'the safe is unlocked': ['safe', false],
  'the camera is recording': ['camera', true],
  'the camera is off': ['camera', false],
  'the gate is raised': ['gate', true],
  'the gate is lowered': ['gate', false],
  'the radio is on': ['radio', true],
  'the radio is off': ['radio', false],
};

type Model = Record<string, boolean>;
type Formula = (m: Model) => boolean;

function atom(phrase: string): { variable: string; f: Formula } {
  const key = phrase.charAt(0).toLowerCase() + phrase.slice(1);
  const hit = PHRASES[key];
  if (!hit) throw new Error(`unknown phrase "${phrase}"`);
  return { variable: hit[0], f: (m) => m[hit[0]] === hit[1] };
}

function parsePremise(text: string): { vars: string[]; f: Formula } {
  let m: RegExpMatchArray | null;
  const two = (a: string, b: string, op: (x: boolean, y: boolean) => boolean) => {
    const A = atom(a);
    const B = atom(b);
    return { vars: [A.variable, B.variable], f: (md: Model) => op(A.f(md), B.f(md)) };
  };
  if ((m = text.match(/^If (.+), then (.+)\.$/))) return two(m[1], m[2], (a, b) => !a || b);
  if ((m = text.match(/^Either (.+) or (.+) \(or both\)\.$/))) return two(m[1], m[2], (a, b) => a || b);
  if ((m = text.match(/^(.+) only if (.+)\.$/))) return two(m[1], m[2], (a, b) => !a || b);
  // "B unless C" means: if C is not the case, then B.
  if ((m = text.match(/^(.+) unless (.+)\.$/))) return two(m[1], m[2], (b, c) => c || b);
  if ((m = text.match(/^(.+)\.$/))) {
    const A = atom(m[1]);
    return { vars: [A.variable], f: A.f };
  }
  throw new Error(`unparsed premise "${text}"`);
}

describe('logic.implication, re-solved from the premises as written', () => {
  it('exactly one option holds in every situation where all premises hold', () => {
    const puzzles = samplePuzzles('logic.implication', 60);
    expect(puzzles.length).toBeGreaterThan(150);
    for (const p of puzzles) {
      const premises = listItems(p).map(parsePremise);
      const vars = [...new Set(premises.flatMap((x) => x.vars))];
      const models: Model[] = [];
      for (let mask = 0; mask < 1 << vars.length; mask++) {
        const m: Model = {};
        vars.forEach((v, i) => (m[v] = !!((mask >> i) & 1)));
        if (premises.every((x) => x.f(m))) models.push(m);
      }
      expect(models.length, `${p.id} premises are contradictory`).toBeGreaterThan(0);
      if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected shape');
      const entailed = p.interaction.choices.filter((c) => {
        const a = atom(c.text!.replace(/\.$/, ''));
        if (!vars.includes(a.variable)) return false; // a fresh variable is never forced
        return models.every((m) => a.f(m));
      });
      expect(entailed.map((c) => c.id), p.id).toEqual([p.answer.correct]);
    }
  });

  it('hand-checked fixture: the premises from the visual QA screenshot', () => {
    // 1 If the east door is shut, then the camera is recording.  2 The east door is open.
    // 3 If the east door is open, then the radio is on.  4 Either the gate is raised or it is raining (or both).
    // 5 Either the radio is off or the gate is lowered (or both).  6 If the alarm is ringing, then the radio is on.
    // Working: door open (2) → radio on (3) → gate lowered (5) → raining (4). So "It is raining." must be true;
    // "The camera is off." is not forced (1 says nothing when the door is open).
    const premises = [
      'If the east door is shut, then the camera is recording.',
      'The east door is open.',
      'If the east door is open, then the radio is on.',
      'Either the gate is raised or it is raining (or both).',
      'Either the radio is off or the gate is lowered (or both).',
      'If the alarm is ringing, then the radio is on.',
    ].map(parsePremise);
    const vars = [...new Set(premises.flatMap((x) => x.vars))];
    const models: Model[] = [];
    for (let mask = 0; mask < 1 << vars.length; mask++) {
      const m: Model = {};
      vars.forEach((v, i) => (m[v] = !!((mask >> i) & 1)));
      if (premises.every((x) => x.f(m))) models.push(m);
    }
    const forced = (s: string) => models.every((m) => atom(s).f(m));
    expect(forced('It is raining')).toBe(true);
    expect(forced('The camera is off')).toBe(false);
    expect(forced('The alarm is silent')).toBe(false);
    expect(forced('It is dry')).toBe(false);
  });
});
