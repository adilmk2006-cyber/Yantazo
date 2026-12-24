/**
 * 10.4 — Vault Cracker (Curiosity Wing, Games & Strategy). Find a hidden code
 * of symbols from the feedback on guesses.
 *
 * Two forms: play it (`code-guess`), or work the code out from a finished set
 * of guesses (`choice`). Tier 1: three places, four or five symbols, no
 * repeats. Tier 2: up to four places and six symbols. Tier 3: repeats allowed.
 * Tier 4: up to eight symbols, or five places.
 *
 * Playable settings come from SETTINGS, whose limits a test proves against
 * every possible code. A finished set of guesses is kept only when exactly one
 * code fits and no guess could be left out.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { ChoiceSpec } from '../../generator';
import type { CodeBoardVisual, Difficulty, Puzzle, PuzzleDraft, Skill } from '../../types';
import type { Rng } from '../../rng';
import { CODE_SYMBOL_NAMES } from '../../content/codeSymbols';
import type { Code, CodeSpec, CrackerSetting } from '../../games/cracker';
import { allCodes, codeCount, judgeGuesses, leftAfter, markOf, mostLeft, opening, SETTINGS, solveLine, SPARE, stillFit } from '../../games/cracker';
import { feedbackText, fitting } from '../../games/crackerCheck';
import { codeText, markText } from '../../games/describe';
import { plural, range, reject } from '../../util';
import { variant, wording } from '../../wording';

interface Theme {
  id: string;
  /** "The vault door opens …" */
  thing: string;
  who: string;
}
const THEMES: Theme[] = [
  { id: 'vault', thing: 'vault door', who: 'A safe-cracker' },
  { id: 'chest', thing: 'treasure chest', who: 'A pirate' },
  { id: 'airlock', thing: 'airlock', who: 'An astronaut' },
  { id: 'tomb', thing: 'tomb door', who: 'An archaeologist' },
];
const NUMBER = ['', '', '', 'three', 'four', 'five', 'six', 'seven', 'eight'];

interface CrackerHidden {
  mode: 'play' | 'deduce';
  theme: string;
  repeats: boolean;
  length: number;
  [k: string]: unknown;
}

const aSymbol = (name: string) => `${/^[aeiou]|^hour/.test(name) ? 'an' : 'a'} ${name}`;
const repeatRule = (repeats: boolean) => (repeats ? 'A symbol can appear more than once.' : 'No symbol appears twice.');
const FEEDBACK = ['“Exact” (a filled peg): the right symbol in the right place.', '“Misplaced” (a hollow ring): the symbol is in the code, but in another place.'];
const EXTRA = 'Each symbol of the code is counted once at most: if a guess has a symbol more often than the code does, the extra ones earn nothing.';

interface Clues {
  guesses: Code[];
  /** For each guess, the codes that agree with all the others but not with it. */
  near: Code[][];
}
/** Guesses that pin the code down, none of them needless; null when this try does not work out. */
function clues(rng: Rng, all: Code[], code: Code, min: number, max: number): Clues | null {
  const guesses: Code[] = [];
  let left = all;
  while (left.length > 1) {
    if (guesses.length === max) return null;
    // sometimes a guess that still fits, as a careful player would make; otherwise any code
    const g = rng.pick(rng.chance(0.5) ? left : all);
    if (g.join() === code.join() || guesses.some((x) => x.join() === g.join())) continue;
    const next = stillFit(left, g, markOf(code, g));
    if (next.length === left.length) continue;
    guesses.push(g);
    left = next;
  }
  if (guesses.length < min) return null;
  const marks = guesses.map((g) => markOf(code, g));
  const near = guesses.map((): Code[] => []);
  for (const c of all) {
    let miss = -1;
    for (let k = 0; k < guesses.length; k++) {
      const m = markOf(c, guesses[k]);
      if (m.exact === marks[k].exact && m.near === marks[k].near) continue;
      if (miss >= 0) {
        miss = -2;
        break;
      }
      miss = k;
    }
    if (miss >= 0) near[miss].push(c);
  }
  // with a guess left out, at least one more code must fit
  return near.every((list) => list.length) ? { guesses, near } : null;
}

