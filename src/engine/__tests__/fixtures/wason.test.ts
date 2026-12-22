/**
 * Hand-checked fixtures for W6 `wing.wason`. Each case was reasoned out on
 * paper: which cards could hide a break of the rule. `mustTurn` (the
 * verifier's check, which tries every hidden side) must agree.
 */
import { describe, expect, it } from 'vitest';
import type { Form } from '../../chance/wason';
import { mustTurn, ruleText, THEMES } from '../../chance/wason';

const letters = THEMES.find((t) => t.id === 'letters')!;
const coaster = THEMES.find((t) => t.id === 'coaster')!;
const turned = (form: Form, cards: [side: 'a' | 'b', value: string][], t = letters) => cards.filter(([side, value]) => mustTurn(t, form, { side, value })).map(([, v]) => v);
const CLASSIC: [side: 'a' | 'b', value: string][] = [
  ['a', 'E'],
  ['a', 'K'],
  ['b', '4'],
  ['b', '7'],
];

describe('the classic four cards: E, K, 4, 7', () => {
  it('"If a card has a vowel on one side, it has an even number on the other": turn E and 7', () => {
    /*
     * E: an odd number behind it would break the rule → turn.
     * K: the rule says nothing about consonants → leave.
     * 4: a consonant behind it is fine — the rule never says only vowels have even numbers → leave.
     * 7: a vowel behind it would break the rule → turn.
     */
    expect(ruleText(letters, 'if')).toBe('If a card has a vowel on one side, it has an even number on the other side.');
    expect(turned('if', CLASSIC)).toEqual(['E', '7']);
  });

  it('"only if" and the contrapositive say the same, so they need the same cards', () => {
    expect(turned('onlyif', CLASSIC)).toEqual(['E', '7']);
    expect(ruleText(letters, 'contra')).toBe('If a card does not have an even number on one side, it does not have a vowel on the other side.');
    expect(turned('contra', CLASSIC)).toEqual(['E', '7']);
  });

  it('"if and only if": every card could hide a break, so all four', () => {
    // E (odd behind), K (even behind), 4 (consonant behind), 7 (vowel behind)
    expect(turned('iff', CLASSIC)).toEqual(['E', 'K', '4', '7']);
  });

  it('a negated "then": "…it does not have an even number" forbids vowel with even — turn E and 4', () => {
    expect(ruleText(letters, 'negcons')).toBe('If a card has a vowel on one side, it does not have an even number on the other side.');
    expect(turned('negcons', CLASSIC)).toEqual(['E', '4']);
  });

  it('a negated "if": "If a card does not have a vowel…, it has an even number" forbids consonant with odd — turn K and 7', () => {
    expect(turned('negante', CLASSIC)).toEqual(['K', '7']);
  });
});

describe('a social rule: the roller coaster', () => {
  it('"If someone queues for the big roller coaster, they must be at least 120 cm tall": the coaster card and the short visitor', () => {
    /*
     * coaster: someone under 120 cm behind it would break the rule → check.
     * carousel: the rule does not cover other rides → leave.
     * 131 cm: tall people may queue anywhere → leave.
     * 104 cm: if this visitor queues for the coaster, the rule is broken → check.
     */
    const cards: [side: 'a' | 'b', value: string][] = [
      ['a', 'big roller coaster'],
      ['a', 'carousel'],
      ['b', '131 cm'],
      ['b', '104 cm'],
    ];
    expect(turned('if', cards, coaster)).toEqual(['big roller coaster', '104 cm']);
  });
});
