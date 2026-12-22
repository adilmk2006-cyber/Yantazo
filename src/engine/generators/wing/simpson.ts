/**
 * W14 — Simpson's paradox (Curiosity Wing, Chance & Paradox). Two hospitals,
 * players, delivery firms, weather apps or schools are compared in an easy
 * group, a hard group, and overall.
 *
 * Tier 1: "Which is better in both groups?" with round numbers (sometimes
 * neither is). Tier 2: "Which has the higher overall rate?" — one option wins
 * both groups, and the overall figures reverse about half the time. Tier 3:
 * "Can both statements be true?" (being better in both groups, and worse
 * overall). Tier 4: rates within a few points of each other, compared
 * exactly, and "why does the overall result point the other way?".
 *
 * All arithmetic is exact (whole counts, cross-multiplied). `verify()`
 * recounts the table the player sees and works out the answer again.
 */
import type { GeneratorDef } from '../../generator';
import type { Choice, Puzzle, Skill } from '../../types';
import { choiceLabel, reject } from '../../util';
import { variant, wording } from '../../wording';
import type { Cell, Scenario, Table } from '../../chance/simpson';
import { analyse, compare, makeTable, overall, percentOf } from '../../chance/simpson';

interface Theme {
  id: string;
  kind: string;
  pairs: [string, string][];
  intro: (x: string, y: string) => string;
  groups: [string, string];
  unit: string;
  success: string;
  rate: string;
  caption: string;
  /** Why X's overall rate is lower: it had far more of the hard group. */
  heavier: (x: string) => string;
  /** The hard group's short name ("serious cases") and why it is hard. */
  hardShort: string;
  hardFact: string;
  /** "its" for places and firms, "their" for people. */
  its: string;
}

const THEMES: Theme[] = [
  {
    id: 'hospitals',
    kind: 'hospital',
    pairs: [
      ['Riverside', 'Hillcrest'],
      ['Northgate', 'Southmead'],
      ['Brookfield', 'Westmoor'],
    ],
    intro: (x, y) => `Two hospitals, ${x} and ${y}, count how many of their patients recovered last year, split into mild and serious cases.`,
    groups: ['mild cases', 'serious cases'],
    unit: 'patients',
    success: 'recovered',
    rate: 'recovery rate',
    caption: 'Patients who recovered, out of patients treated',
    heavier: (x) => `${x} treated far more serious cases, and serious cases recover less often everywhere.`,
    hardShort: 'serious cases',
    hardFact: 'serious cases recover less often everywhere',
    its: 'its',
  },
  {
    id: 'shooters',
    kind: 'player',
    pairs: [
      ['Kai', 'Mo'],
      ['Ines', 'Theo'],
      ['Ravi', 'Lena'],
    ],
    intro: (x, y) => `Two basketball players, ${x} and ${y}, compare their shooting this season, split into close shots and long shots.`,
    groups: ['close shots', 'long shots'],
    unit: 'shots',
    success: 'scored',
    rate: 'scoring rate',
    caption: 'Shots scored, out of shots taken',
    heavier: (x) => `${x} took far more long shots, and long shots go in less often for everyone.`,
    hardShort: 'long shots',
    hardFact: 'long shots go in less often for everyone',
    its: 'their',
  },
  {
    id: 'delivery',
    kind: 'firm',
    pairs: [
      ['Swiftbox', 'Parcelo'],
      ['Hopper', 'Zipline'],
      ['Courierly', 'Dispatchy'],
    ],
    intro: (x, y) => `Two delivery firms, ${x} and ${y}, compare how many parcels arrived on time, split into short routes and long routes.`,
    groups: ['short routes', 'long routes'],
    unit: 'parcels',
    success: 'on time',
    rate: 'on-time rate',
    caption: 'Parcels on time, out of parcels sent',
    heavier: (x) => `${x} ran far more long routes, and long routes are late more often for everyone.`,
    hardShort: 'long routes',
    hardFact: 'long routes are late more often for everyone',
    its: 'its',
  },
  {
    id: 'apps',
    kind: 'app',
    pairs: [
      ['Nimbus', 'Cirrus'],
      ['Skyline', 'Brolly'],
      ['Drizzle', 'Gusto'],
    ],
    intro: (x, y) => `Two weather apps, ${x} and ${y}, compare how many of their forecasts were right, split into calm days and stormy days.`,
    groups: ['calm days', 'stormy days'],
    unit: 'forecasts',
    success: 'right',
    rate: 'accuracy',
    caption: 'Forecasts that were right, out of forecasts made',
    heavier: (x) => `${x} made far more forecasts on stormy days, and stormy days are harder for everyone.`,
    hardShort: 'stormy days',
    hardFact: 'stormy days are harder for everyone',
    its: 'its',
  },
  {
    id: 'schools',
    kind: 'school',
    pairs: [
      ['Oakfield', 'Elmbrook'],
      ['Ashford', 'Birchwood'],
      ['Larkhill', 'Fernside'],
    ],
    intro: (x, y) => `Two schools, ${x} and ${y}, compare how many pupils passed a maths exam set at two levels, the standard paper and the advanced paper.`,
    groups: ['the standard paper', 'the advanced paper'],
    unit: 'pupils',
    success: 'passed',
    rate: 'pass rate',
    caption: 'Pupils who passed, out of pupils who sat the paper',
    heavier: (x) => `${x} entered far more pupils for the advanced paper, and fewer pass it everywhere.`,
    hardShort: 'advanced paper',
    hardFact: 'fewer pupils pass the advanced paper everywhere',
    its: 'its',
  },
];

