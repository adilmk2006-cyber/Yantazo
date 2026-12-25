/**
 * W13 — the base-rate trap (the false-positive paradox) in everyday
 * settings: a spam filter, an airport scanner, a factory's defect detector,
 * a smoke alarm, a bank's fraud check.
 *
 * Every scenario is built as a population of individuals — each one real or
 * not, flagged or not (and, for two checks in a row, flagged again or not) —
 * and every answer is a count over that population: of the flagged ones,
 * how many are real? Nothing is computed with Bayes' formula.
 */

export interface Theme {
  id: string;
  items: string;
  item: string;
  /** "spam emails", "bags with a forbidden item" … */
  realItems: string;
  /** One of them: "spam email", "bag with a forbidden item" … */
  realItem: string;
  cleanItems: string;
  /** Singular / plural predicate: "is spam" / "are spam". */
  realPred: [string, string];
  detector: string;
  /** Verb (third person) for setting it off: "flags", "beeps for", "goes off on". */
  flags: string;
  second: string;
  /** "Every email the filter flags" — what goes on to a second check. */
  flaggedOnes: string;
  questions: { alarm: string; silent: string; twice: string };
  legend: { hit: string; miss: string; false: string; quiet: string };
}

export const THEMES: Theme[] = [
  {
    id: 'spam',
    items: 'emails',
    item: 'email',
    realItems: 'spam emails',
    realItem: 'spam email',
    cleanItems: 'genuine emails',
    realPred: ['is spam', 'are spam'],
    detector: 'the spam filter',
    flags: 'flags',
    second: 'a second, independent filter',
    flaggedOnes: 'Every email the filter flags',
    questions: {
      alarm: 'The filter flags an email. What is the chance the email really is spam?',
      silent: 'An email gets through without being flagged. What is the chance it is spam after all?',
      twice: 'An email is flagged by both filters. What is the chance it really is spam?',
    },
    legend: { hit: 'spam, flagged (true alarm)', miss: 'spam, not flagged (missed)', false: 'genuine, flagged (false alarm)', quiet: 'genuine, not flagged' },
  },
  {
    id: 'airport',
    items: 'bags',
    item: 'bag',
    realItems: 'bags with a forbidden item',
    realItem: 'bag with a forbidden item',
    cleanItems: 'harmless bags',
    realPred: ['carries a forbidden item', 'carry a forbidden item'],
    detector: 'the scanner',
    flags: 'beeps for',
    second: 'a second, independent scanner',
    flaggedOnes: 'Every bag the scanner beeps for',
    questions: {
      alarm: 'The scanner beeps for a bag. What is the chance the bag really holds a forbidden item?',
      silent: 'The scanner stays quiet for a bag. What is the chance the bag holds a forbidden item anyway?',
      twice: 'A bag sets off both scanners. What is the chance it really holds a forbidden item?',
    },
    legend: { hit: 'forbidden item, beeped (true alarm)', miss: 'forbidden item, no beep (missed)', false: 'harmless, beeped (false alarm)', quiet: 'harmless, no beep' },
  },
  {
    id: 'factory',
    items: 'parts',
    item: 'part',
    realItems: 'faulty parts',
    realItem: 'faulty part',
    cleanItems: 'good parts',
    realPred: ['is faulty', 'are faulty'],
    detector: 'the defect detector',
    flags: 'rejects',
    second: 'a second, independent detector',
    flaggedOnes: 'Every part the detector rejects',
    questions: {
      alarm: 'The detector rejects a part. What is the chance the part really is faulty?',
      silent: 'A part passes the detector. What is the chance it is faulty after all?',
      twice: 'A part is rejected by both detectors. What is the chance it really is faulty?',
    },
    legend: { hit: 'faulty, rejected (true alarm)', miss: 'faulty, passed (missed)', false: 'good, rejected (false alarm)', quiet: 'good, passed' },
  },
  {
    id: 'smoke',
    items: 'evenings',
    item: 'evening',
    realItems: 'evenings with a real fire',
    realItem: 'evening with a real fire',
    cleanItems: 'evenings without a fire',
    realPred: ['has a real fire', 'have a real fire'],
    detector: 'the smoke alarm',
    flags: 'goes off on',
    second: 'a second, independent heat sensor',
    flaggedOnes: 'Every evening the alarm goes off',
    questions: {
      alarm: 'The smoke alarm goes off one evening. What is the chance there is a real fire?',
      silent: 'The smoke alarm stays quiet one evening. What is the chance there is a fire anyway?',
      twice: 'One evening both the alarm and the heat sensor go off. What is the chance there is a real fire?',
    },
    legend: { hit: 'fire, alarm (true alarm)', miss: 'fire, no alarm (missed)', false: 'no fire, alarm (false alarm)', quiet: 'no fire, no alarm' },
  },
  {
    id: 'fraud',
    items: 'card payments',
    item: 'payment',
    realItems: 'fraudulent payments',
    realItem: 'fraudulent payment',
    cleanItems: 'honest payments',
    realPred: ['is fraudulent', 'are fraudulent'],
    detector: 'the bank’s fraud check',
    flags: 'flags',
    second: 'a second, independent check',
    flaggedOnes: 'Every payment the check flags',
    questions: {
      alarm: 'The fraud check flags a payment. What is the chance the payment really is fraud?',
      silent: 'A payment passes the fraud check. What is the chance it is fraud after all?',
      twice: 'A payment is flagged by both checks. What is the chance it really is fraud?',
    },
    legend: { hit: 'fraud, flagged (true alarm)', miss: 'fraud, not flagged (missed)', false: 'honest, flagged (false alarm)', quiet: 'honest, not flagged' },
  },
];

