/**
 * Lateral-thinking puzzles in three framings:
 *  - choose: pick the explanation that fits every stated fact;
 *  - investigate: ask yes/no questions (answered from the case's fact table), then choose;
 *  - open: write an explanation, then compare it with the model answer (self-assessed).
 * Cases come from an authored library plus parametric generators.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { InvestigationQuestion, Puzzle } from '../../types';
import type { LateralCase } from '../../content/lateral';
import { GENERIC_QUESTIONS, LATERAL_CASES, MECHANISM_NAMES, bceCase, generationsCase, genericAnswer, leapDayCase, timezoneCase } from '../../content/lateral';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';

type Framing = 'choose' | 'investigate' | 'open';

/** Parametric families: each builds a fresh case from random parameters. */
const FAMILIES: { id: string; minTier: number; make: (rng: Rng) => LateralCase }[] = [
  { id: 'generations', minTier: 1, make: generationsCase },
  { id: 'leap-day', minTier: 2, make: leapDayCase },
  { id: 'time-zones', minTier: 2, make: timezoneCase },
  { id: 'bce', minTier: 3, make: bceCase },
];
const familiesFor = (d: number) => FAMILIES.filter((f) => f.minTier <= d);
const authoredFor = (d: number) => LATERAL_CASES.filter((x) => x.level <= d + 1 && x.level >= d - 1);
/** Each family takes two cards in a tier's deck, so it turns up about as often as two authored cases. */
const FAMILY_CARDS = 2;

interface LateralHidden {
  caseId: string;
  framing: Framing;
  [k: string]: unknown;
}

function questionsFor(c: LateralCase, rng: { shuffle<T>(x: readonly T[]): T[]; sample<T>(x: readonly T[], k: number): T[] }): InvestigationQuestion[] {
  const specific = c.facts.map(([text, answer, note], i) => ({ id: `f${i}`, text, answer, note }));
  const generic = rng.sample(Object.keys(GENERIC_QUESTIONS), 5).map((k) => ({ id: `g-${k}`, text: GENERIC_QUESTIONS[k], answer: genericAnswer(c, k) }));
  return rng.shuffle([...specific, ...generic]);
}

