/**
 * 12.2 — Hashi (Curiosity Wing, Grid Classics).
 *
 * A map is grown from one island: again and again an island gets a neighbour
 * in some direction, joined by one or two bridges, and then a few more pairs
 * that see each other are joined. The numbers count the bridges. A map is
 * used when the certain steps of its tier settle it and an easier technique
 * does not: tier 1 counting at one island; tier 2 never leaving two islands
 * by themselves; tier 3 the same for larger groups, pairs that hold the map
 * together, and all ways to complete one island; tier 4 short what-ifs. The
 * solver takes certain steps only, so a map it finishes has one solution;
 * `verify()` counts the solutions again by trying every set of bridges.
 */
import type { GeneratorDef } from '../../generator';
import type { Difficulty, LinksVisual, Puzzle, PuzzleDraft, Skill } from '../../types';
import type { Rng } from '../../rng';
import type { LinkLevel, LinkSolution, LinkSpec } from '../../grids/links';
import { judgeLinks, mapOf, settleLinks } from '../../grids/links';
import { countLinks } from '../../grids/linksCheck';
import { linkWords, tellLinks } from '../../grids/linksText';
import { range, reject, sum } from '../../util';
import { variant, wording } from '../../wording';

interface Setting {
  rows: number;
  cols: number;
  isles: [number, number];
  level: LinkLevel;
  /** How often two bridges instead of one, and how often two islands in sight are joined afterwards. */
  double: number;
  loops: number;
}
const SETTINGS: Record<Difficulty, Setting> = {
  1: { rows: 6, cols: 6, isles: [7, 9], level: 1, double: 0.4, loops: 0.4 },
  2: { rows: 7, cols: 7, isles: [9, 11], level: 2, double: 0.15, loops: 0.5 },
  3: { rows: 7, cols: 7, isles: [10, 13], level: 3, double: 0.1, loops: 0.5 },
  4: { rows: 8, cols: 7, isles: [11, 14], level: 4, double: 0.15, loops: 0.5 },
};
/** What-ifs are short (see `LONGEST_CHAIN`), and there may only be a few of them. */
const MOST_TRIES = 4;

const THEMES = [
  { id: 'islands', isle: 'island', link: 'bridge', intro: 'A group of small islands is to be joined by bridges.', titles: ['Bridge the islands', 'Island hopping', 'Not one island left out'] },
  { id: 'stations', isle: 'station', link: 'cable', intro: 'The stations of a power network are to be joined by cables.', titles: ['Keep the lights on', 'One network', 'Cable plan'] },
  { id: 'huts', isle: 'hut', link: 'path', intro: 'The huts of a mountain valley are to be joined by straight paths.', titles: ['Paths between the huts', 'From hut to hut', 'The valley map'] },
];

interface HashiHidden {
  level: LinkLevel;
  theme: string;
  [k: string]: unknown;
}

function grow(rng: Rng, set: Setting): LinkSpec | null {
  const { rows, cols } = set;
  const count = rng.int(...set.isles);
  const ISLE = 1;
  const kind = new Uint8Array(rows * cols);
  const first = rng.int(0, rows * cols - 1);
  kind[first] = ISLE;
  const n = new Map([[first, 0]]);
  const join = (a: number, b: number, cells: readonly number[]) => {
    const k = rng.chance(set.double) ? 2 : 1;
    cells.forEach((x) => (kind[x] = 2));
    n.set(a, n.get(a)! + k);
    n.set(b, (n.get(b) ?? 0) + k);
  };
  for (let t = 0; t < 40 * count && n.size < count; t++) {
    const a = rng.pick([...n.keys()]);
    const [dr, dc] = rng.pick([
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ]);
    const len = rng.int(2, 5);
    const at = (k: number): [number, number] => [Math.floor(a / cols) + dr * k, (a % cols) + dc * k];
    const [r, c] = at(len);
    if (r < 0 || c < 0 || r >= rows || c >= cols) continue;
    const b = r * cols + c;
    const cells = range(len - 1).map((k) => at(k + 1)[0] * cols + at(k + 1)[1]);
    // islands never touch, so that there is room for a bridge between any two
    const beside = [r > 0 && kind[b - cols], c > 0 && kind[b - 1], c < cols - 1 && kind[b + 1], r < rows - 1 && kind[b + cols]].includes(ISLE);
    if (kind[b] || beside || cells.some((x) => kind[x])) continue;
    kind[b] = ISLE;
    join(a, b, cells);
  }
  if (n.size < count) return null;
  const at = [...n.keys()].sort((a, b) => a - b);
  for (const p of rng.shuffle(mapOf({ rows, cols, islands: at.map((x) => ({ at: x })) }).pairs)) if (rng.chance(set.loops) && p.cells.every((x) => !kind[x])) join(at[p.a], at[p.b], p.cells);
  return { rows, cols, islands: at.map((x) => ({ at: x, n: n.get(x)! })) };
}