/** "a in every b" */
export interface Rate {
  a: number;
  b: number;
}

export type Mode = 'alarm' | 'silent' | 'twice';

/** The numbers that define a scenario; counts follow from them over a population of `N`. */
export interface Setup {
  mode: Mode;
  N: number;
  base: Rate;
  hit: Rate;
  falseAlarm: Rate;
  /** Two checks in a row: the second check's rates (applied to what the first flagged). */
  hit2?: Rate;
  falseAlarm2?: Rate;
}

/** One individual: real or not, flagged by the first check, flagged by the second (only asked of the flagged). */
export interface Individual {
  real: boolean;
  alarm: boolean;
  alarm2: boolean;
}

const part = (n: number, r: Rate) => (n * r.a) / r.b;

/** Whole counts for every group, or null if some count is not a whole number. */
export function countsOf(s: Setup): { real: number; hits: number; falseAlarms: number; hits2: number; falseAlarms2: number } | null {
  const real = part(s.N, s.base);
  const hits = part(real, s.hit);
  const falseAlarms = part(s.N - real, s.falseAlarm);
  const hits2 = s.hit2 ? part(hits, s.hit2) : 0;
  const falseAlarms2 = s.falseAlarm2 ? part(falseAlarms, s.falseAlarm2) : 0;
  const all = [real, hits, falseAlarms, hits2, falseAlarms2];
  return all.every((x) => Number.isInteger(x)) ? { real, hits, falseAlarms, hits2, falseAlarms2 } : null;
}

/** The population, individual by individual (the real ones first). */
export function population(s: Setup): Individual[] {
  const c = countsOf(s);
  if (!c) throw new Error('counts are not whole numbers');
  const out: Individual[] = [];
  for (let i = 0; i < c.real; i++) out.push({ real: true, alarm: i < c.hits, alarm2: i < c.hits2 });
  for (let i = 0; i < s.N - c.real; i++) out.push({ real: false, alarm: i < c.falseAlarms, alarm2: i < c.falseAlarms2 });
  return out;
}

/** "Of those the question is about, how many are real?" — by counting. */
export function chanceByCounting(s: Setup, pop: Individual[] = population(s)): { real: number; of: number } {
  const pool = s.mode === 'alarm' ? pop.filter((x) => x.alarm) : s.mode === 'silent' ? pop.filter((x) => !x.alarm) : pop.filter((x) => x.alarm && x.alarm2);
  return { real: pool.filter((x) => x.real).length, of: pool.length };
}

/** "1,000" */
export const num = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** "27%", "2.7%", "0.4%": whole percentages from 10% up, one decimal below. */
export function percent(a: number, b: number): string {
  const p = (100 * a) / b;
  return `${p >= 9.95 ? Math.round(p) : Number(p.toFixed(1))}%`;
}
