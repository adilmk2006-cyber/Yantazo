/**
 * Wordplay generators.
 *
 *  - "What am I?" riddles live in ./whatami (attribute table in content/things).
 *  - Letter riddles ("my first is in CAT but not in CAR"). Each position is
 *    pinned to exactly one letter by set difference, so the answer is fully
 *    determined regardless of dictionary coverage.
 *  - Category anagrams, rejected if another word in the category uses the
 *    same letters.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Puzzle } from '../../types';
import { capitalize, ORDINAL_WORDS, reject } from '../../util';
import { ANAGRAM_CATEGORIES, CLUE_WORDS, LETTER_ANSWERS } from '../../content/wordlists';
import { variant, wording } from '../../wording';

export { riddleWhatAmI } from './whatami';

/* ------------------------------------------------------------------ */
/* Letter riddles                                                       */
/* ------------------------------------------------------------------ */

const letterSet = (w: string) => new Set(w.split(''));

const maskOf = (w: string) => w.split('').reduce((m, c) => m | (1 << (c.charCodeAt(0) - 97)), 0);
const CLUE_MASKS = CLUE_WORDS.map(maskOf);
const PAIR_CACHE = new Map<string, [string, string][]>();

/** Pairs (in, out) where letters(in) − letters(out) = {x}; computed with bit masks and cached per letter. */
function pairsFor(x: string, exclude: string): [string, string][] {
  let all = PAIR_CACHE.get(x);
  if (!all) {
    all = [];
    const bit = 1 << (x.charCodeAt(0) - 97);
    for (let i = 0; i < CLUE_WORDS.length; i++) {
      if (!(CLUE_MASKS[i] & bit) || CLUE_WORDS[i].length > 5) continue;
      const rest = CLUE_MASKS[i] & ~bit;
      for (let j = 0; j < CLUE_WORDS.length; j++) {
        if (i === j || CLUE_MASKS[j] & bit) continue;
        if ((CLUE_MASKS[j] & rest) === rest) all.push([CLUE_WORDS[i], CLUE_WORDS[j]]);
      }
    }
    PAIR_CACHE.set(x, all);
  }
  return all.filter(([a, b]) => a !== exclude && b !== exclude);
}

export function solveLetterClues(pairs: [string, string][]): string[] {
  // each position: letters in A but not B
  return pairs.map(([a, b]) => [...letterSet(a)].filter((c) => !letterSet(b).has(c)).join(''));
}

interface LetterHidden {
  word: string;
  pairs: [string, string][];
  [k: string]: unknown;
}

export const riddleLetters: GeneratorDef = {
  id: 'riddle.letters',
  category: 'riddle',
  // v2: varied titles and prompts (E10).
  version: 2,
  family: 'Letter riddles',
  description: '“My first is in … but not in …” riddles with a provably unique answer.',
  weight: 0.9,
  candidates: 4,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const pool = LETTER_ANSWERS.filter(([w]) => (difficulty <= 2 ? w.length <= 5 : w.length >= 5));
    const [word, def] = rng.pick(pool);
    const pairs: [string, string][] = [];
    for (const ch of word) {
      const options = pairsFor(ch, word);
      if (!options.length) reject(`no clue pair for ${ch}`);
      // harder tiers prefer longer, less obvious clue words
      const sorted = options.filter(([a]) => (difficulty >= 3 ? a.length >= 4 : true));
      pairs.push(rng.pick(sorted.length ? sorted : options));
    }
    const solved = solveLetterClues(pairs);
    if (solved.some((s) => s.length !== 1) || solved.join('') !== word) reject('clue letters not unique');
    const lines = pairs.map(([a, b], i) => `My ${ORDINAL_WORDS[i]} is in ${a.toUpperCase()} but not in ${b.toUpperCase()}.`);
    const others = rng.shuffle(LETTER_ANSWERS.filter(([w]) => w !== word && w.length === word.length)).slice(0, 3);
    while (others.length < 3) {
      const extra = rng.pick(LETTER_ANSWERS);
      if (extra[0] !== word && !others.includes(extra)) others.push(extra);
    }
    const built = buildChoices(
      { key: word, text: word.toUpperCase() },
      others.map(([w]) => {
        const i = w.split('').findIndex((c, k) => c !== word[k]);
        const reason =
          i < 0 || i >= pairs.length
            ? `${w.toUpperCase()} has a different number of letters.`
            : `Its ${ORDINAL_WORDS[i]} letter, ${w[i].toUpperCase()}, ${pairs[i][0].includes(w[i]) ? `also appears in ${pairs[i][1].toUpperCase()}` : `is not in ${pairs[i][0].toUpperCase()}`}.`;
        return { key: w, text: w.toUpperCase(), reason };
      }),
      rng,
    );
    return {
      title: variant(w, ['Letter riddle', 'My first is in…', 'Letter by letter']),
      prompt: variant(w, ['Each line gives one letter of a hidden word, in order. Find the word.', 'Every line pins down one letter of a hidden word, in order. What is the word?']),
      display: { blocks: [{ type: 'list', items: [...lines, `My whole is ${def}.`] }] },
      interaction: { type: 'text', placeholder: 'The word', fallback: built.choices },
      answer: { type: 'text', canonical: word, accepted: [word], fallbackCorrect: built.correctId },
      hints: [
        'For each line, cross out everything the two clue words share — exactly one character survives.',
        `The word has ${word.length} letters; work through the lines one at a time.`,
        `It ends with ${word[word.length - 1].toUpperCase()}.`,
      ],
      explanation: {
        answer: `${word.toUpperCase()} — ${def}.`,
        rule: 'Each line leaves exactly one letter after removing the letters shared by both words.',
        steps: pairs.map(([a, b], i) => `${capitalize(ORDINAL_WORDS[i])}: ${a.toUpperCase()} minus the letters of ${b.toUpperCase()} leaves ${word[i].toUpperCase()}.`),
        alternatives: built.alternatives,
        skills: ['verbal reasoning', 'deduction'],
      },
      metrics: { rules: word.length, steps: word.length, choices: 4 },
      fingerprint: { structure: `letters|${word.length}`, features: [`len:${word.length}`, 'word:letters'], detail: `${word}|${pairs.map((p) => p.join('/')).join(',')}` },
      hidden: { word, pairs } satisfies LetterHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as LetterHidden;
    const s = solveLetterClues(h.pairs);
    if (s.some((x) => x.length !== 1) || s.join('') !== h.word) return ['letters not uniquely determined'];
    return [];
  },
};