function deduce(rng: Rng, difficulty: Difficulty, s: CrackerSetting, symbols: string[], theme: Theme): PuzzleDraft {
  const w = wording(rng);
  const all = allCodes(s);
  const code = rng.pick(all);
  const [min, max] = { 1: [2, 3], 2: [3, 4], 3: [3, 4], 4: [4, 5] }[difficulty];
  let found: Clues | null = null;
  for (let i = 0; i < 40 && !found; i++) found = clues(rng, all, code, min, max);
  if (!found) reject('no set of guesses that all matter');
  const { guesses, near } = found;
  const rows = guesses.map((g) => ({ code: g, mark: markOf(code, g) }));
  const name = (c: Code) => codeText(symbols, c);
  const say = (c: Code) => name(c).replace(/, ([^,]*)$/, ' and $1');

  // wrong options agree with every guess but one, spread over the guesses, so each guess has to be used
  const wanted = difficulty === 1 ? 3 : 4;
  const wrong: { code: Code; k: number }[] = [];
  const queue = near.map((list) => rng.shuffle(list.filter((c) => !guesses.some((g) => g.join() === c.join()))));
  for (let turn = 0; wrong.length < wanted && turn < wanted; turn++)
    for (const k of rng.shuffle(range(rows.length))) {
      const c = queue[k][turn];
      if (c && wrong.length < wanted) wrong.push({ code: c, k });
    }
  if (wrong.length < wanted || new Set(wrong.map((x) => x.k)).size < Math.min(rows.length, difficulty === 1 ? 2 : 3)) reject('not enough near misses');

  const picture = (c: Code): CodeBoardVisual => ({ kind: 'code-board', symbols, rows: [{ code: c }] });
  const spec = (c: Code, reason?: string): ChoiceSpec => ({ key: c.join(), visual: picture(c), name: name(c), reason });
  const built = buildChoices(
    spec(code),
    wrong.map(({ code: c, k }) => spec(c, `Guess ${k + 1} rules it out: it would have earned ${markText(markOf(c, rows[k].code))}, not ${markText(rows[k].mark)}.`)),
    rng,
  );

  // strongest guess first, then whichever leaves fewest codes
  const order: number[] = [];
  let left = all;
  const steps = [`Before any guess there are ${plural(codeCount(s), 'possible code')}: ${NUMBER[s.length]} places, ${NUMBER[s.symbols]} symbols, ${s.repeats ? 'repeats allowed' : 'no repeats'}.`];
  const alone = rows.map((r) => stillFit(all, r.code, r.mark).length);
  while (order.length < rows.length) {
    const rest = range(rows.length).filter((k) => !order.includes(k));
    const after = (k: number) => (order.length ? stillFit(left, rows[k].code, rows[k].mark).length : alone[k]);
    const k = rest.reduce((a, b) => (after(b) < after(a) ? b : a));
    const before = left;
    left = stillFit(left, rows[k].code, rows[k].mark);
    order.push(k);
    const gone = before.length <= 6 ? before.filter((c) => !left.includes(c)) : [];
    const why = gone.length ? ` It rules out ${gone.map((c) => `${say(c)} (that would have earned ${markText(markOf(c, rows[k].code))})`).join('; ')}.` : '';
    steps.push(
      `${order.length === 1 ? 'Start with' : 'Then use'} guess ${k + 1}: ${say(rows[k].code)} earned ${markText(rows[k].mark)}. ${left.length === 1 ? 'One code is left' : `${left.length} codes are left`}${left.length > 1 && left.length <= 6 ? `: ${left.map(say).join('; ')}` : ''}.${why}`,
    );
  }
  steps.push(`Check: with ${say(code)} as the code, ${rows.map((r, i) => `guess ${i + 1} earns ${markText(r.mark)}`).join('; ')}. That is exactly what is shown.`);

  const best = alone.indexOf(Math.min(...alone));
  const shared = [...new Set(code)].filter((x) => wrong.some((o) => o.code.includes(x)));
  if (!shared.length) reject('no symbol to hint at');
  const ask = variant(w, [
    `${theme.who} has tried ${plural(rows.length, 'code')} on the ${theme.thing}, and the lock marked each one. Only one code agrees with every mark.`,
    `The lock on the ${theme.thing} has marked ${plural(rows.length, 'guess', 'guesses')}. Together they leave a single code.`,
    `Below are ${plural(rows.length, 'guess', 'guesses')} at the code of the ${theme.thing}, each with the lock’s feedback. Just one code fits them all.`,
  ]);
  return {
    title: variant(w, ['Crack the code', 'What opens the lock?', 'One code fits', 'Read the marks']),
    prompt: `${ask} The code has ${NUMBER[s.length]} places. ${repeatRule(s.repeats)} What is the code?`,
    display: {
      blocks: [
        { type: 'visual', visual: { kind: 'code-board', symbols, rows, legend: true } },
        { type: 'list', title: 'What the marks mean', items: [...FEEDBACK, ...(s.repeats ? [EXTRA] : [])] },
      ],
    },
    interaction: { type: 'choice', choices: built.choices, columns: 2 },
    answer: { type: 'choice', correct: built.correctId },
    hints: [
      'Test an option by pretending it is the code: work out the marks it would give each guess, and drop it at the first mark that differs.',
      `Guess ${best + 1} tells you most. On its own it leaves ${alone[best]} of the ${codeCount(s)} possible codes.`,
      `The code has ${aSymbol(symbols[rng.pick(shared)])} in it. Where it goes is for you to find.`,
    ],
    explanation: {
      answer: `Option ${built.correctLabel}: the code is ${name(code)}.`,
      rule: 'A code is possible only if it would have earned exactly the marks shown for every guess. Each guess removes the codes that disagree with it, and here one code is left.',
      steps,
      answerVisual: picture(code),
      alternatives: built.alternatives,
      skills: ['deduction', 'abstract reasoning'] as Skill[],
    },
    metrics: { rules: s.repeats ? 4 : 3, steps: rows.length + 1, choices: built.choices.length },
    fingerprint: {
      structure: `cracker|deduce|${s.symbols}x${s.length}${s.repeats ? 'r' : ''}|g${rows.length}`,
      features: ['mode:deduce', `theme:${theme.id}`],
      detail: `${symbols.join()}|${code.join('')}|${guesses.map((g) => g.join('')).join()}`,
    },
    hidden: { mode: 'deduce', theme: theme.id, repeats: s.repeats, length: s.length } satisfies CrackerHidden,
  };
}

