/**
 * W7 — Ciphers (Curiosity Wing, Codes & Ciphers).
 *
 * A short original message (dealt from a shuffled deck, or composed from a
 * template) is encoded, and the player decodes it on a workbench: a letter
 * table under the code text, a frequency chart, and a shift dial for
 * Caesar codes — or types the message. Modes by tier:
 *   1  Caesar with the shift stated (as a number, backwards, as "A is
 *      written D", or ROT13);
 *   2  Caesar with an unknown shift; number codes (A = 1 … Z = 26) whose
 *      dashes were lost, so each block must be split;
 *   3  keyword substitution and symbol substitution with a few letters
 *      given; "mirror alphabet or Caesar shift?" (Atbash);
 *   4  Vigenère with the key length stated; rail fence.
 * Every puzzle has exactly one reading in which every word is in the shared
 * dictionary, checked by trying every key (all shifts, all splits, all keys
 * up to the stated length, all rail counts) or, for substitutions, by a
 * pattern solver that counts every consistent decryption given the shown
 * letters. Substitution givens are chosen so that the whole message follows
 * by forced steps ("only one common word fits"), which the explanation
 * narrates.
 */
import type { GeneratorDef } from '../../generator';
import type { CipherVisual, Difficulty, MappingInteraction, Puzzle, PuzzleDraft, Skill, Visual } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import { composeMessage, MESSAGES } from '../../content/messages';
import { GLYPHS, GLYPH_BY_ID } from '../../codes/glyphs';
import type { SymbolWord } from '../../codes/cipher';
import {
  ALPHABET,
  atbash,
  atbashReads,
  caesar,
  caesarReadings,
  countSubstitutions,
  forcedChain,
  isDictWord,
  keywordAlphabet,
  numberReadings,
  numberWord,
  patternOf,
  railDecrypt,
  railEncrypt,
  railOf,
  railReadings,
  splitNumbers,
  vigenere,
  vigenereReadings,
  wordsOf,
} from '../../codes/cipher';

type Mode = 'caesar-known' | 'caesar' | 'numbers' | 'mirror' | 'keyword' | 'symbols' | 'vigenere' | 'rails';
type KnownStyle = 'forward' | 'back' | 'crib' | 'rot13';

interface CipherHidden {
  mode: Mode;
  plain: string;
  /** Forward shift (plain → code) for Caesar modes. */
  shift?: number;
  style?: KnownStyle;
  mirror?: boolean;
  keyword?: string;
  /** Plain letter → glyph id (symbol mode). */
  glyphOf?: Record<string, string>;
  key?: string;
  rails?: number;
  given?: Record<string, string>;
  [k: string]: unknown;
}

const PROC_SLOTS = 12;
const letterCount = (m: string) => m.replace(/ /g, '').length;

/** Messages that suit a tier: short at tier 1, longer where a code needs more material. */
function poolFor(d: Difficulty): readonly string[] {
  const words = (m: string) => m.split(' ').length;
  if (d === 1) return MESSAGES.filter((m) => words(m) <= 6 && letterCount(m) <= 26);
  if (d === 2) return MESSAGES.filter((m) => words(m) >= 4 && letterCount(m) >= 16 && letterCount(m) <= 34);
  if (d === 3) return MESSAGES.filter((m) => words(m) >= 5 && letterCount(m) >= 22);
  return MESSAGES.filter((m) => words(m) >= 4 && letterCount(m) >= 18 && letterCount(m) <= 34);
}

const KEYWORDS = ['ZEBRA', 'CASTLE', 'GARDEN', 'PLANET', 'MONKEY', 'WINTER', 'DRAGON', 'FOREST', 'CANDLE', 'JUNGLE', 'SILVER', 'ORANGE', 'TIGER', 'PUZZLE', 'MARBLE', 'LANTERN', 'VELVET', 'COMPASS', 'BISCUIT', 'HONEY', 'QUIET', 'WALRUS', 'PICKLE', 'THUNDER'];
const KEYS: Record<number, string[]> = {
  2: ['OX', 'GO', 'UP', 'ON', 'WE', 'ME', 'BY', 'SO', 'NO', 'HE', 'IT', 'US'],
  3: ['SUN', 'KEY', 'OWL', 'ICE', 'FOX', 'SKY', 'BOX', 'INK', 'FOG', 'WEB', 'JOY', 'ELM', 'TEN', 'RED', 'SPY', 'NUT'],
  4: ['MOON', 'STOP', 'LOCK', 'BELL', 'WOLF', 'GOLD', 'RUBY', 'JUDO', 'SNOW', 'WIND', 'FIRE', 'KITE', 'COIN', 'MINT', 'TOYS', 'LIME'],
};

const quote = (s: string) => `“${s}”`;
const listText = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const glyphName = (id: string) => GLYPH_BY_ID.get(id)?.name ?? id;