/* ------------------------------------------------------------------ */
/* Category anagrams                                                    */
/* ------------------------------------------------------------------ */

const sortLetters = (w: string) => w.split('').sort().join('');

interface AnaHidden {
  word: string;
  category: string;
  scramble: string;
  [k: string]: unknown;
}

export const riddleAnagram: GeneratorDef = {
  id: 'riddle.anagram',
  category: 'riddle',
  // v2: varied titles and prompts (E10).
  version: 2,
  family: 'Anagrams',
  description: 'Unscramble a word from a named category (checked against the whole category).',
  weight: 0.8,
  candidates: 5,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const catKey = rng.pick(Object.keys(ANAGRAM_CATEGORIES));
    const cat = ANAGRAM_CATEGORIES[catKey];
    const [lo, hi] = difficulty === 1 ? [4, 5] : difficulty === 2 ? [5, 6] : difficulty === 3 ? [6, 7] : [8, 11];
    const pool = cat.words.filter((w) => w.length >= lo && w.length <= hi);
    if (!pool.length) reject('no words of that length');
    const word = rng.pick(pool);
    const clash = cat.words.filter((w) => w !== word && sortLetters(w) === sortLetters(word));
    if (clash.length) reject('another category word uses the same letters');
    let scramble = word;
    for (let t = 0; t < 20 && (scramble === word || scramble.slice(0, 2) === word.slice(0, 2)); t++) scramble = rng.shuffle(word.split('')).join('');
    if (scramble === word) reject('could not scramble');
    const others = rng.shuffle(cat.words.filter((w) => w !== word && Math.abs(w.length - word.length) <= 1)).slice(0, 3);
    if (others.length < 3) reject('not enough options');
    const built = buildChoices(
      { key: word, text: capitalize(word) },
      others.map((w) => {
        const need = w.split('').find((c) => w.split('').filter((x) => x === c).length > scramble.split('').filter((x) => x === c).length);
        return {
          key: w,
          text: capitalize(w),
          reason: need
            ? `${capitalize(w)} needs ${need.toUpperCase()}${scramble.includes(need) ? ' more times than' : ', which is not in'} the jumble.`
            : `${capitalize(w)} uses a different number of letters.`,
        };
      }),
      rng,
    );
    const mid = Math.floor(word.length / 2);
    return {
      title: variant(w, ['Anagram', 'Jumbled letters', 'Unscramble']),
      prompt: variant(w, [`Rearrange the letters to spell ${cat.label}.`, `Unscramble these letters to find ${cat.label}.`]),
      display: { blocks: [{ type: 'visual', visual: { kind: 'tokens', tokens: scramble.toUpperCase().split(''), style: 'letter' }, size: 'md' }] },
      interaction: { type: 'text', placeholder: 'Unscrambled word', fallback: built.choices },
      answer: { type: 'text', canonical: word, accepted: [word], fallbackCorrect: built.correctId },
      hints: [`It has ${word.length} letters and starts with ${word[0].toUpperCase()}.`, `It ends with ${word[word.length - 1].toUpperCase()}.`, `Letter ${mid + 1} is ${word[mid].toUpperCase()}.`],
      explanation: {
        answer: `${word.toUpperCase()}`,
        rule: `${scramble.toUpperCase()} rearranges to ${word.toUpperCase()}.`,
        steps: [`${scramble.toUpperCase()} → ${word.toUpperCase()}.`, `No other ${cat.label.replace(/^an? /, '')} in the game's word list uses exactly these letters.`],
        alternatives: built.alternatives,
        skills: ['verbal reasoning', 'pattern recognition'],
      },
      metrics: { rules: 1, steps: Math.ceil(word.length / 3), choices: 4 },
      fingerprint: { structure: `anagram|${catKey}|${word.length > 7 ? 'long' : word.length > 5 ? 'mid' : 'short'}`, features: [`cat:${catKey}`, `len:${word.length}`], detail: `${word}|${scramble}` },
      hidden: { word, category: catKey, scramble } satisfies AnaHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as AnaHidden;
    const cat = ANAGRAM_CATEGORIES[h.category];
    const fits = cat.words.filter((w) => sortLetters(w) === sortLetters(h.scramble));
    if (fits.length !== 1 || fits[0] !== h.word) return ['anagram not unique in its category'];
    return [];
  },
};
