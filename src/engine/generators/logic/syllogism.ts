/**
 * E1 — syllogisms (logic, `choice`).
 *
 * Premises with All / Some / No / Some … not over three or four groups;
 * questions ask what follows about the two outer groups, what must be true,
 * what must be false, or what could be true. Tiers 1–2 use everyday groups
 * with no real-world link; tiers 3–4 mostly made-up words, so real-world
 * knowledge cannot help. Belief-bias items use real groups whose real-world
 * truth pulls against the logic (believable but not following; following
 * but unbelievable).
 *
 * Every option's status is decided by enumerating Venn-region models
 * (`logic/syllogism.ts`); `verify()` re-decides with the region-survivor
 * theory (`logic/syllogismTheory.ts`), which never enumerates models.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Puzzle, Skill, VennVisual } from '../../types';
import { capitalize, reject } from '../../util';
import { variant, wording } from '../../wording';
import type { Status, Stmt } from '../../logic/syllogism';
import { allStatements, contradictory, forcedEmpty, forcedFull, models, status, stmtKey } from '../../logic/syllogism';
import { theory } from '../../logic/syllogismTheory';

type Noun = [plural: string, singular: string];

const NEUTRAL: Noun[] = [
  ['chess players', 'chess player'],
  ['swimmers', 'swimmer'],
  ['early risers', 'early riser'],
  ['tea drinkers', 'tea drinker'],
  ['cyclists', 'cyclist'],
  ['gardeners', 'gardener'],
  ['left-handers', 'left-hander'],
  ['singers', 'singer'],
  ['bakers', 'baker'],
  ['runners', 'runner'],
  ['stamp collectors', 'stamp collector'],
  ['knitters', 'knitter'],
  ['night owls', 'night owl'],
  ['painters', 'painter'],
];
const PLACES = ['At a summer camp', 'In an office', 'In a village choir', 'At a book club', 'On a hiking holiday', 'In a rowing club'];
const NONSENSE: Noun[] = [
  ['blickets', 'blicket'],
  ['wugs', 'wug'],
  ['daxes', 'dax'],
  ['feps', 'fep'],
  ['zorbs', 'zorb'],
  ['glims', 'glim'],
  ['plonks', 'plonk'],
  ['trells', 'trell'],
  ['vosks', 'vosk'],
  ['mibbles', 'mibble'],
  ['toves', 'tove'],
  ['snerds', 'snerd'],
];

/** Real groups: small ⊂ mid ⊂ big; sibling ⊂ mid, apart from small; wrong is apart from big. */
interface Chain {
  small: Noun;
  sibling: Noun;
  mid: Noun;
  big: Noun;
  wrong: Noun;
}
const CHAINS: Chain[] = [
  { small: ['roses', 'rose'], sibling: ['tulips', 'tulip'], mid: ['flowers', 'flower'], big: ['plants', 'plant'], wrong: ['machines', 'machine'] },
  { small: ['sparrows', 'sparrow'], sibling: ['robins', 'robin'], mid: ['birds', 'bird'], big: ['animals', 'animal'], wrong: ['plants', 'plant'] },
  { small: ['poodles', 'poodle'], sibling: ['beagles', 'beagle'], mid: ['dogs', 'dog'], big: ['mammals', 'mammal'], wrong: ['reptiles', 'reptile'] },
  { small: ['oak trees', 'oak tree'], sibling: ['pine trees', 'pine tree'], mid: ['trees', 'tree'], big: ['plants', 'plant'], wrong: ['animals', 'animal'] },
  {
    small: ['violins', 'violin'],
    sibling: ['cellos', 'cello'],
    mid: ['string instruments', 'string instrument'],
    big: ['musical instruments', 'musical instrument'],
    wrong: ['vegetables', 'vegetable'],
  },
  { small: ['apples', 'apple'], sibling: ['pears', 'pear'], mid: ['fruits', 'fruit'], big: ['foods', 'food'], wrong: ['metals', 'metal'] },
  { small: ['cars', 'car'], sibling: ['buses', 'bus'], mid: ['motor vehicles', 'motor vehicle'], big: ['vehicles', 'vehicle'], wrong: ['animals', 'animal'] },
  { small: ['salmon', 'salmon'], sibling: ['sharks', 'shark'], mid: ['fish', 'fish'], big: ['animals', 'animal'], wrong: ['plants', 'plant'] },
];
type Role = 'small' | 'sibling' | 'mid' | 'big' | 'wrong';
/** The real world as kinds of thing: s a small, t a sibling, m another mid, b another big, w a wrong. */
const REAL: Record<Role, string[]> = { small: ['s'], sibling: ['t'], mid: ['s', 't', 'm'], big: ['s', 't', 'm', 'b'], wrong: ['w'] };
/** Belief patterns: three roles (outer, middle, outer) and two premises over them, as [quantifier, subject role, predicate role]. */
const PATTERNS: { roles: [Role, Role, Role]; premises: [Stmt['q'], number, number][] }[] = [
  {
    roles: ['small', 'mid', 'big'],
    premises: [
      ['all', 1, 2],
      ['all', 0, 1],
    ],
  }, // believable, follows
  {
    roles: ['small', 'big', 'mid'],
    premises: [
      ['all', 0, 1],
      ['all', 2, 1],
    ],
  }, // believable, does not follow
  {
    roles: ['small', 'mid', 'wrong'],
    premises: [
      ['all', 1, 2],
      ['all', 0, 1],
    ],
  }, // unbelievable, follows
  {
    roles: ['small', 'mid', 'sibling'],
    premises: [
      ['all', 0, 1],
      ['all', 2, 1],
    ],
  }, // unbelievable, does not follow
  {
    roles: ['small', 'mid', 'big'],
    premises: [
      ['no', 1, 2],
      ['all', 0, 1],
    ],
  }, // unbelievable, follows
  {
    roles: ['small', 'big', 'mid'],
    premises: [
      ['all', 0, 1],
      ['some', 1, 2],
    ],
  }, // believable, does not follow
  {
    roles: ['big', 'mid', 'wrong'],
    premises: [
      ['all', 1, 2],
      ['some', 0, 1],
    ],
  }, // unbelievable, follows
  {
    roles: ['small', 'mid', 'big'],
    premises: [
      ['all', 1, 2],
      ['some', 0, 1],
    ],
  }, // believable, follows
];

