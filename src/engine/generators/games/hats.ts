/**
 * G6 — hat puzzles, deduction only (Games & Strategy room). Two questions:
 * after some people say "I can't tell", what colour is a given person's hat?
 * And, with the hats shown to you, who is the first able to say their own
 * colour when asked in turn?
 *
 * Tier 1: three in a line. Tier 2: three or four in a line. Tier 3: three or
 * four in a circle, where everyone sees everyone else. Tier 4: lines and
 * circles of three or four, mostly "who knows first".
 *
 * Every assignment of hats is enumerated and each truthful statement removes
 * the assignments in which it would be false (`games/hats.ts`); `verify()`
 * repeats this with separately written code.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { HatsVisual, Puzzle, Skill } from '../../types';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { HatGame, Said } from '../../games/hats';
import { knows, run, sees, worlds } from '../../games/hats';

const COLOURS = [
  [
    { name: 'red', letter: 'R' },
    { name: 'white', letter: 'W' },
  ],
  [
    { name: 'black', letter: 'B' },
    { name: 'white', letter: 'W' },
  ],
  [
    { name: 'red', letter: 'R' },
    { name: 'blue', letter: 'U' },
  ],
];
const NAMES = ['Ada', 'Ben', 'Cy', 'Dot'];

interface HatHidden {
  g: HatGame;
  said: Said[];
  mode: 'colour' | 'first';
  target?: number;
  actual?: number[];
  [k: string]: unknown;
}

export const gameHats: GeneratorDef = {
  id: 'game.hats',
  category: 'games',
  version: 1,
  family: 'Hat puzzles',
  description: 'Who can see which hats — and what follows when someone says “I can’t tell”?',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const cols = variant(w, COLOURS);
    const mode: 'colour' | 'first' = difficulty === 4 ? rng.pick(['first', 'first', 'colour']) : rng.pick(['colour', 'first']);
    const layout: 'line' | 'circle' = difficulty <= 2 ? 'line' : difficulty === 3 ? 'circle' : rng.pick(['circle', 'line'] as const);
    const n = difficulty === 1 && mode === 'colour' ? 3 : rng.pick([3, 4]);
    const names = NAMES.slice(0, n);
    const C = (i: number) => cols[i].name;
    for (let t = 0; t < 200; t++) {
      const a = rng.int(1, n);
      const b = rng.int(Math.max(1, n - a), n);
      const counts = rng.chance(0.5) ? [a, b] : [b, a];
      if (counts[0] + counts[1] < n || counts[0] + counts[1] === n * 2) continue;
      const g: HatGame = { n, counts, layout };
      const all = worlds(g);
      const seesText =
        layout === 'line'
          ? `They stand in a line, all facing the front: ${names.map((nm, i) => `${nm}${i === 0 ? ' at the back' : i === n - 1 ? ' at the front' : ''} sees ${i === n - 1 ? 'nobody' : names.slice(i + 1).join(' and ')}`).join('; ')}.`
          : `They sit in a circle: each can see everyone else's hat, but not their own.`;
      const hatText = `There ${counts[0] === 1 ? 'is' : 'are'} ${counts[0]} ${C(0)} hat${counts[0] === 1 ? '' : 's'} and ${counts[1]} ${C(1)} hat${counts[1] === 1 ? '' : 's'}; each person is given one, and ${counts[0] + counts[1] - n === 0 ? 'none are left over' : `the other ${counts[0] + counts[1] - n} ${counts[0] + counts[1] - n === 1 ? 'is' : 'are'} hidden away`}. Nobody can see their own hat.`;
      const assume = 'Everyone is perfectly logical, answers truthfully, and hears every answer.';
      const tableOf = (stages: number[][][], said: Said[]) => ({
        headers: ['Hats', ...said.map((s) => `${names[s.who]} speaks`)],
        rows: all.map((wd) => [
          wd.map((c, i) => `${names[i]} ${cols[c].letter}`).join(', '),
          ...stages.map((st, k) => {
            const has = (ws: number[][]) => ws.some((x) => x.join() === wd.join());
            if (has(st)) return '✓ in';
            return k === 0 || has(stages[k - 1]) ? '✗ out' : '—';
          }),
        ]),
        caption: `Every way the hats could be (${cols.map((c) => `${c.letter} = ${c.name}`).join(', ')}), crossed out as people speak`,
      });
      const lineOf = (s: Said) => `${names[s.who]}: “${s.know ? 'I know my colour.' : 'I can’t tell what colour my hat is.'}”`;

      if (mode === 'colour') {
        const m = rng.int(1, n - 1);
        const order = layout === 'line' ? Array.from({ length: n }, (_, i) => i) : rng.shuffle(Array.from({ length: n }, (_, i) => i));
        const said: Said[] = order.slice(0, m).map((who) => ({ who, know: false }));
        const stages = run(g, said);
        const left = stages[stages.length - 1];
        if (!left.length) continue;
        if (stages.some((s, k) => s.length === (k === 0 ? all.length : stages[k - 1].length))) continue;
        const target = rng.pick(order.slice(m));
        const colOf = new Set(left.map((x) => x[target]));
        if (colOf.size !== 1) continue;
        if (new Set(all.map((x) => x[target])).size === 1) continue;
        const ans = [...colOf][0];
        const wrong = 1 - ans;
        // why the other colour is impossible: which statement removed those worlds
        const killers = new Set<string>();
        for (const x of all.filter((v) => v[target] === wrong)) {
          const k = stages.findIndex((s) => !s.some((y) => y.join() === x.join()));
          if (k >= 0) killers.add(names[said[k].who]);
        }
        const example = all.find((v) => v[target] === wrong && !stages[0].some((y) => y.join() === v.join()));
        const exWho = said[0].who;
        const seen = example
          ? names
              .map((nm, j) => (sees(g, exWho, j) ? `${nm} ${C(example[j])}` : null))
              .filter(Boolean)
              .join(', ')
          : '';
        const built = buildChoices(
          { key: String(ans), text: `${C(ans).charAt(0).toUpperCase() + C(ans).slice(1)}` },
          [
            {
              key: String(wrong),
              text: C(wrong).charAt(0).toUpperCase() + C(wrong).slice(1),
              reason: `Every arrangement with ${names[target]} in ${C(wrong)} is ruled out by what ${[...killers].join(' and ')} said${example ? ` — for example, seeing ${seen}, ${names[exWho]} would have known their own colour` : ''}.`,
            },
            {
              key: 'unknown',
              text: 'It cannot be worked out',
              reason: `After ${said.map((s) => names[s.who]).join(' and ')} spoke, every arrangement still possible gives ${names[target]} a ${C(ans)} hat.`,
            },
          ],
          rng,
        );
        return {
          title: variant(w, ['Hats in a row', 'What colour is my hat?', 'Logical hats']),
          prompt: `${names.slice(0, -1).join(', ')} and ${names[n - 1]} take part in a logic game. ${seesText} ${hatText} ${assume} They are asked, in turn, whether they can tell their own colour; their answers are below. What colour is ${names[target]}'s hat?`,
          display: {
            blocks: [
              { type: 'visual' as const, visual: { kind: 'hats', layout, colours: cols, people: names.map((nm) => ({ name: nm, hat: null })) } as HatsVisual },
              { type: 'list' as const, title: 'What they say, in order', items: said.map(lineOf) },
            ],
          },
          interaction: { type: 'choice', choices: built.choices },
          answer: { type: 'choice', correct: built.correctId },
          hints: [
            `List every way the hats could be: there are ${all.length}.`,
            `Ask when each speaker would have known: what would they have had to see?`,
            `Cross out the arrangements in which a speaker would have known — then look at ${names[target]}'s hat in what is left.`,
          ],
          explanation: {
            answer: `${C(ans).charAt(0).toUpperCase() + C(ans).slice(1)}.`,
            rule: 'Each “I can’t tell” rules out every arrangement in which that person would have been able to tell.',
            steps: said.map((s, k) => `${lineOf(s)} → ${stages[k].length} arrangement${stages[k].length === 1 ? '' : 's'} left.`).concat([`In all of them, ${names[target]}'s hat is ${C(ans)}.`]),
            table: tableOf(stages, said),
            alternatives: built.alternatives,
            skills: ['deduction', 'hypothesis testing', 'working memory'] as Skill[],
          },
          metrics: { rules: 4, steps: m + 1, choices: 3 },
          fingerprint: { structure: `hats|colour|${layout}|n${n}|c${counts.join('-')}|m${m}|t${target - m}`, features: [`counts:${counts.join(',')}`], detail: `${order.join('')}|${target}` },
          hidden: { g, said, mode, target } satisfies HatHidden,
        };
      }

      // who is the first able to say their colour? (the hats are shown)
      const actual = rng.pick(all);
      const order = layout === 'line' ? Array.from({ length: n }, (_, i) => i) : rng.shuffle(Array.from({ length: n }, (_, i) => i));
      let W = all;
      const said: Said[] = [];
      let first = -1;
      for (const who of order) {
        const k = knows(g, W, who, actual);
        said.push({ who, know: k });
        if (k) {
          first = who;
          break;
        }
        W = W.filter((x) => knows(g, W, who, x) === false);
      }
      if (first === order[0] && difficulty >= 2 && rng.chance(0.6)) continue; // usually someone later
      const reasonFor = (who: number): string => {
        const idx = said.findIndex((s) => s.who === who);
        if (idx < 0) return `${names[who]} is never asked: ${names[first]} speaks up first.`;
        const Wb = run(g, said.slice(0, idx)).at(-1) ?? all;
        const alike = Wb.filter((x) => x.every((c, j) => !sees(g, who, j) || c === actual[j]));
        const both = [...new Set(alike.map((x) => x[who]))].map(C);
        return `${names[who]} cannot tell: what ${names[who]} sees still fits ${both.join(' and ')} for their own hat.`;
      };
      const nobody = first < 0;
      const correct = nobody ? { key: 'none', text: 'Nobody can' } : { key: String(first), text: names[first] };
      const wrongs = [
        ...names.map((nm, i) => ({ key: String(i), text: nm, reason: reasonFor(i) })).filter((o) => o.key !== correct.key),
        ...(nobody
          ? []
          : [
              {
                key: 'none',
                text: 'Nobody can',
                reason: `${names[first]} can: ${names[first]} sees ${names
                  .filter((_, j) => sees(g, first, j))
                  .map((nm) => `${nm} ${C(actual[names.indexOf(nm)])}`)
                  .join(', ')}, and after the earlier answers only one colour fits.`,
              },
            ]),
      ].slice(0, 4);
      const built = buildChoices(correct, wrongs, rng);
      const stages = run(
        g,
        said.filter((s) => !s.know),
      );
      return {
        title: variant(w, ['Who knows first?', 'Hats, in turn', 'Logical hats']),
        prompt: `${names.slice(0, -1).join(', ')} and ${names[n - 1]} take part in a logic game. ${seesText} ${hatText} ${assume} You can see everyone's hat (below). They are asked one at a time — ${order.map((i) => names[i]).join(', then ')} — whether they can tell their own colour; each answers truthfully, and the game stops at the first “yes”. Who is the first to know?`,
        display: { blocks: [{ type: 'visual' as const, visual: { kind: 'hats', layout, colours: cols, people: names.map((nm, i) => ({ name: nm, hat: actual[i] })) } as HatsVisual }] },
        interaction: { type: 'choice', choices: built.choices, columns: 2 },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          'For the first person asked: could anything they see force their own colour?',
          'Each “no” rules out arrangements — the next person knows that.',
          'Keep a list of the arrangements still possible after each answer.',
        ],
        explanation: {
          answer: `${correct.text}.`,
          rule: 'Each “I can’t tell” rules out every arrangement in which that person would have been able to tell.',
          steps: said.map((s) => `${lineOf(s)}${s.know ? '' : ` (${reasonFor(s.who)})`}`).concat(nobody ? ['Nobody can tell, even after hearing everyone.'] : []),
          table: stages.length
            ? tableOf(
                stages,
                said.filter((s) => !s.know),
              )
            : undefined,
          alternatives: built.alternatives,
          skills: ['deduction', 'hypothesis testing', 'working memory'] as Skill[],
        },
        metrics: { rules: 4, steps: said.length, choices: built.choices.length },
        fingerprint: {
          structure: `hats|first|${layout}|n${n}|c${counts.join('-')}|${nobody ? 'none' : `at${said.length}`}`,
          features: [`counts:${counts.join(',')}`],
          detail: `${actual.join('')}|${order.join('')}`,
        },
        hidden: { g, said, mode, actual } satisfies HatHidden,
      };
    }
    reject('no hat puzzle found');
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as HatHidden;
    const { n, counts, layout } = h.g;
    // separately written: worlds as strings, sight as index lists
    const sight = (i: number) => Array.from({ length: n }, (_, j) => j).filter((j) => (layout === 'circle' ? j !== i : j > i));
    const ws: string[] = [];
    for (let m = 0; m < 2 ** n; m++) {
      const s = Array.from({ length: n }, (_, i) => String((m >> i) & 1)).join('');
      if ([...s].filter((c) => c === '0').length <= counts[0] && [...s].filter((c) => c === '1').length <= counts[1]) ws.push(s);
    }
    const canTell = (W: string[], i: number, x: string) => new Set(W.filter((y) => sight(i).every((j) => y[j] === x[j])).map((y) => y[i])).size === 1;
    let W = ws;
    const correct = p.interaction.type === 'choice' && p.answer.type === 'choice' ? p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text! : '';
    if (h.mode === 'colour') {
      for (const s of h.said) W = W.filter((x) => canTell(W, s.who, x) === s.know);
      const cs = new Set(W.map((x) => x[h.target!]));
      if (cs.size !== 1) return ['the target colour is not forced'];
      const name = p.prompt.match(/There (?:is|are) \d+ (\w+) hats? and \d+ (\w+) hats?/)!;
      const want = [...cs][0] === '0' ? name[1] : name[2];
      return correct.toLowerCase() === want ? [] : [`the worlds say ${want}`];
    }
    const actual = h.actual!.join('');
    for (const s of h.said) {
      const k = canTell(W, s.who, actual);
      if (k !== s.know) return ['an answer in the dialogue is not truthful'];
      if (k) break;
      W = W.filter((x) => !canTell(W, s.who, x));
    }
    const firstKnow = h.said.find((s) => s.know);
    return correct === (firstKnow ? ['Ada', 'Ben', 'Cy', 'Dot'][firstKnow.who] : 'Nobody can') ? [] : ['the worlds say someone else'];
  },
};
