/**
 * W18 — word squares and wordplay (Curiosity Wing, Codes).
 *
 *  - square: a word square (rows read the same as columns) with one word —
 *    its row and its column — missing; pick it (tier 1, 3×3) or type it
 *    (tier 2, 3×3 or 4×4; tier 3, 4×4). Tier 4: two words missing, pick the
 *    pair. Asked only when a search of the whole dictionary finds exactly one
 *    way to complete the square.
 *  - backwards: which word reads the same backwards (tier 1), or reads as a
 *    different word backwards (tier 2).
 *  - hidden: which short word hides inside all three longer words (tiers 3–4).
 *
 * `verify()` repeats every search by plain loops over the word list.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { NumGridVisual, Puzzle, Skill } from '../../types';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import { completions, isWordHere, longWords, palindromes, randomSquare, reverse, reversibles, showableWords, wordsOf } from '../../codes/words';

type Mode = 'square' | 'pair' | 'palindrome' | 'reverse' | 'hidden';
const ORD = ['first', 'second', 'third', 'fourth', 'fifth'];
const up = (w: string) => w.toUpperCase();

interface WordsHidden {
  mode: Mode;
  rows?: string[];
  missing?: number[];
  hosts?: string[];
  [k: string]: unknown;
}

function squareVisual(rows: string[], missing: number[], reveal = false): NumGridVisual {
  const n = rows.length;
  const values: (string | null)[] = [];
  const shaded: number[] = [];
  const given: boolean[] = [];
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      // only the missing ROWS are blank: their letters still show in the matching columns of the other rows
      const gone = missing.includes(r);
      values.push(gone && !reveal ? '?' : up(rows[r][c]));
      given.push(!gone);
      if (gone) shaded.push(r * n + c);
    }
  return { kind: 'numgrid', rows: n, cols: n, values, shaded, given, names: { '?': 'missing letter' } };
}

/** Why a word does not fit row k of the square: the first column whose letter it breaks. */
function misfit(rows: string[], k: number, w: string, missing: number[]): string {
  const n = rows.length;
  for (let j = 0; j < n; j++) {
    if (missing.includes(j)) continue;
    if (w[j] !== rows[j][k]) return `${up(w)} does not fit: its ${ORD[j]} letter sits in column ${j + 1}, which reads ${up(rows[j])} down, so it must be ${up(rows[j][k])}, not ${up(w[j])}.`;
  }
  return `${up(w)} does not fit the square.`;
}

