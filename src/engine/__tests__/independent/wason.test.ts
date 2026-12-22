/**
 * Independent ground truth for W6 Wason puzzles.
 *
 * Reads the rule exactly as displayed, splits it into its two clauses,
 * recognises what each clause talks about and whether it is negated, reads
 * each card's face with its own predicates, and decides which cards could
 * hide a break by trying both truth values for the hidden side — none of the
 * engine's theme tables or logic is used. The result must be the answer.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

/** Predicates the rules can mention, with how to read a card face for each. */
const PREDICATES: { key: RegExp; face: (v: string) => boolean | null }[] = [
  { key: /vowel/, face: (v) => (/^[A-Z]$/.test(v) ? 'AEIOU'.includes(v) : null) },
  { key: /even number/, face: (v) => (/^\d$/.test(v) ? Number(v) % 2 === 0 : null) },
  { key: /circle/, face: (v) => (['circle', 'square', 'triangle', 'star'].includes(v) ? v === 'circle' : null) },
  { key: /triangle/, face: (v) => (['circle', 'square', 'triangle', 'star'].includes(v) ? v === 'triangle' : null) },
  { key: /BLUE/, face: (v) => (/^[A-Z]{3,}$/.test(v) ? v === 'BLUE' : null) },
  { key: /RED/, face: (v) => (/^[A-Z]{3,}$/.test(v) ? v === 'RED' : null) },
  { key: /big roller coaster/, face: (v) => (/coaster|carousel|teacup|ghost/.test(v) ? v === 'big roller coaster' : null) },
  { key: /120 cm/, face: (v) => (/^\d+ cm$/.test(v) ? parseInt(v, 10) >= 120 : null) },
  { key: /in the lab/, face: (v) => (/^in the /.test(v) ? v === 'in the lab' : null) },
  { key: /goggles/, face: (v) => (/goggles/.test(v) ? v === 'wearing goggles' : null) },
  { key: /sealed/, face: (v) => (v === 'sealed' || v === 'open' ? v === 'sealed' : null) },
  { key: /50p stamp/, face: (v) => (/p stamp$/.test(v) ? v === '50p stamp' : null) },
  { key: /first class/, face: (v) => (/class$/.test(v) ? v === 'first class' : null) },
  { key: /gold ticket/, face: (v) => (/ticket$/.test(v) ? v === 'gold ticket' : null) },
];

interface Clause {
  pred: number;
  negated: boolean;
}

function clause(text: string): Clause {
  // the colour words BLUE and RED are matched before the shapes so "the word RED" is not read as a shape
  const pred = PREDICATES.findIndex((p) => p.key.test(text));
  if (pred < 0) throw new Error(`no predicate in "${text}"`);
  const negated = /\bdoes not\b|\bnot\b|\bunder\b|\bno\b/.test(text);
  return { pred, negated };
}

function readRule(rule: string): { kind: 'if' | 'iff'; first: Clause; second: Clause } {
  let m: RegExpMatchArray | null;
  if ((m = rule.match(/^(.*) if and only if (.*)\.$/))) return { kind: 'iff', first: clause(m[1]), second: clause(m[2]) };
  if ((m = rule.match(/^(.*) only if (.*)\.$/))) return { kind: 'if', first: clause(m[1]), second: clause(m[2]) };
  if ((m = rule.match(/^If (.*?), (.*)\.$/))) return { kind: 'if', first: clause(m[1]), second: clause(m[2]) };
  throw new Error(`unreadable rule "${rule}"`);
}

function mustTurn(p: Puzzle): string[] {
  const ruleBlock = p.display.blocks.find((b) => b.type === 'text' && b.text.startsWith('Rule: '));
  if (!ruleBlock || ruleBlock.type !== 'text') throw new Error('no rule');
  const r = readRule(ruleBlock.text.replace(/^Rule: /, ''));
  const holds = (x: boolean, y: boolean) => {
    const a = r.first.negated ? !x : x;
    const b = r.second.negated ? !y : y;
    return r.kind === 'iff' ? a === b : !a || b;
  };
  if (p.interaction.type !== 'multi') throw new Error('not multi');
  return p.interaction.choices
    .filter((c) => {
      const v = c.text ?? '';
      const onFirst = PREDICATES[r.first.pred].face(v);
      const onSecond = PREDICATES[r.second.pred].face(v);
      // the card shows one of the two kinds; the hidden side can be true or false for the other
      if (onFirst !== null && onSecond === null) return [true, false].some((h) => !holds(onFirst, h));
      if (onSecond !== null && onFirst === null) return [true, false].some((h) => !holds(h, onSecond));
      throw new Error(`cannot read card "${v}"`);
    })
    .map((c) => c.id);
}

const puzzles = samplePuzzles('wing.wason', 40);

describe('wing.wason re-read from what the player sees', () => {
  it('samples every tier and every rule form', () => {
    expect(new Set(puzzles.map((p) => p.difficulty))).toEqual(new Set([1, 2, 3, 4]));
    expect(new Set(puzzles.map((p) => (p.hidden as { form: string }).form))).toEqual(new Set(['if', 'onlyif', 'contra', 'iff', 'negcons', 'negante']));
  });

  it('the cards to turn are exactly those that could hide a break of the rule as written', () => {
    for (const p of puzzles) {
      if (p.answer.type !== 'multi') throw new Error('not multi');
      expect(mustTurn(p).sort(), `${p.id}`).toEqual([...p.answer.correct].sort());
    }
  });

  it('every puzzle shows one card of each kind: P, not-P, Q and not-Q', () => {
    for (const p of puzzles) {
      if (p.interaction.type !== 'multi') throw new Error('not multi');
      expect(new Set(p.interaction.choices.map((c) => c.text)).size, p.id).toBe(4);
    }
  });
});