function playIt(rng: Rng, s: CrackerSetting, symbols: string[], theme: Theme): PuzzleDraft {
  const w = wording(rng);
  const all = allCodes(s);
  const code = rng.pick(all);
  const line = solveLine(s, code);
  if (line.length < 3) reject('one good game would be over at once');
  const limit = s.worst + SPARE;
  const spec: CodeSpec = { symbols: s.symbols, length: s.length, repeats: s.repeats };
  const game = judgeGuesses(spec, limit, code, line);
  const left = leftAfter(spec, game.steps);
  const total = codeCount(s);
  const name = (c: Code) => codeText(symbols, c);
  const first = opening(s);
  const forms = first.map((x) => first.filter((y) => y === x).length);
  const firstForm =
    Math.max(...forms) === 1
      ? `${NUMBER[s.length]} different symbols`
      : s.length === 4
        ? 'two different symbols, two of each'
        : 'three different symbols, two of the first, two of the second and one of the third';
  const steps = game.steps.map((g, i) => {
    const before = i ? left[i - 1] : total;
    if (i === game.steps.length - 1)
      return `Guess ${i + 1}: ${name(g.guess)}, ${before === 1 ? 'the only code left' : `one of the ${before} codes left`}. All ${s.length} are exact, so the lock opens.`;
    return `Guess ${i + 1}: ${name(g.guess)} earns ${markText(g.mark)}. ${left[i] === 1 ? 'One code still fits' : `${left[i]} of ${before} codes still fit`}.`;
  });
  const ask = variant(w, [
    `The ${theme.thing} opens with a secret code of ${NUMBER[s.length]} symbols. Find it: after each guess, the lock marks how close you are.`,
    `${theme.who} is stuck at the ${theme.thing}. Its lock hides a code of ${NUMBER[s.length]} symbols and marks every guess you make. Crack the code.`,
    `Crack the lock on the ${theme.thing}. The code has ${NUMBER[s.length]} symbols, and each guess earns marks that tell you how near it was.`,
  ]);
  return {
    title: variant(w, ['Vault Cracker', 'Open the lock', 'Guess, mark, guess again']),
    prompt: `${ask} ${repeatRule(s.repeats)} You have at most ${limit} guesses.`,
    display: {
      blocks: [
        {
          type: 'list',
          title: 'How the lock marks a guess',
          items: [...FEEDBACK, ...(s.repeats ? [EXTRA] : []), 'The marks don’t say which symbols they belong to. Guesses can’t be taken back.'],
        },
      ],
    },
    interaction: { type: 'code-guess', symbols, length: s.length, repeats: s.repeats, limit },
    answer: { type: 'code-guess', code, line },
    hints: [
      'Keep only the codes that fit all the marks so far, and make your next guess one of them. A guess that contradicts an earlier mark cannot be the code.',
      `A strong first guess is ${firstForm}. Whatever marks it earns, at most ${mostLeft(all, first)} of the ${total} possible codes are left.`,
      `There is ${aSymbol(symbols[rng.pick([...new Set(code)])])} in the code. Its place is for you to find.`,
    ],
    explanation: {
      answer: `The code is ${name(code)}.`,
      rule: `Every mark removes the codes that would have been marked differently. If each guess still fits all the marks so far and splits the remaining codes well, ${s.worst} guesses are always enough for this lock, whatever the code.`,
      steps: [`There are ${total} possible codes. Here is one good game.`, ...steps],
      answerVisual: { kind: 'code-board', symbols, rows: game.steps.map((g, i) => ({ code: g.guess, mark: g.mark, left: left[i] })) },
      alternatives: [],
      skills: ['deduction', 'abstract reasoning'] as Skill[],
    },
    metrics: { rules: s.repeats ? 4 : 3, steps: line.length + 1, choices: 0 },
    fingerprint: {
      structure: `cracker|play|${s.symbols}x${s.length}${s.repeats ? 'r' : ''}|${line.length} guesses|${new Set(code).size} kinds`,
      features: ['mode:play', `theme:${theme.id}`],
      detail: `${symbols.join()}|${code.join('')}`,
    },
    hidden: { mode: 'play', theme: theme.id, repeats: s.repeats, length: s.length } satisfies CrackerHidden,
  };
}