type Question = 'both' | 'overall' | 'statements' | 'why';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const of = (c: Cell) => `${c.s} of ${c.n}`;

interface SimpsonHidden {
  theme: string;
  question: Question;
  names: [string, string];
  /** Rows in table order: index 0 is X (the one ahead in the easy group). */
  table: Table;
  /** The table shows X first (false: Y first). */
  xFirst: boolean;
  [k: string]: unknown;
}

/** The wanted kind of table for a question at a tier. */
function scenarioFor(question: Question, roll: number): Scenario {
  if (question === 'both') return roll < 0.3 ? 'split' : roll < 0.65 ? 'reverse' : 'agree';
  if (question === 'overall') return roll < 0.5 ? 'reverse' : 'agree';
  if (question === 'statements') return roll < 0.45 ? 'reverse' : roll < 0.75 ? 'agree' : 'split';
  return 'reverse';
}

/** The right option's text for a question, from the table alone — shared by generate and verify. */
export function rightAnswer(question: Question, t: Table, names: [string, string]): string {
  const a = analyse(t);
  const [X, Y] = names;
  if (question === 'both') return a.g1 === a.g2 ? (a.g1 > 0 ? X : Y) : 'Neither: each is better in one group';
  if (question === 'overall') return a.all > 0 ? X : Y;
  if (question === 'statements') {
    const s1 = a.g1 > 0 && a.g2 > 0;
    const s2 = a.all < 0;
    return s1 && s2 ? 'Both are true here.' : s1 ? 'Only statement 1 is true here.' : s2 ? 'Only statement 2 is true here.' : 'Neither is true here.';
  }
  return 'WHY';
}

