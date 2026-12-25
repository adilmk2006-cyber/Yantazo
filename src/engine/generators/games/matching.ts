/**
 * 10.3 — Stable matching (Curiosity Wing, Games & Strategy). Two sides rank
 * each other, and one side asks.
 *
 * Tier 1: who does one of them end up with; which pair would both leave.
 * Tier 2: the same with four a side and some refusals; is this matching
 * stable? Tier 3: would the result change if the other side asked, and for
 * whom? Tier 4: five a side: the whole matching, who changes, or a long chain
 * of refusals.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { ChoiceSpec } from '../../generator';
import type { Explanation, Puzzle, PuzzleDraft, RankingsVisual, Skill } from '../../types';
import type { Match, Prefs } from '../../games/matching';
import { above, drawPrefs, flip, propose, restless } from '../../games/matching';
import { Listing } from '../../games/matchingCheck';
import { capitalize, listJoin, range, reject, withArticle } from '../../util';
import { variant, wording } from '../../wording';

interface Side {
  /** "students", and one of them. */
  many: string;
  one: string;
  names: string[];
}
interface Theme {
  id: string;
  left: Side;
  right: Side;
  intro: string;
}
const THEMES: Theme[] = [
  {
    id: 'schools',
    left: { many: 'students', one: 'student', names: ['Ada', 'Ben', 'Cleo', 'Dev', 'Esme', 'Femi', 'Greta'] },
    right: { many: 'schools', one: 'school', names: ['Hillside', 'Lakeview', 'Northgate', 'Oakfield', 'Parkside', 'Riverbank', 'Westway'] },
    intro: 'Each school has one free place, and each student needs one.',
  },
  {
    id: 'teams',
    left: { many: 'players', one: 'player', names: ['Alix', 'Bruno', 'Cam', 'Dina', 'Ezra', 'Fay', 'Gus'] },
    right: { many: 'teams', one: 'team', names: ['Hawks', 'Comets', 'Otters', 'Rovers', 'Storm', 'Tigers', 'Wolves'] },
    intro: 'Each team wants one new player, and each player joins one team.',
  },
  {
    id: 'mentors',
    left: { many: 'mentors', one: 'mentor', names: ['Astrid', 'Boris', 'Carmen', 'Dmitri', 'Edda', 'Farid', 'Gwen'] },
    right: { many: 'apprentices', one: 'apprentice', names: ['Kofi', 'Lena', 'Milo', 'Noor', 'Otto', 'Priya', 'Remy'] },
    intro: 'Each mentor takes one apprentice, and each apprentice has one mentor.',
  },
  {
    id: 'missions',
    left: { many: 'astronauts', one: 'astronaut', names: ['Aiko', 'Bo', 'Chen', 'Dara', 'Eli', 'Farah', 'Goran'] },
    right: { many: 'missions', one: 'mission', names: ['Luna', 'Mars', 'Nova', 'Orion', 'Pallas', 'Titan', 'Vesta'] },
    intro: 'Each mission needs one astronaut, and each astronaut flies on one mission. The planners have ranked the astronauts for each mission.',
  },
];

type Question = 'partner' | 'leavers' | 'stable' | 'swap' | 'whole';
interface MatchingHidden {
  theme: string;
  question: Question;
  /** Which side asks: the left or the right column. */
  asks?: 'L' | 'R';
  /** Whose partner is asked for. */
  who?: string;
  [k: string]: unknown;
}

/** Keeps a pair of names on one line in a narrow table. */
const tight = (t: string) => t.replace(/ /g, '\u00a0');
const YES = 'Yes, it is stable';
const SAME = 'No, the same pairs form';

