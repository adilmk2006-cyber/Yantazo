/**
 * Independent ground truth for W15 calendars (`wing.calendar`): a third way
 * to the weekday (Sakamoto's method) and day gaps from Julian day numbers,
 * none of it from the engine. Each puzzle is read from its wording and
 * options.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(12, Math.round(Number(process.env.MV_SEEDS ?? 40) / 2));
const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Sakamoto's method; 0 = Monday. */
function sakamoto(y: number, m: number, d: number): number {
  const t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  if (m < 3) y -= 1;
  const sunday0 = (y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + t[m - 1] + d) % 7;
  return (sunday0 + 6) % 7;
}
/** Julian day number. */
function jdn(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}
const leap = (y: number) => jdn(y, 3, 1) - jdn(y, 2, 28) === 2;
const PHRASE: Record<string, number> = { 'three days ago': -3, 'the day before yesterday': -2, yesterday: -1, today: 0, tomorrow: 1, 'the day after tomorrow': 2, 'three days from now': 3 };

function marked(p: Puzzle): string {
  if (p.answer.type === 'number') return String(p.answer.value);
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected answer');
  const id = p.answer.correct;
  return p.interaction.choices.find((c) => c.id === id)!.text!;
}

function answer(p: Puzzle): string {
  const q = p.prompt;
  let m: RegExpExecArray | null;
  if ((m = /^If (.+?) (?:is|was) (\w+day), what day (?:is it today|was (.+)|will it be (.+))\?$/.exec(q))) {
    const from = PHRASE[m[1]];
    const to = m[3] ? PHRASE[m[3]] : m[4] ? PHRASE[m[4]] : 0;
    return NAMES[(((NAMES.indexOf(m[2]) + to - from) % 7) + 7) % 7];
  }
  if ((m = /^(\d+) (\w+) (\d+) is a (\w+)\. What day of the week is (\d+) (\w+) (\d+)\?$/.exec(q))) {
    const [d1, m1, y1] = [Number(m[1]), MONTHS.indexOf(m[2]) + 1, Number(m[3])];
    const [d2, m2, y2] = [Number(m[5]), MONTHS.indexOf(m[6]) + 1, Number(m[7])];
    expect(NAMES[sakamoto(y1, m1, d1)], 'the stated weekday').toBe(m[4]);
    // by Sakamoto directly, and by the Julian day gap from the stated weekday
    const direct = sakamoto(y2, m2, d2);
    expect((NAMES.indexOf(m[4]) + jdn(y2, m2, d2) - jdn(y1, m1, d1)) % 7).toBe(direct);
    return NAMES[direct];
  }
  if ((m = /^Which of these months of (\d+) has five (\w+)s\?$/.exec(q))) {
    const y = Number(m[1]);
    const w = NAMES.indexOf(m[2]);
    if (p.interaction.type !== 'choice') throw new Error('not a choice');
    const five = p.interaction.choices.filter((c) => {
      const month = MONTHS.indexOf(c.text!.split(' ')[0]) + 1;
      const len = jdn(month === 12 ? y + 1 : y, month === 12 ? 1 : month + 1, 1) - jdn(y, month, 1);
      let n = 0;
      for (let d = 1; d <= len; d++) if (sakamoto(y, month, d) === w) n++;
      return n === 5;
    });
    expect(five, 'exactly one option has five').toHaveLength(1);
    return five[0].text!;
  }
  if ((m = /^How many days are there from (\d+) February (\d+) to (\d+) March (\d+)\?$/.exec(q))) return String(jdn(Number(m[4]), 3, Number(m[3])) - jdn(Number(m[2]), 2, Number(m[1])));
  if ((m = /^In which year will a calendar for (\d+) next be exactly right again/.exec(q))) {
    const y = Number(m[1]);
    for (let z = y + 1; ; z++) if (sakamoto(z, 1, 1) === sakamoto(y, 1, 1) && leap(z) === leap(y)) return String(z);
  }
  if ((m = /^How many leap years are there from (\d+) to (\d+), counting both\?$/.exec(q))) {
    let n = 0;
    for (let y = Number(m[1]); y <= Number(m[2]); y++) if (leap(y)) n++;
    return String(n);
  }
  throw new Error(`${p.id}: unread question “${q}”`);
}

describe('wing.calendar — independent check', () => {
  const sample = samplePuzzles('wing.calendar', PER_TIER, 'ind-cal');

  it('covers every kind of question', () => {
    expect(new Set(sample.map((p) => (p.hidden as { mode: string }).mode))).toEqual(new Set(['riddle', 'month', 'span', 'five', 'february', 'repeat', 'leapcount']));
  });

  it.each(sample.map((p) => [p.id, p] as const))('%s: the marked answer is right', (_, p) => {
    expect(marked(p)).toBe(answer(p));
  });

  it('a calendar picture shows the month as it really falls', () => {
    for (const p of sample) {
      const v = p.explanation.answerVisual;
      if (!v || v.kind !== 'calendar') continue;
      expect(v.first, `${p.id} first weekday`).toBe(sakamoto(v.year, v.month, 1));
      expect(v.days).toBe(jdn(v.month === 12 ? v.year + 1 : v.year, v.month === 12 ? 1 : v.month + 1, 1) - jdn(v.year, v.month, 1));
    }
  });
});
