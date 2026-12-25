/**
 * W17 — word ladders (Curiosity Wing, Codes). Change one letter at a time,
 * every rung a word.
 *
 *  - build: type a ladder from one word to another in at most k steps; any
 *    valid ladder is accepted, checked rung by rung against the dictionary.
 *  - must: "every shortest ladder passes through the same word after step
 *    i — which?" (choice), asked only when a breadth-first search shows that
 *    every shortest ladder (two or more of them) shares that word.
 *
 * Tier 1: three-letter words, three steps (one spare step allowed half the
 * time). Tier 2: four letters, three or four steps, or "must" with three
 * letters. Tier 3: four letters, five or six steps, or "must" with four.
 * Tier 4: five letters, five to seven steps, or "must" over five to seven.
 *
 * `verify()` re-finds the distance and counts ladders a second way
 * (`codes/ladderCheck.ts`: letter-by-letter neighbours, path counting).
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { counted, reject } from '../../util';
import { variant, wording } from '../../wording';
import { change, distances, hamming, judgeLadder, shortestLadders, showableWords } from '../../codes/ladder';
import { ladderFacts } from '../../codes/ladderCheck';
import { dictionary } from '../../content/dictionary';

type Mode = 'build' | 'must';

const ORD = ['first', 'second', 'third', 'fourth', 'fifth'];
const up = (w: string) => w.toUpperCase();
const lad = (ws: string[]) => ws.map(up).join(' → ');

const THEMES = [
  { key: 'ladder', unit: 'rung', build: (a: string, b: string, k: number) => `Climb from ${a} to ${b} in at most ${k} steps, changing one letter a step. Every rung must be a word.` },
  {
    key: 'stones',
    unit: 'stone',
    build: (a: string, b: string, k: number) => `Cross the stream from ${a} to ${b} on at most ${k - 1} stepping stones: each stone is a word one letter different from the last.`,
  },
  { key: 'chain', unit: 'link', build: (a: string, b: string, k: number) => `Make a chain from ${a} to ${b}: each link changes one letter and is a word. Use at most ${k} steps.` },
];

interface LadderHidden {
  mode: Mode;
  from: string;
  to: string;
  d: number;
  count: number;
  at?: number;
  [k: string]: unknown;
}

/** A start word and an end word exactly `d` steps apart (both showable), with every shortest ladder listed. */
function pair(rng: Rng, len: number, ds: number[]): { a: string; b: string; d: number; ladders: string[][] } | null {
  const show = showableWords(len);
  const a = rng.pick(show);
  const dist = distances(a, Math.max(...ds));
  const d = rng.pick(ds);
  const far = show.filter((w) => dist.get(w) === d);
  if (!far.length) return null;
  const b = rng.pick(far);
  const ladders = shortestLadders(a, b, 400);
  if (!ladders.length || ladders.length >= 400) return null;
  return { a, b, d, ladders };
}

