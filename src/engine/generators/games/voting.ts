/**
 * 10.1 — Voting paradoxes (Curiosity Wing, Games & Strategy). Blocs of voters
 * rank every candidate; the counting method decides who wins.
 *
 * Tier 1: most first choices, or one head-to-head. Tier 2: a two-round
 * runoff, instant runoff, ranked points, or "does anyone beat every other
 * candidate?". Tier 3: is there a cycle, whose withdrawal changes the winner,
 * and which methods elect one candidate. Tier 4: which bloc gains by handing
 * in a false ranking, and which false ranking helps it.
 *
 * Ties that decide something are rejected. Only tier 4 states a tie-break,
 * because a false ranking can cause a tie, and its answer must be the same
 * whichever way that tie-break runs.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { ChoiceSpec } from '../../generator';
import type { BallotsVisual, Puzzle, PuzzleDraft, Skill } from '../../types';
import type { Bloc, Count, Method } from '../../games/voting';
import { METHODS, beatsAll, count, firsts, makeBlocs, misreports, pairwise, points, prefers, rankings, spoilers, voters } from '../../games/voting';
import { duel, elect, electWith, everyOrder, papers, without } from '../../games/votingCheck';
import type { Rng } from '../../rng';
import { counted, listJoin, range, reject } from '../../util';
import { variant, wording } from '../../wording';

interface Theme {
  id: string;
  intro: string;
  voters: string;
  /** One of the things voted on: "trip", "candidate". */
  noun: string;
  nouns: string;
  names: string[];
}
/** Names within a theme start with different letters. */
const THEMES: Theme[] = [
  {
    id: 'trip',
    intro: 'A class is voting on its next trip.',
    voters: 'pupils',
    noun: 'trip',
    nouns: 'trips',
    names: ['Aquarium', 'Castle', 'Farm', 'Harbour', 'Museum', 'Planetarium', 'Theatre', 'Zoo'],
  },
  {
    id: 'captain',
    intro: 'A rowing club is electing its captain.',
    voters: 'members',
    noun: 'candidate',
    nouns: 'candidates',
    names: ['Ada', 'Bram', 'Chidi', 'Dana', 'Esme', 'Goran', 'Hana', 'Milo'],
  },
  {
    id: 'park',
    intro: 'A town is choosing a name for its new park.',
    voters: 'residents',
    noun: 'name',
    nouns: 'names',
    names: ['Acorn', 'Beacon', 'Cedar', 'Dovecote', 'Fountain', 'Heron', 'Lantern', 'Meadow'],
  },
  {
    id: 'crew',
    intro: 'A ship’s crew is voting on its next port.',
    voters: 'sailors',
    noun: 'port',
    nouns: 'ports',
    names: ['Azura', 'Brinebay', 'Coralhaven', 'Driftmoor', 'Emberholm', 'Foghaven', 'Gullrock', 'Marrow Point'],
  },
];

type Question = 'first' | 'pair' | 'count' | 'beats-all' | 'cycle' | 'withdraw' | 'methods' | 'who' | 'how';

interface VotingHidden {
  theme: string;
  question: Question;
  method?: Method;
  /** The candidates the question names. */
  about?: string[];
  /** The bloc the question names (tier 4 "how"). */
  bloc?: number;
  [k: string]: unknown;
}

const METHOD_NAME: Record<Method, string> = { plurality: 'most first choices', runoff: 'two-round runoff', irv: 'instant runoff', borda: 'ranked points' };
const METHOD_LABEL: Record<Method, string> = { plurality: 'Most first choices', runoff: 'Two-round runoff', irv: 'Instant runoff', borda: 'Ranked points' };
const NONE = 'None of them';
const NOBODY = 'Nobody does';

const rule = (method: Method, m: number, noun: string): string => {
  switch (method) {
    case 'plurality':
      return `Most first choices: only each voter’s favourite counts, and the ${noun} with the most votes wins.`;
    case 'runoff':
      return `Two-round runoff: a ${noun} with more than half of the first choices wins at once. Otherwise the top two go to a second round, and every voter backs the one of the two they ranked higher.`;
    case 'irv':
      return `Instant runoff: a ${noun} with more than half of the votes wins. Otherwise the ${noun} with the fewest is removed, its voters move to their next choice, and the votes are counted again.`;
    case 'borda':
      return `Ranked points: on each ranking, last place gets 0 points, and every place higher gets 1 more, so first place gets ${m - 1}. The most points wins.`;
  }
};

export const orderText = (names: readonly string[], rank: readonly number[]) => rank.map((c) => names[c]).join(' > ');

/** Draws blocs until `ok` accepts them. */
function deal(rng: Rng, m: number, blocs: [number, number], total: [number, number], ok: (b: Bloc[]) => boolean, majority = false): Bloc[] {
  for (let k = 0; k < 400; k++) {
    const b = makeBlocs(rng, m, rng.int(blocs[0], Math.min(blocs[1], m === 3 ? 6 : 24)), total[0], total[1]);
    // a favourite of more than half the voters settles almost every question at a glance
    if (!majority && Math.max(...firsts(b, m, range(m))) * 2 > voters(b)) continue;
    if (ok(b)) return b;
  }
  reject('no election of the wanted kind');
}