/** How a cipher word is spoken in text: letters as they are, glyphs by name. */
function wordText(w: SymbolWord, glyphs: boolean): string {
  return glyphs ? `(${w.map(glyphName).join(', ')})` : quote(w.join(''));
}

/** "T?E" with the letters known before a step; notes repeated unknown symbols. */
function shapeText(w: SymbolWord, known: ReadonlyMap<string, string>): string {
  const shape = w.map((s) => known.get(s) ?? '?').join('');
  const groups = new Map<string, number[]>();
  w.forEach((s, i) => {
    if (!known.has(s)) groups.set(s, [...(groups.get(s) ?? []), i + 1]);
  });
  const same = [...groups.values()].filter((g) => g.length > 1).map((g) => `letters ${listText(g.map(String))} the same`);
  return `${shape}${same.length ? ` (${same.join('; ')})` : ''}`;
}

function mappingFor(words: SymbolWord[]): string[] {
  const seen: string[] = [];
  for (const w of words) for (const s of w) if (!seen.includes(s)) seen.push(s);
  return seen;
}

/** Add given letters until the whole message follows by forced steps; null if that needs too many. */
function chooseGivens(words: SymbolWord[], sol: ReadonlyMap<string, string>, rng: Rng, maxGivens: number): Record<string, string> | null {
  const given: Record<string, string> = {};
  const freq = new Map<string, number>();
  for (const w of words) for (const s of w) freq.set(s, (freq.get(s) ?? 0) + 1);
  for (let round = 0; round <= maxGivens; round++) {
    const chain = forcedChain(words, given);
    if (chain.complete) return given;
    if (round === maxGivens) return null;
    const undecided = [...freq.keys()].filter((s) => !chain.map.has(s));
    // try the commonest undecided symbols (a little shuffled) and keep the one that unlocks the most
    const tries = rng.shuffle(undecided).sort((a, b) => freq.get(b)! - freq.get(a)!).slice(0, 7);
    let best: { s: string; score: number } | null = null;
    for (const s of tries) {
      const c = forcedChain(words, { ...given, [s]: sol.get(s)! });
      const score = c.map.size + (c.complete ? 100 : 0);
      if (!best || score > best.score) best = { s, score };
    }
    given[best!.s] = sol.get(best!.s)!;
  }
  return null;
}

/** Narrate the forced chain: given letters, then each forced word (long chains are summarised). */
function chainSteps(words: SymbolWord[], given: Record<string, string>, glyphs: boolean): { steps: string[]; first: string } {
  const chain = forcedChain(words, given);
  const known = new Map(Object.entries(given));
  const sym = (s: string) => (glyphs ? glyphName(s) : s);
  const lines: string[] = [`Given: ${listText(Object.entries(given).map(([s, l]) => `${sym(s)} = ${l}`))}.`];
  let first = '';
  chain.steps.forEach((st, k) => {
    const w = words[st.word];
    const shape = shapeText(w, known);
    const line = `${wordText(w, glyphs)} must be ${st.plain}: it is the only common word that fits ${shape} with the letters still free.`;
    if (k === 0) first = `${wordText(w, glyphs)} can only be one word: find the only common word that fits ${shape}.`;
    if (k < 6) lines.push(line);
    for (const s of st.newSymbols) known.set(s, st.plain[w.indexOf(s)]);
  });
  if (chain.steps.length > 6) {
    const rest = chain.steps.slice(6).map((st) => `${wordText(words[st.word], glyphs)} = ${st.plain}`);
    lines.push(`The rest follows the same way, one forced word at a time: ${listText(rest)}.`);
  }
  return { steps: lines, first };
}

function cipherVisual(words: SymbolWord[], decode: (s: string, pos: number) => string, opts: { glyphs?: boolean; given?: Record<string, string>; key?: (pos: number) => string } = {}): CipherVisual {
  let pos = 0;
  return {
    kind: 'cipher',
    glyphs: opts.glyphs || undefined,
    words: words.map((w) =>
      w.map((s) => {
        const cell = { sym: s, out: decode(s, pos), key: opts.key?.(pos), given: opts.given && s in opts.given ? true : undefined };
        pos++;
        return cell;
      }),
    ),
  };
}

interface Built {
  mode: Mode;
  hidden: CipherHidden;
  setup: string[];
  /** Big code text for text-only modes. */
  codeText?: string;
  interaction: PuzzleDraft['interaction'];
  /** Table answer (mapping modes). */
  solution?: Record<string, string>;
  answerNote: string;
  rule: string;
  steps: string[];
  hints: [string, string, string];
  answerVisual?: Visual;
  structure: string;
  titles: string[];
}

