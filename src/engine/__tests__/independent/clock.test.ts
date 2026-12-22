/**
 * Independent ground truth for W15 clocks (`wing.clock`). Each puzzle is
 * read from its wording (and, for mirrors, from the picture's description)
 * and answered here a third way — positions in half-degrees, the angle the
 * minute hand must gain divided by 5½, borrowing from 12:00, plain time
 * arithmetic — without the engine's clock code.
 */
import { describe, expect, it } from 'vitest';
import type { ClockVisual, Puzzle } from '../../types';
import { describeClock } from '../../curios/describe';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(12, Math.round(Number(process.env.MV_SEEDS ?? 40) / 2));
const hhmm = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;

function marked(p: Puzzle): string {
  if (p.answer.type === 'number') return String(p.answer.value);
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected answer');
  const id = p.answer.correct;
  return p.interaction.choices.find((c) => c.id === id)!.text!;
}

/** "27 3/11 minutes past 11" → minutes after 12:00, as a fraction [num, den]. */
function readPast(text: string): [number, number] {
  const m = /^(\d+)(?: (\d+)\/(\d+))? minutes? past (\d+)$/.exec(text) ?? /^()()()(\d+) o’clock$/.exec(text);
  if (!m) throw new Error(`unread time “${text}”`);
  const den = m[3] ? Number(m[3]) : 1;
  const whole = Number(m[1] || 0);
  const h = Number(m[4]) % 12;
  return [(h * 60 + whole) * den + Number(m[2] || 0), den];
}

function answer(p: Puzzle): string {
  const q = p.prompt;
  let m: RegExpExecArray | null;
  if ((m = /at (\d+):(\d\d), in degrees\?$/.exec(q))) {
    // half-degree positions: the minute hand 12 a minute, the hour hand 60 an hour and 1 a minute
    const h = Number(m[1]) % 12;
    const min = Number(m[2]);
    const d = Math.abs(12 * min - (60 * h + min));
    return String(Math.min(d, 720 - d) / 2);
  }
  if ((m = /^After (\d+) o’clock, when do the hands next (.*)\?$/.exec(q))) {
    const h = Number(m[1]);
    const angle = /same direction/.test(m[2]) ? 0 : /opposite/.test(m[2]) ? 180 : /right angle/.test(m[2]) ? 90 : Number(/(\d+)°/.exec(m[2])![1]);
    // the minute hand starts 30h° behind the hour hand and gains 5½° a minute: the first positive gain that puts them `angle` apart
    const gains = [30 * h - angle, 30 * h + angle].map((g) => ((g % 360) + 360) % 360).map((g) => (g === 0 ? 360 : g));
    const g = Math.min(...gains);
    // g ÷ 5½ = 2g/11 minutes after h o'clock
    return `${2 * g}/11 after ${h}`;
  }
  if (/clock seen in a mirror/.test(q)) {
    const v = p.display.blocks.find((b) => b.type === 'visual');
    const clock = (v?.type === 'visual' ? v.visual : null) as ClockVisual;
    const s = /appear to show (\d+):(\d\d)/.exec(describeClock(clock))!;
    const h = Number(s[1]) % 12;
    const min = Number(s[2]);
    // 11:60 minus the shown time
    const rh = min === 0 ? (12 - h) % 12 : 11 - h;
    const rm = min === 0 ? 0 : 60 - min;
    return `${rh === 0 ? 12 : rh}:${String(rm).padStart(2, '0')}`;
  }
  if ((m = /set right at (\d\d):(\d\d)\. It gains (\d+) minutes every hour\. What does it show when the right time is (\d\d):(\d\d)\?/.exec(q))) {
    const t1 = 60 * Number(m[1]) + Number(m[2]);
    const t2 = 60 * Number(m[4]) + Number(m[5]);
    return hhmm(t2 + ((t2 - t1) / 60) * Number(m[3]));
  }
  if ((m = /leaves .+ at (\d\d):(\d\d) local time and flies for (\d+) hours(?: (\d+) minutes)?\. Clocks in .+ are (\d+) hours (ahead of|behind) /.exec(q))) {
    const t = 60 * Number(m[1]) + Number(m[2]) + 60 * Number(m[3]) + Number(m[4] ?? 0) + (m[6] === 'ahead of' ? 1 : -1) * 60 * Number(m[5]);
    const days = Math.floor(t / 1440);
    return `${hhmm(((t % 1440) + 1440) % 1440)}${days === 1 ? ' the next day' : days === -1 ? ' the day before' : days === 0 ? '' : ` ${days} days later`}`;
  }
  if ((m = /gains (\d+) minutes? every hour\. It is set right at noon/.exec(q))) {
    let h = 1;
    while ((h * Number(m[1])) % 720) h++;
    return String(h);
  }
  if ((m = /One gains (\d+) minutes? an hour; the other loses (\d+) minutes? an hour/.exec(q))) {
    let h = 1;
    while ((h * (Number(m[1]) + Number(m[2]))) % 720) h++;
    return String(h);
  }
  throw new Error(`${p.id}: unread question “${q}”`);
}

describe('wing.clock — independent check', () => {
  const sample = samplePuzzles('wing.clock', PER_TIER, 'ind-clk');

  it('covers every kind of question', () => {
    const kinds = new Set(sample.map((p) => (p.hidden as { mode: string }).mode));
    expect(kinds).toEqual(new Set(['angle', 'mirror', 'gain', 'zones', 'meet', 'right-again', 'agree']));
  });

  it.each(sample.map((p) => [p.id, p] as const))('%s: the marked answer is right', (_, p) => {
    const want = answer(p);
    const got = marked(p);
    if (want.includes('/11 after')) {
      const [num, h] = want.split('/11 after ').map(Number);
      const parsed = readPast(got);
      let n = parsed[0];
      const d = parsed[1];
      // a time on the dial before the start hour is in the next turn of the dial (12 o'clock after 11)
      if (n < 60 * h * d) n += 720 * d;
      // got (minutes after 12:00) − 60h must equal num/11
      expect(n * 11 - 60 * Number(h) * 11 * d, got).toBe(num * d);
    } else expect(got).toBe(want);
    // the right answer appears once among the options
    const options = p.interaction.type === 'choice' ? p.interaction.choices : p.interaction.type === 'number' ? (p.interaction.fallback ?? []) : [];
    expect(options.filter((o) => o.text === String(p.answer.type === 'number' ? p.answer.value : got))).toHaveLength(1);
  });
});
