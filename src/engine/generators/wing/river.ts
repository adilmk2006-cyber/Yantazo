/**
 * W20 — river crossings and the torch bridge (Curiosity Wing, Curios).
 *
 * Plan it yourself (`moves`: choose who crosses, crossing by crossing; any
 * plan that keeps the rules and gets everyone over within the limit is
 * right) or say the optimum (`number`: fewest crossings, least minutes).
 *
 * Tier 1: an escort with three things to ferry (moves, two spare crossings
 * allowed); four explorers and a lantern (least time). Tier 2: four things
 * to ferry; three guards and three thieves; the bridge again. Tier 3: other
 * guard-and-thief counts and boat sizes, two knights and squires, the bridge
 * planned by hand, fewest crossings. Tier 4: three knights and squires, five
 * explorers on the bridge, fewest crossings for guards and thieves.
 *
 * Optimum by search (`curios/river.ts`); `verify()` re-searches a second way
 * (`curios/riverCheck.ts`) and replays the example.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { capitalize, reject, withArticle } from '../../util';
import { variant, wording } from '../../wording';
import type { RiverItem, RiverSpec } from '../../curios/river';
import { groupText, judgeMoves, solve } from '../../curios/river';
import { bestByLevels, bestByRelaxation } from '../../curios/riverCheck';

type Mode = 'moves' | 'number';

const ESCORTS = [
  {
    key: 'farmer',
    escort: 'farmer',
    items: ['fox', 'goose', 'sack of corn', 'dog', 'cat', 'mouse'],
    harms: [
      ['fox', 'goose', 'eats'],
      ['goose', 'sack of corn', 'eats'],
      ['dog', 'cat', 'chases'],
      ['cat', 'mouse', 'eats'],
      ['fox', 'mouse', 'eats'],
      ['dog', 'goose', 'chases'],
      ['mouse', 'sack of corn', 'nibbles'],
      ['cat', 'goose', 'pesters'],
    ],
    boat: 'boat',
  },
  {
    key: 'engineer',
    escort: 'engineer',
    items: ['robot', 'battery', 'magnet', 'drone', 'compass', 'tablet'],
    harms: [
      ['robot', 'battery', 'drains'],
      ['magnet', 'robot', 'scrambles'],
      ['magnet', 'compass', 'spoils'],
      ['drone', 'tablet', 'hacks'],
      ['robot', 'drone', 'dismantles'],
      ['magnet', 'tablet', 'wipes'],
      ['drone', 'battery', 'drains'],
    ],
    boat: 'raft',
  },
] as const;

function escortSpec(rng: Rng, count: number, capacity: number): RiverSpec | null {
  const sk = rng.pick(ESCORTS as unknown as (typeof ESCORTS)[number][]);
  // start from clashes that share a thing, then fill up to `count` items
  const first = rng.pick([...sk.harms]);
  const linked = rng.shuffle(sk.harms.filter((h) => h !== first && (h[0] === first[0] || h[0] === first[1] || h[1] === first[0] || h[1] === first[1])));
  if (!linked.length) return null;
  const chosen = [first, linked[0]];
  const items: string[] = [...new Set(chosen.flatMap(([a, b]) => [a, b]))];
  for (const x of rng.shuffle([...sk.items])) if (items.length < count && !items.includes(x)) items.push(x);
  if (items.length !== count) return null;
  const harms = sk.harms.filter(([a, b]) => items.includes(a) && items.includes(b));
  const id = (x: string) => x.replace(/ /g, '-');
  return {
    kind: 'escort',
    capacity,
    items: [{ id: sk.escort, name: sk.escort, rows: true }, ...items.map((x) => ({ id: id(x), name: x, rows: false }))],
    harms: rng.sample(harms, Math.min(harms.length, rng.int(2, 3))).map(([a, b, v]) => [id(a), id(b), v] as [string, string, string]),
  };
}

function outnumberSpec(rng: Rng, n: number, capacity: number): RiverSpec {
  const sk = rng.pick([
    { p: 'guard', o: 'thief', ps: 'guards', os: 'thieves' },
    { p: 'knight', o: 'goblin', ps: 'knights', os: 'goblins' },
  ]);
  const items: RiverItem[] = [];
  for (let i = 0; i < n; i++) items.push({ id: `${sk.p}${i + 1}`, name: `${sk.p} ${i + 1}`, rows: true, side: 'protected' });
  for (let i = 0; i < n; i++) items.push({ id: `${sk.o}${i + 1}`, name: `${sk.o} ${i + 1}`, rows: true, side: 'other' });
  return { kind: 'outnumber', capacity, items, words: { protected: sk.ps, other: sk.os } };
}

function couplesSpec(n: number): RiverSpec {
  const L = 'ABC';
  const items: RiverItem[] = [];
  for (let i = 0; i < n; i++) {
    items.push({ id: `k${L[i]}`, name: `Knight ${L[i]}`, rows: true, pair: i, leader: true });
    items.push({ id: `s${L[i]}`, name: `Squire ${L[i]}`, rows: true, pair: i, leader: false });
  }
  return { kind: 'couples', capacity: 2, items, words: { leader: 'knight' } };
}

function torchSpec(rng: Rng, n: number): RiverSpec {
  const names = rng.sample(['Ana', 'Bo', 'Cy', 'Dee', 'Eli', 'Fen', 'Gus', 'Hal'], n);
  const times = rng.sample([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15], n).sort((a, b) => a - b);
  return { kind: 'torch', capacity: 2, items: names.map((nm, i) => ({ id: nm.toLowerCase(), name: nm, rows: true, time: times[i] })) };
}

function rulesOf(spec: RiverSpec): string[] {
  const boat = spec.kind === 'torch' ? 'bridge' : 'boat';
  if (spec.kind === 'escort') {
    const e = spec.items.find((x) => x.rows)!.name;
    return [
      `Only the ${e} can take the ${boat}, which holds the ${e} and at most ${spec.capacity - 1} ${spec.capacity === 2 ? 'other thing' : 'others'}.`,
      ...spec.harms!.map(([a, b, v]) => `Left without the ${e}, the ${spec.items.find((x) => x.id === a)!.name} ${v} the ${spec.items.find((x) => x.id === b)!.name}.`),
    ];
  }
  if (spec.kind === 'outnumber')
    return [
      `The ${boat} holds at most ${spec.capacity}, and anyone can take it; it cannot cross empty.`,
      `On either bank, if there are any ${spec.words!.protected}, the ${spec.words!.other} must never outnumber them (people in the boat count on the bank where it lands).`,
    ];
  if (spec.kind === 'couples')
    return [
      `The ${boat} holds at most 2, and anyone can take it; it cannot cross empty.`,
      'A squire may never be with another knight — on a bank or in the boat — unless their own knight is there too.',
    ];
  return [
    'The bridge holds at most 2 at a time, and nobody may cross without the lantern; it is dark.',
    'Two crossing together go at the slower one’s pace. Someone has to bring the lantern back each time.',
    `Times: ${spec.items.map((x) => `${x.name} ${x.time} min`).join(', ')}.`,
  ];
}

function hintsOf(spec: RiverSpec): [string, string, string] {
  if (spec.kind === 'escort')
    return ['Find the thing that clashes with both of the others — it is the one to move first.', 'You may bring something back on a return trip.', 'Check both banks after every crossing.'];
  if (spec.kind === 'outnumber')
    return [
      'Count both banks after every crossing, including whoever just landed.',
      'Sometimes the best move sends two of the same kind together.',
      'You may need to bring people back to keep the numbers safe.',
    ];
  if (spec.kind === 'couples')
    return [
      'Move squires together first, while their knights wait.',
      'A knight may cross only when no other squire is left alone with him.',
      'Plan the middle of the crossing carefully: knights cross together when their squires are safe.',
    ];
  return [
    'The fastest people should carry the lantern back.',
    'Sending the two slowest together saves time — once.',
    'Compare: the fastest escorts everyone, or the two fastest shuttle while the two slowest cross together.',
  ];
}

function stateLines(spec: RiverSpec, moves: number[][]): string[] {
  const far = new Set<number>();
  return moves.map((g, k) => {
    for (const i of g)
      if (k % 2 === 0) far.add(i);
      else far.delete(i);
    const near = spec.items.map((_, i) => i).filter((i) => !far.has(i));
    const show = (xs: number[]) => (xs.length ? xs.map((i) => spec.items[i].name).join(', ') : 'nobody');
    const cost = spec.kind === 'torch' ? ` (${Math.max(...g.map((i) => spec.items[i].time!))} min)` : '';
    return `${k + 1}. ${k % 2 === 0 ? '→' : '←'} ${groupText(spec, g)}${cost}. Near: ${show(near)} | Far: ${show([...far].sort((a, b) => a - b))}.`;
  });
}

interface RiverHidden {
  mode: Mode;
  spec: RiverSpec;
  best: number;
  [k: string]: unknown;
}

export const wingRiver: GeneratorDef = {
  id: 'wing.river',
  category: 'curios',
  // v2: "An engineer" was "A engineer".
  version: 2,
  family: 'River crossings',
  description: 'Get everyone across without breaking the rules — farmers, guards and thieves, knights and squires, and a bridge by lantern-light.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    type Plan = { make: () => RiverSpec | null; mode: Mode };
    const plans: Plan[] =
      difficulty === 1
        ? [
            { make: () => escortSpec(rng, 3, 2), mode: 'moves' },
            { make: () => escortSpec(rng, 3, 2), mode: 'moves' },
            { make: () => torchSpec(rng, 4), mode: 'number' },
          ]
        : difficulty === 2
          ? [
              { make: () => escortSpec(rng, 4, rng.pick([2, 3])), mode: 'moves' },
              { make: () => outnumberSpec(rng, 3, 2), mode: 'moves' },
              { make: () => torchSpec(rng, 4), mode: 'number' },
            ]
          : difficulty === 3
            ? [
                { make: () => outnumberSpec(rng, rng.pick([2, 3, 4]), rng.pick([2, 3])), mode: 'moves' },
                { make: () => couplesSpec(2), mode: 'moves' },
                { make: () => torchSpec(rng, rng.pick([4, 5])), mode: 'moves' },
                { make: () => escortSpec(rng, rng.pick([3, 4]), rng.pick([2, 3])), mode: 'number' },
              ]
            : [
                { make: () => couplesSpec(3), mode: 'moves' },
                { make: () => torchSpec(rng, 5), mode: 'moves' },
                { make: () => outnumberSpec(rng, rng.pick([3, 4, 5]), rng.pick([2, 3])), mode: 'number' },
              ];
    const plan = rng.pick(plans);
    // a few tries inside the candidate: random sets are often unsolvable, too easy, or solved by the simple plan
    let spec: RiverSpec | null = null;
    let sol: ReturnType<typeof solve> = null;
    let why = 'no way across';
    for (let t = 0; t < 12 && !sol; t++) {
      const sp = plan.make();
      if (!sp) continue;
      const so = solve(sp);
      if (!so) continue;
      if (sp.kind === 'escort' && so.best < 5) {
        why = 'too easy';
        continue;
      }
      if (sp.kind === 'torch' && difficulty >= 2) {
        // the two-slowest trick must matter: the fastest escorting everyone is slower
        const tt = sp.items.map((x) => x.time!);
        if (tt.slice(1).reduce((a, b) => a + b, 0) + (tt.length - 2) * tt[0] === so.best) {
          why = 'the simple plan is already best';
          continue;
        }
      }
      spec = sp;
      sol = so;
    }
    if (!spec || !sol) reject(why);
    const torch = spec.kind === 'torch';
    const unit = torch ? 'minutes' : 'crossings';
    const title = variant(w, torch ? ['Bridge by lantern-light', 'The night crossing', 'Four on a bridge'] : ['River crossing', 'Over the water', 'One boat, many rules']);
    const rules = rulesOf(spec);
    const idsOf = (g: number[]) => g.map((i) => spec.items[i].id);
    const example = sol.moves.map(idsOf);
    const steps = stateLines(spec, sol.moves);
    const skills = ['constraint satisfaction', 'working memory', 'hypothesis testing'] as Skill[];
    const who = torch
      ? `${spec.items.length} explorers with one lantern must cross a rickety bridge at night`
      : spec.kind === 'escort'
        ? `${capitalize(withArticle(spec.items[0].name))} must get ${spec.items
            .slice(1)
            .map((x) => withArticle(x.name))
            .join(', ')} across a river`
        : spec.kind === 'outnumber'
          ? `${spec.items.length / 2} ${spec.words!.protected} and ${spec.items.length / 2} ${spec.words!.other} must cross a river`
          : `${spec.items.length / 2} knights, each with a squire, must cross a river`;
    const hidden: RiverHidden = { mode: plan.mode, spec, best: sol.best };
    const shape =
      spec.kind === 'escort'
        ? `h${spec.harms!.length}${new Set(spec.harms!.map((x) => x[0])).size === 1 ? 'fan' : new Set(spec.harms!.map((x) => x[1])).size === 1 ? 'target' : 'chain'}|${spec.items[0].id}`
        : spec.kind === 'torch'
          ? `gap${spec.items[spec.items.length - 1].time! - spec.items[0].time! > 8 ? 'wide' : 'narrow'}`
          : '';
    const fp = (extra: string) => ({
      structure: `river|${spec.kind}|${plan.mode}|n${spec.items.length}|c${spec.capacity}|${shape}|${extra}`,
      features: [`best:${sol.best}`],
      detail: JSON.stringify(spec.items.map((x) => x.time ?? x.id)) + JSON.stringify(spec.harms ?? []),
    });

    if (plan.mode === 'moves') {
      const limit = difficulty === 1 ? sol.best + 2 : sol.best;
      return {
        title,
        prompt: `${who}. ${torch ? `Plan the crossing so everyone is over in at most ${limit} minutes.` : `Plan the crossings so everyone is over in at most ${limit} crossings.`} Any plan that keeps the rules is right.`,
        display: { blocks: [{ type: 'list' as const, title: 'The rules', items: rules }] },
        interaction: { type: 'moves', spec, limit },
        answer: { type: 'moves', example, best: sol.best },
        hints: hintsOf(spec),
        explanation: {
          answer: `One way in ${sol.best} ${unit}: ${sol.moves.map((g) => groupText(spec, g)).join('; ')}.`,
          rule: torch ? 'Let the fastest carry the lantern back, and send the two slowest over together once.' : 'After every crossing, check both banks against the rules.',
          steps: [...steps, `A search of every possible position finds nothing faster than ${sol.best} ${unit}${sol.count > 1 ? '' : ', and this is the only way to do it that fast'}.`],
          alternatives: [],
          skills,
        },
        metrics: { rules: rules.length, steps: sol.moves.length, choices: 0 },
        fingerprint: fp(`${limit > sol.best ? 'slack' : 'tight'}|${sol.count > 1 ? 'many' : 'one'}`),
        hidden,
      };
    }

    // number: the optimum
    const best = sol.best;
    const wrongs: { v: number; why: string }[] = [];
    if (torch) {
      const t = spec.items.map((x) => x.time!);
      const escortAll = t.slice(1).reduce((a, b) => a + b, 0) + (t.length - 2) * t[0];
      const sumAll = t.reduce((a, b) => a + b, 0);
      wrongs.push({ v: escortAll, why: `That is the fastest person (${t[0]} min) walking everyone over and coming back each time. Sending the two slowest together saves time.` });
      wrongs.push({ v: sumAll, why: 'That adds everyone’s time as if each crossed alone with no one coming back for the lantern.' });
      wrongs.push({ v: t[t.length - 1] + t[t.length - 2], why: 'That counts only the two slowest crossings; the lantern still has to come back, and everyone else has to cross.' });
      wrongs.push({ v: best - 1, why: `Nothing is faster than ${best} minutes: a search of every possible order of crossings finds no quicker way.` });
      wrongs.push({ v: best + 1, why: `${best} minutes is possible, so ${best + 1} is not the least.` });
    } else {
      const others = spec.kind === 'escort' ? spec.items.length - 1 : spec.items.length;
      const naive = spec.kind === 'escort' ? 2 * Math.ceil(others / (spec.capacity - 1)) - 1 : 2 * Math.ceil((spec.items.length - spec.capacity) / (spec.capacity - 1)) + 1;
      wrongs.push({ v: naive, why: 'That is how many crossings it would take if nothing ever clashed. The rules force extra trips, bringing someone back.' });
      wrongs.push({ v: best - 2, why: `Too few: a search of every possible position finds no plan shorter than ${best} crossings that keeps the rules.` });
      wrongs.push({ v: best + 2, why: `Possible, but not the fewest: ${best} crossings is enough.` });
      wrongs.push({ v: best + 1, why: `Every crossing moves the ${torch ? 'lantern' : 'boat'} to the other side, so finishing on the far bank takes an odd number — and ${best} is enough.` });
    }
    const ws = wrongs
      .filter((x) => x.v > 0 && x.v !== best)
      .filter((x, i, a) => a.findIndex((y) => y.v === x.v) === i)
      .slice(0, 3);
    if (ws.length < 3) reject('too few wrong numbers');
    const built = buildChoices(
      { key: String(best), text: String(best) },
      ws.map((x) => ({ key: String(x.v), text: String(x.v), reason: x.why })),
      rng,
    );
    return {
      title,
      prompt: `${who}. What is the ${torch ? 'least time, in minutes, in which everyone can be across' : 'fewest number of crossings that gets everyone across'}? (Each trip over or back counts${torch ? ' its time' : ' as one crossing'}.)`,
      display: { blocks: [{ type: 'list' as const, title: 'The rules', items: rules }] },
      interaction: { type: 'number', placeholder: torch ? 'Minutes' : 'Crossings', fallback: built.choices },
      answer: { type: 'number', value: best, fallbackCorrect: built.correctId },
      hints: hintsOf(spec),
      explanation: {
        answer: `${best} ${unit}.`,
        rule: torch ? 'Let the fastest carry the lantern back, and send the two slowest over together once.' : 'After every crossing, check both banks against the rules.',
        steps: [...steps, `A search of every possible position finds nothing ${torch ? 'faster' : 'shorter'}.`],
        alternatives: built.alternatives,
        skills,
      },
      metrics: { rules: rules.length, steps: sol.moves.length, choices: 4 },
      fingerprint: fp('optimum'),
      hidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as RiverHidden;
    const second = h.spec.kind === 'torch' ? bestByRelaxation(h.spec) : bestByLevels(h.spec);
    if (second !== h.best) return [`the second search finds ${second}, not ${h.best}`];
    if (h.mode === 'number') {
      if (p.answer.type !== 'number' || p.answer.value !== h.best) return ['the number disagrees'];
      return [];
    }
    if (p.interaction.type !== 'moves' || p.answer.type !== 'moves') return ['wrong interaction'];
    const j = judgeMoves(h.spec, p.answer.example, p.interaction.limit);
    if (!j.ok || j.total !== h.best) return [`the example fails: ${j.reason}`];
    return [];
  },
};