function textAnswer(plain: string) {
  return { canonical: plain, accepted: [plain, plain.replace(/ /g, '')] };
}

function letterMapping(words: SymbolWord[], opts: { given?: Record<string, string>; glyphs?: boolean; dial?: number }): MappingInteraction {
  return {
    type: 'mapping',
    from: mappingFor(words),
    to: [...ALPHABET],
    given: opts.given && Object.keys(opts.given).length ? opts.given : undefined,
    distinct: true,
    acceptsText: { placeholder: 'Type the decoded message' },
    bench: { words: words.map((w) => [...w]), glyphs: opts.glyphs || undefined, dial: opts.dial !== undefined ? { start: opts.dial } : undefined },
  };
}

function decodeWords(cipher: string, f: (w: string) => string): string {
  return cipher
    .split(' ')
    .map((w) => `${w} → ${f(w)}`)
    .join(', ');
}

// ---------- the modes ----------

function caesarKnown(plain: string, rng: Rng): Built {
  const style = rng.weighted<KnownStyle>(['forward', 'back', 'crib', 'rot13'], [3, 2, 3, 1]);
  const k = style === 'rot13' ? 13 : style === 'back' ? 26 - rng.int(1, 6) : style === 'crib' ? rng.int(2, 12) : rng.int(1, 6);
  const cipher = caesar(plain, k);
  const readings = caesarReadings(cipher);
  if (readings.length !== 1 || readings[0] !== k) reject('another shift also reads');
  const back = 26 - k;
  const setup =
    style === 'forward'
      ? `Every letter was replaced by the letter ${k} place${k === 1 ? '' : 's'} later in the alphabet (after Z comes A again).`
      : style === 'back'
        ? `Every letter was replaced by the letter ${back} place${back === 1 ? '' : 's'} earlier in the alphabet (before A comes Z).`
        : style === 'crib'
          ? `In this code A is written as ${ALPHABET[k]}, B as ${ALPHABET[k + 1]}, C as ${ALPHABET[(k + 2) % 26]}, and so on round the alphabet.`
          : 'Every letter was swapped with the letter 13 places away: A ↔ N, B ↔ O, C ↔ P, and so on (ROT13).';
  const words = wordsOf(cipher).map((w) => [...w]);
  const solution = Object.fromEntries(mappingFor(words).map((s) => [s, caesar(s, -k)]));
  const undo = style === 'back' ? `${back} place${back === 1 ? '' : 's'} forward` : `${k} place${k === 1 ? '' : 's'} back`;
  const firstWord = cipher.split(' ')[0];
  return {
    mode: 'caesar-known',
    hidden: { mode: 'caesar-known', plain, shift: k, style },
    setup: [setup],
    interaction: letterMapping(words, { dial: 0 }),
    solution,
    answerNote: '',
    rule: `A Caesar code moves every letter the same distance along the alphabet, wrapping from Z back to A. To decode, move every letter the same distance the other way: here ${undo}${style === 'rot13' ? ' (13 back is the same as 13 forward)' : ''}.`,
    steps: [`Decode by moving each letter ${undo}: ${ALPHABET[k]} → A, ${ALPHABET[(k + 1) % 26]} → B, ${ALPHABET[(k + 2) % 26]} → C, …`, `Word by word: ${decodeWords(cipher, (w) => caesar(w, -k))}.`],
    hints: [
      `Undo the code: move every letter ${undo}.`,
      'Turn the dial so the code letters sit under their real letters, then read each one off.',
      `Start with the first word, ${quote(firstWord)}: decode it letter by letter.`,
    ],
    answerVisual: cipherVisual(words, (s) => caesar(s, -k)),
    structure: `caesar-known|${style}`,
    titles: ['A shifted note', 'Caesar’s note', 'Letters on the move'],
  };
}

