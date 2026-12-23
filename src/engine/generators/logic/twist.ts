/**
 * E2 — logic twists (logic, `choice`), built on the positional puzzles'
 * clues and the CSP solver.
 *
 *  - lie: exactly one clue is false; ignoring it, the rest allow exactly one
 *    arrangement, and that arrangement breaks it. No other clue has that
 *    property.
 *  - redundant: exactly one clue can be left out with the arrangement still
 *    settled.
 *  - extra: the clues allow several arrangements; exactly one of the offered
 *    clues would settle it.
 *  - contradicts: exactly one of the offered statements cannot be true
 *    together with the clues.
 *  - reverse: given the final arrangement, exactly one of the offered clue
 *    sets produces it and nothing else.
 *
 * Every condition is checked with `countSolutions`; `verify()` re-checks
 * them all from the stored clue specs, and the independent test brute-forces
 * every arrangement with its own reading of each clue kind.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Difficulty, Puzzle, Skill } from '../../types';
import { capitalize, range, reject } from '../../util';
import { variant, wording } from '../../wording';
import type { Clue, ClueSpec } from '../../logic/positional';
import { buildCsp, clueFactory, LINE_THEME_IDS, makeConstraint, themeById } from '../../logic/positional';
import { countSolutions, pruneClues } from '../../logic/csp';
import { pickNames } from '../../logic/names';

export type TwistMode = 'lie' | 'redundant' | 'extra' | 'contradicts' | 'reverse';

export interface TwistHidden {
  mode: TwistMode;
  theme: string;
  names: string[];
  m: number;
  pos: number[];
  /** The clues shown (all modes but reverse). */
  clues: ClueSpec[];
  /** Offered statements (extra, contradicts) or clue sets (reverse); for lie / redundant, each clue on its own. */
  offered: ClueSpec[][];
  /** Index into `offered` of the right option. */
  correct: number;
  [k: string]: unknown;
}

const MODES: Record<Difficulty, TwistMode[]> = {
  1: ['redundant', 'extra'],
  2: ['redundant', 'extra', 'contradicts'],
  3: ['lie', 'extra', 'contradicts', 'reverse'],
  4: ['lie', 'redundant', 'reverse', 'contradicts'],
};

export function twistCount(h: { theme: string; names: string[]; m: number }, specs: ClueSpec[], limit = 3) {
  const theme = themeById(h.theme);
  const clues: Clue[] = specs.map((s) => ({ ...s, constraint: makeConstraint(s, theme, h.names, h.m) }));
  return countSolutions(buildCsp(theme, h.names, h.m, clues), limit);
}