export const lateralThinking: GeneratorDef = {
  id: 'lateral.scenario',
  category: 'lateral',
  // v2: 51 authored cases (28 added in E9) and four parametric families (time zones and BCE dates added), dealt from a deck; varied wording.
  // v3: "an 8-hour flight" was "a 8-hour flight". The deck of cases is unchanged and keeps its own version.
  version: 3,
  family: 'Lateral thinking',
  description: 'Strange situations with a hidden but fully consistent explanation.',
  weight: 1,
  candidates: 6,
  // Dealt from a shuffled deck per tier: every authored case, plus two cards per parametric family.
  deck: { pool: 'lateral.scenario', version: 1, size: (d) => authoredFor(d).length + FAMILY_CARDS * familiesFor(d).length },
  generate({ rng, difficulty, deck }) {
    const w = wording(rng);
    const pool = authoredFor(difficulty);
    const fams = familiesFor(difficulty);
    if (!pool.length) reject('no case for this tier');
    let c: LateralCase;
    if (deck !== undefined) {
      if (deck >= pool.length + FAMILY_CARDS * fams.length) reject('deck index out of range');
      c = deck < pool.length ? pool[deck] : fams[(deck - pool.length) % fams.length].make(rng);
    } else {
      const roll = rng.next();
      const share = (FAMILY_CARDS * fams.length) / (pool.length + FAMILY_CARDS * fams.length);
      c = roll < share ? rng.pick(fams).make(rng) : rng.pick(pool);
    }
    const framings: Framing[] =
      difficulty === 1
        ? ['choose', 'choose', 'investigate']
        : difficulty === 2
          ? ['choose', 'investigate', 'investigate']
          : difficulty === 3
            ? ['investigate', 'investigate', 'open']
            : ['investigate', 'open'];
    const framing = rng.pick(framings);
    const keyFacts = c.facts
      .filter(([, a]) => a !== 'irrelevant')
      .slice(0, 3)
      .map(([q, a, note]) => `${q} — ${a.toUpperCase()}${note ? ` (${note})` : ''}`);
    const common = {
      title:
        framing === 'investigate'
          ? variant(w, ['Investigate the mystery', 'Ask the right questions', 'Get to the bottom of it'])
          : framing === 'open'
            ? variant(w, ['Explain the situation', 'What really happened?', 'Make sense of it'])
            : variant(w, ['Lateral thinking', 'A strange situation', 'Think sideways']),
      hints: c.hints,
      metrics: { rules: c.keyPoints.length, steps: c.level + (framing === 'open' ? 1 : 0), choices: framing === 'open' ? undefined : 4 },
      fingerprint: {
        structure: `lateral|${c.mechanism}|${framing}`,
        features: [`mechanism:${c.mechanism}`, `framing:${framing}`, `case:${c.id.replace(/-\d+.*$/, '')}`],
        detail: `${c.id}|${framing}`,
      },
      hidden: { caseId: c.id, framing } satisfies LateralHidden,
    };
    const steps = [`The trick: ${MECHANISM_NAMES[c.mechanism]}.`, ...c.keyPoints.map((k) => `Key point: ${k}.`), ...keyFacts.map((f) => `Consistent fact: ${f}`)];
    if (framing === 'open') {
      return {
        ...common,
        prompt: `${c.setup} ${c.question} Write the explanation you think fits every fact, then compare it with the solution.`,
        display: {
          blocks: [
            { type: 'text', text: c.setup, tone: 'quote' },
            {
              type: 'text',
              text: 'Free-text explanations cannot be marked reliably by a computer, so after revealing the solution you will compare your answer with its key points yourself.',
              tone: 'note',
            },
          ],
        },
        interaction: { type: 'open', placeholder: 'Your explanation…' },
        answer: { type: 'self', model: c.solution, keyPoints: c.keyPoints },
        explanation: {
          answer: c.solution,
          rule: `This puzzle hinges on ${MECHANISM_NAMES[c.mechanism]}.`,
          steps,
          alternatives: c.wrong.map(([text, why]) => ({ label: text, reason: why })),
          skills: ['lateral thinking', 'hypothesis testing'],
        },
      };
    }
    const built = buildChoices(
      { key: c.short, text: c.short },
      c.wrong.map(([text, why]) => ({ key: text, text, reason: why })),
      rng,
    );
    const explanation = {
      answer: `Option ${built.correctLabel}: ${c.short}`,
      rule: c.solution,
      steps,
      alternatives: built.alternatives,
      skills: ['lateral thinking', 'hypothesis testing'] as Puzzle['explanation']['skills'],
    };
    if (framing === 'investigate') {
      return {
        ...common,
        prompt: `${c.question} ${variant(w, ['Ask as many yes/no questions as you like, then choose the explanation that fits every answer.', 'Ask yes/no questions until the picture is clear, then pick the explanation that fits all the answers.'])}`,
        display: { blocks: [{ type: 'text', text: c.setup, tone: 'quote' }] },
        interaction: { type: 'investigation', questions: questionsFor(c, rng), choices: built.choices },
        answer: { type: 'choice', correct: built.correctId },
        explanation,
      };
    }
    return {
      ...common,
      prompt: `${c.question} ${variant(w, ['Choose the explanation that fits every detail.', 'Which explanation fits every fact in the story?', 'Pick the explanation that leaves nothing unexplained.'])}`,
      display: { blocks: [{ type: 'text', text: c.setup, tone: 'quote' }] },
      interaction: { type: 'choice', choices: built.choices },
      answer: { type: 'choice', correct: built.correctId },
      explanation,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as LateralHidden;
    if (p.interaction.type === 'investigation') {
      for (const q of p.interaction.questions) if (!['yes', 'no', 'irrelevant'].includes(q.answer)) return ['bad investigation answer'];
    }
    if (h.framing === 'open') return p.interaction.type === 'open' && p.answer.type === 'self' ? [] : ['framing mismatch'];
    if ((p.interaction.type !== 'choice' && p.interaction.type !== 'investigation') || p.answer.type !== 'choice') return ['framing mismatch'];
    const authored = LATERAL_CASES.find((c) => c.id === h.caseId);
    if (authored) {
      const correct = p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct);
      if (correct?.text !== authored.short) return ['correct option is not the case solution'];
    }
    return [];
  },
};