function caesarUnknown(plain: string, rng: Rng): Built {
  const k = rng.int(1, 25);
  const cipher = caesar(plain, k);
  const readings = caesarReadings(cipher);
  if (readings.length !== 1 || readings[0] !== k) reject('another shift also reads');
  const words = wordsOf(cipher).map((w) => [...w]);
  const solution = Object.fromEntries(mappingFor(words).map((s) => [s, caesar(s, -k)]));
  const plainWords = plain.split(' ');
  const cipherWords = cipher.split(' ');
  const one = plainWords.findIndex((w) => w.length === 1);
  const the = plainWords.indexOf('THE');
  const freq = new Map<string, number>();
  for (const c of cipher.replace(/ /g, '')) freq.set(c, (freq.get(c) ?? 0) + 1);
  const top = [...freq].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  const entry = one >= 0 ? 'one-letter' : the >= 0 ? 'the' : 'frequency';
  const way =
    entry === 'one-letter'
      ? `The one-letter word ${quote(cipherWords[one])} can only be A or I; ${quote(cipherWords[one])} → ${plainWords[one]} means a shift of ${k}.`
      : entry === 'the'
        ? `The three-letter word ${quote(cipherWords[the])} is a good guess for THE, the commonest English word; that needs a shift of ${k}.`
        : `The commonest code letter is ${top[0]} (${top[1]} times); trying it as E, T or A, then every shift in turn, only a shift of ${k} makes words.`;
  return {
    mode: 'caesar',
    hidden: { mode: 'caesar', plain, shift: k },
    setup: ['Every letter was moved the same number of places along the alphabet (after Z comes A again) — but nobody wrote down how many.'],
    interaction: letterMapping(words, { dial: 0 }),
    solution,
    answerNote: ` (every letter had moved ${k} place${k === 1 ? '' : 's'} forward)`,
    rule: 'A Caesar code has only 26 possible shifts, so it can always be cracked by finding the one shift that turns every word into a real word. Short words and common letters show where to start.',
    steps: [way, `Moving every letter ${k} place${k === 1 ? '' : 's'} back: ${decodeWords(cipher, (w) => caesar(w, -k))}.`, `Every one of the other 25 shifts leaves at least one word that is not a word, so this reading is the only one.`],
    hints: [
      'Every letter moved by the same amount. Find that amount and the rest follows.',
      one >= 0 ? 'A one-letter word can only be A or I.' : the >= 0 ? 'The commonest three-letter word in English is THE.' : 'In English the commonest letters are E, T and A.',
      one >= 0 ? `Try ${quote(cipherWords[one])} as A and as I: which one makes the other words real?` : the >= 0 ? `Try reading ${quote(cipherWords[the])} as THE.` : `The code letter ${top[0]} appears most often: try it as E.`,
    ],
    answerVisual: cipherVisual(words, (s) => caesar(s, -k)),
    structure: `caesar|${entry}`,
    titles: ['Unknown shift', 'Turn the dial', 'Which shift?'],
  };
}

function numbersMode(plain: string): Built {
  const blocks = plain.split(' ').map(numberWord);
  const code = blocks.join(' ');
  const readings = numberReadings(code);
  if (readings.some((r) => r.length !== 1)) reject('a number block splits into two words');
  const splits = blocks.map((b) => splitNumbers(b));
  const plainWords = plain.split(' ');
  const parts = (w: string) => [...w].map((c) => String(c.charCodeAt(0) - 64));
  const trickiest = splits.map((s, i) => ({ i, n: s.length })).sort((a, b) => b.n - a.n || a.i - b.i)[0];
  const lines = plainWords.map((w, i) => {
    const others = splits[i].length - 1;
    return `${blocks[i]} → ${parts(w).join('·')} = ${w}${others ? ` (the other ${others} way${others === 1 ? '' : 's'} to split it make${others === 1 ? 's' : ''} no word)` : ' (the only way to split it)'}`;
  });
  return {
    mode: 'numbers',
    hidden: { mode: 'numbers', plain },
    setup: ['Each letter was written as its place in the alphabet (A = 1, B = 2, … Z = 26), but the dashes between the numbers were lost. The gaps between words survived.'],
    codeText: blocks.join('  ·  '),
    interaction: { type: 'text', placeholder: 'Type the decoded message' },
    answerNote: '',
    rule: 'Each block has to be cut into numbers from 1 to 26. A 0 cannot stand alone (so 10 and 20 stay together), and anything above 26 must be split, but many blocks still split several ways: only one of them spells a word.',
    steps: lines.length > 9 ? [...lines.slice(0, 8), `…and the rest the same way: ${listText(plainWords.slice(8))}.`] : lines,
    hints: [
      'A = 1, B = 2, … Z = 26. The puzzle is where to cut each block.',
      'A 0 cannot stand alone, so 10 and 20 always go together; and no letter is above 26.',
      `The block ${blocks[trickiest.i]} can be cut ${splits[trickiest.i].length} ways — try each and see which one spells a word.`,
    ],
    structure: `numbers|${splits.reduce((n, s) => n + s.length, 0) > plainWords.length * 3 ? 'many-splits' : 'few-splits'}`,
    titles: ['Lost dashes', 'Number code', 'Run together'],
  };
}

