/**
 * W5 — Monty Hall and friends (Curiosity Wing, Chance & Paradox).
 *
 * Doors with hosts who know or do not know, dice sums and extremes, cards
 * drawn without replacement, Penney's coin race, boys and girls (with the
 * sampling stated exactly), colour clashes, and non-transitive dice. Answers
 * are exact fractions; the wrong options are the classic mistakes, each
 * named. Every answer is checked against a brute-force walk of the whole
 * sample space (`chance/enumerate.ts`), never the formula the explanation
 * uses.
 */
import type { GeneratorDef } from '../../generator';
import type { Choice, Difficulty, Puzzle } from '../../types';
import { choiceLabel } from '../../util';
import { variant, wording } from '../../wording';
import type { Scenario } from '../../chance/enumerate';
import { chanceTruth } from '../../chance/enumerate';
import { eq, frac, show } from '../../chance/frac';
import type { Frac } from '../../chance/frac';
import { buildScenario } from '../../chance/scenarios';

interface ProbHidden {
  scenario: Scenario;
  /** The exact answer (fraction modes), or the index of the true statement. */
  answer: Frac | null;
  [k: string]: unknown;
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export const wingProbability: GeneratorDef = {
  id: 'wing.probability',
  category: 'chance',
  // v2: "two sixes" was spelt "two sixs", and "an 8" was "a 8".
  version: 2,
  family: 'Monty Hall and friends',
  description: 'Doors, dice, cards, coins and families — exact chances, with the classic wrong answers explained.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const b = buildScenario(rng, difficulty as Difficulty);
    const w = wording(rng);
    let choices: Choice[];
    let correct: string;
    const alternatives: { label: string; reason: string; choiceId: string }[] = [];
    if (b.statements) {
      const order = rng.shuffle(b.statements);
      choices = order.map((st, k) => ({ id: `s${k}`, label: choiceLabel(k), text: st.text }));
      correct = choices[order.findIndex((st) => st.correct)].id;
      order.forEach((st, k) => !st.correct && alternatives.push({ choiceId: choices[k].id, label: `${choices[k].label}`, reason: `This ${st.reason}.` }));
    } else {
      // three different classic mistakes, none equal to the answer
      const picked: { f: Frac; reason: string }[] = [];
      for (const wr of rng.shuffle(b.wrong!)) if (picked.length < 3 && !eq(wr.f, b.answer!) && !picked.some((p) => eq(p.f, wr.f)) && wr.f.n >= 0 && wr.f.n <= wr.f.d) picked.push(wr);
      if (picked.length < 3) throw new Error(`${b.scenario.mode}: fewer than three distinct mistakes`);
      const opts = rng.shuffle([{ f: b.answer!, reason: '' }, ...picked]);
      choices = opts.map((o, k) => ({ id: `f${k}`, label: choiceLabel(k), text: show(o.f) }));
      correct = choices[opts.findIndex((o) => o.reason === '')].id;
      opts.forEach((o, k) => o.reason && alternatives.push({ choiceId: choices[k].id, label: `${choices[k].label} (${show(o.f)})`, reason: `This ${o.reason}.` }));
    }
    const right = choices.find((c) => c.id === correct)!;
    return {
      title: variant(w, b.title),
      prompt: variant(w, [b.question, `${b.question} Give the exact chance.`, `Before trusting the first number that comes to mind: ${lower(b.question)}`]).replace('Give the exact chance.', b.statements ? 'Check each duel.' : 'Give the exact chance.'),
      display: { blocks: [{ type: 'list', title: 'The situation', items: b.setup }, { type: 'visual', visual: b.visual, size: 'lg' }] },
      interaction: { type: 'choice', choices, columns: b.statements ? 1 : 4 },
      answer: { type: 'choice', correct },
      hints: b.hints,
      explanation: {
        answer: b.statements ? `${right.label}: ${right.text}` : `${right.label}: ${right.text}.`,
        rule: b.rule,
        steps: b.steps,
        alternatives,
        skills: b.skills,
      },
      metrics: { rules: 1 + (difficulty >= 3 ? 1 : 0), steps: b.steps.length, choices: choices.length },
      fingerprint: {
        structure: `probability|${b.structure}`,
        features: [`mode:${b.scenario.mode}`],
        detail: JSON.stringify(b.scenario),
      },
      hidden: { scenario: b.scenario, answer: b.statements ? null : b.answer! } satisfies ProbHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as ProbHidden;
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') return ['wrong interaction'];
    const ans = p.answer;
    const choices = p.interaction.choices;
    if (h.scenario.mode === 'dice-cycle') {
      // every duel by enumeration: the true statement must describe a strict cycle in its order
      const [x, y, z] = h.scenario.dice;
      const duel = (a: number[], b: number[]) => chanceTruth({ mode: 'dice-cycle', dice: [a, b] });
      const half = frac(1, 2);
      const over = (f: Frac) => f.n * half.d > half.n * f.d;
      if (!(over(duel(x, y)) && over(duel(y, z)) && over(duel(z, x)))) return ['the dice do not form the stated cycle'];
      if ([duel(x, y), duel(y, z), duel(z, x)].some((f) => eq(f, half))) return ['a duel is even'];
      const c = choices.find((o) => o.id === ans.correct)!;
      if (!/usually beats .*, .* usually beats .*, and .* usually beats/.test(c.text ?? '') || /, so /.test(c.text ?? '')) return ['the marked statement is not the cycle'];
      return [];
    }
    const truth = chanceTruth(h.scenario);
    if (!h.answer || !eq(truth, h.answer)) return [`brute force gives ${show(truth)}, the formula ${h.answer ? show(h.answer) : 'nothing'}`];
    for (const c of choices) {
      const [n, d] = (c.text ?? '').split('/').map(Number);
      const f = frac(n, d ?? 1);
      if ((c.id === ans.correct) !== eq(f, truth)) return [`option ${c.label} (${c.text}) is ${c.id === ans.correct ? 'marked right but wrong' : 'marked wrong but right'}`];
    }
    return [];
  },
};