/** Two islands with a single cell between them that a crossing pair needs as well: too little room to tap. */
const cramped = (s: LinkSpec) => {
  const m = mapOf(s);
  return m.pairs.some((p, k) => p.cells.length === 1 && m.crosses[k].length > 0);
};
const followable = (x: LinkSolution) => x.steps.filter((y) => y.trial).length <= MOST_TRIES;

function draw(rng: Rng, set: Setting): { spec: LinkSpec; solution: LinkSolution } {
  for (let t = 0; t < 1200; t++) {
    const spec = grow(rng, set);
    if (!spec || cramped(spec)) continue;
    const solution = settleLinks(spec, set.level);
    if (solution && followable(solution) && solution.steps.some((x) => x.level === set.level)) return { spec, solution };
  }
  return reject('no map of this kind turned up');
}

export const wingHashi: GeneratorDef = {
  id: 'wing.hashi',
  category: 'grids',
  version: 1,
  family: 'Hashi',
  description: 'Join numbered islands with one or two bridges each way, so that every number is right and all islands hang together.',
  weight: 1,
  candidates: 1,
  generate({ rng, difficulty }): PuzzleDraft {
    const w = wording(rng);
    const T = variant(w, THEMES);
    const { spec, solution } = draw(rng, SETTINGS[difficulty]);
    const { rows, cols, islands } = spec;
    const { steps, links } = solution;
    const m = mapOf(spec);
    const words = linkWords(spec, m, T);
    const total = sum(links);
    const where = 'R2C3 is row 2, column 3.';
    const own = steps.filter((x) => x.level === difficulty);
    const about = own[0];
    const spot = {
      count: () => `${words.isle(about.at)}. How many ${T.link}s does it have room for`,
      block: () => `the ${T.link} ${words.between(about.at)}. What does it block`,
      lone: () => `${words.both(about.at).replace(/^between /, '')}. What would happen to the other ${T.isle}s if they were joined ${about.changes[0].hi === 1 ? 'twice' : 'to each other'}`,
      cut: () => `${words.both(about.at).replace(/^between /, '')}. Would the map hold together without a ${T.link} there`,
      ways: () => `${words.isle(about.at)}. In which ways can it still be completed without closing a group too early`,
      try: () =>
        `${words.both(about.at).replace(/^between /, '')}. What would happen if there ${about.trial!.more ? (about.trial!.than ? `were two ${T.link}s` : `were a ${T.link}`) : about.trial!.than === 2 ? `were not two ${T.link}s` : `were no ${T.link}`}`,
    }[about.kind]();
    // a pair to give away: one that is settled in the middle of the work
    const order = steps.flatMap((x) => x.changes.filter((c) => c.lo === c.hi && c.lo > 0));
    const give = rng.pick(order.slice(Math.floor(order.length * 0.3), Math.max(1, Math.ceil(order.length * 0.7))));
    return {
      title: variant(w, T.titles),
      prompt: `${T.intro} ${variant(w, [
        `Each number says how many ${T.link}s end there. Draw them all.`,
        `The numbers count the ${T.link}s of each ${T.isle}. Where do they run?`,
        `Join all ${islands.length} ${T.isle}s, so that each one has as many ${T.link}s as its number says.`,
      ])}`,
      display: {
        blocks: [
          {
            type: 'list',
            title: 'Rules',
            items: [
              `${T.link[0].toUpperCase()}${T.link.slice(1)}s run straight, across or down, from one ${T.isle} to the next one in that direction.`,
              `Between two ${T.isle}s there can be no ${T.link}, one or two.`,
              `${T.link[0].toUpperCase()}${T.link.slice(1)}s never cross each other or pass over ${/^[aeiou]/.test(T.isle) ? 'an' : 'a'} ${T.isle}.`,
              `In the end you can get from every ${T.isle} to every other one.`,
            ],
          },
        ],
      },
      interaction: { type: 'island-links', rows, cols, islands, nouns: { isle: T.isle, link: T.link } },
      answer: { type: 'island-links', links },
      hints: [
        [
          `Look for ${T.isle}s with a high number and few neighbours. With at most two ${T.link}s each way, there is often no choice.`,
          `Two ${T.isle}s must never be joined to each other only. So a 1 never goes to a 1, and two 2s never share both their ${T.link}s.`,
          `Watch the groups that are already joined: no group may be complete while other ${T.isle}s are left out.`,
          `When nothing more is certain, pick a pair of ${T.isle}s and ask “what if?”. Count on until something breaks.`,
        ][difficulty - 1],
        `A good place to look is ${spot}? (${where})`,
        `${words.pair(give)[0].toUpperCase()}${words.pair(give).slice(1)}. (${where})`,
      ],
      explanation: {
        answer: `${total} ${T.link}s join all ${islands.length} ${T.isle}s, as in the drawing, and every number is right.`,
        rule: `Every number counts the ${T.link}s of its ${T.isle}, at most two go each way, none cross, and everything hangs together.`,
        steps: [
          `Rows are numbered from the top and columns from the left: ${where} The numbers add up to ${2 * total}, and every ${T.link} counts at both ends, so there are ${total} ${T.link}s.`,
          ...tellLinks(spec, m, steps, T),
        ],
        answerVisual: { kind: 'links', rows, cols, islands, spans: m.pairs.flatMap((p, k) => (links[k] ? [{ from: islands[p.a].at, to: islands[p.b].at, n: links[k] }] : [])) } satisfies LinksVisual,
        alternatives: [],
        skills: ['spatial visualisation', 'constraint satisfaction', 'deduction'] as Skill[],
      },
      metrics: { rules: 4, steps: steps.length },
      fingerprint: {
        structure: `hashi|${rows}x${cols}|n${islands.length}|two${Math.min(4, links.filter((x) => x === 2).length)}|ring${Math.min(3, links.filter(Boolean).length - islands.length + 1)}|h${Math.min(3, own.length)}`,
        features: [`size:${rows}x${cols}`, `theme:${T.id}`, `level:${difficulty}`],
        detail: islands.map((x) => `${x.at}:${x.n}`).join(),
      },
      hidden: { level: SETTINGS[difficulty].level, theme: T.id } satisfies HashiHidden,
    };
  },
  verify(p: Puzzle) {
    const it = p.interaction;
    const a = p.answer;
    if (it.type !== 'island-links' || a.type !== 'island-links') return ['wrong interaction'];
    const problems: string[] = [];
    const spec: LinkSpec = { rows: it.rows, cols: it.cols, islands: it.islands };
    if (!judgeLinks(spec, a.links).done) problems.push('the answer does not meet the rules');
    const n = countLinks(spec);
    if (n !== 1) problems.push(`the map has ${n} solutions`);
    const { level } = p.hidden as HashiHidden;
    const x = settleLinks(spec, level);
    if (!x) problems.push('the steps do not finish the map');
    else {
      if (x.links.join() !== a.links.join()) problems.push('the steps end in another map');
      if (!followable(x)) problems.push('too many what-ifs');
    }
    if (level !== p.difficulty) problems.push('wrong technique for the tier');
    if (level > 1 && settleLinks(spec, (level - 1) as LinkLevel)) problems.push('an easier technique is enough');
    const v = p.explanation.answerVisual;
    const drawn = (k: number) => {
      const { a: i, b: j } = mapOf(spec).pairs[k];
      return v?.kind === 'links' ? (v.spans.find((y) => y.from === it.islands[i].at && y.to === it.islands[j].at)?.n ?? 0) : -1;
    };
    if (a.links.some((y, k) => y !== drawn(k))) problems.push('the drawing shows another map');
    return problems;
  },
};