function mirrorMode(plain: string, rng: Rng): Built {
  const mirror = rng.chance(0.5);
  const k = mirror ? 0 : rng.int(1, 25);
  const cipher = mirror ? atbash(plain) : caesar(plain, k);
  const shifts = caesarReadings(cipher);
  const readsMirror = atbashReads(cipher);
  if (shifts.length + (readsMirror ? 1 : 0) !== 1) reject('more than one code reads');
  if (mirror ? !readsMirror : shifts[0] !== k) reject('the intended code does not read');
  const words = wordsOf(cipher).map((w) => [...w]);
  const dec = (s: string) => (mirror ? atbash(s) : caesar(s, -k));
  const solution = Object.fromEntries(mappingFor(words).map((s) => [s, dec(s)]));
  const w0 = cipher.split(' ').sort((a, b) => b.length - a.length)[0];
  const other = mirror
    ? 'No Caesar shift does that: every one of the 26 leaves a word that is not a word.'
    : `The mirror alphabet turns ${quote(w0)} into ${quote(atbash(w0))}, which is no word, and no other shift makes every word real either.`;
  return {
    mode: 'mirror',
    hidden: { mode: 'mirror', plain, mirror, shift: mirror ? undefined : k },
    setup: [
      'This message uses one of two old codes:',
      'the mirror alphabet (Atbash), which swaps A ↔ Z, B ↔ Y, C ↔ X and so on',
      'a Caesar shift, which moves every letter the same number of places along the alphabet',
    ],
    interaction: letterMapping(words, { dial: 0 }),
    solution,
    answerNote: mirror ? ' (the mirror alphabet)' : ` (a Caesar shift: every letter had moved ${k} place${k === 1 ? '' : 's'} forward)`,
    rule: 'Both codes swap each letter for one fixed partner, so the word shapes stay the same; test each code on a long word. The mirror alphabet is its own undo: decoding swaps the letters back the same way.',
    steps: [
      mirror ? `The mirror alphabet turns ${quote(w0)} into ${quote(atbash(w0))} — a real word.` : `A shift of ${k} back turns ${quote(w0)} into ${quote(caesar(w0, -k))} — a real word.`,
      other,
      `Decoding every word: ${decodeWords(cipher, dec)}.`,
    ],
    hints: [
      'Test the mirror alphabet first: A ↔ Z, B ↔ Y, C ↔ X, D ↔ W, E ↔ V …',
      'If the mirror gives nonsense, it is a Caesar shift: turn the dial until a word appears.',
      `Try both codes on the longest word, ${quote(w0)}.`,
    ],
    answerVisual: cipherVisual(words, dec),
    structure: `mirror|${mirror ? 'atbash' : 'shift'}`,
    titles: ['Mirror or shift?', 'Two old codes', 'Which code?'],
  };
}

function substitution(plain: string, rng: Rng, glyphMode: boolean): Built {
  const keyword = glyphMode ? undefined : rng.pick(KEYWORDS);
  const glyphOrder = glyphMode ? rng.shuffle(GLYPHS.map((g) => g.id)) : [];
  const alpha = keyword ? keywordAlphabet(keyword) : '';
  const enc = (c: string) => (glyphMode ? glyphOrder[c.charCodeAt(0) - 65] : alpha[c.charCodeAt(0) - 65]);
  const words: SymbolWord[] = plain.split(' ').map((w) => [...w].map(enc));
  const sol = new Map<string, string>();
  plain
    .replace(/ /g, '')
    .split('')
    .forEach((c) => sol.set(enc(c), c));
  const distinct = sol.size;
  const given = chooseGivens(words, sol, rng, Math.max(2, Math.ceil(distinct * 0.35)));
  if (!given) reject('needs too many given letters');
  const count = countSubstitutions(words, given);
  if (count.count !== 1) reject('the pattern solver finds more than one reading');
  const narration = chainSteps(words, given, glyphMode);
  const solution = Object.fromEntries(sol);
  const givenText = listText(Object.entries(given).map(([s, l]) => `${glyphMode ? `the ${glyphName(s)}` : s} stands for ${l}`));
  const nGiven = Object.keys(given).length;
  return {
    mode: glyphMode ? 'symbols' : 'keyword',
    hidden: { mode: glyphMode ? 'symbols' : 'keyword', plain, keyword, glyphOf: glyphMode ? Object.fromEntries([...ALPHABET].map((c) => [c, enc(c)])) : undefined, given },
    setup: glyphMode
      ? ['Each letter of the message was replaced by a symbol: the same letter always gets the same symbol, and different letters get different symbols.', `You are told that ${givenText}.`]
      : [
          'Each letter was swapped for another using a code alphabet: a secret keyword (repeated letters dropped), then the rest of the alphabet in order. The same letter always becomes the same code letter.',
          `You are told that ${givenText}.`,
        ],
    interaction: letterMapping(words, { given, glyphs: glyphMode }),
    solution,
    answerNote: keyword ? ` (the keyword was ${keyword})` : '',
    rule: `In a substitution code the shape of each word survives: its length and which of its letters repeat. Together with the given letters, that leaves one common word at a time that fits.${keyword ? ` The code alphabet came from the keyword ${keyword}: ${alpha} stands for ABCDEFGHIJKLMNOPQRSTUVWXYZ.` : ''}`,
    steps: narration.steps,
    hints: [
      `Each ${glyphMode ? 'symbol' : 'code letter'} always stands for the same letter, and no two ${glyphMode ? 'symbols' : 'code letters'} share one.`,
      `Start where the given letters leave only one possible word, and watch for repeats: a repeated ${glyphMode ? 'symbol' : 'code letter'} is a repeated letter.`,
      narration.first,
    ],
    answerVisual: cipherVisual(words, (s) => sol.get(s)!, { glyphs: glyphMode, given }),
    structure: `${glyphMode ? 'symbols' : 'keyword'}|given-${nGiven <= 2 ? 'few' : nGiven <= 4 ? 'some' : 'many'}`,
    titles: glyphMode ? ['Strange symbols', 'The symbol code', 'Marks on the wall'] : ['Keyword code', 'Secret alphabet', 'The keyword cipher'],
  };
}

