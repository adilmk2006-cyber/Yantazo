/**
 * W24 — Venn region counting (Curiosity Wing, Curios). A survey of 2–3
 * overlapping groups; the region counts are generated first, the stated
 * totals come from them, and the question asks for one region (or a group of
 * regions) the totals pin down.
 *
 * Tier 1: two groups; given everyone, each group and both — how many in
 * neither (or only one)? Tier 2: two groups; given neither instead of both —
 * how many in both, or in exactly one? Tier 3: three groups with every pair
 * total and all three — none, only one group, or exactly two named groups.
 * Tier 4: three groups with "exactly two" and "all three" totals — how many
 * in none, or in exactly one?
 *
 * `verify()` rebuilds the answer from the stated totals by inclusion–
 * exclusion, separately from how the regions were made.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Puzzle, Skill, VennVisual } from '../../types';
import { reject } from '../../util';
import { variant, wording } from '../../wording';

const THEMES = [
  {
    who: 'students',
    sets: ['Chess', 'Drama', 'Choir'],
    phrase: (xs: string[]) => `belong to ${xs.length > 1 ? 'both ' : ''}${xs.map((x) => `the ${x.toLowerCase()} club`).join(' and ')}`,
    any: 'belong to any of the clubs',
  },
  { who: 'travellers', sets: ['French', 'Spanish', 'German'], phrase: (xs: string[]) => `speak ${xs.length > 1 ? 'both ' : ''}${xs.join(' and ')}`, any: 'speak any of the languages' },
  {
    who: 'households',
    sets: ['Cat', 'Dog', 'Fish'],
    phrase: (xs: string[]) => `have ${xs.length > 1 ? 'both ' : ''}${xs.map((x) => (x === 'Fish' ? 'fish' : `a ${x.toLowerCase()}`)).join(' and ')}`,
    any: 'have any of these pets',
  },
  {
    who: 'pupils',
    sets: ['Football', 'Tennis', 'Hockey'],
    phrase: (xs: string[]) => `play ${xs.length > 1 ? 'both ' : ''}${xs.map((x) => x.toLowerCase()).join(' and ')}`,
    any: 'play any of these sports',
  },
];

type Ask = 'neither' | 'onlyA' | 'both' | 'exactlyOne' | 'none3' | 'only3' | 'pairOnly' | 'none4' | 'one4';

interface VennHidden {
  ask: Ask;
  facts: Record<string, number>;
  regions: number[];
  [k: string]: unknown;
}

export const wingVenn: GeneratorDef = {
  id: 'wing.venn',
  category: 'curios',
  version: 1,
  family: 'Venn regions',
  description: 'Overlapping groups from a survey: how many are in none, only one, exactly two?',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const t = variant(w, THEMES);
    const three = difficulty >= 3;
    const sets = rng.sample(t.sets, three ? 3 : 2);
    const r = (lo: number, hi: number) => rng.int(lo, hi);
    // regions first
    const regions = three ? [r(3, 15), r(3, 15), r(3, 15), r(2, 10), r(2, 10), r(2, 10), r(1, 8), r(1, 15)] : [r(5, 30), r(5, 30), r(3, 15), r(2, 20)];
    const N = regions.reduce((a, b) => a + b, 0);
    const [A, B, C] = three
      ? [regions[0] + regions[3] + regions[4] + regions[6], regions[1] + regions[3] + regions[5] + regions[6], regions[2] + regions[4] + regions[5] + regions[6]]
      : [regions[0] + regions[2], regions[1] + regions[2], 0];
    const AB = three ? regions[3] + regions[6] : regions[2];
    const AC = three ? regions[4] + regions[6] : 0;
    const BC = three ? regions[5] + regions[6] : 0;
    const T = three ? regions[6] : 0;
    const E2 = three ? regions[3] + regions[4] + regions[5] : 0;
    const neither = three ? regions[7] : regions[3];
    const ask: Ask =
      difficulty === 1
        ? rng.pick(['neither', 'neither', 'onlyA'])
        : difficulty === 2
          ? rng.pick(['both', 'exactlyOne'])
          : difficulty === 3
            ? rng.pick(['none3', 'only3', 'pairOnly'])
            : rng.pick(['none4', 'one4']);
    const P = (xs: string[]) => t.phrase(xs);
    const facts: Record<string, number> = { N, A, B };
    const lines: string[] = [`${N} ${t.who} were asked.`, `${A} ${P([sets[0]])}.`, `${B} ${P([sets[1]])}.`];
    if (three) {
      facts.C = C;
      lines.push(`${C} ${P([sets[2]])}.`);
    }
    if (ask === 'neither' || ask === 'onlyA') {
      facts.AB = AB;
      lines.push(`${AB} ${P([sets[0], sets[1]])}.`);
    } else if (ask === 'both' || ask === 'exactlyOne') {
      facts.neither = neither;
      lines.push(
        `${neither} ${t.any.replace('any of', 'neither of')}.`
          .replace('neither of the clubs', 'neither club')
          .replace('neither of the languages', 'neither language')
          .replace('neither of these', 'neither of these'),
      );
    } else if (ask === 'none4' || ask === 'one4') {
      facts.E2 = E2;
      facts.T = T;
      lines.push(`${E2} ${E2 === 1 ? 'is' : 'are'} in exactly two of the three groups.`, `${T} ${T === 1 ? 'is' : 'are'} in all three.`);
    } else {
      Object.assign(facts, { AB, AC, BC, T });
      lines.push(
        `${AB} ${P([sets[0], sets[1]])}.`,
        `${AC} ${P([sets[0], sets[2]])}.`,
        `${BC} ${P([sets[1], sets[2]])}.`,
        `${T} ${T === 1 ? 'is' : 'are'} in all three.`,
        '(Those in all three are also counted in each “both”.)',
      );
    }
    let value: number;
    let askText: string;
    let askRegion: number | undefined;
    let askRegions: number[] | undefined;
    let wrongs: { v: number; why: string }[];
    const S = A + B + C;
    if (ask === 'neither') {
      value = neither;
      askRegion = 3;
      askText = `How many of the ${t.who} are in neither group?`;
      wrongs = [
        { v: N - A - B, why: `${N} − ${A} − ${B} takes the ${AB} in both away twice; they must be added back once.` },
        { v: A + B - AB, why: `${A} + ${B} − ${AB} = ${A + B - AB} is how many are in at least one group — not in neither.` },
        { v: N - AB, why: 'That only removes the people in both; those in just one group are still counted.' },
        { v: N - A - B + 2 * AB, why: `Taking away both groups removes the ${AB} in both twice — one time too many — so add them back once, not twice.` },
      ];
    } else if (ask === 'onlyA') {
      value = regions[0];
      askRegion = 0;
      askText = `How many are in the ${sets[0]} group but not ${sets[1]}?`;
      wrongs = [
        { v: A, why: `${A} includes the ${AB} who are in both.` },
        { v: N - B, why: `${N} − ${B} also counts the ${neither} who are in neither group.` },
        { v: B - AB, why: `${B} − ${AB} is the number in ${sets[1]} only.` },
        { v: A + AB, why: `The ${AB} in both are part of the ${A}, so they are taken away, not added.` },
      ];
    } else if (ask === 'both') {
      value = AB;
      askRegion = 2;
      askText = `How many are in both groups?`;
      wrongs = [
        { v: A + B - N, why: `${A} + ${B} − ${N} forgets the ${neither} in neither group: only ${N - neither} are in at least one.` },
        { v: N - neither, why: `${N} − ${neither} = ${N - neither} is how many are in at least one group.` },
        { v: Math.round((A + B) / 2), why: 'Averaging the two groups does not count the overlap.' },
        { v: A + B - (N - neither) + neither, why: `The ${neither} in neither are not part of either group, so they are not added.` },
      ];
    } else if (ask === 'exactlyOne') {
      value = regions[0] + regions[1];
      askRegions = [0, 1];
      askText = `How many are in exactly one of the two groups?`;
      wrongs = [
        { v: A + B, why: `${A} + ${B} counts the people in both twice, and they are not in exactly one group.` },
        { v: N - neither, why: `${N} − ${neither} is everyone in at least one group, including those in both (${AB}).` },
        { v: A + B - AB, why: `${A} + ${B} − ${AB} is at least one group; those in both still have to come out.` },
        { v: N - neither - 2 * AB, why: `The ${AB} in both are taken away once, not twice.` },
      ];
    } else if (ask === 'none3') {
      value = neither;
      askRegion = 7;
      askText = `How many are in none of the three groups?`;
      const union = S - AB - AC - BC + T;
      wrongs = [
        { v: N - (S - AB - AC - BC), why: `That forgets to add back the ${T} in all three: they are counted three times in the groups and taken away three times in the pairs.` },
        { v: N - S, why: `${N} − ${S} counts people in two or three groups more than once.` },
        { v: union, why: `${union} is how many are in at least one group.` },
        { v: N - (S - AB - AC - BC + 2 * T), why: `The ${T} in all three are added back once, not twice.` },
      ];
    } else if (ask === 'only3') {
      value = regions[0];
      askRegion = 0;
      askText = `How many are in ${sets[0]} only — neither of the other two?`;
      wrongs = [
        { v: A - AB - AC, why: `${A} − ${AB} − ${AC} takes the ${T} in all three away twice; add them back once.` },
        { v: A, why: `${A} includes everyone in ${sets[0]} and another group.` },
        { v: A - AB, why: `That still includes the ${AC - T} in ${sets[0]} and ${sets[2]} only.` },
        { v: A - AB - AC + 2 * T, why: `The ${T} in all three are added back once, not twice.` },
      ];
    } else if (ask === 'pairOnly') {
      value = regions[3];
      askRegion = 3;
      askText = `How many are in ${sets[0]} and ${sets[1]} but not ${sets[2]}?`;
      wrongs = [
        { v: AB, why: `${AB} includes the ${T} who are in all three.` },
        { v: AB + T, why: `The ${T} in all three are already in the ${AB}; take them away.` },
        { v: A + B - AB, why: 'That is the number in at least one of the two.' },
        { v: AB - AC, why: `${sets[2]} plays no part here except for those in all three.` },
      ];
    } else if (ask === 'none4') {
      value = neither;
      askRegion = 7;
      askText = `How many are in none of the three groups?`;
      const union = S - E2 - 2 * T;
      wrongs = [
        { v: N - (S - E2 - T), why: `People in all three are counted three times in ${A} + ${B} + ${C}, so ${T} has to come off twice, not once.` },
        { v: N - S, why: `${N} − ${S} counts people in two groups twice and in three groups three times.` },
        { v: union, why: `${union} is how many are in at least one group.` },
        { v: N - (S - 2 * E2 - 3 * T), why: `${S} − 2×${E2} − 3×${T} is the number in exactly one group; the ${E2 + T} in two or three are in some group too.` },
      ];
    } else {
      value = regions[0] + regions[1] + regions[2];
      askRegions = [0, 1, 2];
      askText = `How many are in exactly one of the three groups?`;
      wrongs = [
        { v: S - E2 - T, why: `In ${A} + ${B} + ${C}, people in two groups are counted twice and in three, three times — take away ${E2} twice and ${T} three times.` },
        { v: S - E2 - 2 * T, why: `${S - E2 - 2 * T} is how many are in at least one group, including those in two or three.` },
        { v: N - E2 - T, why: `That also counts the ${neither} in none of the groups.` },
        { v: S - 2 * E2 - 2 * T, why: `Those in all three are counted three times, so ${T} comes off three times.` },
      ];
    }
    const ws = wrongs
      .filter((x) => x.v >= 0 && x.v !== value)
      .filter((x, i, a) => a.findIndex((y) => y.v === x.v) === i)
      .slice(0, 3);
    if (ws.length < 3) reject('too few distinct wrong numbers');
    const built = buildChoices(
      { key: String(value), text: String(value) },
      ws.map((x) => ({ key: String(x.v), text: String(x.v), reason: x.why })),
      rng,
    );
    const visual: VennVisual = { kind: 'venn', sets, ask: askRegion, askRegions };
    const answerVisual: VennVisual = { kind: 'venn', sets, counts: regions, askRegions: askRegions ?? (askRegion !== undefined ? [askRegion] : undefined) };
    const steps = three
      ? ask === 'none4' || ask === 'one4'
        ? [
            `Adding the three groups counts people in exactly one group once, in exactly two twice, and in all three three times: ${A} + ${B} + ${C} = ${S}.`,
            `So exactly one: ${S} − 2×${E2} − 3×${T} = ${regions[0] + regions[1] + regions[2]}.`,
            `At least one: ${regions[0] + regions[1] + regions[2]} + ${E2} + ${T} = ${N - neither}; none: ${N} − ${N - neither} = ${neither}.`,
          ]
        : [
            `All three: ${T}. Exactly two: ${sets[0]} and ${sets[1]} ${AB} − ${T} = ${regions[3]}, ${sets[0]} and ${sets[2]} ${AC} − ${T} = ${regions[4]}, ${sets[1]} and ${sets[2]} ${BC} − ${T} = ${regions[5]}.`,
            `Only one: ${sets[0]} ${A} − ${regions[3]} − ${regions[4]} − ${T} = ${regions[0]}, ${sets[1]} ${regions[1]}, ${sets[2]} ${regions[2]}.`,
            `At least one: ${S} − ${AB} − ${AC} − ${BC} + ${T} = ${N - neither}; none: ${N} − ${N - neither} = ${neither}.`,
          ]
      : ask === 'both' || ask === 'exactlyOne'
        ? [
            `At least one group: ${N} − ${neither} = ${N - neither}.`,
            `Both: ${A} + ${B} − ${N - neither} = ${AB} (the overlap is counted twice in ${A} + ${B}).`,
            `Only ${sets[0]}: ${regions[0]}; only ${sets[1]}: ${regions[1]}.`,
          ]
        : [
            `Only ${sets[0]}: ${A} − ${AB} = ${regions[0]}; only ${sets[1]}: ${B} − ${AB} = ${regions[1]}.`,
            `At least one: ${regions[0]} + ${regions[1]} + ${AB} = ${N - neither}.`,
            `Neither: ${N} − ${N - neither} = ${neither}.`,
          ];
    return {
      title: variant(w, ['Survey results', 'Overlapping groups', 'Count the regions']),
      prompt: `${variant(w, [`A survey of ${N} ${t.who}; the results are listed below.`, `${N} ${t.who} answered a survey — see what it found.`, `Here is what a survey of ${N} ${t.who} found.`])} ${askText}`,
      display: {
        blocks: [
          { type: 'visual' as const, visual },
          { type: 'list' as const, title: 'What the survey found', items: lines },
        ],
      },
      interaction: { type: 'number', placeholder: 'How many', fallback: built.choices },
      answer: { type: 'number', value, fallbackCorrect: built.correctId },
      hints:
        ask === 'none4' || ask === 'one4'
          ? [
              'Adding the three group totals counts someone in two groups twice, and someone in all three three times.',
              'So take away the "exactly two" people once and the "all three" people twice to count everyone once.',
              'Everyone asked is either in some group or in none.',
            ]
          : three
            ? ['Start in the middle: the people in all three groups.', 'Work outwards: each "both" total includes the people in all three.', 'Add the regions you know, and subtract from the whole.']
            : [
                'People in both groups are counted in each group’s total.',
                'Fill in the overlap first, then the parts of each circle outside it.',
                'Everyone asked is somewhere in the box — inside a circle or not.',
              ],
      explanation: {
        answer: `${value}.`,
        rule: 'Inclusion–exclusion: add the groups, take away what was counted twice, add back what was taken away too often.',
        steps,
        alternatives: built.alternatives,
        skills: ['numerical reasoning', 'deduction', 'hypothesis testing'] as Skill[],
        answerVisual,
      },
      metrics: { rules: lines.length, steps: 3, choices: 4 },
      fingerprint: { structure: `venn|${three ? 3 : 2}|${ask}|${t.who}`, features: [`N:${N}`], detail: regions.join(',') },
      hidden: { ask, facts, regions } satisfies VennHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as VennHidden;
    const f = h.facts;
    // rebuild from the stated totals only
    let want: number;
    if (f.C === undefined) {
      const both = f.AB ?? f.A + f.B - (f.N - f.neither);
      const neither = f.neither ?? f.N - (f.A + f.B - both);
      want = { neither, onlyA: f.A - both, both, exactlyOne: f.A + f.B - 2 * both }[h.ask as 'neither'] ?? NaN;
    } else if (f.E2 !== undefined) {
      const one = f.A + f.B + f.C - 2 * f.E2 - 3 * f.T;
      want = h.ask === 'one4' ? one : f.N - (one + f.E2 + f.T);
    } else {
      const union = f.A + f.B + f.C - f.AB - f.AC - f.BC + f.T;
      want = h.ask === 'none3' ? f.N - union : h.ask === 'only3' ? f.A - f.AB - f.AC + f.T : f.AB - f.T;
    }
    if (p.answer.type !== 'number' || p.answer.value !== want) return [`inclusion–exclusion gives ${want}`];
    return [];
  },
};