export const gameMatching: GeneratorDef = {
  id: 'game.matching',
  category: 'games',
  // v2: "an astronaut" and "an apprentice" were "a astronaut" and "a apprentice".
  version: 2,
  family: 'Stable matching',
  description: 'Two sides rank each other and pair up. Follow the offers, find a pair that would run off together, or see whether it matters who asks.',
  weight: 1,
  candidates: 4,
  generate({ rng, difficulty }): PuzzleDraft {
    const w = wording(rng);
    const theme = variant(w, THEMES);
    const question: Question =
      difficulty === 1
        ? rng.pick(['partner', 'partner', 'leavers'] as const)
        : difficulty === 2
          ? rng.pick(['partner', 'stable'] as const)
          : difficulty === 3
            ? rng.pick(['swap', 'swap', 'stable'] as const)
            : rng.pick(['whole', 'swap', 'partner'] as const);
    const n = difficulty === 1 ? (question === 'leavers' ? rng.pick([3, 4]) : rng.pick([3, 3, 4])) : difficulty === 2 ? 4 : difficulty === 3 ? (question === 'stable' ? 5 : rng.pick([4, 5])) : 5;
    const asks: 'L' | 'R' = rng.pick(['L', 'R']);
    const want = rng.next();

    /* ---- the rankings ---- */
    let left: Prefs = [];
    let right: Prefs = [];
    let shown: Match | null = null;
    const ok = (): boolean => {
      const [A, B] = asks === 'L' ? [left, right] : [right, left];
      const mine = propose(A, B);
      const other = propose(B, A);
      const refusals = mine.rounds.reduce((s, r) => s + r.refused.length, 0);
      const moves = mine.match.join() !== flip(other.match).join();
      if (question === 'partner') return difficulty === 1 ? refusals >= 1 && refusals <= 3 : difficulty === 2 ? refusals >= 3 && refusals <= 6 : refusals >= 7;
      if (question === 'swap') return moves === want < 0.65 && refusals >= 2 && (difficulty < 4 || refusals >= 4);
      if (question === 'whole') return refusals >= 4 && (want < 0.7 ? moves : true);
      // a matching to judge: stable, or with exactly one pair that would leave
      const m = rng.shuffle(range(n));
      const s = question === 'stable' && want < 0.4;
      if (s) shown = asks === 'L' ? mine.match : flip(mine.match);
      else {
        if (restless(left, right, m).length !== 1) return false;
        shown = m;
      }
      // not everybody may have their first choice, or there is nothing to check
      return left.filter((p, i) => p[0] !== shown![i]).length >= 2 && right.filter((p, j) => p[0] !== flip(shown!)[j]).length >= 1;
    };
    for (let k = 0; ; k++) {
      if (k > 800) reject('no rankings of the wanted kind');
      [left, right] = [drawPrefs(rng, n), drawPrefs(rng, n)];
      if (ok()) break;
    }

    /* ---- names ---- */
    const L = rng.shuffle(theme.left.names).slice(0, n).sort();
    const R = rng.shuffle(theme.right.names).slice(0, n).sort();
    const [A, B] = asks === 'L' ? [left, right] : [right, left];
    const [An, Bn] = asks === 'L' ? [L, R] : [R, L];
    const [As, Bs] = asks === 'L' ? [theme.left, theme.right] : [theme.right, theme.left];
    const { match, rounds } = propose(A, B);
    /** The same matching, by the left column. */
    const byLeft = asks === 'L' ? match : flip(match);
    const picture = (pairs?: Match): RankingsVisual => ({
      kind: 'rankings',
      left: { title: capitalize(theme.left.many), names: L, ranks: left },
      right: { title: capitalize(theme.right.many), names: R, ranks: right },
      ...(pairs ? { pairs } : {}),
    });

    /* ---- words ---- */
    const howItGoes =
      `The ${As.many} ask. In each round, every ${As.one} without a partner asks the next ${Bs.one} on their list. Each ${Bs.one} keeps the best ${As.one} so far, by its own list, and turns the others away. This goes on until nobody is turned away.`.replace(
        'by its own list',
        Bs.one === 'apprentice' || Bs.one === 'mentor' || Bs.one === 'student' || Bs.one === 'player' || Bs.one === 'astronaut' ? 'by their own list' : 'by its own list',
      );
    const whatStable = `Two of them would both leave if each ranks the other above the partner they have now. A matching is stable if no two would both leave.`;
    const facts = [theme.intro, `Everybody has ranked the whole other side, best first, and prefers any partner to none.`];
    const roundTable = (rs = rounds, an = An, bn = Bn, as = As): Explanation['table'] => ({
      caption: `The offers, round by round, when the ${as.many} ask`,
      headers: ['Round', 'Who asks whom', `Turned away`, `Kept so far`],
      rows: rs.map((r, i) => [
        String(i + 1),
        r.asks.map((a) => tight(`${an[a.from]} → ${bn[a.to]}`)).join(', '),
        r.refused.map((x) => an[x.from]).join(', ') || 'nobody',
        r.held.flatMap((x, j) => (x < 0 ? [] : [tight(`${an[x]} – ${bn[j]}`)])).join(', '),
      ]),
    });
    const pairsText = (m: Match) => m.map((j, i) => `${L[i]} – ${R[j]}`).join(', ');
    const refusals = rounds.reduce((s, r) => s + r.refused.length, 0);
    const asked = (a: number, b: number) => rounds.findIndex((r) => r.asks.some((x) => x.from === a && x.to === b));
    /** Why asker `a` and answerer `b` do not end up together. */
    const apart = (a: number, b: number): string => {
      const t = asked(a, b);
      if (t < 0) return `${An[a]} never asks ${Bn[b]}. ${Bn[match[a]]} is higher on ${An[a]}’s list and keeps ${An[a]}.`;
      const no = rounds.flatMap((r) => r.refused).find((x) => x.from === a && x.by === b)!;
      return `${An[a]} asks ${Bn[b]} in round ${t + 1}, but ${Bn[b]} prefers ${An[no.for]}.`;
    };
    const title = variant(w, ['Who ends up with whom?', 'Nobody runs off', 'The matching table', 'First choices are not enough']);
    const skills: Skill[] = ['deduction', difficulty >= 3 ? 'hypothesis testing' : 'working memory', 'constraint satisfaction'];
    const hidden: MatchingHidden = { theme: theme.id, question, ...(question === 'leavers' || question === 'stable' ? {} : { asks }) };
    const detail = JSON.stringify({ left, right, L, R, shown, asks });
    const draft = (x: {
      prompt: string;
      rules: string[];
      pairs?: Match;
      choices: ReturnType<typeof buildChoices>;
      right: string;
      hints: [string, string, string];
      answerPairs: Match;
      rule: string;
      steps: string[];
      table: Explanation['table'];
      structure: string;
      columns: 1 | 2;
    }): PuzzleDraft => ({
      title,
      prompt: x.prompt,
      display: {
        blocks: [
          { type: 'list', title: 'The two sides', items: [...facts, ...x.rules] },
          { type: 'visual', visual: picture(x.pairs), size: 'lg' },
        ],
      },
      interaction: { type: 'choice', choices: x.choices.choices, columns: x.columns },
      answer: { type: 'choice', correct: x.choices.correctId },
      hints: x.hints,
      explanation: {
        answer: `${x.choices.correctLabel}: ${x.right}`,
        answerVisual: picture(x.answerPairs),
        rule: x.rule,
        steps: x.steps,
        table: x.table,
        alternatives: x.choices.alternatives,
        skills,
      },
      metrics: { rules: 2, steps: x.steps.length + rounds.length, choices: x.choices.choices.length },
      fingerprint: { structure: `matching|${question}|${n}|${x.structure}`, features: [`theme:${theme.id}`], detail },
      hidden,
    });
    const roundSteps = (rs = rounds, an = An, bn = Bn): string[] =>
      rs.map((r, i) => {
        const asksText = r.asks.map((a) => `${an[a.from]} asks ${bn[a.to]}`);
        const no = r.refused.map((x) => `${bn[x.by]} prefers ${an[x.for]} to ${an[x.from]}`);
        return `Round ${i + 1}: ${listJoin(asksText)}. ${no.length ? `${listJoin(no)}.` : 'Nobody is turned away, so it is over.'}`;
      });

    /* ---- who gets whom ---- */
    if (question === 'partner') {
      const asker = rng.next() < 0.5;
      // somebody who does not simply get their first choice in one step
      const pool = range(n).filter((i) => (asker ? A[i][0] !== match[i] : rounds.flatMap((r) => r.asks).filter((x) => x.to === i).length > (difficulty === 1 ? 0 : 1)));
      const who = pool.length ? rng.pick(pool) : reject('nobody to ask about');
      const partner = asker ? match[who] : flip(match)[who];
      const [name, others, kind] = asker ? [An[who], Bn, Bs] : [Bn[who], An, As];
      hidden.who = name;
      const place = (asker ? A : B)[who].indexOf(partner) + 1;
      const choices = buildChoices(
        { key: others[partner], text: others[partner] },
        range(n)
          .filter((x) => x !== partner)
          .map((x) => ({ key: others[x], text: others[x], reason: asker ? apart(who, x) : apart(x, who) })),
        rng,
      );
      return draft({
        prompt: variant(w, [
          `The ${As.many} ask. Which ${kind.one} does ${name} end up with?`,
          `When the ${As.many} do the asking, who or what is ${name} paired with in the end?`.replace(
            'who or what is',
            kind.one === 'school' || kind.one === 'team' || kind.one === 'mission' ? `which ${kind.one} is` : 'who is',
          ),
          `Follow the offers of the ${As.many} to the end. Which ${kind.one} is ${name}’s partner?`,
        ]),
        rules: [howItGoes],
        choices,
        right: others[partner],
        columns: 2,
        hints: [
          `In round 1 every ${As.one} asks the first name on their list. Only then do the ${Bs.many} choose.`,
          `Being kept is not final. After a better offer in a later round, the ${As.one} that was kept has to ask again.`,
          `Keep a note of who is held by each ${Bs.one} after every round, and stop when every ${Bs.one} holds somebody.`,
        ],
        answerPairs: byLeft,
        rule: 'Follow the offers round by round: the asking side works down its lists, and the other side keeps trading up.',
        steps: [...roundSteps(), `${name} ends up with ${others[partner]}, number ${place} on ${name}’s list.`],
        table: roundTable(),
        structure: `${asks}|${asker ? 'asker' : 'asked'}|${rounds.length > 4 ? '5+' : rounds.length}`,
      });
    }

    /* ---- a matching to judge ---- */
    if (question === 'leavers' || question === 'stable') {
      const m = shown!;
      const back = flip(m);
      const bad = restless(left, right, m);
      const pairName = ([i, j]: [number, number]) => `${L[i]} and ${R[j]}`;
      const stays = ([i, j]: [number, number]): string => {
        if (m[i] === j) return `${L[i]} and ${R[j]} are partners already.`;
        const [x, y] = [above(left, i, j, m[i]), above(right, j, i, back[j])];
        if (x && !y) return `${L[i]} would like that, but ${R[j]} ranks ${L[back[j]]} above ${L[i]}.`;
        if (!x && y) return `${R[j]} would like that, but ${L[i]} ranks ${R[m[i]]} above ${R[j]}.`;
        return `Neither wants it: ${L[i]} ranks ${R[m[i]]} above ${R[j]}, and ${R[j]} ranks ${L[back[j]]} above ${L[i]}.`;
      };
      const every = range(n).flatMap((i) =>
        range(n)
          .filter((j) => m[i] !== j && !bad.some(([x, y]) => x === i && y === j))
          .map((j) => [i, j] as [number, number]),
      );
      // pairs where one of the two is keen come first: they are the ones worth checking
      const keen = rng.shuffle(every.filter(([i, j]) => above(left, i, j, m[i]) !== above(right, j, i, back[j])));
      const decoys = [...keen, ...rng.shuffle(every.filter((p) => !keen.includes(p)))].slice(0, 3);
      const say = (p: [number, number]) => (question === 'stable' ? `No: ${pairName(p)} would both leave` : pairName(p));
      const rightText = bad.length ? say(bad[0]) : YES;
      const wrong: ChoiceSpec[] = decoys.map((p) => ({ key: pairName(p), text: say(p), reason: stays(p) }));
      if (question === 'stable' && bad.length)
        wrong.push({
          key: YES,
          text: YES,
          reason: `${pairName(bad[0])} would both leave: ${L[bad[0][0]]} ranks ${R[bad[0][1]]} above ${R[m[bad[0][0]]]}, and ${R[bad[0][1]]} ranks ${L[bad[0][0]]} above ${L[back[bad[0][1]]]}.`,
        });
      const choices = buildChoices({ key: rightText, text: rightText }, wrong, rng);
      const wishes = range(n).flatMap((i) => left[i].slice(0, left[i].indexOf(m[i])).map((j) => [i, j] as [number, number]));
      return draft({
        prompt:
          question === 'stable'
            ? variant(w, [
                'The lines show who is paired with whom. Is this matching stable?',
                'Look at the pairs in the picture. Is the matching stable, or would two of them both leave?',
                'Would everybody stay with the partner shown, or is there a pair that would leave together?',
              ])
            : variant(w, [
                'In the matching shown, which two would both leave their partners for each other?',
                'The matching in the picture is not stable. Which pair would run off together?',
                'Two of them would both be happier with each other than with the partners shown. Which two?',
              ]),
        rules: [whatStable],
        pairs: m,
        choices,
        right: rightText,
        columns: question === 'stable' ? 1 : 2,
        hints: [
          'Somebody who has their first choice will never leave. Set those aside.',
          `Go through the ${theme.left.many} one at a time, and look only at the names above the partner they have.`,
          `For each of those names, check the other list as well. It takes two to leave.`,
        ],
        answerPairs: m,
        rule: 'Check every wish: a pair leaves only if both of them rank the other above their own partner.',
        steps: [
          ...range(n)
            .filter((i) => left[i][0] === m[i])
            .map((i) => `${L[i]} has the first name on the list, ${R[m[i]]}, and stays.`),
          ...(bad.length
            ? [
                `${L[bad[0][0]]} ranks ${R[bad[0][1]]} above ${R[m[bad[0][0]]]}, and ${R[bad[0][1]]} ranks ${L[bad[0][0]]} above ${L[back[bad[0][1]]]}. Both would leave.`,
                'No other wish is returned, as the table shows.',
              ]
            : ['Everybody else would like somebody higher on the list, but none of those wishes is returned, as the table shows.']),
        ],
        table: {
          caption: `Every ${theme.left.one} who would rather have somebody else`,
          headers: [capitalize(theme.left.one), 'Has', 'Would rather have', 'Is the wish returned?'],
          rows: wishes.map(([i, j]) => [L[i], R[m[i]], R[j], above(right, j, i, back[j]) ? `yes, ${R[j]} ranks ${L[i]} above ${L[back[j]]}` : `no, ${R[j]} prefers ${L[back[j]]}`]),
        },
        structure: `${bad.length ? 'one' : 'stable'}|${wishes.length > 4 ? '5+' : wishes.length}`,
      });
    }

    /* ---- the other side asks ---- */
    const rev = propose(B, A);
    const revLeft = asks === 'L' ? flip(rev.match) : rev.match;
    const movers = range(n).filter((i) => byLeft[i] !== revLeft[i]);
    if (question === 'swap') {
      const setText = (s: readonly number[]) =>
        s.length === 0 ? SAME : s.length === n ? `Yes, all ${n} ${theme.left.many} get a different ${theme.right.one}` : `Yes, but only for ${listJoin(s.map((i) => L[i]))}`;
      const both = (i: number) =>
        byLeft[i] === revLeft[i] ? `${L[i]} is paired with ${R[byLeft[i]]} either way.` : `${L[i]} gets ${R[byLeft[i]]} when the ${As.many} ask, and ${R[revLeft[i]]} when the ${Bs.many} ask.`;
      const subsets = range(1 << n)
        .map((b) => range(n).filter((i) => b & (1 << i)))
        .filter((s) => s.length !== 1);
      const far = (s: number[]) => range(n).filter((i) => s.includes(i) !== movers.includes(i));
      // decoys that miss by one or two names, and always the "no change" option
      const near = rng.shuffle(subsets.filter((s) => s.length > 0 && far(s).length > 0)).sort((x, y) => Math.max(1, Math.abs(far(x).length - 2)) - Math.max(1, Math.abs(far(y).length - 2)));
      const picks = [...(movers.length ? [[]] : []), ...near].slice(0, 3);
      const wrong: ChoiceSpec[] = picks.map((s) => ({ key: setText(s), text: setText(s), reason: both(far(s)[0]) }));
      const choices = buildChoices({ key: setText(movers), text: setText(movers) }, wrong, rng);
      return draft({
        prompt: variant(w, [
          `First the ${As.many} ask, then everything starts again and the ${Bs.many} ask. Does any ${theme.left.one} end up with a different ${theme.right.one}?`,
          `Would it change the result if the ${Bs.many} did the asking instead of the ${As.many}?`,
          `Compare the pairs when the ${As.many} ask with the pairs when the ${Bs.many} ask. Do they differ?`,
        ]),
        rules: [howItGoes, `When the ${Bs.many} ask, it works the same way with the two sides swapped.`],
        choices,
        right: setText(movers),
        columns: 1,
        hints: [
          'Work out both matchings from the start. The second is not simply the first one turned round.',
          'The side that asks does at least as well as when it is asked. So if a pair changes, look for who gains.',
          `When ${withArticle(theme.left.one)} changes, somebody else must change as well: the ${theme.right.one} left behind needs a new partner. It is also possible that nothing changes.`,
        ],
        answerPairs: byLeft,
        rule: 'Run the offers twice, once from each side, and compare the pairs.',
        steps: [
          ...roundSteps().map((s) => `The ${As.many} ask. ${s}`),
          `That gives ${pairsText(byLeft)}.`,
          ...roundSteps(rev.rounds, Bn, An).map((s) => `The ${Bs.many} ask. ${s}`),
          `That gives ${pairsText(revLeft)}.`,
          movers.length ? `Different: ${listJoin(movers.map((i) => L[i]))}.` : 'The pairs are the same, so this is the only stable matching.',
        ],
        table: {
          caption: 'The two results side by side',
          headers: [capitalize(theme.left.one), `The ${As.many} ask`, `The ${Bs.many} ask`, 'Different?'],
          rows: range(n).map((i) => [L[i], R[byLeft[i]], R[revLeft[i]], movers.includes(i) ? 'yes' : 'no']),
        },
        structure: `${asks}|moves${movers.length}|${rounds.length + rev.rounds.length > 6 ? 'long' : 'short'}`,
      });
    }

    /* ---- the whole matching ---- */
    const wrongs: { m: Match; why: string }[] = [];
    const add = (m: Match, why?: string) => {
      if (m.join() === byLeft.join() || wrongs.some((x) => x.m.join() === m.join())) return;
      const bad = restless(left, right, m)[0];
      wrongs.push({ m, why: why ?? (bad ? `Not stable: ${L[bad[0]]} and ${R[bad[1]]} would both leave their partners for each other.` : reject('a second stable matching among the options')) });
    };
    if (movers.length) add(revLeft, `That is what happens when the ${Bs.many} ask. Here ${An[asks === 'L' ? movers[0] : byLeft[movers[0]]]} is kept by ${withArticle(Bs.one)} higher on the list.`);
    // pairs of partners exchanged in the right answer
    for (const [i, j] of rng.shuffle(range(n).flatMap((i) => range(i).map((j) => [i, j])))) {
      if (wrongs.length >= 3) break;
      const m = [...byLeft];
      [m[i], m[j]] = [m[j], m[i]];
      if (restless(left, right, m).length) add(m);
    }
    if (wrongs.length < 3) reject('too few wrong matchings');
    const choices = buildChoices(
      { key: pairsText(byLeft), text: pairsText(byLeft) },
      wrongs.map((x) => ({ key: pairsText(x.m), text: pairsText(x.m), reason: x.why })),
      rng,
    );
    return draft({
      prompt: variant(w, [
        `The ${As.many} ask. Which pairs form in the end?`,
        `Follow the offers of the ${As.many} until nobody is turned away. What is the result?`,
        `When the ${As.many} do the asking, who ends up with whom?`,
      ]),
      rules: [howItGoes],
      choices,
      right: pairsText(byLeft),
      columns: 1,
      hints: [
        `In round 1 every ${As.one} asks the first name on their list. Only then do the ${Bs.many} choose.`,
        'You can rule out options without following every round: a result with a pair who would both leave cannot be right.',
        `If two options look stable, remember who asks. The asking side gets the better of the two.`,
      ],
      answerPairs: byLeft,
      rule: 'Follow the offers round by round. The result is always stable, and it is the best stable result for the side that asks.',
      steps: [...roundSteps(), `The result is ${pairsText(byLeft)}.`],
      table: roundTable(),
      structure: `${asks}|${movers.length ? 'several' : 'single'}|${rounds.length > 6 ? '7+' : rounds.length}|${refusals > 8 ? 'long' : 'short'}`,
    });
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as MatchingHidden;
    const b = p.display.blocks.find((x) => x.type === 'visual');
    if (!b || b.type !== 'visual' || b.visual.kind !== 'rankings') return ['no rankings'];
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') return ['wrong interaction'];
    const v = b.visual;
    const list = new Listing(v);
    const correct = p.answer.correct;
    const problems: string[] = [];
    const say = (m: Map<string, string>) => [...m].map(([a, c]) => `${a} – ${c}`).join(', ');
    let holds: (t: string) => boolean;
    if (h.question === 'leavers' || h.question === 'stable') {
      const now = new Map(v.left.names.map((a, i) => [a, v.right.names[v.pairs![i]]]));
      const bad = list.leavers(now).map(([a, c]) => `${a} and ${c}`);
      holds = (t) => (t === YES ? bad.length === 0 : bad.some((x) => t === x || t === `No: ${x} would both leave`));
    } else {
      const first = list.bestFor(h.asks!);
      if (h.question === 'partner') holds = (t) => [...first].some(([a, c]) => (a === h.who && c === t) || (c === h.who && a === t));
      else if (h.question === 'whole') holds = (t) => t === say(first);
      else {
        const second = list.bestFor(h.asks === 'L' ? 'R' : 'L');
        const moved = v.left.names.filter((a) => first.get(a) !== second.get(a));
        holds = (t) =>
          t === SAME
            ? moved.length === 0
            : t.startsWith('Yes, all')
              ? moved.length === v.left.names.length
              : moved.length > 0 && moved.length < v.left.names.length && t === `Yes, but only for ${listJoin(moved)}`;
      }
    }
    for (const c of p.interaction.choices) if (holds(c.text!) !== (c.id === correct)) problems.push(`“${c.text}” is ${c.id === correct ? 'wrong' : 'right'} when every matching is listed`);
    return problems;
  },
};
