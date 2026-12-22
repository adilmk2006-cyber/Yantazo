/**
 * W6 — Wason selection (Curiosity Wing, Chance & Paradox).
 *
 * Four cards, a rule linking their two sides, and the question every
 * puzzle book gets wrong: which cards must be turned to check the rule?
 * Tier 1 uses social and everyday rules (rides and heights, lab goggles,
 * envelopes and stamps, first-class tickets), tier 2 abstract ones (letters
 * and numbers, shapes and colour words), tier 3 the same rules phrased with
 * "only if" or as a contrapositive, tier 4 a biconditional or a rule with a
 * negated part. The verifier tries every possible hidden side of every card.
 */
import type { GeneratorDef } from '../../generator';
import type { Choice, Difficulty, Puzzle, Skill } from '../../types';
import { choiceLabel } from '../../util';
import { variant, wording } from '../../wording';
import type { Form, WasonCard, WasonTheme } from '../../chance/wason';
import { allowed, mustTurn, ruleText, THEMES } from '../../chance/wason';

interface WasonHidden {
  theme: string;
  form: Form;
  cards: WasonCard[];
  [k: string]: unknown;
}

const IF_LIKE: Form[] = ['if', 'onlyif', 'contra'];

function pickFor(tier: Difficulty, rng: { pick<T>(xs: readonly T[]): T }): { theme: WasonTheme; form: Form } {
  if (tier === 1) return { theme: rng.pick(THEMES.filter((t) => t.family !== 'abstract')), form: 'if' };
  if (tier === 2) return { theme: rng.pick(THEMES.filter((t) => t.family === 'abstract')), form: 'if' };
  if (tier === 3) return { theme: rng.pick(THEMES), form: rng.pick<Form>(['onlyif', 'contra']) };
  return { theme: rng.pick(THEMES.filter((t) => t.family === 'abstract')), form: rng.pick<Form>(['iff', 'negcons', 'negante']) };
}

/** Why a card must, or need not, be turned — in words about this theme. */
function reasonFor(t: WasonTheme, form: Form, card: WasonCard): string {
  const hidden = card.side === 'a' ? [...t.b.yes, ...t.b.no] : [...t.a.yes, ...t.a.no];
  const breaker = hidden.find((h) => !allowed(form, t.a.yes.includes(card.side === 'a' ? card.value : h), t.b.yes.includes(card.side === 'b' ? card.value : h)));
  if (breaker) return `if its other side showed ‘${breaker}’, the rule would be broken — so it must be turned`;
  const P = t.plural;
  if (IF_LIKE.includes(form)) {
    if (card.side === 'a') return `the rule says nothing about ${P.aNo}: whatever is on the back, the rule is kept`;
    return `the rule never says that ${t.onlyClaim}: whatever is on the back — even ‘${t.a.no[0]}’ — the rule is kept (turning this card is the classic mistake)`;
  }
  if (form === 'negcons') return `the rule only forbids ${P.aYes} together with ${P.bYes}; ${card.value} is not one of the ${card.side === 'a' ? P.aYes : P.bYes}`;
  // negante: forbids (not A and not B)
  return `the rule only forbids ${P.aNo} together with ${P.bNo}; ${card.value} is not one of the ${card.side === 'a' ? P.aNo : P.bNo}`;
}

const PRINCIPLE: Record<Form, (t: WasonTheme) => string> = {
  if: () => 'A rule "if P then Q" is broken only by a card that has P but not Q. So turn the card showing P (its back might lack Q) and the card showing not-Q (its back might have P) — and no others.',
  onlyif: () => '"P only if Q" says the same as "if P then Q": P without Q is the only way to break it. Turn the card showing P and the card showing not-Q.',
  contra: () => '"If not-Q then not-P" says the same as "if P then Q" (its contrapositive): the only way to break it is P together with not-Q. Turn the card showing P and the card showing not-Q.',
  iff: () => '"If and only if" works in both directions: P without Q breaks it, and so does Q without P. Every card here could hide a break, so all four must be turned.',
  negcons: () => 'This rule forbids exactly one combination: P together with Q. Turn the card showing P (its back might show Q) and the card showing Q (its back might show P).',
  negante: () => 'This rule forbids exactly one combination: not-P together with not-Q. Turn the card showing not-P and the card showing not-Q.',
};