export const gameVoting: GeneratorDef = {
  id: 'game.voting',
  category: 'games',
  // v2: "1 vote", "1 point" and "1 first choice" were plurals, and "1 of the 9 pupils ranks" was "rank".
  version: 2,
  family: 'Voting paradoxes',
  description: 'The same ballots, counted in different ways: first choices, runoffs, ranked points and head-to-heads. Sometimes the winner changes and sometimes it does not.',
  weight: 1,
  candidates: 4,
  generate({ rng, difficulty }): PuzzleDraft {
    const w = wording(rng);
    const theme = variant(w, THEMES);
    const question: Question =
      difficulty === 1
        ? rng.pick(['first', 'pair'] as const)
        : difficulty === 2
          ? rng.pick(['count', 'count', 'count', 'beats-all'] as const)
          : difficulty === 3
            ? rng.pick(['cycle', 'withdraw', 'withdraw', 'methods'] as const)
            : rng.pick(['who', 'how'] as const);
    let method: Method = question === 'count' ? rng.pick(['runoff', 'irv', 'borda'] as const) : question === 'first' ? 'plurality' : rng.pick(METHODS);
    // with three candidates the two kinds of runoff are the same thing
    const m =
      question === 'cycle'
        ? 3
        : question === 'methods' || (question === 'count' && method === 'irv')
          ? rng.pick([4, 4, 5])
          : question === 'who' || question === 'how'
            ? rng.pick([3, 3, 4])
            : difficulty === 1
              ? rng.pick([3, 4])
              : rng.pick([3, 4, 4]);
    if (question === 'withdraw' && m === 3 && method === 'irv') method = 'runoff';
    const names = rng.shuffle(theme.names).slice(0, m).sort();
    const all = range(m);
    const want = rng.next();
    let about: number[] = [];
    let bloc = -1;

    /* ---- the election ---- */
    let b: Bloc[];
    if (question === 'first') {
      b = deal(
        rng,
        m,
        [3, 5],
        [9, 30],
        (x) => {
          const c = count('plurality', x, m);
          // the biggest row alone gives the winner about half the time
          return !!c && (x[0].rank[0] === c.winner) === want < 0.5;
        },
        true,
      );
    } else if (question === 'pair') {
      // half the time the head-to-head goes against the order of first choices
      b = deal(
        rng,
        m,
        [3, 5],
        [9, 30],
        (x) => {
          const f = firsts(x, m, all);
          for (const [a, c] of rng.shuffle(all.flatMap((i) => all.filter((j) => j !== i).map((j) => [i, j])))) {
            if (f[a] <= f[c]) continue;
            const lead = prefers(x, a, c) * 2 - voters(x);
            if (lead === 0 || lead < 0 !== want < 0.5) continue;
            about = rng.shuffle([a, c]);
            return true;
          }
          return false;
        },
        true,
      );
    } else if (question === 'count') {
      // the method agrees with "most first choices" about half the time
      b = deal(rng, m, [3, 5], [15, 60], (x) => {
        const r = count(method, x, m);
        const f = count('plurality', x, m);
        return !!r && !!f && (method === 'borda' || r.rounds.length > 1) && (r.winner === f.winner) === want < 0.5;
      });
    } else if (question === 'beats-all') {
      b = deal(rng, m, [3, 5], [15, 60], (x) => {
        const p = pairwise(x, m);
        return !!p && beatsAll(p) < 0 === want < 0.4;
      });
    } else if (question === 'cycle') {
      b = deal(rng, m, [3, 5], [15, 60], (x) => {
        const p = pairwise(x, m);
        return !!p && beatsAll(p) < 0 === want < 0.5;
      });
    } else if (question === 'withdraw') {
      b = deal(rng, m, [3, 5], [15, 60], (x) => {
        const s = spoilers(method, x, m);
        return !!s && (s.length === 0) === want < 0.3;
      });
    } else if (question === 'methods') {
      b = deal(rng, m, [4, 6], [15, 60], (x) => {
        const c = METHODS.map((k) => count(k, x, m)?.winner ?? -1);
        if (c.includes(-1)) return false;
        const kinds = new Set(c).size;
        if (want < 0.25) {
          about = [c[0]];
          return kinds === 1;
        }
        const pool = want < 0.4 ? all.filter((i) => !c.includes(i)) : all.filter((i) => c.includes(i));
        about = pool.length ? [rng.pick(pool)] : [];
        return kinds > 1 && pool.length > 0;
      });
    } else {
      const rev = [...all].reverse();
      b = deal(rng, m, [3, m === 3 ? 4 : 5], [12, 40], (x) => {
        if (x.some((g) => g.n < 2) || !count(method, x, m)) return false;
        const can = [all, rev].map((tie) => x.map((_, k) => misreports(method, x, m, k, tie)));
        const who = can.map((c) => c.map((r, k) => (r.length ? k : -1)).filter((k) => k >= 0));
        if (who[0].join() !== who[1].join()) return false;
        if (question === 'who') return who[0].length === (want < 0.2 ? 0 : 1);
        const k = who[0].find((i) => can[0][i].some((r) => can[1][i].some((q) => q.rank.join() === r.rank.join())));
        if (k === undefined) return false;
        bloc = k;
        return true;
      });
    }

    /* ---- words ---- */
    const total = voters(b);
    const T = theme.voters;
    const [X, Y] = about.map((c) => names[c]);
    const votesText = (votes: readonly number[], among: readonly number[]) => listJoin([...among].sort((p, q) => votes[q] - votes[p] || p - q).map((c) => `${names[c]} ${votes[c]}`));
    const blocText = (k: number) => `the ${b[k].n} ${b[k].n === 1 ? T.replace(/s$/, '') : T} who rank ${orderText(names, b[k].rank)}`;
    const duelText = (a: number, c: number) => {
      const x = prefers(b, a, c);
      const [hi, lo, n] = x * 2 > total ? [a, c, x] : [c, a, total - x];
      return `${names[hi]} beats ${names[lo]} by ${n} to ${total - n}`;
    };
    const countSteps = (k: Method, c: Count): string[] => {
      if (k === 'plurality') return [`First choices: ${votesText(c.rounds[0].votes, all)}. ${names[c.winner]} has the most.`];
      if (k === 'borda') return [`Points: ${votesText(c.rounds[0].votes, c.rounds[0].standing)}. ${names[c.winner]} has the most.`];
      return c.rounds.map((r, i) => {
        const last = i === c.rounds.length - 1;
        const head = `Round ${i + 1}: ${votesText(r.votes, r.standing)}.`;
        if (last) return `${head} ${names[c.winner]} has more than half of ${total} and wins.`;
        return `${head} Nobody has more than half of ${total}, so ${listJoin(r.out.map((x) => names[x]))} ${r.out.length === 1 ? 'goes' : 'go'} out.`;
      });
    };
    /** Why a candidate does not win a count. */
    const whyNot = (k: Method, c: Count, x: number): string => {
      if (k === 'plurality') return `${names[x]} has ${counted(c.rounds[0].votes[x], 'first choice')}, and ${names[c.winner]} has ${c.rounds[0].votes[c.winner]}.`;
      if (k === 'borda') {
        const f = firsts(b, m, all);
        const lead = f[x] === Math.max(...f) ? `${names[x]} has the most first choices, but lower places count too: ` : '';
        return `${lead}${names[x]} gets ${counted(c.rounds[0].votes[x], 'point')} and ${names[c.winner]} gets ${c.rounds[0].votes[c.winner]}.`;
      }
      const at = c.rounds.findIndex((r) => r.out.includes(x));
      const r = c.rounds[at];
      if (at === c.rounds.length - 1) return `${names[x]} reaches the last round but gets only ${r.votes[x]} of ${total} votes there.`;
      return k === 'runoff' ? `${names[x]} has ${counted(r.votes[x], 'first choice')}, which is not enough for the top two.` : `${names[x]} goes out in round ${at + 1} with ${counted(r.votes[x], 'vote')}.`;
    };
    const barRounds = (k: Method, c: Count): NonNullable<BallotsVisual['rounds']> =>
      c.rounds.map((r, i) => ({
        title: k === 'plurality' ? 'First choices' : k === 'borda' ? 'Points' : `Round ${i + 1}`,
        votes: all.map((x) => (r.standing.includes(x) ? r.votes[x] : null)),
        out: i === c.rounds.length - 1 ? [] : r.out,
        ...(i === c.rounds.length - 1 ? { win: c.winner } : {}),
      }));
    const duelRound = (a: number, c: number): NonNullable<BallotsVisual['rounds']>[number] => {
      const x = prefers(b, a, c);
      return { title: `${names[a]} against ${names[c]}`, votes: all.map((i) => (i === a ? x : i === c ? total - x : null)), out: [], win: x * 2 > total ? a : c };
    };

    const blocs: BallotsVisual = { kind: 'ballots', names, voters: T, blocs: b };
    const facts = [theme.intro, `There are ${total} ${T}. Each one ranks all ${m} ${theme.nouns}, from favourite to least liked.`];
    const rules: string[] = [];
    let prompt = '';
    let right: ChoiceSpec[] = [];
    let wrong: ChoiceSpec[] = [];
    let steps: string[] = [];
    let ruleText = '';
    let rounds: BallotsVisual['rounds'];
    let hints: [string, string, string];
    let relation = '';
    let multi = false;
    const option = (text: string, reason?: string): ChoiceSpec => ({ key: text, text, reason });
    const f0 = firsts(b, m, all);
    const leader = f0.indexOf(Math.max(...f0));

    if (question === 'first') {
      const c = count('plurality', b, m)!;
      prompt = variant(w, [
        `Which ${theme.noun} is the first choice of the most ${T}?`,
        `Only first choices count. Which ${theme.noun} wins?`,
        `The ${theme.noun} with the most first choices wins. Which one is it?`,
      ]);
      right = [option(names[c.winner])];
      wrong = all.filter((x) => x !== c.winner).map((x) => option(names[x], whyNot('plurality', c, x)));
      steps = [`Look only at the first name in each row, and add the ${T} of the rows that start with the same name.`, ...countSteps('plurality', c)];
      ruleText = 'Count every voter once, for the name at the front of their ranking.';
      rounds = barRounds('plurality', c);
      // does the biggest single row already give the winner?
      relation = b[0].rank[0] === c.winner ? 'top-row' : 'split-rows';
      hints = [
        'Only the first name in each row matters here.',
        'Two rows can start with the same name. Their voters belong together.',
        'Make one total per name, and check that the totals add up to the number of voters.',
      ];
    } else if (question === 'pair') {
      const [a, c] = about;
      const n = prefers(b, a, c);
      const win = n * 2 > total ? a : c;
      const lose = win === a ? c : a;
      prompt = variant(w, [
        `In a head-to-head between ${X} and ${Y}, every voter backs the one they rank higher. Who wins?`,
        `Suppose only ${X} and ${Y} were on offer, and nobody changes their mind about the two. Which one gets more votes?`,
        `${X} against ${Y}: each voter picks whichever of the two stands higher in their ranking. Which one wins?`,
      ]);
      const wn = Math.max(n, total - n);
      right = [option(names[win])];
      wrong = [
        option(names[lose], `Only ${total - wn} of the ${total} ${T} ${total - wn === 1 ? 'ranks' : 'rank'} ${names[lose]} above ${names[win]}.`),
        option('It is a tie', `${names[win]} gets ${wn} votes and ${names[lose]} gets ${total - wn}.`),
        option('It can’t be decided from these rankings', `Every ranking puts one of the two above the other, so every voter’s choice is known.`),
      ];
      steps = [...b.map((x) => `${orderText(names, x.rank)} (${x.n}): for ${names[x.rank.find((i) => i === a || i === c)!]}.`), `${duelText(a, c)}.`];
      ruleText = 'Ignore everyone else, and see which of the two stands higher in each ranking.';
      rounds = [duelRound(a, c)];
      relation = win === leader || f0[win] > f0[lose] ? 'as-firsts' : 'against-firsts';
      hints = [
        'Cross out every other name in each row, and keep the order of the two that are left.',
        'A row counts for the one on the left, even if it stands only in second and third place.',
        `Add up the ${T} on each side. The two totals must make ${total}.`,
      ];
    } else if (question === 'count') {
      const c = count(method, b, m)!;
      rules.push(rule(method, m, theme.noun));
      prompt = variant(w, [`Which ${theme.noun} wins with this count?`, `Count the votes this way. Which ${theme.noun} wins?`, `Under this rule, which ${theme.noun} is chosen?`]);
      right = [option(names[c.winner])];
      wrong = all.filter((x) => x !== c.winner).map((x) => option(names[x], whyNot(method, c, x)));
      steps = countSteps(method, c);
      ruleText = rule(method, m, theme.noun);
      rounds = barRounds(method, c);
      relation = c.winner === leader ? 'agrees' : 'differs';
      hints =
        method === 'borda'
          ? [
              'Every place in a ranking is worth something, not only the first.',
              `Work out one name at a time: for each row, voters times points for its place.`,
              `The points on one ranking add up to ${(m * (m - 1)) / 2}, so all of them together make ${(total * m * (m - 1)) / 2}. Use that to check.`,
            ]
          : method === 'runoff'
            ? [
                'Start with the first choices, and see whether anyone has more than half.',
                'For the second round, cross out everyone except the top two in every row.',
                'A row whose favourite is out still votes: it backs whichever of the two comes next in it.',
              ]
            : [
                'Start with the first choices, and see whether anyone has more than half.',
                'Remove only one name at a time, and count again before removing another.',
                'When a name goes, each of its rows moves to the next name in that row that is still in.',
              ];
    } else if (question === 'beats-all') {
      const p = pairwise(b, m)!;
      const top = beatsAll(p);
      prompt = variant(w, [
        `Does any ${theme.noun} beat every other one head-to-head?`,
        `Compare the ${theme.nouns} two at a time. Does one of them win all of its comparisons?`,
        `Each pair is compared on its own, and a voter backs the one they rank higher. Which ${theme.noun} beats all the others?`,
      ]);
      right = [option(top < 0 ? NOBODY : names[top])];
      wrong = all
        .filter((x) => x !== top)
        .map((x) => {
          const by = all.find((c) => c !== x && p[c][x])!;
          return option(names[x], `${duelText(by, x)}.`);
        });
      if (top >= 0) wrong.push(option(NOBODY, `${names[top]} does: ${listJoin(all.filter((x) => x !== top).map((x) => duelText(top, x)))}.`));
      steps = top < 0 ? all.map((x) => `${names[x]} is not it: ${duelText(all.find((c) => c !== x && p[c][x])!, x)}.`) : all.filter((x) => x !== top).map((x) => `${duelText(top, x)}.`);
      steps.push(top < 0 ? `Every ${theme.noun} loses at least one head-to-head, so nobody beats them all.` : `${names[top]} wins all ${m - 1} head-to-heads.`);
      ruleText = 'A head-to-head looks at two names only: whoever stands higher in more rankings wins it.';
      rounds = top < 0 ? all.map((x) => duelRound(all.find((c) => c !== x && p[c][x])!, x)) : all.filter((x) => x !== top).map((x) => duelRound(top, x));
      relation = top < 0 ? 'nobody' : top === leader ? 'leader' : 'other';
      hints = [
        'Take two names at a time and ignore the rest.',
        'One lost head-to-head is enough to rule a name out, so you do not need every comparison.',
        'The one with the most first choices is not safe. It may stand last in all the other rankings.',
      ];
    } else if (question === 'cycle') {
      const p = pairwise(b, m)!;
      const top = beatsAll(p);
      const way = (o: number[]) => `Yes: ${names[o[0]]} beats ${names[o[1]]}, ${names[o[1]]} beats ${names[o[2]]}, and ${names[o[2]]} beats ${names[o[0]]}`;
      const both = (x: number) => `No: ${names[x]} beats both of the others`;
      const cycles = [
        [0, 1, 2],
        [0, 2, 1],
      ];
      const holds = (o: number[]) => p[o[0]][o[1]] && p[o[1]][o[2]] && p[o[2]][o[0]];
      prompt = variant(w, [
        `Compare the three ${theme.nouns} two at a time. Do the results go round in a circle?`,
        `Each voter backs the higher of two names. Is there a cycle in the three head-to-heads?`,
        `Can the three ${theme.nouns} be put in order by who beats whom, or do they form a cycle?`,
      ]);
      right = [option(top < 0 ? way(cycles.find(holds)!) : both(top))];
      wrong = [
        ...cycles
          .filter((o) => !holds(o))
          .map((o) => {
            const bad = [0, 1, 2].map((i) => [o[i], o[(i + 1) % 3]]).find(([a, c]) => !p[a][c])!;
            return option(way(o), `${duelText(bad[0], bad[1])}, not the other way round.`);
          }),
        ...all.filter((x) => x !== top).map((x) => option(both(x), `${duelText(all.find((c) => c !== x && p[c][x])!, x)}.`)),
      ];
      steps = [
        ...[
          [0, 1],
          [0, 2],
          [1, 2],
        ].map(([a, c]) => `${duelText(a, c)}.`),
        top < 0
          ? 'Each one beats one of the others and loses to the other, so the results form a cycle and there is no best one.'
          : `${names[top]} wins both of its head-to-heads, so there is no cycle.`,
      ];
      ruleText = 'Three head-to-heads settle it: either one name wins both of its own, or every name wins one and loses one.';
      rounds = [duelRound(0, 1), duelRound(0, 2), duelRound(1, 2)];
      relation = top < 0 ? 'cycle' : top === leader ? 'order-leader' : 'order-other';
      hints = [
        'There are only three head-to-heads. Work out each one from all the rows.',
        'If somebody wins two of them, the results cannot go round in a circle.',
        'Every voter has a clear order, yet the group as a whole may not have one.',
      ];
    } else if (question === 'withdraw') {
      multi = true;
      const base = count(method, b, m)!;
      const s = spoilers(method, b, m)!;
      rules.push(rule(method, m, theme.noun));
      const after = (x: number) =>
        count(
          method,
          b,
          m,
          undefined,
          all.filter((c) => c !== x),
        )!;
      prompt = variant(w, [
        `With everyone standing, ${names[base.winner]} wins. Which of the others would change the winner by withdrawing?`,
        `${names[base.winner]} wins this count. Suppose one other ${theme.noun} had withdrawn before the vote. For which ones would the winner be different?`,
        `Remove one ${theme.noun} other than ${names[base.winner]}, the winner, and count again. Whose removal gives a different winner?`,
      ]);
      const oc = method === 'borda' ? 'points' : 'votes';
      const show = (x: number) => {
        const r = after(x);
        const l = r.rounds[r.rounds.length - 1];
        return `Without ${names[x]}, ${names[r.winner]} wins${r.rounds.length > 1 ? ' the last round' : ''} (${oc}: ${votesText(l.votes, l.standing)}).`;
      };
      const others = all.filter((x) => x !== base.winner);
      right = s.length ? s.map((x) => option(names[x])) : [option(NONE)];
      wrong = [...others.filter((x) => !s.includes(x)).map((x) => option(names[x], show(x))), ...(s.length ? [option(NONE, show(s[0]))] : [])];
      steps = [...countSteps(method, base).map((x) => `With everyone standing. ${x}`), ...others.map(show)];
      ruleText = `${rule(method, m, theme.noun)} When a name is withdrawn, the rest move up without changing order.`;
      rounds = barRounds(method, base);
      relation = `changes-${Math.min(s.length, 2)}`;
      hints = [
        'Take each of the others out on its own, close the gap in every row, and count again.',
        method === 'borda'
          ? 'With one name fewer, every place is worth less, so all the points have to be worked out again.'
          : 'Only the rows that had the withdrawn name in front move their vote. See where they go.',
        'Someone with no hope of winning can still decide who does, but that need not happen here.',
      ];
    } else if (question === 'methods') {
      multi = true;
      const c = METHODS.map((k) => count(k, b, m)!);
      const x = about[0];
      for (const k of METHODS) rules.push(rule(k, m, theme.noun));
      prompt = variant(w, [
        `Which of these ways of counting make ${X} the winner?`,
        `The same rankings are counted in four ways. Under which of them does ${X} win?`,
        `For which counting rules does ${X} come out on top?`,
      ]);
      const wins = METHODS.filter((_, i) => c[i].winner === x);
      right = wins.length ? wins.map((k) => option(METHOD_LABEL[k])) : [option(NONE)];
      wrong = [
        ...METHODS.filter((k) => !wins.includes(k)).map((k) => option(METHOD_LABEL[k], `${names[c[METHODS.indexOf(k)].winner]} wins that count. ${whyNot(k, c[METHODS.indexOf(k)], x)}`)),
        ...(wins.length ? [option(NONE, `${X} wins with ${listJoin(wins.map((k) => METHOD_NAME[k]))}.`)] : []),
      ];
      steps = METHODS.flatMap((k, i) => countSteps(k, c[i]).map((t, n) => (n === 0 ? `${METHOD_LABEL[k]}. ${t}` : t)));
      ruleText = 'The rankings never change, but each rule looks at a different part of them.';
      relation = wins.length === 0 ? 'none' : wins.length === 4 ? 'all' : `some-${wins.length}`;
      hints = [
        'Do the counts one at a time. Ranked points and the two runoffs need more than the first choices.',
        'Both runoffs start from the same first round. They part ways only in how many names go out at once.',
        'The four counts may agree or disagree. Do not guess from the first one.',
      ];
    } else {
      const honest = count(method, b, m)!;
      const alpha = all;
      const W = names[honest.winner];
      rules.push(rule(method, m, theme.noun));
      rules.push(`If two are level, the one whose name comes first in the alphabet is placed higher.`);
      const other = rankings(m).length - 1;
      steps = countSteps(method, honest).map((x) => `With honest rankings. ${x}`);
      rounds = barRounds(method, honest);
      if (question === 'who') {
        prompt = variant(w, [
          `With honest rankings ${W} wins. One group could all hand in the same false ranking, while everyone else stays honest. Which group can get a winner it likes better?`,
          `If everyone is honest, ${W} wins. Which group could get a result it prefers by agreeing on a different ranking and handing that in?`,
          `${W} wins the honest count. Suppose exactly one group lies about its order, all in the same way. Which group can gain from that?`,
        ]);
        const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
        const can = b.map((_, k) => misreports(method, b, m, k, alpha));
        const who = can.findIndex((r) => r.length > 0);
        const best = who < 0 ? null : can[who][0];
        const why = (k: number) => {
          const place = b[k].rank.indexOf(honest.winner);
          if (place === 0) return `${W} is already their favourite, so no other result is better for them.`;
          const better = b[k].rank.slice(0, place).map((x) => names[x]);
          return `They would rather have ${listJoin(better, 'or')} than ${W}, but none of the ${other} other rankings they could hand in makes ${better.length > 1 ? 'either of those' : names[b[k].rank[0]]} win.`.replace(
            'either of those',
            better.length > 2 ? 'any of those' : 'either of those',
          );
        };
        right = [option(who < 0 ? NONE : cap(blocText(who)))];
        wrong = b
          .map((_, k) => k)
          .filter((k) => k !== who)
          .map((k) => option(cap(blocText(k)), why(k)));
        if (best) wrong.push(option(NONE, `${cap(blocText(who))} can: with ${orderText(names, best.rank)}, ${names[best.winner]} wins, and they prefer that to ${W}.`));
        steps.push(
          ...b
            .map((_, k) => k)
            .filter((k) => k !== who)
            .map((k) => `${cap(blocText(k))}: ${why(k)}`),
        );
        if (best) {
          const c2 = count(
            method,
            b.map((x, k) => (k === who ? { n: x.n, rank: best.rank } : x)),
            m,
            alpha,
          )!;
          const l = c2.rounds[c2.rounds.length - 1];
          steps.push(
            `${cap(blocText(who))} hand in ${orderText(names, best.rank)} instead. ${c2.rounds.length > 1 ? 'The last round is then' : 'The count is then'} ${votesText(l.votes, l.standing)}, so ${names[best.winner]} wins. They prefer ${names[best.winner]} to ${W}.`,
          );
        }
        relation = who < 0 ? 'none' : b[who].n === Math.max(...b.map((x) => x.n)) ? 'largest' : 'smaller';
      } else {
        const good = misreports(method, b, m, bloc, alpha);
        const rev = [...all].reverse();
        const stable = (rank: readonly number[]) => {
          const x = b.map((y, k) => (k === bloc ? { n: y.n, rank: [...rank] } : y));
          const [p, q] = [count(method, x, m, alpha)!, count(method, x, m, rev)!];
          return p.winner === q.winner ? p : null;
        };
        const mine = b[bloc].rank;
        const helps = good.filter((g) => stable(g.rank));
        if (!helps.length) reject('no false ranking that works whatever the tie-break');
        const pick = rng.pick(helps);
        const bad = rng.shuffle(rankings(m).filter((r) => r.join() !== mine.join() && !good.some((g) => g.rank.join() === r.join()) && stable(r)));
        if (bad.length < 2) reject('too few false rankings that do not help');
        prompt = variant(w, [
          `With honest rankings ${W} wins. ${blocText(bloc).replace(/^the/, 'The')} want a better result, and everyone else stays honest. Which ranking should they all hand in?`,
          `${W} wins if everyone is honest. Which false ranking gets ${blocText(bloc)} a winner they like better?`,
          `${blocText(bloc).replace(/^the/, 'The')} dislike the honest result, ${W}. Handing in which other ranking gives them a winner they prefer?`,
        ]);
        right = [option(orderText(names, pick.rank))];
        wrong = bad.slice(0, 3).map((r) => {
          const c2 = stable(r)!;
          return option(orderText(names, r), c2.winner === honest.winner ? `${W} still wins, so nothing changes for them.` : `Then ${names[c2.winner]} wins, and they like that even less than ${W}.`);
        });
        const c2 = stable(pick.rank)!;
        steps.push(
          `Their real order is ${orderText(names, mine)}, so anything that makes ${listJoin(
            mine.slice(0, mine.indexOf(honest.winner)).map((x) => names[x]),
            'or',
          )} win is better for them.`,
        );
        steps.push(...countSteps(method, c2).map((t) => `If they hand in ${orderText(names, pick.rank)}. ${t}`));
        rounds = barRounds(method, c2);
        relation = pick.rank[0] === mine[0] ? 'bury' : 'compromise';
      }
      ruleText = `${rule(method, m, theme.noun)} A false ranking pays when it lifts someone the group likes better than the honest winner.`;
      hints = [
        question === 'who' ? 'A group whose favourite already wins has nothing to gain.' : 'First note who they would rather see win than the honest winner.',
        method === 'plurality'
          ? 'Here only the first name on a ranking counts, so the question is whose total it could be added to.'
          : method === 'borda'
            ? 'With points, moving a rival to last place can matter as much as moving a favourite to the top.'
            : 'With rounds, a false ranking works by changing who goes out early.',
        question === 'who'
          ? 'For each group that is left, find who it likes better than the honest winner, and try to make that one win.'
          : 'Try each ranking on offer in place of their real one, and count again from the start.',
      ];
    }

    const built = multi ? buildMulti(right, wrong, rng) : null;
    const one = multi ? null : buildChoices(right[0], wrong, rng);
    const choices = built ? built.choices : one!.choices;
    if (new Set(choices.map((c) => c.text)).size !== choices.length) reject('two options read the same');
    const answerText = built ? listJoin(built.correct.map((id) => choices.find((c) => c.id === id)!).map((c) => `${c.label} (${c.text})`)) : `${one!.correctLabel}: ${right[0].text}`;

    // every way of counting, side by side
    const pair = pairwise(b, m);
    const ro = count('runoff', b, m);
    const second = ro?.rounds[1];
    const table = {
      caption: 'The same rankings, counted in different ways',
      headers: ['Count', ...names],
      rows: [
        ['First choices', ...all.map((x) => String(f0[x]))],
        ...(second ? [['Runoff, second round', ...all.map((x) => (second.standing.includes(x) ? String(second.votes[x]) : 'out'))]] : []),
        ['Ranked points', ...points(b, m, all).map(String)],
        ...(pair ? [['Head-to-heads won', ...all.map((x) => `${pair[x].filter(Boolean).length} of ${m - 1}`)]] : []),
      ],
    };

    const hidden: VotingHidden = { theme: theme.id, question, ...(rules.length && question !== 'methods' ? { method } : {}), about: about.map((c) => names[c]), ...(bloc >= 0 ? { bloc } : {}) };
    return {
      title: variant(w, ['Count the votes', 'Who really won?', 'The voting puzzle', 'Same ballots, different winner?']),
      prompt,
      display: {
        blocks: [
          { type: 'list', title: 'The vote', items: facts },
          { type: 'visual', visual: blocs, size: 'lg' },
          ...(rules.length ? [{ type: 'list' as const, title: rules.length > 2 ? 'Ways of counting' : 'How it is counted', items: rules }] : []),
        ],
      },
      interaction: multi
        ? { type: 'multi', choices, instruction: `Select all that apply, or “${NONE}”.` }
        : { type: 'choice', choices, columns: question === 'cycle' || question === 'who' || question === 'how' ? 1 : 2 },
      answer: built ? { type: 'multi', correct: built.correct } : { type: 'choice', correct: one!.correctId },
      hints,
      explanation: {
        answer: answerText,
        ...(rounds ? { answerVisual: { kind: 'ballots', names, voters: T, rounds } satisfies BallotsVisual } : {}),
        rule: ruleText,
        steps,
        table,
        alternatives: built ? built.alternatives : one!.alternatives,
        skills: ['numerical reasoning', 'deduction', difficulty >= 3 ? 'hypothesis testing' : 'working memory'] as Skill[],
      },
      metrics: { rules: Math.max(1, rules.length), steps: steps.length, choices: choices.length },
      fingerprint: {
        structure: `voting|${question}|${question === 'count' || question === 'withdraw' || question === 'who' || question === 'how' ? method : '-'}|${m}|${relation}`,
        features: [`theme:${theme.id}`, `blocs:${b.length}`],
        detail: JSON.stringify({ names, b, about, bloc }),
      },
      hidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as VotingHidden;
    const it = p.interaction;
    if ((it.type !== 'choice' && it.type !== 'multi') || (p.answer.type !== 'choice' && p.answer.type !== 'multi')) return ['wrong interaction'];
    const shown = p.display.blocks.find((x) => x.type === 'visual');
    if (!shown || shown.type !== 'visual' || shown.visual.kind !== 'ballots' || !shown.visual.blocs) return ['no ballots'];
    const v = shown.visual;
    const blocs = shown.visual.blocs;
    const names = v.names;
    const pile = papers(v);
    if (pile.length < 5 || pile.length > 60) return [`${pile.length} voters`];
    if (pile.some((x) => new Set(x).size !== names.length)) return ['a ranking is not complete'];
    const marked = new Set(p.answer.type === 'choice' ? [p.answer.correct] : p.answer.correct);
    const method = h.method ?? 'plurality';
    const like = (k: number, n: string) => blocs[k].rank.map((c) => names[c]).indexOf(n);
    const honest = elect(method, names, pile);
    const texts = it.choices.map((c) => c.text!);
    const isRank = (t: string) => t.split(' > ');
    const blocOf = (t: string) => blocs.findIndex((b) => t.endsWith(b.rank.map((c) => names[c]).join(' > ')));
    const gains = (k: number, rank: string[]) => like(k, electWith(method, v, k, rank)) < like(k, honest!);
    const canGain = (k: number) => everyOrder(names).some((r) => gains(k, r));
    const beatsRest = (n: string) => names.every((x) => x === n || duel(pile, n, x) > 0);
    const changes = (n: string) => {
      const r = without(names, pile, n);
      return elect(method, r.names, r.pile) !== honest;
    };
    /** Whether an option is true, worked out from the pile alone. */
    const holds = (t: string): boolean => {
      switch (h.question) {
        case 'first':
        case 'count':
          return elect(method, names, pile) === t;
        case 'pair': {
          const d = duel(pile, h.about![0], h.about![1]);
          return t === 'It is a tie' ? d === 0 : t === h.about![0] ? d > 0 : t === h.about![1] ? d < 0 : false;
        }
        case 'beats-all':
          return t === NOBODY ? !names.some(beatsRest) : beatsRest(t);
        case 'cycle': {
          if (t.startsWith('No: ')) return beatsRest(t.slice(4, t.indexOf(' beats')));
          return t
            .slice(5)
            .split(', ')
            .map((x) => x.replace(/^and /, '').split(' beats '))
            .every(([x, y]) => duel(pile, x, y) > 0);
        }
        case 'withdraw':
          return t === NONE ? !names.some((n) => n !== honest && changes(n)) : changes(t);
        case 'methods': {
          const wins = (k: Method) => elect(k, names, pile) === h.about![0];
          return t === NONE ? !METHODS.some(wins) : wins(METHODS.find((k) => METHOD_LABEL[k] === t)!);
        }
        case 'who':
          return t === NONE ? !blocs.some((_, k) => canGain(k)) : canGain(blocOf(t));
        case 'how':
          return gains(h.bloc!, isRank(t));
      }
    };
    if (h.question !== 'pair' && h.question !== 'beats-all' && h.question !== 'cycle' && h.question !== 'methods' && honest === null) return ['a tie decides the count'];
    const problems: string[] = [];
    it.choices.forEach((c, i) => {
      if (holds(texts[i]) !== marked.has(c.id)) problems.push(`recounting says “${texts[i]}” is ${marked.has(c.id) ? 'wrong' : 'right'}`);
    });
    return problems;
  },
};

/** Options for a "select all that apply" question; NONE always comes last. */
function buildMulti(right: ChoiceSpec[], wrong: ChoiceSpec[], rng: Rng) {
  const all = [...right.map((x) => ({ ...x, ok: true })), ...wrong.map((x) => ({ ...x, ok: false }))];
  const none = all.filter((x) => x.text === NONE);
  const list = [...rng.shuffle(all.filter((x) => x.text !== NONE)), ...none];
  const choices = list.map((x, i) => ({ id: `c${i}`, label: String.fromCharCode(65 + i), text: x.text }));
  return {
    choices,
    correct: choices.filter((_, i) => list[i].ok).map((c) => c.id),
    alternatives: list.flatMap((x, i) => (x.ok ? [] : [{ label: `Option ${choices[i].label}`, reason: x.reason!, choiceId: choices[i].id }])),
  };
}
