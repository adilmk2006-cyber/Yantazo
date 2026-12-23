/**
 * W23 — size illusions with measured answers (Curiosity Wing, Curios).
 * Müller-Lyer, Ebbinghaus, Ponzo, Delboeuf and the vertical–horizontal
 * illusion, drawn exactly from their geometry. The true sizes are either
 * equal or differ by at least 8%; the question is which is bigger, or are
 * they equal. After answering, rulers show the true sizes.
 *
 * Tier 1: equal, or a difference of a quarter or more. Tier 2: 15–25%, more
 * often against the illusion. Tier 3: 8–15%. Tier 4: 8–12%, mostly against
 * the illusion. Nothing here measures perception or ability: these effects
 * fool everyone, which is the point.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { IllusionVisual, Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';

type Kind = IllusionVisual['type'];
type Truth = 'equal' | 'with' | 'against';

/** Which part looks bigger when the two are really equal. */
const LOOKS_BIGGER: Record<Kind, 'A' | 'B'> = { 'muller-lyer': 'B', ebbinghaus: 'B', ponzo: 'A', delboeuf: 'A', 'vertical-horizontal': 'B' };
const WHY: Record<Kind, string> = {
  'muller-lyer': 'arrowheads pointing in make a line look shorter, and fins pointing out make it look longer (the Müller-Lyer effect)',
  ebbinghaus: 'a circle among big circles looks smaller, and among small circles looks bigger (the Ebbinghaus effect)',
  ponzo: 'converging lines make the bar higher up — "further away" — look longer (the Ponzo effect)',
  delboeuf: 'a close-fitting ring makes a dot look bigger, and a wide ring makes it look smaller (the Delboeuf effect)',
  'vertical-horizontal': 'an upright line looks longer than an equal flat one, especially when it stands on the middle of it',
};
const HINTS: Record<Kind, [string, string, string]> = {
  'muller-lyer': ['Ignore the arrowheads: compare only the straight lines between the tips.', 'Imagine sliding one line up under the other.', 'Use the edge of a card or your finger as a ruler.'],
  ebbinghaus: ['Ignore the surrounding circles: compare only the two middle ones.', 'Imagine lifting one middle circle on top of the other.', 'Compare their widths with something straight.'],
  ponzo: ['Ignore the rails: compare only the two thick bars.', 'Imagine sliding the top bar straight down onto the bottom one.', 'Measure both bars with the same straight edge.'],
  delboeuf: ['Ignore the rings: compare only the two dark dots.', 'Imagine lifting one dot on top of the other.', 'Compare their widths with something straight.'],
  'vertical-horizontal': [
    'The upright line and the flat line are compared as they are; turn your head or the screen if it helps.',
    'Measure the flat line, then measure the upright one with the same edge.',
    'Upright lines are known to look longer than they are.',
  ],
};
const isRound = (k: Kind) => k === 'ebbinghaus' || k === 'delboeuf';

interface IllHidden {
  kind: Kind;
  a: number;
  b: number;
  [k: string]: unknown;
}

function sizes(rng: Rng, k: Kind, truth: Truth, band: [number, number]): [number, number] {
  const base = isRound(k) ? rng.int(18, 24) : k === 'vertical-horizontal' ? rng.int(110, 140) : k === 'ponzo' ? rng.int(70, 100) : rng.int(110, 150);
  if (truth === 'equal') return [base, base];
  const f = 1 + rng.int(Math.round(band[0] * 100), Math.round(band[1] * 100)) / 100;
  const big = Math.round(base * f);
  // 'with' the illusion: the part that looks bigger is bigger; 'against': the other one is
  const lookA = LOOKS_BIGGER[k] === 'A';
  const aBig = truth === 'with' ? lookA : !lookA;
  return aBig ? [big, base] : [base, big];
}

