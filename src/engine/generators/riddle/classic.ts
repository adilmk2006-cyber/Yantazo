import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Puzzle } from '../../types';
import { AUTHORED_RIDDLES } from '../../content/riddles';
import { capitalize, listJoin, reject } from '../../util';
import { variant, wording } from '../../wording';

const eligible = (difficulty: number) => AUTHORED_RIDDLES.filter((r) => r.level <= difficulty && r.level >= difficulty - 2);

interface ClassicHidden {
  id: string;
  [k: string]: unknown;
}

export const riddleClassic: GeneratorDef = {
  id: 'riddle.classic',
  category: 'riddle',
  // v2: 94 riddles (49 added in E9, appended so earlier deck positions keep their riddles), varied wording.
  version: 2,
  family: 'Classic riddles',
  description: 'A curated seed set of riddles with every legitimate answer accepted.',
  weight: 1,
  candidates: 6,
  // Dealt from a shuffled deck per tier, so no riddle repeats until the tier's pool is used up.
  deck: { pool: 'riddle.classic', version: 2, size: (d) => eligible(d).length },
  generate({ rng, difficulty, deck }) {
    const w = wording(rng);
    const pool = eligible(difficulty);
    if (!pool.length) reject('no riddle for this tier');
    if (deck !== undefined && deck >= pool.length) reject('deck index out of range');
    const r = deck === undefined ? rng.pick(pool) : pool[deck];
    const built = buildChoices(
      { key: r.answer.toLowerCase(), text: capitalize(r.answer) },
      r.wrong.map(([text, why]) => ({ key: text.toLowerCase(), text, reason: why })),
      rng,
    );
    const alt = r.alternatives?.length ? ` Also accepted: ${listJoin(r.alternatives)}.` : '';
    return {
      title:
        r.kind === 'numerical' || r.kind === 'deductive'
          ? variant(w, ['Brain teaser', 'Think it through', 'A quick puzzle'])
          : r.kind === 'wordplay'
            ? variant(w, ['Wordplay', 'Riddle', 'Play on words'])
            : variant(w, ['Riddle', 'A riddle for you', 'Puzzle it out']),
      prompt:
        r.kind === 'what-am-i'
          ? variant(w, ['Solve the riddle.', 'What is being described?', 'Name what the riddle describes.'])
          : r.kind === 'wordplay'
            ? variant(w, ['Read every word carefully, then answer.', 'The answer hides in the words themselves.', 'Think about what the words could mean.'])
            : variant(w, ['Think it through, then answer.', 'Work it out, then type your answer.', 'Take your time — the first idea may be a trap.']),
      display: { blocks: [{ type: 'text', text: r.text, tone: 'quote' }] },
      interaction: { type: 'text', placeholder: 'Your answer', fallback: built.choices },
      answer: { type: 'text', canonical: r.answer, accepted: r.accepted, alternatives: r.alternatives, fallbackCorrect: built.correctId },
      hints: r.hints,
      explanation: {
        answer: `${capitalize(r.answer)}.${alt}`,
        rule: r.explanation,
        steps: r.steps ?? [r.explanation],
        alternatives: built.alternatives,
        skills: r.kind === 'numerical' ? ['numerical reasoning', 'deduction'] : r.kind === 'deductive' ? ['deduction', 'verbal reasoning'] : ['lateral thinking', 'verbal reasoning'],
      },
      metrics: { rules: 1, steps: r.level, choices: 4 },
      fingerprint: { structure: `classic|${r.kind}`, features: [`kind:${r.kind}`, `riddle:${r.id}`], detail: r.id },
      hidden: { id: r.id } satisfies ClassicHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as ClassicHidden;
    const r = AUTHORED_RIDDLES.find((x) => x.id === h.id);
    if (!r) return ['unknown riddle'];
    if (r.hints.length !== 3 || r.wrong.length !== 3) return ['riddle data incomplete'];
    return [];
  },
};