type Mode = 'follows' | 'must' | 'mustFalse' | 'could';
interface Opt {
  st: Stmt | null; // null = "nothing definite follows"
  status: Status;
}
export interface SylHidden {
  n: number;
  premises: Stmt[];
  mode: Mode;
  options: (Stmt | null)[];
  correct: number;
  [k: string]: unknown;
}

const article = (w: string) => (/^[aeiou]/i.test(w) ? 'an' : 'a');
const VENN_INDEX: Record<number, number> = { 1: 0, 2: 1, 4: 2, 3: 3, 5: 4, 6: 5, 7: 6, 0: 7 };

export const logicSyllogism: GeneratorDef = {
  id: 'logic.syllogism',
  category: 'logic',
  version: 1,
  family: 'Syllogisms',
  description: 'All, some and none: which conclusions really follow from the premises?',
  weight: 1,
  candidates: 6,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const belief = difficulty >= 2 && rng.chance(difficulty === 2 ? 0.35 : 0.3);
    const n = !belief && (difficulty === 4 ? rng.chance(0.7) : difficulty === 3 && rng.chance(0.3)) ? 4 : 3;
    let nouns: Noun[];
    let premises: Stmt[];
    let place = '';
    let kind: 'belief' | 'plain' | 'nonsense' = 'plain';
    let realTruth: ((st: Stmt) => boolean) | null = null;
    if (belief) {
      const chain = rng.pick(CHAINS);
      const pat = rng.pick(PATTERNS);
      kind = 'belief';
      nouns = pat.roles.map((r) => chain[r]);
      if (new Set(nouns.map((x) => x[0])).size < 3) reject('a chain reuses a noun');
      premises = pat.premises.map(([q, s, p]) => ({ q, s, p }));
      const sets = pat.roles.map((r) => REAL[r]);
      realTruth = (st) => {
        const S = sets[st.s];
        const P = sets[st.p];
        const both = S.filter((k) => P.includes(k)).length;
        return st.q === 'all' ? both === S.length : st.q === 'no' ? both === 0 : st.q === 'some' ? both > 0 : both < S.length;
      };
    } else {
      kind = difficulty >= 3 && rng.chance(0.85) ? 'nonsense' : 'plain';
      nouns = rng.sample(kind === 'nonsense' ? NONSENSE : NEUTRAL, n);
      if (difficulty <= 2) place = variant(w, PLACES);
      const quants: Stmt['q'][] =
        difficulty === 1
          ? rng.pick([
              ['all', 'all', 'no'],
              ['all', 'no', 'some'],
            ] as Stmt['q'][][])
          : ['all', 'no', 'some', 'somenot'];
      premises = [];
      for (let i = 0; i < n - 1; i++) {
        const q = rng.pick(quants);
        // "all" and "some … not" read in a fixed direction; "no" and "some" are symmetric, so the order is a free choice
        premises.push(rng.chance(0.5) ? { q, s: i, p: i + 1 } : { q, s: i + 1, p: i });
      }
    }
    const ms = models(premises, n);
    if (!ms.length) reject('the premises contradict each other');
    const plural = (t: number) => nouns[t][0];
    const sing = (t: number) => `${article(nouns[t][1])} ${nouns[t][1]}`;
    const text = (st: Stmt) =>
      st.q === 'all'
        ? `All ${plural(st.s)} are ${plural(st.p)}.`
        : st.q === 'no'
          ? `No ${plural(st.s)} are ${plural(st.p)}.`
          : st.q === 'some'
            ? `Some ${plural(st.s)} are ${plural(st.p)}.`
            : `Some ${plural(st.s)} are not ${plural(st.p)}.`;
    const A = 0;
    const Z = n - 1;
    const nothing = `Nothing definite follows about ${plural(A)} and ${plural(Z)}.`;
    const premisePair = (st: Stmt) => premises.some((p) => (p.s === st.s && p.p === st.p) || (p.s === st.p && p.p === st.s));
    const isPremise = (st: Stmt) => premises.some((p) => stmtKey(p) === stmtKey(st));
    const all = allStatements(n).map((st) => ({ st, status: status(st, ms, n) }));
    const endPair = all.filter((o) => (o.st.s === A && o.st.p === Z) || (o.st.s === Z && o.st.p === A));

    const modes: Mode[] = belief ? ['follows', 'follows', 'must'] : difficulty === 1 ? ['follows', 'must'] : ['follows', 'must', 'mustFalse', 'could'];
    const mode = rng.pick(modes);
    const nOpts = difficulty <= 2 ? 4 : 5;
    let correct: Opt;
    let wrong: Opt[];
    const pickSome = (pool: { st: Stmt; status: Status }[], k: number) => rng.shuffle(pool).slice(0, k);
    if (mode === 'follows') {
      const forced = endPair.filter((o) => o.status === 'must');
      const options = endPair.filter((o) => o.status !== 'must');
      if (forced.length) {
        // one forced statement — the strongest (All / No before Some) — and the "nothing follows" option is wrong
        const strong = forced.filter((o) => o.st.q === 'all' || o.st.q === 'no');
        const c = rng.pick(strong.length ? strong : forced);
        correct = { st: c.st, status: 'must' };
        wrong = [{ st: null, status: 'cannot' }, ...pickSome(options, nOpts - 2).map((o) => ({ st: o.st, status: o.status }))];
      } else {
        correct = { st: null, status: 'must' };
        wrong = pickSome(options, nOpts - 1).map((o) => ({ st: o.st, status: o.status }));
      }
    } else if (mode === 'must') {
      const forced = all.filter((o) => o.status === 'must' && !premisePair(o.st));
      if (!forced.length) reject('nothing new must be true');
      const c = rng.pick(forced);
      correct = { st: c.st, status: 'must' };
      const pool = all.filter((o) => o.status !== 'must' && !isPremise(o.st) && (o.st.s === c.st.s || o.st.p === c.st.p || o.st.s === c.st.p || o.st.p === c.st.s));
      wrong = pickSome(pool, nOpts - 1);
    } else if (mode === 'mustFalse') {
      const out = all.filter((o) => o.status === 'cannot' && !premisePair(o.st));
      if (!out.length) reject('nothing new must be false');
      const c = rng.pick(out);
      correct = { st: c.st, status: 'cannot' };
      wrong = pickSome(
        all.filter((o) => o.status !== 'cannot' && !isPremise(o.st)),
        nOpts - 1,
      );
    } else {
      const maybe = all.filter((o) => o.status === 'may' && !premisePair(o.st));
      if (!maybe.length) reject('nothing is left open');
      const c = rng.pick(maybe);
      correct = { st: c.st, status: 'may' };
      wrong = pickSome(
        all.filter((o) => o.status === 'cannot' && !premises.some((p) => stmtKey(contradictory(p)) === stmtKey(o.st))),
        nOpts - 1,
      );
    }
    if (wrong.length < nOpts - 1) reject('not enough wrong options');
    if (belief) {
      // the item must pull against the logic: an unbelievable answer, or a believable option that does not follow
      const unbelievableAnswer = correct.st !== null && !realTruth!(correct.st);
      const believableTrap = wrong.some((o) => o.st && realTruth!(o.st));
      if (!unbelievableAnswer && !believableTrap) reject('no belief conflict');
    }

    // ---------- reasons, from the region-survivor theory ----------
    const order = rng.shuffle(premises.map((_, i) => i));
    const shown = order.map((i) => premises[i]);
    const th = theory(premises, n);
    /** Premise numbers as shown to the player. */
    const pn = (ks: number[]) => {
      const nums = [...new Set(ks.map((k) => order.indexOf(k) + 1))].sort((a, b) => a - b);
      return nums.length === 1 ? `premise ${nums[0]}` : `premises ${nums.slice(0, -1).join(', ')} and ${nums[nums.length - 1]}`;
    };
    const region = (r: number) => {
      const ins = Array.from({ length: n }, (_, t) => t).filter((t) => (r >> t) & 1);
      const outs = Array.from({ length: n }, (_, t) => t).filter((t) => !((r >> t) & 1));
      const insT = ins.map(sing);
      const head = insT.length === 1 ? insT[0] : `${insT.slice(0, -1).join(', ')} and ${insT[insT.length - 1]}`;
      const outT = outs.map(sing);
      const tail = outT.length <= 1 ? outT.join('') : `${outT.slice(0, -1).join(', ')} or ${outT[outT.length - 1]}`;
      return `something that is ${head}${outs.length ? ` but not ${tail}` : ''}`;
    };
    const why = (st: Stmt): string => {
      const j = th.justify(st);
      if (!j) return '';
      if (j.kind === 'universal')
        return st.q === 'all'
          ? `every ${nouns[st.s][1]} that is not ${sing(st.p)} is ruled out by ${pn(j.premises)}`
          : `nothing can be both ${sing(st.s)} and ${sing(st.p)} — ${pn(j.premises)} rule${j.premises.length === 1 ? 's' : ''} that out`;
      const src =
        j.source.premise !== undefined
          ? `${pn([j.source.premise])} says there is at least one ${premises[j.source.premise].q === 'some' ? `${nouns[premises[j.source.premise].s][1]} that is ${sing(premises[j.source.premise].p)}` : `${nouns[premises[j.source.premise].s][1]} that is not ${sing(premises[j.source.premise].p)}`}`
          : `there is at least one ${nouns[j.source.term!][1]} (every group has a member)`;
      const where = st.q === 'some' ? `among the ${plural(st.s)} that are ${plural(st.p)}` : `among the ${plural(st.s)} that are not ${plural(st.p)}`;
      const rest = j.premises.length ? `, and ${pn(j.premises)} rule${j.premises.length === 1 ? 's' : ''} out every place for it except ${where}` : ` — already ${where}`;
      return `${src}${rest}; so ${st.q === 'some' ? `some ${plural(st.s)} are ${plural(st.p)}` : `some ${plural(st.s)} are not ${plural(st.p)}`}`;
    };
    const allows = (st: Stmt, makeTrue: boolean): string => {
      // describe a situation the premises allow in which st is true (makeTrue) or false
      const eff = makeTrue ? st : contradictory(st);
      if (eff.q === 'all') return `every ${nouns[eff.s][1]} is ${sing(eff.p)}`;
      if (eff.q === 'no') return `nothing is both ${sing(eff.s)} and ${sing(eff.p)}`;
      const r = th.witnessRegion(eff);
      return r === null ? '' : `there is ${region(r)}`;
    };
    const real = (st: Stmt | null) => (realTruth && st ? (realTruth(st) ? 'true in real life' : 'false in real life') : '');
    const reasonFor = (o: Opt): string => {
      if (o.st === null) return `Something does follow: “${text(correct.st!)}” — ${why(correct.st!)}.`;
      const r = real(o.st);
      const lead = r ? `${capitalize(r)}, but that is not the question. ` : '';
      if (mode === 'follows' || mode === 'must') {
        if (o.status === 'cannot') return `${lead}This cannot be true: ${why(contradictory(o.st))}.`;
        return `${lead}This does not have to be true: the premises all still hold if ${allows(o.st, false)}.`;
      }
      if (mode === 'mustFalse') {
        if (o.status === 'must') return `This is not false — it must be true: ${why(o.st)}.`;
        return `This could be true: the premises allow it, for example if ${allows(o.st, true)}.`;
      }
      return `This cannot be true: ${why(contradictory(o.st))}.`;
    };
    const optText = (o: Opt) => (o.st ? text(o.st) : nothing);
    const optKey = (o: Opt) => (o.st ? stmtKey(o.st) : 'nothing');
    const built = buildChoices(
      { key: optKey(correct), text: optText(correct) },
      wrong.map((o) => ({ key: optKey(o), text: optText(o), reason: reasonFor(o) })),
      rng,
    );

    // ---------- the wording ----------
    const question = {
      follows: `What, if anything, follows about ${plural(A)} and ${plural(Z)}?`,
      must: 'Which statement must be true?',
      mustFalse: 'Which statement must be false?',
      could: 'Which statement could be true (though it need not be)?',
    }[mode];
    const convention = 'Assume every group mentioned has at least one member.';
    const lead = belief
      ? variant(w, [
          'Judge only the logic: treat the premises as true, even where they are not true in real life.',
          'Ignore what you know about the real world — take the premises as true and ask what they force.',
          'This is about logic, not facts: suppose the premises are true, whatever the real world says.',
        ])
      : variant(
          w,
          [
            `${place ? `${place}, ` : ''}the following is known.`,
            `Suppose the statements below are all true${place ? ` ${place.charAt(0).toLowerCase()}${place.slice(1)}` : ''}.`,
            `${place ? `${place}: ` : ''}take the premises below as true.`,
          ].map((s) => capitalize(s)),
        );

    // ---------- explanation ----------
    const answerText = correct.st ? `“${text(correct.st)}”` : '“Nothing definite follows”';
    const answerWhy =
      correct.st === null
        ? `Each statement about ${plural(A)} and ${plural(Z)} can fail while the premises hold: ${endPair
            .filter((o) => o.st.s === A)
            .map((o) => `“${text(o.st)}” fails if ${allows(o.st, false)}`)
            .join('; ')}.`
        : mode === 'could'
          ? `It may hold — for example if ${allows(correct.st, true)} — and it may not: the premises also hold if ${allows(correct.st, false)}.`
          : mode === 'mustFalse'
            ? `It contradicts what the premises force: ${why(contradictory(correct.st))}.`
            : `${capitalize(why(correct.st))}.`;
    const premiseLine = (st: Stmt, k: number) => {
      const shownAt = k + 1;
      if (st.q === 'all') return `Premise ${shownAt} (“${text(st)}”) rules out any ${nouns[st.s][1]} outside the ${plural(st.p)}.`;
      if (st.q === 'no') return `Premise ${shownAt} (“${text(st)}”) rules out the overlap of ${plural(st.s)} and ${plural(st.p)}.`;
      if (st.q === 'some') return `Premise ${shownAt} (“${text(st)}”) puts at least one ${nouns[st.s][1]} inside the ${plural(st.p)}.`;
      return `Premise ${shownAt} (“${text(st)}”) puts at least one ${nouns[st.s][1]} outside the ${plural(st.p)}.`;
    };
    const steps = [
      ...shown.map((st, k) => premiseLine(st, k)),
      `Every group has at least one member, so none of the ${plural(A)}${n > 3 ? `, ${plural(1)}, ${plural(2)}` : `, ${plural(1)}`} or ${plural(Z)} can be wiped out entirely.`,
      correct.st === null ? `Nothing definite follows. ${answerWhy}` : `So ${answerText} ${mode === 'could' ? 'could be true' : mode === 'mustFalse' ? 'must be false' : 'must be true'}. ${answerWhy}`,
      ...(belief && correct.st && !realTruth!(correct.st) ? [`That conclusion is false in real life, but it follows from the premises — which is all the question asks.`] : []),
      ...(belief && correct.st === null && wrong.some((o) => o.st && realTruth!(o.st)) ? [`Some options are true in real life, but none of them is forced by these premises.`] : []),
    ];
    const marks: ('empty' | 'some' | null)[] = Array(8).fill(null);
    if (n === 3) {
      for (const r of forcedEmpty(ms, 3)) marks[VENN_INDEX[r]] = 'empty';
      for (const r of forcedFull(ms, 3)) marks[VENN_INDEX[r]] = 'some';
    }
    const answerVisual: VennVisual | undefined = n === 3 ? { kind: 'venn', sets: [0, 1, 2].map((t) => capitalize(plural(t))), marks } : undefined;

    const forms = premises
      .map((p) => p.q)
      .sort()
      .join('+');
    return {
      title: variant(w, ['Syllogisms', 'What follows?', 'All, some or none']),
      prompt: `${lead} ${convention} ${question}`,
      display: { blocks: [{ type: 'list' as const, ordered: true, title: 'Premises', items: shown.map(text) }] },
      interaction: { type: 'choice', choices: built.choices },
      answer: { type: 'choice', correct: built.correctId },
      hints: [
        'Picture a circle for each group. “All” and “No” premises rule regions out; “Some” premises put someone in a region.',
        `Every group has a member — so if a group has only one region left that is not ruled out, someone must be there.${belief ? ' Real-world facts do not count.' : ''}`,
        mode === 'could'
          ? 'For each option, try to picture a situation that fits every premise and makes it true. Only one option survives.'
          : mode === 'mustFalse'
            ? 'For each option, try to picture a situation that fits every premise and makes it true. The answer is the one you cannot.'
            : `The outer groups are linked only through the ${n === 3 ? plural(1) : `${plural(1)} and the ${plural(2)}`}: work out where the premises leave room for them.`,
      ],
      explanation: {
        answer: `${built.correctLabel ? `Option ${built.correctLabel}: ` : ''}${optText(correct)}`,
        answerVisual,
        rule: 'A conclusion must be true when it holds in every situation that fits the premises; it must be false when it holds in none; otherwise it could go either way.',
        steps,
        alternatives: built.alternatives,
        skills: ['deduction', 'verbal reasoning', 'abstract reasoning'] as Skill[],
      },
      metrics: { rules: premises.length, steps: premises.length + 1, choices: nOpts },
      fingerprint: {
        structure: `syl|n${n}|${mode}|${forms}|${correct.st ? correct.st.q : 'none'}${belief ? '|belief' : ''}`,
        features: [`mode:${mode}`, `words:${kind}`],
        detail: `${nouns.map((x) => x[0]).join(',')}|${premises.map(stmtKey).join(',')}|${optKey(correct)}`,
      },
      hidden: {
        n,
        premises,
        mode,
        options: built.choices.map((c) => [correct, ...wrong].find((o) => optText(o) === c.text)!.st),
        correct: built.choices.findIndex((c) => c.id === built.correctId),
      } satisfies SylHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as SylHidden;
    const th = theory(h.premises, h.n);
    if (!th.consistent) return ['the premises have no model'];
    const stat = (st: Stmt | null): Status => {
      if (st === null) {
        // "nothing follows" is right exactly when no statement about the outer pair is forced
        const pair = allStatements(h.n).filter((x) => (x.s === 0 && x.p === h.n - 1) || (x.s === h.n - 1 && x.p === 0));
        return pair.some((x) => th.must(x)) ? 'cannot' : 'must';
      }
      return th.must(st) ? 'must' : th.must(contradictory(st)) ? 'cannot' : 'may';
    };
    const want: Status = h.mode === 'mustFalse' ? 'cannot' : h.mode === 'could' ? 'may' : 'must';
    const ok = (s: Status) => (h.mode === 'could' ? s !== 'cannot' : s === want);
    const good = h.options.map((o) => ok(stat(o)));
    if (good.filter(Boolean).length !== 1) return [`${good.filter(Boolean).length} options have the asked status`];
    if (!good[h.correct]) return ['the marked answer does not have the asked status'];
    return [];
  },
};