export const wingIllusion: GeneratorDef = {
  id: 'wing.illusion',
  category: 'curios',
  version: 1,
  family: 'Illusions, measured',
  description: 'Which is bigger — or are they the same? Judge the drawing, then see it measured.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const kind: Kind = rng.pick(['muller-lyer', 'ebbinghaus', 'ponzo', 'delboeuf', 'vertical-horizontal']);
    const truth: Truth =
      difficulty === 1
        ? rng.pick(['equal', 'equal', 'with', 'against'])
        : difficulty === 2
          ? rng.pick(['equal', 'against', 'against', 'with'])
          : difficulty === 3
            ? rng.pick(['equal', 'against', 'with'])
            : rng.pick(['equal', 'against', 'against', 'against', 'with']);
    const band: [number, number] = difficulty === 1 ? [0.25, 0.4] : difficulty === 2 ? [0.15, 0.25] : difficulty === 3 ? [0.08, 0.15] : [0.08, 0.12];
    const [a, b] = sizes(rng, kind, truth, band);
    if (a !== b && Math.abs(a - b) / Math.min(a, b) < 0.08) reject('difference under 8%');
    const context = kind === 'muller-lyer' ? [rng.int(18, 26)] : kind === 'ebbinghaus' ? [rng.int(24, 28), rng.int(7, 10)] : kind === 'delboeuf' ? [a + rng.int(4, 6), b + rng.int(26, 34)] : [];
    const visual: IllusionVisual = { kind: 'illusion', type: kind, a, b, context };
    const noun = isRound(kind) ? (kind === 'ebbinghaus' ? 'middle circle' : 'dot') : kind === 'ponzo' ? 'bar' : 'line';
    const longer = isRound(kind) ? 'larger' : 'longer';
    const same = isRound(kind) ? 'the same size' : 'the same length';
    const opts = [
      { key: 'A', text: `${noun.charAt(0).toUpperCase() + noun.slice(1)} A is ${longer}` },
      { key: 'B', text: `${noun.charAt(0).toUpperCase() + noun.slice(1)} B is ${longer}` },
      { key: 'equal', text: `They are ${same}` },
    ];
    const right = a === b ? 'equal' : a > b ? 'A' : 'B';
    const unit = isRound(kind) ? 'across' : 'long';
    const sa = isRound(kind) ? 2 * a : a;
    const sb = isRound(kind) ? 2 * b : b;
    const measured = `Measured: A is ${sa} units ${unit}, B is ${sb}.`;
    const built = buildChoices(
      opts.find((o) => o.key === right)!,
      opts
        .filter((o) => o.key !== right)
        .map((o) => ({
          ...o,
          reason: `${measured} ${o.key === LOOKS_BIGGER[kind] ? `It looks that way because ${WHY[kind]}.` : o.key === 'equal' ? `The difference is ${Math.round((Math.abs(sa - sb) / Math.min(sa, sb)) * 100)}% — enough to measure, even if the surroundings hide it.` : `The surroundings push the other way, but the drawing is what it is.`}`,
        })),
      rng,
    );
    return {
      title: variant(w, ['Seeing is believing?', 'Measure twice', 'Trick of the eye']),
      prompt:
        variant(w, [
          `Which ${noun} is ${longer}: A, B — or are they ${same}?`,
          `Compare ${noun} A with ${noun} B. Is one ${longer}, or are they ${same}?`,
          `Look carefully: is ${noun} A or ${noun} B ${longer}, or are they ${same}?`,
        ]) + ' The drawing is exact; rulers appear after you answer.',
      display: { blocks: [{ type: 'visual' as const, visual }] },
      interaction: { type: 'choice', choices: built.choices },
      answer: { type: 'choice', correct: built.correctId },
      hints: HINTS[kind],
      explanation: {
        answer: `${opts.find((o) => o.key === right)!.text}.`,
        rule: `Surroundings change how big things look: ${WHY[kind]}. These effects fool almost everyone — they say nothing about your eyesight or ability.`,
        steps: [
          measured,
          right === 'equal'
            ? 'They are exactly equal; any difference you saw came from the surroundings.'
            : `${right} is ${Math.round((Math.abs(sa - sb) / Math.min(sa, sb)) * 100)}% ${longer}${LOOKS_BIGGER[kind] === right ? ', and the illusion makes it look even more so' : ' — even though the surroundings make it look smaller'}.`,
        ],
        alternatives: built.alternatives,
        skills: ['visual attention', 'hypothesis testing', 'observation'] as Skill[],
        answerVisual: { ...visual, measure: true },
      },
      metrics: { rules: 1, steps: 2, choices: 3 },
      fingerprint: { structure: `illusion|${kind}|${truth}`, features: [`kind:${kind}`], detail: `${a}|${b}|${context.join(',')}` },
      hidden: { kind, a, b } satisfies IllHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as IllHidden;
    if (h.a !== h.b && Math.abs(h.a - h.b) / Math.min(h.a, h.b) < 0.08) return ['the difference is under 8%'];
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') return ['wrong interaction'];
    const correct = p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text!;
    const want = h.a === h.b ? /^They are/ : h.a > h.b ? / A is/ : / B is/;
    return want.test(correct) ? [] : ['the geometry says otherwise'];
  },
};