function vigenereMode(plain: string, rng: Rng): Built {
  const len = rng.weighted<number>([2, 3, 4], [1, 2, 1]);
  const key = rng.pick(KEYS[len]);
  const cipher = vigenere(plain, key, 1);
  const readings = vigenereReadings(cipher, len);
  if (readings.length !== 1 || readings[0].text !== plain) reject('another key also reads');
  const words = wordsOf(cipher).map((w) => [...w]);
  const from = Array.from({ length: len }, (_, i) => String(i + 1));
  const solution = Object.fromEntries(from.map((p, i) => [p, key[i]]));
  const shifts = [...key].map((c) => `${c} = ${c.charCodeAt(0) - 65}`);
  const cw = cipher.split(' ');
  const firstWord = cw[0];
  const firstPlain = plain.split(' ')[0];
  const strands = from.map((_, i) => `letters ${i + 1}, ${i + 1 + len}, ${i + 1 + 2 * len}, …`);
  const interaction: MappingInteraction = {
    type: 'mapping',
    from,
    to: [...ALPHABET],
    distinct: false,
    acceptsText: { placeholder: 'Type the decoded message' },
    bench: { words, keyed: true },
  };
  return {
    mode: 'vigenere',
    hidden: { mode: 'vigenere', plain, key },
    setup: [
      `A secret key of ${len} letters was written over the message again and again. Each message letter was moved forward by its key letter (A = 0, B = 1, C = 2, … Z = 25), wrapping from Z back to A.`,
      `So ${listText(strands.map((s, i) => `${s} use key letter ${i + 1}`))}.`,
    ],
    interaction,
    solution,
    answerNote: ` (the key was ${key})`,
    rule: `A Vigenère code with a ${len}-letter key is ${len} Caesar codes woven together: each key letter shifts its own strand of the message. Cracking it means finding each key letter — and only one key of up to ${len} letters turns every word into a real word.`,
    steps: [
      `The key is ${key}: ${listText(shifts)}, so the strands move back by ${listText([...key].map((c) => String(c.charCodeAt(0) - 65)))}.`,
      `The first word ${quote(firstWord)} with key letters ${[...firstWord].map((_, t) => key[t % len]).join('')} decodes to ${firstPlain}.`,
      `Decoding every word: ${cw.map((x, i) => `${x} → ${plain.split(' ')[i]}`).join(', ')}.`,
      `Every other key of ${len === 2 ? '1 or 2' : `1 to ${len}`} letters leaves a word that is not a word.`,
    ],
    hints: [
      `Work in strands: ${strands[0]} all use key letter 1; each strand is a plain Caesar shift.`,
      'Guess a short common word (THE, AND, TO, IS) where it might sit and work out which key letters that would need.',
      `The first key letter is ${key[0]}.`,
    ],
    answerVisual: cipherVisual(words, (s, pos) => String.fromCharCode(65 + ((s.charCodeAt(0) - key.charCodeAt(pos % len) + 26) % 26)), { key: (pos) => key[pos % len] }),
    structure: `vigenere|L${len}`,
    titles: [`A ${len}-letter key`, 'The repeating key', 'Vigenère’s note'],
  };
}

