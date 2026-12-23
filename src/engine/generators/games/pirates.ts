/**
 * G3 — backward induction (Games & Strategy room): the pirate game and
 * small game trees. Every prompt states the assumptions in plain words.
 *
 * Tier 1: three pirates sharing 5–20 coins (half the votes passes); the
 * ultimatum game. Tier 2: four or five pirates; a market-entry game (is the
 * threat to fight credible?). Tier 3: four to six pirates under either
 * voting rule; a centipede game (where does it stop?). Tier 4: five or six
 * pirates needing a strict majority with few coins — some pirates go
 * overboard; centipede games that do not stop at once.
 *
 * Pirate answers come from backward induction (`games/pirates.ts`
 * `induce`); `verify()` checks them by trying every possible split at every
 * stage when the game is small (≤ 4 pirates, ≤ 10 coins) and otherwise by a
 * second induction that finds each pirate's price by trying offers. Games
 * where the senior pirate could buy different votes at the same price are
 * never asked about. Trees are solved by backward induction and re-solved
 * in `verify()` by a separate pass over the nodes.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { GameTreeVisual, Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { StageResult, VoteRule } from '../../games/pirates';
import { PIRATES, bruteForce, induce, votesNeeded, votesYes } from '../../games/pirates';
import type { TreeNode } from '../../games/tree';
import { centipede, entry, path, solve, ultimatum } from '../../games/tree';

type Mode = 'keep' | 'share' | 'proposal' | 'overboard' | 'ultimatum' | 'entry' | 'centipede';

interface PirHidden {
  mode: Mode;
  N?: number;
  coins?: number;
  rule?: VoteRule;
  who?: number;
  tree?: TreeNode;
  tieAccept?: boolean;
  [k: string]: unknown;
}

const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const coinsTxt = (n: number) => `${n} coin${n === 1 ? '' : 's'}`;

function pirateRules(N: number, coins: number, rule: VoteRule): string {
  return [
    `${NUM[N].charAt(0).toUpperCase() + NUM[N].slice(1)} pirates — ${list(PIRATES.slice(0, N))}, in order of seniority — share ${coinsTxt(coins)}.`,
    `The most senior pirate aboard proposes a split; everyone aboard votes, the proposer included. ${rule === 'half' ? 'If at least half vote yes' : 'If more than half vote yes'}, the split stands; otherwise the proposer is thrown overboard and the next most senior proposes.`,
    'Every pirate wants, first, to stay alive; then as many coins as possible; and, when it makes no difference to their coins, they would rather throw the proposer overboard. All are perfectly rational and know this about each other.',
  ].join(' ');
}

/** One row per number of pirates aboard, smallest first. */
function inductionTable(N: number, coins: number, rule: VoteRule, st: StageResult[]): { headers: string[]; rows: string[][]; caption: string } {
  const rows: string[][] = [];
  for (let n = 1; n <= N; n++) {
    const s = st[n];
    const aboard = PIRATES.slice(N - n, N);
    rows.push([`${aboard[0]}${n > 1 ? `–${aboard[aboard.length - 1]}` : ''} aboard`, ...PIRATES.slice(0, N).map((_, i) => (i < N - n ? '' : !s.alive[i] ? 'overboard' : String(s.gold[i])))]);
  }
  return { headers: ['Aboard', ...PIRATES.slice(0, N)], rows, caption: `Working backwards (${rule === 'half' ? 'half the votes passes' : 'more than half needed'}; ${coinsTxt(coins)})` };
}

function stageLine(N: number, st: StageResult[], n: number): string {
  const s = st[n];
  const p = PIRATES[N - n];
  if (n === 1) return `With only ${p} aboard, ${p} takes everything.`;
  if (!s.passes) return `With ${n} aboard, ${p} needs ${s.need} votes but cannot afford them, so ${p} goes overboard.`;
  const cont = st[n - 1];
  const buys = s.bought.map((v) =>
    cont.alive[v] ? `${PIRATES[v]} (${coinsTxt(s.gold[v])}, one more than the ${cont.gold[v]} they would get)` : `${PIRATES[v]} (who would go overboard otherwise, so votes yes even for nothing)`,
  );
  return `With ${n} aboard, ${p} needs ${s.need} vote${s.need === 1 ? '' : 's'}${s.need > 1 ? `: their own and ${list(buys)}` : ' — their own'}; ${p} keeps ${s.gold[N - n]}.`;
}