export const gameCracker: GeneratorDef = {
  id: 'game.cracker',
  category: 'games',
  version: 1,
  family: 'Vault Cracker',
  description: 'Find a secret code of symbols from the marks each guess earns: play against the lock, or work the code out from someone else’s guesses.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }): PuzzleDraft {
    const theme = variant(wording(rng), THEMES);
    const s = rng.pick(SETTINGS[difficulty]);
    const symbols = rng.shuffle(CODE_SYMBOL_NAMES).slice(0, s.symbols);
    return rng.chance(0.6) ? playIt(rng, s, symbols, theme) : deduce(rng, difficulty, s, symbols, theme);
  },
  verify(p: Puzzle) {
    const h = p.hidden as CrackerHidden;
    const problems: string[] = [];
    if (h.mode === 'play') {
      const it = p.interaction;
      const a = p.answer;
      if (it.type !== 'code-guess' || a.type !== 'code-guess') return ['wrong interaction'];
      const words = (c: number[]) => c.map((x) => it.symbols[x]);
      const secret = words(a.code);
      if (!it.repeats && new Set(secret).size < secret.length) problems.push('the code repeats a symbol');
      // each guess of the example game must still be possible when it is made, and the marks shown must be right
      const board = p.explanation.answerVisual;
      if (board?.kind !== 'code-board' || board.rows.length !== a.line.length) return ['no board for the example game'];
      const rows = a.line.map((g) => ({ guess: words(g), text: feedbackText(secret, words(g)) }));
      let left = fitting(it.symbols, it.length, it.repeats, []);
      rows.forEach((r, i) => {
        if (i && !left.some((c) => c.join() === r.guess.join())) problems.push(`guess ${i + 1} contradicts an earlier mark`);
        left = left.filter((c) => feedbackText(c, r.guess) === r.text);
        const b = board.rows[i];
        if (words(b.code).join() !== r.guess.join() || markText(b.mark!) !== r.text) problems.push(`row ${i + 1} of the board is wrong`);
        if (b.left !== left.length) problems.push(`row ${i + 1} should leave ${left.length} codes, not ${b.left}`);
      });
      if (rows[rows.length - 1].guess.join() !== secret.join()) problems.push('the example game does not end with the code');
      if (a.line.length > it.limit) problems.push('the example game is over the limit');
      return problems;
    }
    const b = p.display.blocks[0];
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice' || b.type !== 'visual' || b.visual.kind !== 'code-board') return ['wrong interaction'];
    const v = b.visual;
    const words = (c: number[]) => c.map((x) => v.symbols[x]);
    const rows = v.rows.map((r) => ({ guess: words(r.code), text: markText(r.mark!) }));
    const fit = fitting(v.symbols, h.length, h.repeats, rows);
    if (fit.length !== 1) return [`${fit.length} codes fit`];
    rows.forEach((_, k) => {
      if (
        fitting(
          v.symbols,
          h.length,
          h.repeats,
          rows.filter((_, i) => i !== k),
        ).length < 2
      )
        problems.push(`guess ${k + 1} is not needed`);
    });
    for (const c of p.interaction.choices) {
      const o = c.visual;
      if (o?.kind !== 'code-board') return ['an option without a drawing'];
      if ((words(o.rows[0].code).join() === fit[0].join()) !== (c.id === p.answer.correct)) problems.push(`option ${c.label} is marked the wrong way`);
    }
    return problems;
  },
};