function railsMode(plain: string, rng: Rng): Built {
  const rails = rng.weighted<number>([2, 3, 4], [1, 2, 1]);
  const code = railEncrypt(plain, rails);
  if (code === plain) reject('the zigzag left the message unchanged');
  const readings = railReadings(code);
  if (readings.length !== 1 || readings[0].text !== plain) reject('another number of rails also reads');
  const n = letterCount(plain);
  const railOfPos = railOf(n, rails);
  const counts = Array.from({ length: rails }, (_, r) => railOfPos.filter((x) => x === r).length);
  const cycle = 2 * (rails - 1);
  const pieces: string[] = [];
  let k = 0;
  const letters = code.replace(/ /g, '');
  for (const c of counts) {
    pieces.push(letters.slice(k, k + c));
    k += c;
  }
  const tries = [2, 3, 4, 5].filter((r) => r !== rails && r < n).slice(0, 2);
  return {
    mode: 'rails',
    hidden: { mode: 'rails', plain, rails },
    setup: [
      'The letters of the message were written in a zigzag, down and up across a few rails (rows), and then read off rail by rail, top rail first.',
      'The gaps in the code text still show where the words of the message break.',
    ],
    codeText: code,
    interaction: { type: 'text', placeholder: 'Type the decoded message' },
    answerNote: ` (${rails} rails)`,
    rule: `A rail fence moves letters without changing them. With ${rails} rails the zigzag repeats every ${cycle} letters, so the rails get ${listText(counts.map(String))} letters of the ${n}; cut the code text into those pieces and read them back in zigzag order.`,
    steps: [
      `With ${rails} rails, the rails hold ${listText(counts.map((c, r) => `${c} (rail ${r + 1})`))} letters.`,
      `Cut the code text into ${listText(pieces.map(quote))}.`,
      `Reading down and up the zigzag gives ${quote(plain.replace(/ /g, ''))}, which the gaps split into ${quote(plain)}.`,
      `Other numbers of rails make nonsense: ${listText(tries.map((r) => `${r} rails give ${quote(railDecrypt(code, r))}`))}.`,
    ],
    hints: [
      'Write a zigzag: letter 1 on the top rail, letter 2 on the next, … down to the bottom rail and back up again.',
      'Count how many letters each rail gets for a guess of the number of rails, then share out the code text in that order.',
      `It uses ${rails} rails.`,
    ],
    structure: `rails|R${rails}`,
    titles: ['Rail fence', 'Zigzag message', 'Up and down'],
  };
}

function buildMode(d: Difficulty, plain: string, rng: Rng): Built {
  if (d === 1) return caesarKnown(plain, rng);
  if (d === 2) return rng.chance(0.55) ? caesarUnknown(plain, rng) : numbersMode(plain);
  if (d === 3) {
    const m = rng.weighted<'keyword' | 'symbols' | 'mirror'>(['keyword', 'symbols', 'mirror'], [2, 2, 1]);
    return m === 'mirror' ? mirrorMode(plain, rng) : substitution(plain, rng, m === 'symbols');
  }
  return rng.chance(0.6) ? vigenereMode(plain, rng) : railsMode(plain, rng);
}

export const wingCipher: GeneratorDef = {
  id: 'wing.cipher',
  category: 'codes',
  version: 1,
  family: 'Ciphers',
  description: 'Decode secret messages on a workbench: Caesar shifts, lost-dash number codes, keyword and symbol alphabets, Vigenère keys and rail fences.',
  weight: 1,
  candidates: 3,
  deck: { pool: 'wing.cipher', version: 1, size: (d) => poolFor(d as Difficulty).length + PROC_SLOTS },
  generate({ rng, difficulty, deck }) {
    const pool = poolFor(difficulty);
    const index = deck ?? rng.int(0, pool.length + PROC_SLOTS - 1);
    const plain = index < pool.length ? pool[index] : composeMessage(rng.fork('message'));
    if (difficulty === 3 && letterCount(plain) < 22) reject('too short for a substitution');
    const b = buildMode(difficulty, plain, rng);
    const w = wording(rng);
    const blocks: PuzzleDraft['display']['blocks'] =
      b.mode === 'mirror' ? [{ type: 'text', text: b.setup[0] }, { type: 'list', items: b.setup.slice(1) }] : [{ type: 'text', text: b.setup.join(' ') }];
    if (b.codeText) blocks.push({ type: 'visual', visual: { kind: 'text', text: b.codeText, big: true }, size: 'lg' });
    const words = plain.split(' ').length;
    return {
      title: variant(w, b.titles),
      prompt: variant(w, ['Decode the message.', 'What does the message say?', 'Crack the code and read the message.']),
      display: { blocks },
      interaction: b.interaction,
      answer:
        b.interaction.type === 'mapping'
          ? { type: 'mapping', solution: b.solution!, text: textAnswer(plain) }
          : { type: 'text', canonical: plain, accepted: textAnswer(plain).accepted },
      hints: b.hints,
      explanation: {
        answer: `The message reads: ${plain}${b.answerNote}.`,
        answerVisual: b.answerVisual,
        rule: b.rule,
        steps: b.steps,
        alternatives: [],
        skills: (b.mode === 'numbers' || b.mode === 'rails' ? ['pattern recognition', 'hypothesis testing', 'verbal reasoning'] : ['pattern recognition', 'deduction', 'verbal reasoning']) as Skill[],
      },
      metrics: { rules: b.mode === 'vigenere' ? 2 : 1, steps: b.steps.length },
      fingerprint: {
        structure: `cipher|${b.structure}`,
        features: [`mode:${b.mode}`, `words:${Math.min(words, 9)}`],
        detail: `${plain}|${JSON.stringify(b.hidden)}`,
      },
      hidden: b.hidden,
    };
  },
  verify(p: Puzzle) {
    return verifyCipher(p);
  },
};