/** Why a plan fails or is worse, for the proposer at the top stage. */
function judgePlan(N: number, st: StageResult[], plan: number[]): string {
  const cont = st[N - 1];
  const yes = [0];
  const no: number[] = [];
  for (let v = 1; v < N; v++) (votesYes(plan[v], cont, v) ? yes : no).push(v);
  const need = st[N].need;
  const best = st[N].gold[0];
  if (yes.length < need) {
    // name a pirate the plan pays who still votes no, if there is one — that is the trap
    const v = no.find((x) => plan[x] > 0) ?? no[0];
    return `Only ${list(yes.map((i) => PIRATES[i]))} vote${yes.length === 1 ? 's' : ''} yes — ${need} votes are needed. ${PIRATES[v]} votes no: ${PIRATES[v]} would get ${coinsTxt(cont.gold[v])} if A were thrown overboard, and ${plan[v]} is not more.`;
  }
  return `It passes, but A keeps only ${plan[0]}; A can keep ${best} by buying the cheapest votes instead.`;
}

function makePirates(rng: Rng, difficulty: number): { N: number; coins: number; rule: VoteRule } {
  if (difficulty === 1) return { N: 3, coins: rng.int(5, 20), rule: 'half' };
  if (difficulty === 2) return { N: rng.pick([4, 5]), coins: rng.pick([rng.int(10, 30), 10 * rng.int(4, 10)]), rule: 'half' };
  if (difficulty === 3) return { N: rng.pick([4, 5, 6]), coins: rng.pick([rng.int(8, 30), 10 * rng.int(3, 10)]), rule: rng.pick(['half', 'majority']) };
  return { N: rng.pick([5, 6]), coins: rng.int(1, 8), rule: 'majority' };
}

const plansText = (plan: number[]) => plan.map((g, i) => `${PIRATES[i]} ${g}`).join(', ');