export const wingSimpson: GeneratorDef = {
  id: 'wing.simpson',
  category: 'chance',
  version: 1,
  family: 'Simpson’s paradox',
  description: 'Better in every group, worse overall? Two-by-two tables where the totals can turn the comparison round — and sometimes do not.',
  weight: 1,
  candidates: 4,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const theme = variant(w, THEMES);
    const pair = variant(w, theme.pairs);
    const names: [string, string] = rng.chance(0.5) ? [pair[0], pair[1]] : [pair[1], pair[0]];
    const [X, Y] = names;
    const question: Question = difficulty === 1 ? 'both' : difficulty === 2 ? 'overall' : difficulty === 3 ? 'statements' : rng.chance(0.5) ? 'why' : 'statements';
    const want = scenarioFor(question, rng.next());
    let t: Table | null = null;
    for (let k = 0; k < 200 && !t; k++) {
      t = makeTable(rng, { want, nice: difficulty <= 2, close: difficulty === 4 ? 3.5 : undefined });
      // statement questions always have one of the three listed answers (never "neither is true")
      if (t && question === 'statements' && rightAnswer(question, t, names) === 'Neither is true here.') t = null;
    }
    if (!t) reject('no table of the wanted kind');
    const a = analyse(t);
    const [g1, g2] = theme.groups;
    const all = { x: overall(t.x), y: overall(t.y) };
    // tier 4 works with near ties: show a decimal so close rates are told apart
    const digits = difficulty === 4 ? 1 : 0;
    const pc = (c: Cell) => percentOf(c, digits);
    // two rates compared side by side must never read the same
    if (
      [
        [t.x[0], t.y[0]],
        [t.x[1], t.y[1]],
        [all.x, all.y],
      ].some(([c, d]) => pc(c) === pc(d))
    )
      reject('two compared rates would read the same');

    // the table, in a random row order
    const xFirst = rng.chance(0.5);
    const rowOf = (name: string, r: [Cell, Cell]) => [name, ...r.map((c) => (difficulty === 2 ? `${of(c)} (${pc(c)})` : of(c)))];
    const rows = xFirst ? [rowOf(X, t.x), rowOf(Y, t.y)] : [rowOf(Y, t.y), rowOf(X, t.x)];
    const situation = [xFirst ? theme.intro(X, Y) : theme.intro(Y, X)];

    // steps: each group, then overall, then why
    const winner = (cmp: number) => (cmp > 0 ? X : Y);
    const cmpText = (cx: Cell, cy: Cell) => {
      const c = compare(cx, cy);
      const exact = difficulty === 4 ? ` (exactly: ${cx.s} × ${cy.n} = ${cx.s * cy.n} against ${cy.s} × ${cx.n} = ${cy.s * cx.n})` : '';
      return `${X} ${of(cx)} = ${pc(cx)}, ${Y} ${of(cy)} = ${pc(cy)}${exact}: ${c > 0 ? X : Y} is ahead`;
    };
    const steps = [`${cap(g1)}: ${cmpText(t.x[0], t.y[0])}.`, `${cap(g2)}: ${cmpText(t.x[1], t.y[1])}.`, `Overall, adding both groups: ${cmpText(all.x, all.y)}.`];
    const hard = (r: [Cell, Cell]) => r[1].n / (r[0].n + r[1].n);
    if (a.g1 === a.g2 && a.all !== a.g1) {
      const heavy = hard(t.x) > hard(t.y) ? X : Y;
      const light = heavy === X ? Y : X;
      const heavyRow = heavy === X ? t.x : t.y;
      const lightRow = heavy === X ? t.y : t.x;
      steps.push(
        `The overall rate weights each group by how many ${theme.unit} are in it. ${heavy} had ${heavyRow[1].n} of ${theme.its} ${heavyRow[0].n + heavyRow[1].n} ${theme.unit} in the ${theme.hardShort} group, ${light} only ${lightRow[1].n} of ${lightRow[0].n + lightRow[1].n} — and ${theme.hardFact}, so ${heavy}'s overall rate is pulled down.`,
      );
    } else if (a.g1 === a.g2) steps.push(`Here the overall figures agree with the groups. They need not: the overall rate depends on how the ${theme.unit} are split between the groups.`);
    else steps.push(`Each is better in one group, so neither is better in both.`);

    let prompt: string;
    let blocks: Puzzle['display']['blocks'] = [
      { type: 'list', title: 'The situation', items: situation },
      { type: 'table', caption: theme.caption, headers: [cap(theme.kind), cap(g1), cap(g2)], rows, rowHeaders: true },
    ];
    let options: { text: string; reason: string }[] = [];
    const right = rightAnswer(question, t, names);

    if (question === 'both') {
      prompt = `Which ${theme.kind} has the higher ${theme.rate} for both ${g1} and ${g2}?`;
      const ahead = (name: string) => (name === X ? 1 : -1);
      const groupsLine = `For ${g1}, ${X} has ${pc(t.x[0])} and ${Y} ${pc(t.y[0])}; for ${g2}, ${X} has ${pc(t.x[1])} and ${Y} ${pc(t.y[1])}`;
      options = [X, Y]
        .filter((name) => name !== right)
        .map((name) => ({
          text: name,
          reason:
            a.g1 === a.g2
              ? `${name} is behind in both groups. ${groupsLine}.`
              : `${name} is ahead for ${a.g1 === ahead(name) ? g1 : g2} but behind for ${a.g1 === ahead(name) ? g2 : g1}. ${groupsLine}.`,
        }));
      if (right !== 'Neither: each is better in one group') options.push({ text: 'Neither: each is better in one group', reason: `${winner(a.g1)} is ahead in both. ${groupsLine}.` });
      options.push({
        text: 'You can’t tell without the overall figures',
        reason: `The question is about each group on its own, and the table gives every group: compare ${g1} with ${g1}, then ${g2} with ${g2}.`,
      });
    } else if (question === 'overall') {
      prompt = `Which ${theme.kind} has the higher ${theme.rate} overall, counting all its ${theme.unit}?`;
      const loser = right === X ? Y : X;
      const lr = loser === X ? all.x : all.y;
      const rr = right === X ? all.x : all.y;
      options = [
        {
          text: loser,
          reason:
            a.all !== a.g1
              ? `${loser} is ahead in each group, but overall ${loser} has ${of(lr)} = ${pc(lr)} against ${right}'s ${of(rr)} = ${pc(rr)}: most of ${theme.its} ${theme.unit} were in the ${theme.hardShort} group.`
              : `Overall ${loser} has ${of(lr)} = ${pc(lr)}, below ${right}'s ${of(rr)} = ${pc(rr)}.`,
        },
        { text: 'They are level overall', reason: `${right} has ${of(rr)} = ${pc(rr)} overall and ${loser} ${of(lr)} = ${pc(lr)}: not level.` },
        { text: 'It depends on the group', reason: `“Overall” means every ${theme.unit.replace(/s$/, '')} together: add the two groups' counts and compare once.` },
      ];
    } else if (question === 'statements') {
      const s1 = `${X} has a higher ${theme.rate} than ${Y} for both ${g1} and ${g2}.`;
      const s2 = `${Y} has a higher ${theme.rate} than ${X} overall.`;
      prompt = variant(w, ['Can both statements be true — and are they, here?', 'Two claims about these figures. Can both be true at once?', 'Are both statements true for these figures?']);
      blocks = [
        ...blocks,
        {
          type: 'statements',
          items: [
            { speaker: 'Statement 1', text: s1 },
            { speaker: 'Statement 2', text: s2 },
          ],
        },
      ];
      const t1 = a.g1 > 0 && a.g2 > 0;
      const t2 = a.all < 0;
      const why1 = t1
        ? `statement 1 is true (${X} ${pc(t.x[0])} vs ${pc(t.y[0])} for ${g1}, ${pc(t.x[1])} vs ${pc(t.y[1])} for ${g2})`
        : `statement 1 is false (for ${g2}, ${X} has ${pc(t.x[1])} and ${Y} ${pc(t.y[1])})`;
      const why2 = t2
        ? `statement 2 is true (overall ${Y} ${of(all.y)} = ${pc(all.y)}, ${X} ${of(all.x)} = ${pc(all.x)})`
        : `statement 2 is false (overall ${X} has ${of(all.x)} = ${pc(all.x)} and ${Y} ${of(all.y)} = ${pc(all.y)})`;
      const texts = ['Both are true here.', 'Only statement 1 is true here.', 'Only statement 2 is true here.'];
      // each wrong option is answered on the claim it makes
      const claims: Record<string, [boolean, boolean]> = { 'Both are true here.': [true, true], 'Only statement 1 is true here.': [true, false], 'Only statement 2 is true here.': [false, true] };
      options = texts
        .filter((x) => x !== right)
        .map((x) => {
          const [c1, c2] = claims[x];
          // "as well" only when both statements hold
          const also = (why: string) => (t1 && t2 ? why.replace('is true', 'is true as well') : why);
          const wrong = [c1 !== t1 ? also(why1) : '', c2 !== t2 ? also(why2) : ''].filter(Boolean);
          return { text: x, reason: `${cap(wrong.join(', and '))}.` };
        });
      options.push({
        text: 'No — being better in both groups means being better overall.',
        reason:
          t1 && t2
            ? `It can happen, and it does here: ${why1}, and ${why2}. The overall rate depends on how the ${theme.unit} are split between the groups.`
            : `It can happen — the overall rate depends on how the ${theme.unit} are split between the groups, so with other figures both claims hold. Here, ${t2 ? why1 : why2}.`,
      });
    } else {
      // why: always a reversal
      const heavyX = hard(t.x) > hard(t.y);
      if (!heavyX || a.g1 <= 0 || a.g2 <= 0 || a.all >= 0) reject('the why question needs X better in both and worse overall');
      prompt = `${X} has the higher ${theme.rate} for both ${g1} and ${g2}, yet ${Y} has the higher ${theme.rate} overall. Why?`;
      const avg = (r: [Cell, Cell]) => (100 * (r[0].s / r[0].n + r[1].s / r[1].n)) / 2;
      options = [
        { text: theme.heavier(X), reason: '' },
        {
          text: 'The figures must be wrong: being better in both groups means being better overall.',
          reason: `They are right — recount them: ${X} is ahead for ${g1} (${pc(t.x[0])} vs ${pc(t.y[0])}) and for ${g2} (${pc(t.x[1])} vs ${pc(t.y[1])}), and behind overall (${of(all.x)} = ${pc(all.x)} vs ${of(all.y)} = ${pc(all.y)}).`,
        },
        {
          text: `${Y} is really better; the separate groups are misleading.`,
          reason: `Within each group like is compared with like, and there ${X} does better. The overall rate mixes ${X}'s many ${theme.hardShort} with ${Y}'s many easier ones.`,
        },
        {
          text: `The overall rate is the average of the two group rates, and ${Y}'s average is higher.`,
          reason: `Averaging the two group rates gives ${X} ${avg(t.x).toFixed(1)}% and ${Y} ${avg(t.y).toFixed(1)}% — ${X} is higher that way. The overall rate is not a plain average: it weights each group by its size.`,
        },
      ];
    }

    // the right option is the one without a reason
    const order = rng.shuffle(question === 'why' ? options : [{ text: right, reason: '' }, ...options]);
    const choices: Choice[] = order.map((o, k) => ({ id: `o${k}`, label: choiceLabel(k), text: o.text }));
    const correctIndex = order.findIndex((o) => o.reason === '');
    const correct = choices[correctIndex].id;
    const alternatives = order
      .map((o, k) => ({ o, k }))
      .filter(({ k }) => k !== correctIndex)
      .map(({ o, k }) => ({ choiceId: choices[k].id, label: `${choices[k].label}`, reason: o.reason }));
    const hints: [string, string, string] =
      question === 'overall'
        ? [
            `“Overall” means all the ${theme.unit} together: add each ${theme.kind}'s two groups.`,
            `Compare the totals as fractions — successes out of all ${theme.unit} — not by averaging the two percentages.`,
            `Notice how differently the two ${theme.kind}s' ${theme.unit} are split between ${g1} and ${g2}.`,
          ]
        : question === 'why'
          ? [
              `Look at how many of each ${theme.kind}'s ${theme.unit} were in ${g2}.`,
              `${cap(g2)} have lower rates for both ${theme.kind}s.`,
              'The overall rate weights each group by its size: a lot of hard cases pull it down.',
            ]
          : [
              `Compare like with like: look at ${g1} on their own, then ${g2} on their own.`,
              difficulty === 4 ? 'Some rates are very close: compare the fractions exactly by cross-multiplying.' : 'Turn each pair of counts into a rate before comparing.',
              question === 'statements'
                ? 'Then add each row up for the overall figures — adding counts, not averaging percentages.'
                : 'A difference in the totals says nothing about each group on its own.',
            ];
    const closeness = Math.min(Math.abs(t.x[0].s / t.x[0].n - t.y[0].s / t.y[0].n), Math.abs(t.x[1].s / t.x[1].n - t.y[1].s / t.y[1].n)) < 0.03 ? 'close' : 'clear';
    // how differently the two split their cases between the groups (what drives a reversal)
    const mix = Math.abs(hard(t.x) - hard(t.y)) > 0.4 ? 'lopsided' : Math.abs(hard(t.x) - hard(t.y)) > 0.15 ? 'uneven' : 'even';
    return {
      title: variant(w, ['Simpson’s paradox', 'Better in both, worse overall?', 'Totals that turn round']),
      prompt,
      display: { blocks },
      interaction: { type: 'choice', choices, columns: question === 'both' || question === 'overall' ? 2 : 1 },
      answer: { type: 'choice', correct },
      hints,
      explanation: {
        answer: `${choices[correctIndex].label}: ${choices[correctIndex].text}`,
        rule: 'Compare within each group first; the overall rate weights each group by how many cases it has, so it can point the other way.',
        steps,
        alternatives,
        skills: ['numerical reasoning', 'deduction', 'hypothesis testing'] as Skill[],
      },
      metrics: { rules: 2, steps: steps.length, choices: choices.length },
      fingerprint: {
        structure: `simpson|${question}|${scenarioOfTable(a)}|${closeness}|${mix}`,
        features: [`theme:${theme.id}`, `rows:${xFirst ? 'x-first' : 'y-first'}`],
        detail: JSON.stringify({ theme: theme.id, names, t }),
      },
      hidden: { theme: theme.id, question, names, table: t, xFirst } satisfies SimpsonHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as SimpsonHidden;
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') return ['wrong interaction'];
    // recount the table the player sees
    const table = p.display.blocks.find((b) => b.type === 'table');
    if (!table || table.type !== 'table') return ['no table'];
    const cells = table.rows.map((r) =>
      r
        .slice(1)
        .map((c) => /^(\d+) of (\d+)/.exec(c))
        .map((m) => (m ? { s: Number(m[1]), n: Number(m[2]) } : null)),
    );
    if (cells.flat().some((c) => !c)) return ['a cell is not "a of b"'];
    const byName = new Map(table.rows.map((r, i) => [r[0], cells[i] as [Cell, Cell]]));
    const tx = byName.get(h.names[0]);
    const ty = byName.get(h.names[1]);
    if (!tx || !ty) return ['the table does not list both names'];
    const recount: Table = { x: tx, y: ty };
    const marked = p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!;
    if (h.question === 'why') {
      const a = analyse(recount);
      if (!(a.g1 > 0 && a.g2 > 0 && a.all < 0)) return ['the why question needs the first name better in both groups and worse overall'];
      // and the first name really did have the bigger share of the hard group
      if (!(tx[1].n * (ty[0].n + ty[1].n) > ty[1].n * (tx[0].n + tx[1].n))) return ['the first name did not have more of the hard group'];
      const theme = THEMES.find((x) => x.id === h.theme)!;
      if (marked.text !== theme.heavier(h.names[0])) return ['the marked reason is not the case mix'];
      return [];
    }
    const want = rightAnswer(h.question, recount, h.names);
    if (marked.text !== want) return [`recounting gives “${want}”, but “${marked.text}” is marked`];
    if (p.interaction.choices.filter((c) => c.text === want).length !== 1) return ['the right answer appears twice'];
    return [];
  },
};

function scenarioOfTable(a: ReturnType<typeof analyse>): Scenario {
  return a.g1 !== a.g2 ? 'split' : a.all === a.g1 ? 'agree' : 'reverse';
}