/** Re-derive everything from the hidden data, trying every key again. */
function verifyCipher(p: Puzzle): string[] {
  const h = p.hidden as unknown as CipherHidden;
  const problems: string[] = [];
  const plainWords = h.plain.split(' ');
  if (plainWords.some((w) => !isDictWord(w))) problems.push('a message word is not in the dictionary');
  const it = p.interaction;
  const a = p.answer;
  const text = a.type === 'mapping' ? a.text?.canonical : a.type === 'text' ? a.canonical : undefined;
  if (text !== h.plain) problems.push('the stored message differs from the hidden one');
  const codeShown = (): string => {
    if (it.type === 'mapping' && it.bench) return it.bench.words.map((w) => w.join(it.bench!.glyphs ? '+' : '')).join(' ');
    const big = p.display.blocks.find((b) => b.type === 'visual' && b.visual.kind === 'text');
    return big && big.type === 'visual' && big.visual.kind === 'text' ? big.visual.text : '';
  };
  const code = codeShown();
  switch (h.mode) {
    case 'caesar-known':
    case 'caesar': {
      if (code !== caesar(h.plain, h.shift!)) problems.push('code text is not the message shifted');
      const r = caesarReadings(code);
      if (r.length !== 1 || r[0] !== h.shift) problems.push(`shifts that read: ${r.join(', ')}`);
      break;
    }
    case 'mirror': {
      const want = h.mirror ? atbash(h.plain) : caesar(h.plain, h.shift!);
      if (code !== want) problems.push('code text does not match');
      const n = caesarReadings(code).length + (atbashReads(code) ? 1 : 0);
      if (n !== 1) problems.push(`${n} codes read`);
      break;
    }
    case 'numbers': {
      if (code !== plainWords.map(numberWord).join('  ·  ')) problems.push('number blocks do not match');
      const r = numberReadings(plainWords.map(numberWord).join(' '));
      if (r.some((x, i) => x.length !== 1 || x[0] !== plainWords[i])) problems.push('a block does not split into exactly one word');
      break;
    }
    case 'keyword':
    case 'symbols': {
      if (it.type !== 'mapping' || !it.bench || a.type !== 'mapping') return [...problems, 'substitution needs the workbench'];
      const enc = (c: string) => (h.mode === 'symbols' ? h.glyphOf![c] : keywordAlphabet(h.keyword!)[c.charCodeAt(0) - 65]);
      const words = plainWords.map((w) => [...w].map(enc));
      if (JSON.stringify(words) !== JSON.stringify(it.bench.words)) problems.push('workbench text does not encode the message');
      const given = it.given ?? {};
      if (JSON.stringify(given) !== JSON.stringify(h.given ?? {})) problems.push('givens differ');
      const c = countSubstitutions(words, given, 2);
      if (c.count !== 1) problems.push(`${c.count} readings fit the shown letters`);
      else if (Object.entries(c.first!).some(([s, l]) => a.solution[s] !== l)) problems.push('the only reading is not the answer');
      if (!forcedChain(words, given).complete) problems.push('the forced chain does not finish');
      break;
    }
    case 'vigenere': {
      if (code !== vigenere(h.plain, h.key!, 1)) problems.push('code text is not the message under the key');
      const r = vigenereReadings(code, h.key!.length, 3);
      if (r.length !== 1 || r[0].text !== h.plain) problems.push(`${r.length} keys read`);
      if (a.type === 'mapping' && [...h.key!].some((c, i) => a.solution[String(i + 1)] !== c)) problems.push('key table differs');
      break;
    }
    case 'rails': {
      if (code !== railEncrypt(h.plain, h.rails!)) problems.push('code text is not the zigzag');
      const r = railReadings(code);
      if (r.length !== 1 || r[0].text !== h.plain) problems.push(`${r.length} rail counts read`);
      break;
    }
  }
  // the table answer decodes the message (letter modes)
  if (a.type === 'mapping' && it.type === 'mapping' && it.bench && !it.bench.keyed) {
    const decoded = it.bench.words.map((w) => w.map((s) => a.solution[s]).join('')).join(' ');
    if (decoded !== h.plain) problems.push('the letter table does not decode to the message');
    // the table must be a proper substitution: patterns of code and message words agree
    it.bench.words.forEach((w, i) => {
      if (patternOf(w) !== patternOf([...plainWords[i]])) problems.push(`word ${i + 1} changes shape`);
    });
  }
  return problems;
}