export const gamePirates: GeneratorDef = {
  id: 'game.pirates',
  category: 'games',
  version: 1,
  family: 'Backward induction',
  description: 'Rational pirates sharing gold, ultimatums, market entry and centipede games — solved from the end backwards.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const title = variant(w, ['Work backwards', 'Perfectly rational', 'From the end']);
    const kind = difficulty === 1 ? rng.pick(['pirates', 'pirates', 'ultimatum']) : difficulty === 2 ? rng.pick(['pirates', 'pirates', 'entry']) : rng.pick(['pirates', 'pirates', 'centipede']);
    const skills = ['abstract reasoning', 'deduction', 'hypothesis testing'] as Skill[];

    if (kind === 'pirates') {
      // redraw a few times: with few coins and a strict majority, equal-price choices are common
      let game = makePirates(rng, difficulty);
      let st = induce(game.N, game.coins, game.rule);
      for (let k = 0; k < 12 && st[game.N].ambiguous; k++) {
        game = makePirates(rng, difficulty);
        st = induce(game.N, game.coins, game.rule);
      }
      const { N, coins, rule } = game;
      const top = st[N];
      if (top.ambiguous) reject('the senior pirate could buy different votes at the same price');
      const dead = top.alive.filter((a) => !a).length;
      const modes: Mode[] = !top.passes ? ['overboard', 'overboard', 'share'] : difficulty === 1 ? ['keep', 'share'] : difficulty === 4 ? ['keep', 'share'] : ['proposal', 'share', 'keep'];
      const mode = rng.pick(modes);
      const rules = pirateRules(N, coins, rule);
      const table = inductionTable(N, coins, rule, st);
      const steps = [
        ...Array.from({ length: N }, (_, i) => stageLine(N, st, i + 1)),
        'Each pirate compares a plan with what they would get one stage later — that is why the table is filled from the bottom up.',
      ];
      const display = {
        blocks: [
          { type: 'list' as const, title: 'Preferences, in order', items: ['Stay alive.', 'Get as many coins as possible.', 'If the coins are the same either way, throw the proposer overboard.'] },
        ],
      };
      const hidden: PirHidden = { mode, N, coins, rule };
      const hints: [string, string, string] = [
        'Start at the end: what happens if only the two most junior pirates are left?',
        'Add one pirate at a time. Each new proposer only needs to beat, for each voter, what that voter would get one stage later.',
        rule === 'majority'
          ? 'A pirate who would be thrown overboard at the next stage votes yes to anything that keeps them alive.'
          : 'The cheapest votes belong to pirates who would get nothing at the next stage.',
      ];
      const fp = (extra: string) => ({
        structure: `pirates|${mode}|N${N}|${rule}|${top.passes ? 'passes' : `dead${dead}`}|${extra}`,
        features: [`coins:${coins}`],
        detail: JSON.stringify({ N, coins, rule }),
      });
      const numberQ = (value: number, wrongs: { v: number; why: string }[], prompt: string, answer: string, extra: string, who?: number) => {
        const ws = wrongs
          .filter((x) => x.v >= 0 && x.v <= coins + N && x.v !== value)
          .filter((x, i, a) => a.findIndex((y) => y.v === x.v) === i)
          .slice(0, 3);
        // with very few coins there may be only two honest wrong numbers
        if (ws.length < (coins < 10 ? 2 : 3)) reject('too few distinct wrong numbers');
        const built = buildChoices(
          { key: String(value), text: String(value) },
          ws.map((x) => ({ key: String(x.v), text: String(x.v), reason: x.why })),
          rng,
        );
        if (who !== undefined) hidden.who = who;
        return {
          title,
          prompt: `${rules} ${prompt}`,
          display,
          interaction: { type: 'number' as const, placeholder: 'Number', fallback: built.choices },
          answer: { type: 'number' as const, value, fallbackCorrect: built.correctId },
          hints,
          explanation: {
            answer: answer.split(' | ')[0],
            rule: 'Backward induction: solve the smallest case first, then each larger one from it.',
            steps: [...steps, ...answer.split(' | ').slice(1)],
            table,
            alternatives: built.alternatives,
            skills,
          },
          metrics: { rules: 3, steps: N + 1, choices: 4 },
          fingerprint: fp(extra),
          hidden,
        };
      };

      if (mode === 'overboard') {
        const firstAlive = top.alive.findIndex((a) => a);
        return numberQ(
          dead,
          [
            { v: 0, why: `A cannot pass any plan: ${top.need} votes are needed and they cost more than ${coinsTxt(coins)} — see the table.` },
            { v: dead + 1, why: `${PIRATES[firstAlive]}'s plan passes: ${stageLine(N, st, N - firstAlive)}` },
            { v: dead - 1, why: `${PIRATES[dead - 1]} goes overboard too: ${stageLine(N, st, N - dead + 1)}` },
            { v: N - 1, why: `${PIRATES[firstAlive]}'s plan passes, so the throwing stops there.` },
            { v: N - dead, why: `That is how many pirates survive, not how many go overboard.` },
            { v: dead + 2, why: `${PIRATES[firstAlive]}'s plan passes, so the throwing stops after ${dead}.` },
          ],
          'How many pirates are thrown overboard?',
          `${dead === 1 ? `${dead} pirate goes` : `${dead} pirates go`} overboard. | ${list(PIRATES.slice(0, dead))} ${dead === 1 ? 'goes' : 'go'} overboard, and ${PIRATES[firstAlive]}'s plan passes.`,
          `d${dead}`,
        );
      }
      if (mode === 'keep') {
        const keep = top.gold[0];
        const chosen = top.bought;
        const cont = st[N - 1];
        const pricey = chosen.find((v) => cont.alive[v] && cont.gold[v] > 0);
        return numberQ(
          keep,
          [
            {
              v: coins - (top.need - 1),
              why:
                pricey !== undefined
                  ? `That pays every vote one coin, but ${PIRATES[pricey]} would get ${cont.gold[pricey]} if A were thrown overboard, so that vote costs ${cont.gold[pricey] + 1}.`
                  : `Not every vote costs a coin: ${list(chosen.filter((v) => !cont.alive[v]).map((v) => PIRATES[v]))} would go overboard otherwise and vote yes for nothing.`,
            },
            { v: coins, why: `Then only A votes yes, and ${top.need} votes are needed.` },
            {
              v: coins - chosen.reduce((s, v) => s + (cont.alive[v] ? cont.gold[v] : 0), 0),
              why: 'That pays each needed pirate only what they would get anyway — and a pirate who gains nothing votes to throw A overboard.',
            },
            { v: Math.floor(coins / N), why: `An even split is not needed: A only has to buy ${top.need - 1} vote${top.need === 2 ? '' : 's'}.` },
            { v: keep + 1, why: `A cannot keep that much: the ${top.need - 1} cheapest vote${top.need === 2 ? '' : 's'} cost ${coins - keep} in all.` },
            { v: keep + 2, why: `A cannot keep that much: the ${top.need - 1} cheapest vote${top.need === 2 ? '' : 's'} cost ${coins - keep} in all.` },
            { v: keep - 1, why: `A can keep one more than that: A needs ${top.need} votes and pays ${coins - keep} in all (${list(top.bought.map((v) => `${PIRATES[v]} ${top.gold[v]}`))}).` },
          ],
          'How many coins does A keep?',
          `A keeps ${keep}. | A's plan: ${plansText(top.plan!)}.`,
          `k${keep === coins ? 'all' : keep >= coins - 2 ? 'most' : 'part'}`,
        );
      }
      if (mode === 'share') {
        const who = rng.int(1, N - 1);
        const s = top.gold[who];
        if (!top.alive[who]) reject('asks about a pirate who goes overboard');
        const cont = st[N - 1];
        const bought = top.passes && top.bought.includes(who);
        const c = cont.alive[who] ? cont.gold[who] : 0;
        const P = PIRATES[who];
        const wrongs = top.passes
          ? bought
            ? [
                { v: s - 1, why: `${P} would get ${c} if A were thrown overboard; ${s - 1} is no better, so ${P} would vote no.` },
                { v: 0, why: `A needs ${P}'s vote — it is one of the cheapest — and ${P} votes no to nothing.` },
                { v: s + 1, why: `More than A needs to pay: ${s} already buys ${P}'s vote.` },
                { v: c + 2, why: `More than A needs to pay: ${c + 1} already buys ${P}'s vote.` },
                { v: s + 2, why: `More than A needs to pay: ${s} already buys ${P}'s vote.` },
              ]
            : [
                { v: c + 1, why: `A does not need ${P}: cheaper votes are available (${list(top.bought.map((v) => `${PIRATES[v]} for ${top.gold[v]}`))}).` },
                { v: 1, why: `A does not need ${P}'s vote, so gives ${P} nothing.` },
                { v: c, why: `That is what ${P} would get if A were thrown overboard — but A's plan passes.` },
                { v: c + 2, why: `A does not need ${P}'s vote, so gives ${P} nothing.` },
                { v: 2, why: `A does not need ${P}'s vote, so gives ${P} nothing.` },
                ...top.bought.filter((v) => top.gold[v] > 0).map((v) => ({ v: top.gold[v], why: `That is what ${PIRATES[v]} gets for their vote; A does not need ${P}'s.` })),
              ]
          : [
              { v: 0, why: `A goes overboard and the plan that passes is ${PIRATES[top.alive.findIndex((a) => a)]}'s — see the table.` },
              { v: s + 1, why: `The plan that passes gives ${P} exactly ${s}.` },
              { v: s - 1, why: `The plan that passes gives ${P} exactly ${s}.` },
              { v: coins, why: `${P} does not propose the plan that passes.` },
            ];
        return numberQ(
          s,
          wrongs,
          `How many coins does ${P} end up with?`,
          `${P} ends up with ${s}. | ${top.passes ? `A's plan: ${plansText(top.plan!)}.` : `After ${list(PIRATES.slice(0, dead))} ${dead === 1 ? 'goes' : 'go'} overboard, the plan that passes gives ${P} ${s}.`}`,
          `${bought ? 'bought' : 'unneeded'}`,
          who,
        );
      }
      // proposal (choice)
      const plan = top.plan!;
      const cont = st[N - 1];
      const alts: number[][] = [];
      // overpay one bought voter
      const b0 = top.bought.find((v) => cont.alive[v]);
      if (b0 !== undefined) {
        const x = plan.slice();
        x[b0]++;
        x[0]--;
        if (x[0] >= 0) alts.push(x);
      }
      // pay a pirate not needed instead of one needed
      const unneeded = Array.from({ length: N - 1 }, (_, i) => i + 1).filter((v) => !top.bought.includes(v) && cont.alive[v]);
      if (b0 !== undefined && unneeded.length) {
        const u = rng.pick(unneeded);
        const x = plan.slice();
        x[u] = x[b0];
        x[b0] = 0;
        alts.push(x);
      }
      // one coin to each of the most junior pirates needed
      {
        const x = Array(N).fill(0);
        for (let k = 0; k < top.need - 1; k++) x[N - 1 - k] = 1;
        x[0] = coins - (top.need - 1);
        alts.push(x);
      }
      // keep everything
      alts.push([coins, ...Array(N - 1).fill(0)]);
      // pay what they would get anyway
      {
        const x = plan.map((g, i) => (i > 0 && g > 0 ? g - 1 : g));
        x[0] = coins - x.slice(1).reduce((a, b) => a + b, 0);
        alts.push(x);
      }
      const wrong = alts
        .filter((x) => x.join() !== plan.join() && x.every((g) => g >= 0))
        .filter((x, i, a) => a.findIndex((y) => y.join() === x.join()) === i)
        .slice(0, 3)
        .map((x) => ({ key: x.join(), text: plansText(x), reason: judgePlan(N, st, x) }));
      if (wrong.length < 3) reject('too few distinct wrong plans');
      const built = buildChoices({ key: plan.join(), text: plansText(plan) }, wrong, rng);
      return {
        title,
        prompt: `${rules} What does A propose?`,
        display,
        interaction: { type: 'choice', choices: built.choices },
        answer: { type: 'choice', correct: built.correctId },
        hints,
        explanation: {
          answer: `${plansText(plan)}.`,
          rule: 'Backward induction: solve the smallest case first, then each larger one from it.',
          steps,
          table,
          alternatives: built.alternatives,
          skills,
        },
        metrics: { rules: 3, steps: N + 1, choices: 4 },
        fingerprint: fp(`b${top.bought.length}`),
        hidden,
      };
    }

    if (kind === 'ultimatum') {
      const pot = rng.int(3, 5);
      const tieAccept = rng.chance(0.5);
      const names = variant(w, [
        ['Jo', 'Kai'],
        ['Mira', 'Tam'],
        ['Ola', 'Rin'],
      ]) as [string, string];
      const tree = ultimatum(pot);
      const s = solve(tree, (n, best) => (n.player === 1 ? best[tieAccept ? 0 : best.length - 1] : best[0]));
      const offer = s.choice.get('offer')!;
      const visual: GameTreeVisual = { kind: 'game-tree', players: names, root: tree, layout: 'layers' };
      const answerVisual: GameTreeVisual = { ...visual, chosen: Object.fromEntries(s.choice) };
      const ws = [
        { v: Math.floor(pot / 2), why: `${names[1]} accepts ${offer === 0 ? 'anything' : 'any positive offer'}, so ${names[0]} has no reason to offer half.` },
        {
          v: tieAccept ? 1 : 0,
          why: tieAccept
            ? `${names[1]} accepts even nothing (that is the rule when it makes no difference), so ${names[0]} need not give a coin.`
            : `${names[1]} gets nothing either way and, by the rule, rejects — leaving ${names[0]} with nothing too.`,
        },
        { v: pot, why: `${names[0]} would keep nothing; ${offer === 0 ? 'offering nothing' : 'offering one coin'} is accepted too.` },
        { v: offer + 2, why: `${names[1]} already accepts ${offer}.` },
      ]
        .filter((x) => x.v !== offer)
        .filter((x, i, a) => a.findIndex((y) => y.v === x.v) === i)
        .slice(0, 3);
      const built = buildChoices(
        { key: String(offer), text: String(offer) },
        ws.map((x) => ({ key: String(x.v), text: String(x.v), reason: x.why })),
        rng,
      );
      return {
        title,
        prompt: `${names[0]} is given ${coinsTxt(pot)} and must offer ${names[1]} some whole number of them. ${names[1]} either accepts — both keep their shares — or rejects, and both get nothing. There is only this one round. Both want as many coins as possible and are perfectly rational; ${names[1]} ${tieAccept ? 'accepts' : 'rejects'} when it makes no difference to their coins. How many coins does ${names[0]} offer?`,
        display: { blocks: [{ type: 'visual' as const, visual }] },
        interaction: { type: 'number', placeholder: 'Coins offered', fallback: built.choices },
        answer: { type: 'number', value: offer, fallbackCorrect: built.correctId },
        hints: [
          `Start with ${names[1]}'s last decision: for each offer, accept or reject?`,
          `${names[1]} compares the offer with nothing.`,
          `Then ${names[0]} picks the accepted offer that leaves the most for themselves.`,
        ],
        explanation: {
          answer: `${names[0]} offers ${offer}.`,
          rule: `Solve from the last move back. ${names[1]} accepts any offer worth more than nothing${tieAccept ? ', and also nothing (by the rule)' : ', and rejects nothing (by the rule)'}.`,
          steps: [
            `For each offer of k coins, ${names[1]} compares k with 0: accept if k > 0${tieAccept ? ', and also at k = 0 (indifferent, accepts)' : '; at k = 0 the rule says reject'}.`,
            `So ${names[0]} offers the least that is accepted: ${offer}, keeping ${pot - offer}.`,
            'Real people often reject unfair offers — but these players are perfectly rational and care only about coins.',
          ],
          alternatives: built.alternatives,
          skills,
          answerVisual,
        },
        metrics: { rules: 3, steps: 3, choices: 4 },
        fingerprint: { structure: `tree|ultimatum|${tieAccept ? 'accept' : 'reject'}|pot${pot}`, features: [`pot:${pot}`], detail: `${pot}|${tieAccept}` },
        hidden: { mode: 'ultimatum', tree, tieAccept } satisfies PirHidden,
      };
    }

    if (kind === 'entry') {
      const theme = variant(w, [
        { a: 'Brewlab', b: 'Crumbs', what: 'a new café thinking of opening next to Crumbs, the only café on the street', out: 'Stay away', enter: 'Open', fight: 'Price war', share: 'Share' },
        {
          a: 'Swiftbus',
          b: 'Metroline',
          what: 'a new bus company thinking of starting a route that Metroline runs alone',
          out: 'Stay out',
          enter: 'Start the route',
          fight: 'Fare war',
          share: 'Share',
        },
        { a: 'Pixel Pals', b: 'Gamezone', what: 'a new games shop thinking of opening in a town where Gamezone is the only one', out: 'Stay out', enter: 'Open', fight: 'Price war', share: 'Share' },
      ]);
      const r = () => rng.int(0, 9);
      const out: [number, number] = [rng.int(2, 4), rng.int(7, 9)];
      const credible = rng.chance(0.5);
      const share: [number, number] = [rng.int(5, 8), rng.int(3, 6)];
      const fight: [number, number] = credible ? [rng.int(0, out[0] - 1), rng.int(share[1] + 1, 7)] : [rng.int(0, out[0] - 1), rng.int(0, share[1] - 1)];
      void r;
      if (fight[1] === share[1] || share[0] === out[0] || fight[0] === out[0]) reject('a tie');
      const tree = entry(out, fight, share, theme);
      const s = solve(tree);
      if (s.tie) reject('a tie in the tree');
      const pth = path(tree, s);
      const enters = pth[0].move === 1;
      const fights = s.choice.get('n2') === 0;
      const label = (k: 'out' | 'fight' | 'share') =>
        k === 'out' ? `${theme.a} stays out` : k === 'fight' ? `${theme.a} enters and ${theme.b} starts a ${theme.fight.toLowerCase()}` : `${theme.a} enters and ${theme.b} shares the market`;
      const correctKey = enters ? (fights ? 'fight' : 'share') : 'out';
      const reasons: Record<string, string> = {
        out: enters
          ? `If ${theme.a} enters, ${theme.b} would share (${share[1]} beats ${fight[1]} from a ${theme.fight.toLowerCase()}), so entering gives ${theme.a} ${share[0]} — more than ${out[0]} for staying out. A threat to fight is not believable.`
          : '',
        fight: `Once ${theme.a} has entered, ${theme.b} gets ${fight[1]} from a ${theme.fight.toLowerCase()} and ${share[1]} from sharing, so ${theme.b} ${fight[1] > share[1] ? 'would fight — which is why ' + theme.a + ' stays out' : 'shares'}.`,
        share: `Once ${theme.a} has entered, ${theme.b} would rather fight (${fight[1]} beats ${share[1]}), so entering would give ${theme.a} only ${fight[0]} — less than ${out[0]} for staying out.`,
      };
      const built = buildChoices(
        { key: correctKey, text: label(correctKey) },
        (['out', 'fight', 'share'] as const).filter((k) => k !== correctKey).map((k) => ({ key: k, text: label(k), reason: reasons[k] })),
        rng,
      );
      const visual: GameTreeVisual = { kind: 'game-tree', players: [theme.a, theme.b], root: tree, layout: 'layers' };
      return {
        title,
        prompt: `${theme.a} is ${theme.what}. ${theme.b} has said it will start a ${theme.fight.toLowerCase()} if ${theme.a} comes in. The tree shows the payoffs (${theme.a} first, ${theme.b} second). ${theme.a} moves first and ${theme.b} replies; both want the biggest payoff, are perfectly rational, and know the whole tree. What happens?`,
        display: { blocks: [{ type: 'visual' as const, visual }] },
        interaction: { type: 'choice', choices: built.choices },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          `Start with ${theme.b}'s choice: once ${theme.a} is in, which reply pays ${theme.b} more?`,
          `A threat only matters if carrying it out would pay when the time comes.`,
          `Then ${theme.a} compares staying out with what entering really leads to.`,
        ],
        explanation: {
          answer: `${label(correctKey)}.`,
          rule: 'Solve from the last move back: a threat is believable only if carrying it out pays at that point.',
          steps: [
            `If ${theme.a} enters, ${theme.b} gets ${fight[1]} from a ${theme.fight.toLowerCase()} and ${share[1]} from sharing, so ${theme.b} ${fights ? 'fights' : 'shares'}.`,
            `So entering gives ${theme.a} ${fights ? fight[0] : share[0]}; staying out gives ${out[0]}. ${theme.a} ${enters ? 'enters' : 'stays out'}.`,
            fights
              ? `Here the threat is believable: fighting really does pay ${theme.b} more.`
              : `${theme.b}'s threat is not believable: once ${theme.a} is in, fighting would cost ${theme.b} ${share[1] - fight[1]}.`,
          ],
          alternatives: built.alternatives,
          skills,
          answerVisual: { ...visual, chosen: Object.fromEntries(s.choice) },
        },
        metrics: { rules: 2, steps: 3, choices: 3 },
        fingerprint: { structure: `tree|entry|${credible ? 'credible' : 'empty-threat'}`, features: [`theme:${theme.a}`], detail: JSON.stringify(tree) },
        hidden: { mode: 'entry', tree } satisfies PirHidden,
      };
    }

    // centipede
    const turns = difficulty === 4 ? rng.int(5, 6) : rng.int(4, 5);
    const names = variant(w, [
      ['Ada', 'Ben'],
      ['Cleo', 'Dev'],
      ['Eli', 'Fay'],
    ]) as [string, string];
    const take: [number, number][] = [];
    let pot = rng.int(3, 5);
    for (let i = 0; i < turns; i++) {
      const big = pot - rng.int(1, Math.max(1, Math.floor(pot / 3)));
      const small = pot - big;
      take.push(i % 2 === 0 ? [big, small] : [small, big]);
      pot += rng.int(2, 4);
    }
    const endPay: [number, number] = [Math.floor(pot / 2) + rng.int(-1, 1), Math.ceil(pot / 2)];
    if (difficulty === 4) {
      // make one early mover prefer to pass: lower their take below what the next stop gives them
      const j = rng.int(0, Math.min(2, turns - 2));
      const m = j % 2;
      const nextStop = take[j + 1];
      const t = take[j].slice() as [number, number];
      t[m] = Math.max(0, nextStop[m] - rng.int(1, 2));
      take[j] = t;
    }
    const tree = centipede(take, endPay);
    const s = solve(tree);
    if (s.tie) reject('a tie in the tree');
    const pth = path(tree, s);
    const stopAt = pth.findIndex((x) => x.move === 0); // −1: nobody takes
    if (difficulty === 4 && stopAt === 0) reject('stops at once — that is tier 3');
    if (difficulty === 3 && stopAt !== 0) reject('tier 3 asks the classic case');
    const optText = (i: number) => (i < 0 ? 'Nobody takes: both pass to the end' : `${names[i % 2]} takes at turn ${i + 1}`);
    const valueIfPass = (i: number) => {
      // what the mover at turn i gets if they pass, given play continues as solved
      let k = i + 1;
      while (k < turns && s.choice.get(`t${k + 1}`) !== 0) k++;
      return k < turns ? take[k] : endPay;
    };
    const reasonFor = (i: number): string => {
      if (i < 0) {
        const k = stopAt;
        return `At turn ${k + 1}, ${names[k % 2]} takes ${take[k][k % 2]} rather than pass on and end with ${valueIfPass(k)[k % 2]}.`;
      }
      const m = i % 2;
      if (stopAt >= 0 && i > stopAt)
        return `The game never gets that far: at turn ${stopAt + 1}, ${names[stopAt % 2]} takes ${take[stopAt][stopAt % 2]} rather than pass on and end with ${valueIfPass(stopAt)[stopAt % 2]}.`;
      return `At turn ${i + 1}, ${names[m]} does better passing: taking gives ${take[i][m]}, passing leads to ${valueIfPass(i)[m]}.`;
    };
    const opts = [...Array.from({ length: turns }, (_, i) => i), -1];
    const wrong = rng.shuffle(opts.filter((i) => i !== stopAt)).slice(0, 3);
    const built = buildChoices(
      { key: String(stopAt), text: optText(stopAt) },
      wrong.map((i) => ({ key: String(i), text: optText(i), reason: reasonFor(i) })),
      rng,
    );
    const visual: GameTreeVisual = { kind: 'game-tree', players: names, root: tree, layout: 'line' };
    return {
      title,
      prompt: `${names[0]} and ${names[1]} take turns with a growing pile of coins, ${names[0]} first. On each turn the player can Take — ending the game with the split shown — or Pass, and the pile grows. After turn ${turns}, it ends with the last split shown. The tree gives each split as ${names[0]}'s coins, then ${names[1]}'s. Both want as many coins as possible, are perfectly rational and know the whole tree. Where does the game end?`,
      display: { blocks: [{ type: 'visual' as const, visual }] },
      interaction: { type: 'choice', choices: built.choices },
      answer: { type: 'choice', correct: built.correctId },
      hints: [
        'Start at the last turn: does that player take or pass?',
        'Then step back one turn at a time, each player comparing taking now with what will really happen if they pass.',
        'Ignore what would be best for both — each player looks after their own coins.',
      ],
      explanation: {
        answer: `${optText(stopAt)}.`,
        rule: 'Solve from the last turn back: each player takes when taking beats what passing would really lead to.',
        steps: Array.from({ length: turns }, (_, k) => turns - 1 - k).map((i) => {
          const m = i % 2;
          const takes = s.choice.get(`t${i + 1}`) === 0;
          return `Turn ${i + 1} (${names[m]}): take ${take[i][m]} or pass and end with ${valueIfPass(i)[m]} — ${takes ? 'take' : 'pass'}.`;
        }),
        alternatives: built.alternatives,
        skills,
        answerVisual: { ...visual, chosen: Object.fromEntries(s.choice) },
      },
      metrics: { rules: 2, steps: turns, choices: 4 },
      fingerprint: { structure: `tree|centipede|t${turns}|stop${stopAt < 0 ? 'end' : stopAt === 0 ? 'first' : 'later'}`, features: [`turns:${turns}`], detail: JSON.stringify(take) },
      hidden: { mode: 'centipede', tree } satisfies PirHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as PirHidden;
    if (h.tree) {
      // a separate pass: post-order list of nodes, values filled from the leaves up
      const order: TreeNode[] = [];
      const visit = (n: TreeNode) => {
        n.moves?.forEach((m) => visit(m.to));
        order.push(n);
      };
      visit(h.tree);
      const val = new Map<string, [number, number]>();
      const pick = new Map<string, number>();
      for (const n of order) {
        if (n.payoff) {
          val.set(n.id, n.payoff);
          continue;
        }
        const vs = n.moves!.map((m) => val.get(m.to.id)!);
        let k = 0;
        for (let i = 1; i < vs.length; i++) {
          const better = vs[i][n.player!] > vs[k][n.player!];
          const tied = vs[i][n.player!] === vs[k][n.player!];
          if (better || (tied && n.player === 1 && h.mode === 'ultimatum' && !h.tieAccept)) k = i;
        }
        pick.set(n.id, k);
        val.set(n.id, vs[k]);
      }
      if (h.mode === 'ultimatum') {
        const offer = pick.get('offer')!;
        if (p.answer.type !== 'number' || p.answer.value !== offer) return [`second pass gives an offer of ${offer}`];
        return [];
      }
      // follow the path
      let n = h.tree;
      const taken: number[] = [];
      while (n.moves) {
        taken.push(pick.get(n.id)!);
        n = n.moves[pick.get(n.id)!].to;
      }
      const correct = p.interaction.type === 'choice' && p.answer.type === 'choice' ? p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text! : '';
      if (h.mode === 'centipede') {
        const stop = taken.indexOf(0);
        if (stop < 0 ? !correct.startsWith('Nobody') : !correct.endsWith(`turn ${stop + 1}`)) return ['the stopping turn disagrees'];
      } else {
        const enters = taken[0] === 1;
        if (!enters ? !correct.includes('stays out') : taken[1] === 0 ? !correct.includes('starts a') : !correct.includes('shares')) return ['the entry outcome disagrees'];
      }
      return [];
    }
    const { N, coins, rule } = h as Required<Pick<PirHidden, 'N' | 'coins' | 'rule'>>;
    let st: StageResult[];
    if (N <= 4 && coins <= 10) st = bruteForce(N, coins, rule);
    else {
      // a second induction: each voter's price found by trying offers 0, 1, 2, … against the next stage
      st = [];
      for (let n = 1; n <= N; n++) {
        const first = N - n;
        const need = votesNeeded(n, rule);
        if (n === 1) {
          const gold = Array(N).fill(0);
          gold[first] = coins;
          st[1] = { first, gold, alive: gold.map((_, i) => i >= first), passes: true, plan: [coins], need, bought: [], ambiguous: false };
          continue;
        }
        const cont = st[n - 1];
        const prices = Array.from({ length: n - 1 }, (_, i) => first + 1 + i).map((v) => {
          let o = 0;
          while (o <= coins && !votesYes(o, cont, v)) o++;
          return { v, o };
        });
        prices.sort((a, b) => a.o - b.o);
        const buy = prices.slice(0, need - 1);
        const total = buy.reduce((s2, x) => s2 + x.o, 0);
        if (total <= coins) {
          const gold = Array(N).fill(0);
          buy.forEach((x) => (gold[x.v] = x.o));
          gold[first] = coins - total;
          st[n] = { first, gold, alive: gold.map((_, i) => i >= first), passes: true, plan: gold.slice(first), need, bought: [], ambiguous: false };
        } else st[n] = { first, gold: cont.gold.slice(), alive: cont.alive.map((a, i) => (i === first ? false : a)), passes: false, plan: null, need, bought: [], ambiguous: false };
      }
    }
    const top = st[N];
    if (top.ambiguous) return ['the brute force finds more than one best plan'];
    if (p.answer.type === 'number') {
      const want = h.mode === 'overboard' ? top.alive.filter((a) => !a).length : h.mode === 'keep' ? top.gold[0] : top.gold[h.who!];
      if (p.answer.value !== want) return [`second method gives ${want}`];
      return [];
    }
    const correct = p.interaction.type === 'choice' && p.answer.type === 'choice' ? p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text! : '';
    if (correct !== plansText(top.plan!)) return [`second method gives ${plansText(top.plan!)}`];
    return [];
  },
};