export const wingWason: GeneratorDef = {
  id: 'wing.wason',
  category: 'chance',
  version: 1,
  family: 'Wason selection',
  description: 'Four cards and a rule: turn exactly the cards that could prove it broken — from everyday rules to "if and only if".',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const { theme: t, form } = pickFor(difficulty, rng);
    const cards: WasonCard[] = rng.shuffle([
      { side: 'a', value: rng.pick(t.a.yes) },
      { side: 'a', value: rng.pick(t.a.no) },
      { side: 'b', value: rng.pick(t.b.yes) },
      { side: 'b', value: rng.pick(t.b.no) },
    ] as WasonCard[]);
    const choices: Choice[] = cards.map((c, k) => ({ id: `c${k}`, label: choiceLabel(k), text: c.value }));
    const turn = cards.map((c, k) => (mustTurn(t, form, c) ? `c${k}` : null)).filter((x): x is string => x !== null);
    const rule = ruleText(t, form);
    const w = wording(rng);
    const turnNames = cards.filter((_, k) => turn.includes(`c${k}`)).map((c) => c.value);
    const bYesCard = cards.find((c) => c.side === 'b' && t.b.yes.includes(c.value))!;
    const aNoCard = cards.find((c) => c.side === 'a' && t.a.no.includes(c.value))!;
    const bNoCard = cards.find((c) => c.side === 'b' && t.b.no.includes(c.value))!;
    const trap =
      IF_LIKE.includes(form)
        ? `The card showing ${bYesCard.value} is the classic trap: does the rule say anything about what must be on its other side?`
        : form === 'iff'
          ? `Even the card showing ${aNoCard.value} matters here: what would ${t.b.yes[0]} on its back mean for an "if and only if" rule?`
          : form === 'negcons'
            ? `What could be on the back of the card showing ${bYesCard.value}?`
            : `What could be on the back of the card showing ${bNoCard.value}?`;
    const forms: Record<Form, string> = { if: 'if', onlyif: 'only-if', contra: 'contrapositive', iff: 'if-and-only-if', negcons: 'negated-then', negante: 'negated-if' };
    return {
      title: variant(w, ['Turn the cards', 'Check the rule', 'Which cards?']),
      prompt: variant(w, [
        'Which cards must you turn over to find out whether the rule is being kept?',
        'Pick exactly the cards you need to turn over to check the rule — no more, no fewer.',
        'Each card hides its other side. Which ones must be turned to be sure the rule holds?',
      ]),
      display: {
        blocks: [
          { type: 'text', text: t.setup },
          { type: 'text', text: `Rule: ${rule}`, tone: 'quote' },
        ],
      },
      interaction: { type: 'multi', choices, instruction: 'Select every card you must turn over — and no others.', look: 'cards' },
      answer: { type: 'multi', correct: turn },
      hints: [
        IF_LIKE.includes(form) ? 'A rule like this can only be broken by a card that has the "if" part but lacks the "then" part.' : form === 'iff' ? 'An "if and only if" rule can be broken in two directions.' : 'Work out the single combination of sides that this rule forbids.',
        'For each card, imagine every possible other side: could any of them break the rule?',
        trap,
      ],
      explanation: {
        answer: `Turn over ${turnNames.join(' and ').replace(/ and (?=.* and )/g, ', ')}.`,
        rule: PRINCIPLE[form](t),
        steps: cards.map((c) => `${c.value}: ${reasonFor(t, form, c)}.`),
        alternatives: cards
          .map((c, k) => ({ c, k }))
          .filter(({ k }) => !turn.includes(`c${k}`))
          .map(({ c, k }) => ({ choiceId: `c${k}`, label: `${choiceLabel(k)} (${c.value})`, reason: `Not needed: ${reasonFor(t, form, c)}.` })),
        skills: ['deduction', 'hypothesis testing', 'verbal reasoning'] as Skill[],
      },
      metrics: { rules: form === 'iff' ? 2 : 1, steps: 4, choices: 4 },
      fingerprint: {
        // the theme is a real axis here: rules about permissions are solved far more often than
        // abstract ones with the same logic (the content effect)
        structure: `wason|${t.id}|${forms[form]}`,
        features: [`family:${t.family}`, `form:${form}`],
        detail: `${t.id}|${form}|${cards.map((c) => `${c.side}:${c.value}`).join(',')}`,
      },
      hidden: { theme: t.id, form, cards } satisfies WasonHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as WasonHidden;
    const t = THEMES.find((x) => x.id === h.theme);
    if (!t) return ['unknown theme'];
    if (p.interaction.type !== 'multi' || p.answer.type !== 'multi') return ['wrong interaction'];
    // the rule shown is the rule checked
    const shown = p.display.blocks.find((b) => b.type === 'text' && b.text.startsWith('Rule: '));
    if (!shown || shown.type !== 'text' || shown.text !== `Rule: ${ruleText(t, h.form)}`) return ['the rule shown is not the rule checked'];
    // every hidden side of every card: a card must be turned exactly when one of them breaks the rule
    const want = h.cards.map((c, k) => (mustTurn(t, h.form, c) ? `c${k}` : null)).filter(Boolean);
    const got = [...p.answer.correct].sort();
    if (want.join() !== got.join()) return [`cards to turn should be ${want.join(', ')}`];
    if (!want.length) return ['no card needs turning'];
    if (p.interaction.choices.some((c, k) => c.text !== h.cards[k].value)) return ['card faces differ'];
    return [];
  },
};