export const wingWords: GeneratorDef = {
  id: 'wing.words',
  category: 'codes',
  version: 1,
  family: 'Word squares and wordplay',
  description: 'Complete word squares whose rows match their columns, and spot palindromes, reversals and hidden words.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const mode: Mode =
      difficulty === 1
        ? rng.pick(['square', 'square', 'palindrome'])
        : difficulty === 2
          ? rng.pick(['square', 'square', 'reverse'])
          : difficulty === 3
            ? rng.pick(['square', 'hidden'])
            : rng.pick(['pair', 'pair', 'hidden']);
    const skills = ['verbal reasoning', 'pattern recognition', 'deduction'] as Skill[];

    if (mode === 'square' || mode === 'pair') {
      const n = difficulty === 1 ? 3 : difficulty === 2 ? rng.pick([3, 4]) : 4;
      const pool = new Set(showableWords(n));
      // try a few squares and every row (or pair of rows) until exactly one completion exists
      let rows: string[] | null = null;
      let gap: number[] = [];
      for (let t = 0; t < 8 && !gap.length; t++) {
        const sq = randomSquare(rng, n, pool);
        if (!sq) continue;
        const sets: number[][] =
          mode === 'square'
            ? rng.shuffle(Array.from({ length: n }, (_, i) => [i]))
            : rng.shuffle(Array.from({ length: n }, (_, i) => Array.from({ length: n - i - 1 }, (_, j) => [i, i + j + 1])).flat());
        for (const m of sets.slice(0, mode === 'square' ? n : 3))
          if (completions(sq, m).length === 1) {
            rows = sq;
            gap = m;
            break;
          }
      }
      if (!rows || !gap.length) reject('no square with a unique completion');
      const title = variant(w, ['Word square', 'Rows and columns', 'The missing word']);
      if (mode === 'square') {
        const k = gap[0];
        const ans = rows[k];
        // wrong options: showable words that fit all but one fixed letter
        const near = showableWords(n).filter((x) => x !== ans && [...x].filter((c, j) => j !== k && c !== rows[j][k]).length === 1);
        const loose = showableWords(n).filter((x) => x !== ans && !near.includes(x) && x[k] === ans[k]);
        const picks = [...rng.shuffle(near), ...rng.shuffle(loose)].slice(0, 3);
        if (picks.length < 3) reject('too few wrong words');
        const built = buildChoices(
          { key: ans, text: up(ans) },
          picks.map((x) => ({ key: x, text: up(x), reason: misfit(rows, k, x, [k]) })),
          rng,
        );
        const visual = squareVisual(rows, [k]);
        const fixed = Array.from({ length: n }, (_, j) => (j === k ? '?' : up(rows[j][k]))).join('');
        const typed = difficulty >= 2;
        const steps = [
          `In a word square, row ${k + 1} and column ${k + 1} are the same word, so the missing word's letters can be read off the other rows: its ${Array.from({ length: n }, (_, j) => j)
            .filter((j) => j !== k)
            .map((j) => `${ORD[j]} letter is the ${ORD[k]} letter of ${up(rows[j])}`)
            .join(', ')}.`,
          `So the word fits ${fixed}, with only the ${ORD[k]} letter (on the diagonal) unknown.`,
          `Searching the whole word list, only ${up(ans)} fits.`,
        ];
        const prompt = `${variant(w, [`In this word square, each row reads the same as the column with the same number. Row ${k + 1} is blank. What is the missing word?`, `This ${n}×${n} word square reads the same across and down. Which word fills the blank row ${k + 1}?`, `Complete the word square: row ${k + 1} is blank, and it must read the same as column ${k + 1}.`])}`;
        const base = {
          title,
          prompt,
          display: { blocks: [{ type: 'visual' as const, visual }] },
          hints: [
            `Row ${k + 1} has to match column ${k + 1}: read down the other rows to find its letters.`,
            `All letters but one are fixed by the other words; only the square on the diagonal is undecided.`,
            `Try each letter of the alphabet there and keep only genuine words.`,
          ] as [string, string, string],
          metrics: { rules: 1, steps: 3, choices: typed ? 0 : 4 },
          fingerprint: { structure: `words|square|${n}|row${k === 0 ? 'first' : k === n - 1 ? 'last' : 'middle'}|${typed ? 'typed' : 'pick'}`, features: [`answer:${ans}`], detail: rows.join('/') },
          hidden: { mode: 'square', rows, missing: [k] } satisfies WordsHidden,
        };
        if (typed)
          return {
            ...base,
            interaction: { type: 'text', placeholder: `${n}-letter word`, fallback: built.choices },
            answer: { type: 'text', accepted: [ans, up(ans)], canonical: up(ans), fallbackCorrect: built.correctId },
            explanation: {
              answer: `${up(ans)}.`,
              rule: 'In a word square, row i and column i are the same word.',
              steps,
              alternatives: built.alternatives,
              skills,
              answerVisual: squareVisual(rows, [k], true),
            },
          };
        return {
          ...base,
          interaction: { type: 'choice', choices: built.choices, columns: 2 },
          answer: { type: 'choice', correct: built.correctId },
          explanation: {
            answer: `${up(ans)}.`,
            rule: 'In a word square, row i and column i are the same word.',
            steps,
            alternatives: built.alternatives,
            skills,
            answerVisual: squareVisual(rows, [k], true),
          },
        };
      }
      // two words missing
      const [k, l] = gap;
      const pair = (x: string, y: string) => `${up(x)} and ${up(y)}`;
      // rows that fit their fixed letters on their own, ignoring the shared cell
      const fits = (m: number, o: number) => wordsOf(n).filter((x) => pool.has(x) && [...x].every((c, j) => j === m || j === o || c === rows![j][m]));
      const ks = fits(k, l);
      const ls = fits(l, k);
      const wrong: { key: string; text: string; reason: string }[] = [];
      for (const x of rng.shuffle(ks))
        for (const y of rng.shuffle(ls)) {
          if (wrong.length >= 3) break;
          if (x === rows[k] && y === rows[l]) continue;
          if (x[l] !== y[k])
            wrong.push({
              key: `${x}|${y}`,
              text: pair(x, y),
              reason: `Rows ${k + 1} and ${l + 1} cross: the ${ORD[l]} letter of ${up(x)} must equal the ${ORD[k]} letter of ${up(y)}, but they are ${up(x[l])} and ${up(y[k])}.`,
            });
        }
      for (const x of rng.shuffle(showableWords(n))) {
        if (wrong.length >= 3) break;
        if (x !== rows[k] && !ks.includes(x) && x[l] === rows[l][k]) wrong.push({ key: `${x}|${rows[l]}`, text: pair(x, rows[l]), reason: misfit(rows, k, x, [k, l]) });
      }
      const uniq = wrong.filter((x, i, arr) => arr.findIndex((y) => y.key === x.key) === i);
      if (uniq.length < 3) reject('too few wrong pairs');
      const built = buildChoices({ key: `${rows[k]}|${rows[l]}`, text: pair(rows[k], rows[l]) }, uniq.slice(0, 3), rng);
      return {
        title,
        prompt: variant(w, [
          `In this word square each row reads the same as the column with the same number. Rows ${k + 1} and ${l + 1} are blank. Which two words complete it?`,
          `Two rows of this ${n}×${n} word square are blank: rows ${k + 1} and ${l + 1}. Which pair completes it?`,
          `Complete the word square: which words go in rows ${k + 1} and ${l + 1}?`,
        ]),
        display: { blocks: [{ type: 'visual' as const, visual: squareVisual(rows, [k, l]) }] },
        interaction: { type: 'choice', choices: built.choices, columns: 2 },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          `Read down the known rows to fix most letters of rows ${k + 1} and ${l + 1}.`,
          `The two missing words cross each other in one cell, so they must share that letter.`,
          'List the words that fit each row on its own, then keep the pair that agrees where they cross.',
        ],
        explanation: {
          answer: `${pair(rows[k], rows[l])}.`,
          rule: 'In a word square, row i and column i are the same word.',
          steps: [
            `Row ${k + 1} must fit ${Array.from({ length: n }, (_, j) => (j === k || j === l ? '?' : up(rows[j][k]))).join('')}: ${ks.length ? ks.map(up).join(', ') : 'only one word'}.`,
            `Row ${l + 1} must fit ${Array.from({ length: n }, (_, j) => (j === k || j === l ? '?' : up(rows[j][l]))).join('')}: ${ls.length ? ls.map(up).join(', ') : 'only one word'}.`,
            `Where they cross, the ${ORD[l]} letter of row ${k + 1} must equal the ${ORD[k]} letter of row ${l + 1}; searching the whole word list, only ${pair(rows[k], rows[l])} work together.`,
          ],
          alternatives: built.alternatives,
          skills,
          answerVisual: squareVisual(rows, [k, l], true),
        },
        metrics: { rules: 1, steps: 3, choices: 4 },
        fingerprint: { structure: `words|pair|${n}|gap${l - k}|${ks.length <= 2 ? 'tight' : 'open'}`, features: [`answer:${rows[k]}+${rows[l]}`], detail: rows.join('/') },
        hidden: { mode: 'pair', rows, missing: [k, l] } satisfies WordsHidden,
      };
    }

    if (mode === 'palindrome' || mode === 'reverse') {
      const title = variant(w, ['Backwards', 'Mirror words', 'Read it the other way']);
      const pal = mode === 'palindrome';
      const ans = rng.pick(pal ? palindromes() : reversibles());
      const pool = longWords(3, 6).filter((x) => x !== ans && (pal ? x !== reverse(x) : !isWordHere(reverse(x))));
      // look-alikes: same first and last letter, or same length
      const alike = rng.shuffle(pool.filter((x) => x.length === ans.length && (x[0] === x[x.length - 1] || x[0] === ans[0])));
      const picks: { key: string; text: string; reason: string }[] = alike
        .slice(0, pal ? 3 : 2)
        .map((x) => ({ key: x, text: up(x), reason: `Backwards it reads ${up(reverse(x))}${pal ? '' : ', which is not a word'}.` }));
      if (!pal) {
        const p = rng.pick(palindromes());
        picks.push({ key: p, text: up(p), reason: `${up(p)} reads the same backwards — not a different word.` });
      }
      if (picks.length < 3) reject('too few look-alikes');
      const built = buildChoices({ key: ans, text: up(ans) }, picks, rng);
      return {
        title,
        prompt: pal
          ? variant(w, [
              'Which of these words reads the same backwards as forwards?',
              'One of these words is a palindrome — the same letters in reverse order. Which?',
              'Which word is spelled the same from either end?',
            ])
          : variant(w, [
              'Which of these words spells a different word when read backwards?',
              'Read each word from right to left. Which one turns into another real word?',
              'Which word becomes a new word when its letters are reversed?',
            ]),
        display: {
          blocks: [
            {
              type: 'list' as const,
              title: 'Read each word',
              items: pal ? ['from left to right', 'then from right to left'] : ['from right to left, letter by letter', 'is the result an ordinary word?'],
            },
          ],
        },
        interaction: { type: 'choice', choices: built.choices, columns: 2 },
        answer: { type: 'choice', correct: built.correctId },
        hints: pal
          ? ['Compare the first letter with the last, then the second with the second-to-last.', 'Every pair has to match, all the way to the middle.', 'Matching outer letters alone is not enough.']
          : ['Write each word backwards, letter by letter.', 'Check whether the result is an ordinary word.', 'A word that reads the same both ways does not count — it must be a different word.'],
        explanation: {
          answer: `${up(ans)}.`,
          rule: pal ? 'A palindrome reads the same in both directions.' : 'Reversing the letters must give a different real word.',
          steps: [
            pal ? `${up(ans)} backwards is ${up(reverse(ans))} — the same.` : `${up(ans)} backwards is ${up(reverse(ans))}, also a word.`,
            ...picks.map((x) => `${x.text} backwards is ${up(reverse(x.key))}.`),
          ],
          alternatives: built.alternatives,
          skills,
        },
        metrics: { rules: 1, steps: 4, choices: 4 },
        fingerprint: { structure: `words|${mode}|len${ans.length}`, features: [`answer:${ans}`], detail: ans },
        hidden: { mode } satisfies WordsHidden,
      };
    }

    // hidden: one short word inside all three longer ones
    const len = difficulty === 4 ? 4 : rng.pick([3, 4]);
    const shorts = showableWords(len);
    const longs = longWords(6, 10);
    for (let tries = 0; tries < 120; tries++) {
      const t = rng.pick(shorts);
      const hosts = longs.filter((x) => x.includes(t) && !x.startsWith(t) && x !== t + 's');
      if (hosts.length < 3) continue;
      const three = rng.sample(hosts, 3);
      // no other showable short word (3–4 letters) hides in all three
      const rivals = [...showableWords(3), ...showableWords(4)].filter((x) => x !== t && three.every((h) => h.includes(x)));
      if (rivals.length) continue;
      const partial = rng.shuffle([...showableWords(len), ...showableWords(len === 3 ? 4 : 3)].filter((x) => x !== t && three.filter((h) => h.includes(x)).length === 2));
      const once = rng.shuffle(showableWords(len).filter((x) => x !== t && three.filter((h) => h.includes(x)).length === 1));
      const picks = [...partial.slice(0, 2), ...once].slice(0, 3);
      if (picks.length < 3) continue;
      const where = (x: string) => three.filter((h) => h.includes(x)).map(up);
      const built = buildChoices(
        { key: t, text: up(t) },
        picks.map((x) => ({
          key: x,
          text: up(x),
          reason: `${up(x)} hides in ${where(x).join(' and ')}, but not in ${three
            .filter((h) => !h.includes(x))
            .map(up)
            .join(' or ')}.`,
        })),
        rng,
      );
      return {
        title: variant(w, ['Hidden word', 'Words within words', 'Find the stowaway']),
        prompt: variant(w, [
          `Which word hides, letters together and in order, inside all three of ${three.map(up).join(', ')}?`,
          `One short word is tucked inside each of ${three.map(up).join(', ')}. Which?`,
          `Find the word hidden in every one of these: ${three.map(up).join(', ')}.`,
        ]),
        display: { blocks: [{ type: 'list' as const, items: three.map(up) }] },
        interaction: { type: 'choice', choices: built.choices, columns: 2 },
        answer: { type: 'choice', correct: built.correctId },
        hints: ['Look for a run of letters that appears in all three words.', 'The hidden word never starts any of them.', 'Check every option against every word, not just one or two.'],
        explanation: {
          answer: `${up(t)}.`,
          rule: 'The hidden word must appear, letters together and in order, inside every one of the three words.',
          steps: three.map((h) => {
            const i = h.indexOf(t);
            return `${up(h.slice(0, i))}[${up(t)}]${up(h.slice(i + t.length))}`;
          }),
          alternatives: built.alternatives,
          skills,
        },
        metrics: { rules: 1, steps: 3, choices: 4 },
        fingerprint: { structure: `words|hidden|len${len}|${three.some((h) => h.endsWith(t)) ? 'at-end' : 'inside'}`, features: [`answer:${t}`], detail: three.join('/') },
        hidden: { mode: 'hidden', hosts: three } satisfies WordsHidden,
      };
    }
    reject('no hidden word found');
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as WordsHidden;
    const correctText =
      p.interaction.type === 'choice' && p.answer.type === 'choice'
        ? p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text!.toLowerCase()
        : p.answer.type === 'text'
          ? p.answer.canonical.toLowerCase()
          : '';
    if (h.mode === 'square' || h.mode === 'pair') {
      // plain loops over the word list, no prefix index
      const rows = h.rows!;
      const n = rows.length;
      const [k, l] = h.missing!;
      const words = wordsOf(n);
      const fitsRow = (m: number, x: string, skip: number[]) => [...x].every((c, j) => skip.includes(j) || c === rows[j][m]);
      if (h.mode === 'square') {
        const found = words.filter((x) => fitsRow(k, x, [k]));
        if (found.length !== 1) return [`${found.length} words complete the square`];
        if (found[0] !== correctText) return [`the search finds ${found[0]}`];
        return [];
      }
      const found: string[] = [];
      for (const x of words) if (fitsRow(k, x, [k, l])) for (const y of words) if (fitsRow(l, y, [k, l]) && x[l] === y[k]) found.push(`${x} and ${y}`);
      if (found.length !== 1) return [`${found.length} pairs complete the square`];
      if (found[0] !== correctText) return [`the search finds ${found[0]}`];
      return [];
    }
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') return ['wrong interaction'];
    for (const c of p.interaction.choices) {
      const x = c.text!.toLowerCase();
      const ok = h.mode === 'palindrome' ? x === reverse(x) : h.mode === 'reverse' ? x !== reverse(x) && isWordHere(reverse(x)) : h.hosts!.every((hh) => hh.includes(x));
      if (ok !== (c.id === p.answer.correct)) return [`option ${c.text} is ${ok ? 'right' : 'wrong'}`];
    }
    return [];
  },
};