export const logicTwist: GeneratorDef = {
  id: 'logic.twist',
  category: 'logic',
  version: 1,
  family: 'Logic twists',
  description: 'A lying clue, a spare clue, a missing clue: reason about the clues themselves.',
  weight: 1,
  candidates: 6,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const mode = rng.pick(MODES[difficulty]);
    const themeId = rng.pick(LINE_THEME_IDS);
    const theme = themeById(themeId);
    const n = difficulty === 1 ? 4 : difficulty === 2 ? 5 : difficulty === 3 ? rng.pick([5, 5, 6]) : 6;
    const m = n;
    const names = pickNames(rng, n);
    const pos = rng.shuffle(range(m));
    const h = { theme: themeId, names, m };
    const di = difficulty - 1;
    const specsFor = (arr: number[]) =>
      clueFactory(theme, n, arr, m)
        .filter((mk) => mk.weight[di] > 0)
        .flatMap((mk) => mk.make().map((spec) => ({ spec, key: rng.next() ** (1 / mk.weight[di]) })))
        .sort((a, b) => b.key - a.key)
        .map((x) => x.spec);
    const pool = specsFor(pos);
    const key = (s: ClueSpec) => `${s.kind}:${s.items.join(',')}:${s.param ?? ''}`;
    const holdsAt = (s: ClueSpec, arr: number[]) => {
      const c = makeConstraint(s, theme, names, m);
      return c.forEach ? c.vars.every((v) => c.test([arr[v]])) : c.test(c.vars.map((v) => arr[v]));
    };
    const count = (specs: ClueSpec[], limit = 3) => twistCount(h, specs, limit);
    /** A minimal set of true clues with exactly one arrangement. */
    const minimalSet = (from: ClueSpec[]): ClueSpec[] => {
      const chosen: ClueSpec[] = [];
      for (const s of from) {
        chosen.push(s);
        if (chosen.length < 2) continue;
        const r = count(chosen, 2);
        if (r.exhausted) reject('solver budget');
        if (r.count === 1) {
          const asClues: Clue[] = chosen.map((x) => ({ ...x, constraint: makeConstraint(x, theme, names, m) }));
          return pruneClues(asClues, (set) => buildCsp(theme, names, m, set), rng.shuffle(asClues)).map(({ kind, items, param }) => ({ kind, items, param }));
        }
        if (chosen.length > 24) break;
      }
      reject('no unique clue set');
    };
    /** Clues true of some other arrangement but false of this one. */
    const falseClues = (): ClueSpec[] => {
      const other = rng.shuffle(range(m));
      return specsFor(other).filter((s) => !holdsAt(s, pos));
    };
    const slotName = (i: number) => capitalize(theme.slot(i, m));
    const arrangement = (arr: number[]) =>
      `${range(m)
        .map((slot) => names[arr.indexOf(slot)])
        .join(', ')} (${theme.slot(0, m)} to ${theme.slot(m - 1, m)})`;
    const clueText = (s: ClueSpec) => {
      const t = makeConstraint(s, theme, names, m).text;
      return `${t.charAt(0).toUpperCase()}${t.slice(1)}.`;
    };
    const mt = (s: ClueSpec) => clueText(s).slice(0, -1);

    let clues: ClueSpec[] = [];
    let offered: ClueSpec[][] = [];
    let correct = 0;
    let question = '';
    let reasons: string[] = [];
    let answerWhy = '';
    let hints: [string, string, string] = ['', '', ''];

    if (mode === 'redundant') {
      const T = minimalSet(pool);
      const extras = rng.shuffle(pool.filter((s) => !T.some((t) => key(t) === key(s))));
      let found: ClueSpec[] | null = null;
      for (const R of extras.slice(0, 30)) {
        const C = rng.shuffle([...T, R]);
        const removable = C.map(
          (_, i) =>
            count(
              C.filter((__, j) => j !== i),
              2,
            ).count === 1,
        );
        if (removable.filter(Boolean).length === 1) {
          found = C;
          break;
        }
      }
      if (!found) reject('no single redundant clue');
      clues = found;
      offered = clues.map((c) => [c]);
      correct = clues.findIndex(
        (_, i) =>
          count(
            clues.filter((__, j) => j !== i),
            2,
          ).count === 1,
      );
      question = 'Exactly one clue can be left out and the clues still settle the whole arrangement. Which one?';
      reasons = clues.map((_, i) => {
        if (i === correct) return '';
        const r = count(
          clues.filter((__, j) => j !== i),
          2,
        );
        const other = r.solutions.find((s) => s.some((p, k) => p !== pos[k]))!;
        return `Without clue ${i + 1}, another arrangement also fits the rest — ${arrangement(other)}.`;
      });
      answerWhy = `Leave out clue ${correct + 1} and the others still allow only ${arrangement(pos)}, so it adds nothing. Every other clue is needed: without it, a second arrangement fits.`;
      hints = [
        'Solve the puzzle first, then test the clues one at a time.',
        'Cover up one clue and ask: do the rest still force everyone into place?',
        'A clue is spare when what it says already follows from the others.',
      ];
    } else if (mode === 'extra') {
      const T = minimalSet(pool);
      const drop = rng.int(0, T.length - 1);
      const B = T.filter((_, i) => i !== drop);
      const base = count(B, 50);
      if (base.count < 2 || base.exhausted) reject('base already settled');
      if (base.count > 12) reject('too open');
      const settles = rng.shuffle(pool.filter((s) => !B.some((b) => key(b) === key(s)) && count([...B, s], 2).count === 1));
      if (!settles.length) reject('nothing settles it');
      const right = settles[0];
      const opens = rng.shuffle(pool.filter((s) => !B.some((b) => key(b) === key(s)) && count([...B, s], 2).count >= 2));
      const clashes = rng.shuffle(falseClues().filter((s) => count([...B, s], 1).count === 0));
      const nW = difficulty <= 2 ? 3 : 4;
      const wrong = [...opens.slice(0, Math.min(opens.length, nW - 1)), ...clashes.slice(0, 1)];
      for (const s of opens) if (wrong.length < nW && !wrong.includes(s)) wrong.push(s);
      if (wrong.length < nW) reject('not enough wrong clues');
      clues = rng.shuffle(B);
      const opts = rng.shuffle([right, ...wrong.slice(0, nW)]);
      offered = opts.map((s) => [s]);
      correct = opts.indexOf(right);
      question = `The clues below allow ${base.count} arrangements. Which one extra clue would settle it?`;
      reasons = opts.map((s, i) => {
        if (i === correct) return '';
        const r = count([...B, s], 3);
        if (r.count === 0) return 'It contradicts the clues: no arrangement fits them all.';
        const two = r.solutions.slice(0, 2);
        return `It still leaves ${r.count >= 3 ? 'several' : 'two'} arrangements, for example ${arrangement(two[0])} and ${arrangement(two[1])}.`;
      });
      const all = base.solutions;
      answerWhy = `The clues allow: ${all.map(arrangement).join('; ')}. “${mt(right)}” is true in only one of them — ${arrangement(pos)}.`;
      hints = [
        'First list every arrangement the clues allow — there are only a few.',
        'A useful extra clue must be true in exactly one of those arrangements.',
        'A clue true in all of them adds nothing; one true in none contradicts the clues.',
      ];
    } else if (mode === 'contradicts') {
      const T = minimalSet(pool);
      const open = difficulty >= 3;
      const C = open ? T.filter((_, i) => i !== rng.int(0, T.length - 1)) : T;
      const sols = count(C, 20);
      if (sols.exhausted || sols.count > 8) reject('too open');
      const bad = rng.shuffle(falseClues().filter((s) => count([...C, s], 1).count === 0));
      if (!bad.length) reject('no contradicting statement');
      const fits = rng.shuffle([...pool, ...falseClues()].filter((s) => !C.some((c) => key(c) === key(s)) && count([...C, s], 1).count > 0));
      const nW = difficulty <= 2 ? 3 : 4;
      const wrong: ClueSpec[] = [];
      for (const s of fits) if (wrong.length < nW && !wrong.some((x) => key(x) === key(s))) wrong.push(s);
      if (wrong.length < nW) reject('not enough fitting statements');
      clues = rng.shuffle(C);
      const opts = rng.shuffle([bad[0], ...wrong]);
      offered = opts.map((s) => [s]);
      correct = opts.indexOf(bad[0]);
      question = 'Which of these statements cannot be true, given the clues?';
      reasons = opts.map((s, i) => (i === correct ? '' : `It can be true: ${arrangement(count([...C, s], 1).solutions[0])} fits every clue and this statement.`));
      answerWhy =
        sols.count === 1
          ? `The clues force ${arrangement(sols.solutions[0])}, and there “${mt(bad[0])}” is false.`
          : `The clues allow ${sols.count} arrangements — ${sols.solutions.map(arrangement).join('; ')} — and “${mt(bad[0])}” is false in every one.`;
      hints = [
        open ? 'The clues do not settle everything; list the arrangements they allow.' : 'Solve the puzzle first.',
        'A statement can be true if it holds in at least one arrangement the clues allow.',
        'The answer is false in every arrangement that fits the clues.',
      ];
    } else if (mode === 'lie') {
      const T = minimalSet(pool);
      let found: ClueSpec[] | null = null;
      let lie: ClueSpec | null = null;
      for (const L of falseClues().slice(0, 40)) {
        const C = rng.shuffle([...T, L]);
        if (count(C, 1).count !== 0) continue;
        const ok = C.every((c, i) => {
          const r = count(
            C.filter((_, j) => j !== i),
            2,
          );
          const singleAndBroken = r.count === 1 && !holdsAt(c, r.solutions[0]);
          return c === L ? singleAndBroken : !singleAndBroken;
        });
        if (ok) {
          found = C;
          lie = L;
          break;
        }
      }
      if (!found || !lie) reject('no clean lie');
      clues = found;
      offered = clues.map((c) => [c]);
      correct = clues.indexOf(lie);
      question = 'Exactly one clue is false. Ignore it, and the others settle the whole arrangement. Which clue is false?';
      reasons = clues.map((_, i) => {
        if (i === correct) return '';
        const r = count(
          clues.filter((_, j) => j !== i),
          3,
        );
        if (r.count === 0) return `If clue ${i + 1} were the false one, the other clues would still contradict each other — no arrangement fits them.`;
        return `If clue ${i + 1} were the false one, the others would still allow ${r.count >= 3 ? 'several' : 'two'} arrangements (for example ${arrangement(r.solutions[0])}), so they would not settle it.`;
      });
      answerWhy = `Ignoring clue ${correct + 1}, the rest allow exactly one arrangement — ${arrangement(pos)} — and in it “${mt(lie)}” is false. So clue ${correct + 1} is the lie.`;
      hints = [
        'Try each clue in turn as the false one: ignore it and solve with the rest.',
        'The false clue is the one whose removal leaves exactly one arrangement — and that arrangement must break it.',
        'Look for two clues that cannot both be true: the lie is one of them.',
      ];
    } else {
      // reverse: which clue set produces this arrangement and no other?
      const T = minimalSet(pool);
      const k = T.length;
      if (k < 3 || k > (n >= 6 ? 6 : 5)) reject('set size');
      const sets: ClueSpec[][] = [T];
      const sig = (set: ClueSpec[]) => set.map(key).sort().join();
      const fresh = (set: ClueSpec[]) => new Set(set.map(key)).size === set.length && !sets.some((x) => sig(x) === sig(set));
      // Wrong sets are built mostly apart from the right one, so the right set is not simply
      // the one whose clues turn up most often among the options.
      // 1. a near miss: the right set with one clue swapped, so that two arrangements fit
      const others = rng.shuffle(pool.filter((s) => !T.some((t) => key(t) === key(s))));
      for (const s of others.slice(0, 30)) {
        const set = T.map((x, j) => (j === rng.int(0, k - 1) ? s : x));
        if (fresh(set) && count(set, 2).count >= 2) {
          sets.push(set);
          break;
        }
      }
      // 2. a weak set: k true clues drawn at random, which leave more than one arrangement
      for (let tries = 0; tries < 30 && sets.length < 3; tries++) {
        const set = rng.sample(pool, k);
        if (fresh(set) && count(set, 2).count >= 2) sets.push(set);
      }
      // 3. a broken set: k clues true of another arrangement, at least one of them false here
      for (let tries = 0; tries < 30 && sets.length < 4; tries++) {
        const other = rng.shuffle(range(m));
        const set = rng.sample(specsFor(other), k);
        if (fresh(set) && set.some((x) => !holdsAt(x, pos))) sets.push(set);
      }
      if (sets.length < 4) reject('not enough clue sets');
      const opts = rng.shuffle(sets);
      offered = opts.map((set) => rng.shuffle(set));
      correct = opts.indexOf(T);
      clues = [];
      question = 'Which set of clues produces this arrangement — and no other?';
      reasons = offered.map((set, i) => {
        if (i === correct) return '';
        const broken = set.find((s) => !holdsAt(s, pos));
        if (broken) return `“${mt(broken)}” is false for this arrangement, so the set cannot produce it.`;
        const r = count(set, 3);
        const other = r.solutions.find((sol) => sol.some((p, j) => p !== pos[j]))!;
        return `Every clue fits, but so does another arrangement — ${arrangement(other)}.`;
      });
      answerWhy = `Every clue in it is true of ${arrangement(pos)}, and together they rule out every other arrangement.`;
      hints = [
        'First check each set against the arrangement: a set with a false clue is out.',
        'Then ask whether each remaining set leaves room for some other arrangement.',
        'Try swapping two people in the arrangement and see which sets still hold.',
      ];
    }

    const inList = (sp: ClueSpec, first: boolean) => {
      const t = mt(sp);
      return first || names.some((nm) => t.startsWith(nm)) ? t : t.charAt(0).toLowerCase() + t.slice(1);
    };
    const optText = (i: number) =>
      mode === 'lie' || mode === 'redundant' ? `Clue ${i + 1}` : mode === 'reverse' ? offered[i].map((sp, j) => inList(sp, j === 0)).join('; ') + '.' : clueText(offered[i][0]);
    const built = buildChoices(
      { key: String(correct), text: optText(correct) },
      offered
        .map((_, i) => i)
        .filter((i) => i !== correct)
        .map((i) => ({ key: String(i), text: optText(i), reason: reasons[i] })),
      // "Clue 1", "Clue 2", … read best in clue order (the false or spare clue is equally likely anywhere)
      mode === 'lie' || mode === 'redundant'
        ? ({ ...rng, shuffle: <T>(xs: readonly T[]) => [...xs].sort((a, b) => Number((a as { key: string }).key) - Number((b as { key: string }).key)) } as typeof rng)
        : rng,
    );
    const intro = theme.intro(names, n, m);
    const blocks =
      mode === 'reverse'
        ? [{ type: 'list' as const, ordered: false, title: 'The arrangement', items: range(m).map((slot) => `${slotName(slot)}: ${names[pos.indexOf(slot)]}`) }]
        : [{ type: 'list' as const, ordered: true, title: 'Clues', items: clues.map(clueText) }];
    return {
      title: variant(
        w,
        {
          lie: ['One clue is lying', 'The false clue', 'Spot the lie'],
          redundant: ['The spare clue', 'One clue too many', 'Which clue is not needed?'],
          extra: ['The missing clue', 'One more clue', 'Settle it'],
          contradicts: ['Which cannot be?', 'The odd statement out', 'It does not fit'],
          reverse: ['Clues from the answer', 'Work backwards', 'Which clues fit?'],
        }[mode],
      ),
      prompt: `${intro} ${question}`,
      display: { blocks },
      interaction: { type: 'choice', choices: built.choices, columns: mode === 'lie' || mode === 'redundant' ? 2 : 1 },
      answer: { type: 'choice', correct: built.correctId },
      hints,
      explanation: {
        answer: `Option ${built.correctLabel}: ${optText(correct)}`,
        rule: {
          lie: 'If one clue is false, the right one to drop is the one that leaves exactly one arrangement — and that arrangement must make it false.',
          redundant: 'A clue is spare when the others already force the same arrangement without it.',
          extra: 'A clue settles a puzzle when it is true in exactly one of the arrangements still possible.',
          contradicts: 'A statement contradicts the clues when it is false in every arrangement they allow.',
          reverse: 'A clue set produces an arrangement when every clue is true of it and no other arrangement satisfies them all.',
        }[mode],
        steps: [answerWhy, 'A solver checked every arrangement to confirm each option’s status.'],
        alternatives: built.alternatives,
        skills: ['deduction', 'constraint satisfaction', 'hypothesis testing'] as Skill[],
      },
      metrics: { rules: clues.length || offered[0].length, steps: 3, choices: built.choices.length },
      fingerprint: {
        structure: `twist|${mode}|n${n}|${[...new Set((mode === 'reverse' ? offered.flat() : clues).map((c) => c.kind))].sort().join('+')}`,
        features: [`mode:${mode}`, `theme:${themeId}`],
        detail: `${themeId}|${pos.join(',')}|${(mode === 'reverse' ? offered.flat() : clues).map(key).join('|')}|${offered.map((o) => o.map(key).join('&')).join('/')}`,
      },
      hidden: { mode, theme: themeId, names, m, pos, clues, offered, correct } satisfies TwistHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as TwistHidden;
    const right = h.correct;
    const theme = themeById(h.theme);
    const holdsAt = (s: ClueSpec, arr: number[]) => {
      const c = makeConstraint(s, theme, h.names, h.m);
      return c.forEach ? c.vars.every((v) => c.test([arr[v]])) : c.test(c.vars.map((v) => arr[v]));
    };
    const cnt = (specs: ClueSpec[], limit = 2) => twistCount(h, specs, limit);
    const ok = (i: number): boolean => {
      if (h.mode === 'redundant') return cnt(h.clues.filter((_, j) => j !== i)).count === 1;
      if (h.mode === 'lie') {
        const r = cnt(h.clues.filter((_, j) => j !== i));
        return r.count === 1 && !holdsAt(h.clues[i], r.solutions[0]);
      }
      if (h.mode === 'extra') return cnt([...h.clues, h.offered[i][0]]).count === 1;
      if (h.mode === 'contradicts') return cnt([...h.clues, h.offered[i][0]], 1).count === 0;
      const r = cnt(h.offered[i]);
      return r.count === 1 && r.solutions[0].every((x, j) => x === h.pos[j]);
    };
    const good = h.offered.map((_, i) => ok(i));
    if (good.filter(Boolean).length !== 1) return [`${good.filter(Boolean).length} options qualify`];
    if (!good[right]) return ['the marked option does not qualify'];
    if (h.mode === 'lie' && cnt(h.clues, 1).count !== 0) return ['the clues are not contradictory'];
    if (h.mode === 'redundant' && cnt(h.clues).count !== 1) return ['the clues do not settle the arrangement'];
    return [];
  },
};