export const wingLadder: GeneratorDef = {
  id: 'wing.ladder',
  category: 'codes',
  // v2: "1 step" was "1 steps".
  version: 2,
  family: 'Word ladders',
  description: 'Change one letter at a time, every rung a word — any valid ladder counts.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const theme = variant(w, THEMES);
    const plan: { mode: Mode; len: number; ds: number[]; slack: number[] }[] =
      difficulty === 1
        ? [{ mode: 'build', len: 3, ds: [3], slack: [0, 1] }]
        : difficulty === 2
          ? [
              { mode: 'build', len: 4, ds: [3, 4], slack: [0, 1] },
              { mode: 'must', len: 3, ds: [3, 4], slack: [0] },
            ]
          : difficulty === 3
            ? [
                { mode: 'build', len: 4, ds: [5, 6], slack: [0] },
                { mode: 'must', len: 4, ds: [4, 5], slack: [0] },
              ]
            : [
                { mode: 'build', len: 5, ds: [5, 6, 7], slack: [0] },
                { mode: 'build', len: 4, ds: [7], slack: [0] },
                { mode: 'must', len: 4, ds: [5, 6, 7], slack: [0] },
              ];
    const pl = rng.pick(plan);
    const sensitive = dictionary().sensitive;
    const safe = (ws: string[]) => ws.every((x) => !sensitive.has(x));
    const title = variant(w, ['Word ladder', 'One letter at a time', 'Climb the ladder']);

    for (let tries = 0; tries < 30; tries++) {
      const pr = pair(rng, pl.len, pl.ds);
      if (!pr) continue;
      const { a, b, d, ladders } = pr;
      const h = hamming(a, b);
      const shown = ladders.filter(safe);
      if (!shown.length) continue;

      if (pl.mode === 'build') {
        const slack = rng.pick(pl.slack);
        const maxSteps = d + slack;
        const ex = rng.pick(shown);
        const firstPos = [...a].findIndex((c, i) => c !== ex[1][i]);
        const steps = ex.slice(1).map((x, i) => `Step ${i + 1}: ${up(ex[i])} → ${up(x)} (${change(ex[i], x)}).`);
        return {
          title,
          prompt: variant(w, [
            theme.build(up(a), up(b), maxSteps),
            `Turn ${up(a)} into ${up(b)} one letter at a time — every word in between must be a real word — in at most ${maxSteps} steps.`,
            theme.build(up(a), up(b), maxSteps),
          ]),
          display: {
            blocks: [
              {
                type: 'list',
                title: 'The rules',
                items: [
                  'Each step changes exactly one letter and keeps the others in place.',
                  'Every word along the way must be an ordinary English word (plurals and verb forms count; names do not).',
                  'Any ladder that follows the rules is right.',
                ],
              },
            ],
          },
          interaction: { type: 'ladder', from: a, to: b, maxSteps },
          answer: { type: 'ladder', example: ex },
          hints: [
            `${up(a)} and ${up(b)} differ in ${h} letter${h === 1 ? '' : 's'}, so a ladder needs at least ${h} step${h === 1 ? '' : 's'}${d > h ? ' — but going straight there gets stuck, so some letter has to change twice' : ''}.`,
            `One ladder starts by changing the ${ORD[firstPos]} letter.`,
            `One ladder's first word after ${up(a)} is ${up(ex[1])}.`,
          ],
          explanation: {
            answer: `One ladder: ${lad(ex)} (${d} steps).`,
            rule: 'One letter changes at each step, and every rung is a word.',
            steps: [
              ...steps,
              d > h
                ? `${up(a)} and ${up(b)} differ in ${h === a.length ? `all ${h}` : h} letters, but no ${h}-step ladder exists: every way gets stuck, so ${d - h === 1 ? 'one letter is changed and later changed again' : `${d - h} extra steps are needed`}.`
                : `${up(a)} and ${up(b)} differ in ${h} letters, so ${h} steps is the fewest possible.`,
              ladders.length === 1 ? `This is the only ${d}-step ladder.` : `There are ${ladders.length} different ${d}-step ladders; any of them${slack ? `, or a ${d + 1}-step one,` : ''} is right.`,
            ],
            alternatives: [],
            skills: ['verbal reasoning', 'working memory', 'constraint satisfaction'] as Skill[],
          },
          metrics: { rules: 3, steps: d, choices: 0 },
          fingerprint: {
            structure: `ladder|build|L${pl.len}|d${d}|extra${d - h}|slack${slack}|${ladders.length === 1 ? 'one' : ladders.length <= 4 ? 'few' : 'many'}`,
            features: [`from:${a}`, `to:${b}`],
            detail: `${a}>${b}`,
          },
          hidden: { mode: 'build', from: a, to: b, d, count: ladders.length } satisfies LadderHidden,
        };
      }

      // must: a step every shortest ladder shares
      if (ladders.length < 2) continue;
      const shared = Array.from({ length: d - 1 }, (_, k) => k + 1).filter((i) => ladders.every((l) => l[i] === ladders[0][i]));
      if (!shared.length) continue;
      const i = rng.pick(shared);
      const ans = ladders[0][i];
      if (sensitive.has(ans)) continue;
      const da = distances(a);
      const db = distances(b);
      const show = new Set(showableWords(pl.len));
      const pool: { key: string; text: string; reason: string; kind: string }[] = [];
      for (const x of show) {
        if (x === ans || x === a || x === b) continue;
        const xa = da.get(x);
        const xb = db.get(x);
        if (xa === undefined || xb === undefined) continue;
        if (xa === i && xb > d - i)
          pool.push({
            key: x,
            text: up(x),
            kind: 'far-end',
            reason: `${up(x)} can be reached in ${i} step${i === 1 ? '' : 's'}, but it is ${xb} steps from ${up(b)}, so a ladder through it takes ${i + xb} steps, not ${d}.`,
          });
        else if (xb === d - i && xa > i)
          pool.push({
            key: x,
            text: up(x),
            kind: 'far-start',
            reason: `${up(x)} is ${d - i} step${d - i === 1 ? '' : 's'} from ${up(b)}, but ${xa} steps from ${up(a)}, so a ladder through it takes ${xa + d - i} steps, not ${d}.`,
          });
        else if (hamming(x, ans) === 1 && xa !== i)
          pool.push({
            key: x,
            text: up(x),
            kind: 'near-answer',
            reason: `${up(x)} is ${xa} step${xa === 1 ? '' : 's'} from ${up(a)}, not ${i}, and ${xb} from ${up(b)}: no shortest ladder has it after step ${i}.`,
          });
      }
      const kinds = [...new Set(pool.map((p) => p.kind))];
      const pick: typeof pool = [];
      for (const k of rng.shuffle(kinds)) pick.push(rng.pick(pool.filter((p) => p.kind === k)));
      for (const p of rng.shuffle(pool)) if (pick.length < 3 && !pick.includes(p)) pick.push(p);
      if (pick.length < 3) continue;
      const built = buildChoices({ key: ans, text: up(ans) }, pick.slice(0, 3), rng);
      const listShown = shown.slice(0, 6);
      return {
        title,
        prompt: variant(w, [
          `The shortest ladders from ${up(a)} to ${up(b)} take ${d} steps, and every one of them has the same word after step ${i}. Which word?`,
          `There are ${ladders.length} ways to get from ${up(a)} to ${up(b)} in ${d} one-letter steps. All of them pass through one word after exactly ${i} step${i === 1 ? '' : 's'}. Which?`,
          `Which word must every ${d}-step ladder from ${up(a)} to ${up(b)} reach after step ${i}?`,
        ]),
        display: {
          blocks: [
            {
              type: 'list',
              title: 'The rules',
              items: ['Each step changes exactly one letter; every word along the way is a real word.', `A shortest ladder from ${up(a)} to ${up(b)} takes ${d} steps.`],
            },
          ],
        },
        interaction: { type: 'choice', choices: built.choices, columns: 2 },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          `A word that sits after step ${i} of a ${d}-step ladder is ${i} step${i === 1 ? '' : 's'} from ${up(a)} and ${d - i} from ${up(b)}.`,
          `Work from both ends: list the words ${i === 1 ? 'one step' : `${i} steps`} from ${up(a)}, then check how far each is from ${up(b)}.`,
          'Each wrong option is either too far from one end or sits at the wrong step.',
        ],
        explanation: {
          answer: `${up(ans)}.`,
          rule: `A word after step ${i} of a shortest ladder must be exactly ${counted(i, 'step')} from the start and ${d - i} from the end.`,
          steps: [
            `${ladders.length === 2 ? 'Both' : `All ${ladders.length}`} shortest ladders (a search of every word reachable from ${up(a)} finds them):`,
            ...listShown.map((l) => `${lad(l)}`),
            ...(ladders.length > listShown.length ? [`… and ${ladders.length - listShown.length} more, every one with ${up(ans)} after step ${i}.`] : []),
            `${ladders.length === 2 ? 'Both have' : 'Each of them has'} ${up(ans)} after step ${i}${ladders.length > shown.length ? ' (some pass through words the puzzle does not show, but still through ' + up(ans) + ')' : ''}.`,
          ],
          alternatives: built.alternatives,
          skills: ['verbal reasoning', 'deduction', 'constraint satisfaction'] as Skill[],
        },
        metrics: { rules: 2, steps: d, choices: 4 },
        fingerprint: {
          structure: `ladder|must|L${pl.len}|d${d}|at${i === 1 ? 'first' : i === d - 1 ? 'last' : 'middle'}|extra${d - h}|${[...new Set(pick.slice(0, 3).map((p) => p.kind))].sort().join('+')}`,
          features: [`from:${a}`, `to:${b}`, `via:${ans}`],
          detail: `${a}>${ans}@${i}>${b}`,
        },
        hidden: { mode: 'must', from: a, to: b, d, count: ladders.length, at: i } satisfies LadderHidden,
      };
    }
    reject('no word pair of the wanted kind');
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as LadderHidden;
    const facts = ladderFacts(h.from, h.to, h.d + 1);
    if (facts.d !== h.d) return [`the second search finds ${facts.d ?? 'no'} steps, not ${h.d}`];
    if (facts.count !== h.count) return [`the second search counts ${facts.count} shortest ladders, not ${h.count}`];
    if (h.mode === 'build') {
      if (p.interaction.type !== 'ladder' || p.answer.type !== 'ladder') return ['wrong interaction'];
      if (p.interaction.maxSteps < h.d) return ['fewer steps allowed than the shortest ladder'];
      const j = judgeLadder(h.from, h.to, p.answer.example.slice(1, -1), p.interaction.maxSteps);
      if (!j.ok) return [`the example fails: ${j.reason}`];
      return [];
    }
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') return ['wrong interaction'];
    const correct = p.answer.correct;
    for (const c of p.interaction.choices) {
      const x = c.text!.toLowerCase();
      const t = ladderFacts(h.from, h.to, h.d + 1, x, h.at!).through;
      if (c.id === correct && t !== h.count) return [`${c.text} is on ${t} of ${h.count} shortest ladders`];
      if (c.id !== correct && t !== 0) return [`${c.text} is on ${t} shortest ladders after step ${h.at}`];
    }
    return [];
  },
};
