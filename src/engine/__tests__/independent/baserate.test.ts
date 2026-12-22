/**
 * Independent ground truth for W13 base-rate puzzles (`wing.baserate`).
 *
 * The engine answers by counting a population. This test reads what the
 * player sees — the situation (counts or "a in every b" rates) and the
 * question — and answers a different way: Bayes' rule in exact fractions.
 * Then:
 *  - the marked option's fraction is exactly that chance, and its
 *    percentage is the chance rounded as the options round;
 *  - every wrong option is the rate its reason names (the hit rate, one
 *    minus the false-alarm rate, the base rate, the miss rate, the
 *    complement, the chance after one check, the second check's rates);
 *  - the picture's icons, counted kind by kind, agree with the text.
 */
import { describe, expect, it } from 'vitest';
import type { IconArrayVisual, Puzzle } from '../../types';
import { listItems, samplePuzzles } from './helpers';

const PER_TIER = Math.max(10, Math.round(Number(process.env.MV_SEEDS ?? 40) / 2));

// ---- exact fractions ----
type F = [number, number];
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
const f = (n: number, d: number): F => {
  const g = gcd(n, d) || 1;
  return [n / g, d / g];
};
const mul = (a: F, b: F) => f(a[0] * b[0], a[1] * b[1]);
const add = (a: F, b: F) => f(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
const div = (a: F, b: F) => f(a[0] * b[1], a[1] * b[0]);
const oneMinus = (a: F) => f(a[1] - a[0], a[1]);
const same = (a: F, b: F) => a[0] * b[1] === b[0] * a[1];
const pctText = (a: F) => {
  const p = (100 * a[0]) / a[1];
  return `${p >= 9.95 ? Math.round(p) : Number(p.toFixed(1))}%`;
};
const n = (s: string) => Number(s.replace(/,/g, ''));

function read(p: Puzzle) {
  const lines = listItems(p);
  let base: F, hit: F, falseAlarm: F;
  let hit2: F | null = null;
  let falseAlarm2: F | null = null;
  let m: RegExpExecArray | null;
  if ((m = /^Out of ([\d,]+) .+?, (\d+) .+\.$/.exec(lines[0]))) {
    base = f(n(m[2]), n(m[1]));
    const h = /(\d+) of those (\d+) .+\.$/.exec(lines[1])!;
    hit = f(n(h[1]), n(h[2]));
    const fa = /^It also .+? (\d+) of the ([\d,]+) .+\.$/.exec(lines[2])!;
    falseAlarm = f(n(fa[1]), n(fa[2]));
    expect(n(h[2]), 'the real ones counted twice the same').toBe(n(m[2]));
    expect(n(fa[2]), 'the rest add up to the whole group').toBe(n(m[1]) - n(m[2]));
  } else {
    const rate = (s: string, k = 0) => {
      const all = [...s.matchAll(/(\d+) in every ([\d,]+)/g)];
      if (!all[k]) throw new Error(`${p.id}: no rate in “${s}”`);
      return f(n(all[k][1]), n(all[k][2]));
    };
    base = rate(lines[0]);
    hit = rate(lines[1]);
    falseAlarm = rate(lines[2]);
    if (lines[3]) {
      hit2 = rate(lines[3], 0);
      falseAlarm2 = rate(lines[3], 1);
    }
  }
  const q = p.prompt;
  const mode = / both /.test(q) ? 'twice' : /(without being flagged|stays quiet|passes)/.test(q) ? 'silent' : 'alarm';
  return { base, hit, falseAlarm, hit2, falseAlarm2, mode };
}

/** Bayes' rule, exactly: P(real | what was observed). */
function bayes(r: ReturnType<typeof read>): { answer: F; once: F } {
  const { base: pr, hit: h, falseAlarm: fa } = r;
  const realAlarm = mul(pr, h);
  const cleanAlarm = mul(oneMinus(pr), fa);
  const once = div(realAlarm, add(realAlarm, cleanAlarm));
  if (r.mode === 'alarm') return { answer: once, once };
  if (r.mode === 'silent') {
    const realQuiet = mul(pr, oneMinus(h));
    return { answer: div(realQuiet, add(realQuiet, mul(oneMinus(pr), oneMinus(fa)))), once };
  }
  const realTwice = mul(realAlarm, r.hit2!);
  const cleanTwice = mul(cleanAlarm, r.falseAlarm2!);
  return { answer: div(realTwice, add(realTwice, cleanTwice)), once };
}

const optionValue = (text: string): F => {
  const m = /^([\d.]+)% \(([\d,]+) in ([\d,]+)\)$/.exec(text);
  if (!m) throw new Error(`unread option “${text}”`);
  return f(n(m[2]), n(m[3]));
};

describe('wing.baserate — independent check', () => {
  const sample = samplePuzzles('wing.baserate', PER_TIER, 'ind-br');

  it('samples every tier and every kind of question', () => {
    expect(new Set(sample.map((p) => p.difficulty)).size).toBe(4);
    expect(new Set(sample.map((p) => read(p).mode))).toEqual(new Set(['alarm', 'silent', 'twice']));
  });

  it.each(sample.map((p) => [p.id, p] as const))('%s: the marked option is the exact chance, and every wrong one is the rate it names', (_, p) => {
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice puzzle');
    const r = read(p);
    const { answer, once } = bayes(r);
    const correctId = p.answer.correct;
    const right = p.interaction.choices.find((c) => c.id === correctId)!;
    expect(same(optionValue(right.text!), answer), `${right.text} vs ${answer.join('/')}`).toBe(true);
    for (const c of p.interaction.choices) expect(c.text!.split(' ')[0]).toBe(pctText(optionValue(c.text!)));
    const texts = p.interaction.choices.map((c) => c.text!.split(' ')[0]);
    expect(new Set(texts).size, 'every option a different percentage').toBe(texts.length);
    for (const alt of p.explanation.alternatives) {
      const opt = p.interaction.choices.find((c) => c.id === alt.choiceId)!;
      const v = optionValue(opt.text!);
      const reason = alt.reason;
      const named: F | null = /second check’s hit rate/.test(reason)
        ? r.hit2
        : /clears/.test(reason)
          ? oneMinus(r.falseAlarm2!)
          : /first check alone/.test(reason)
            ? once
            : /the hit rate/.test(reason)
              ? r.hit
              : /pass quietly/.test(reason)
                ? oneMinus(r.falseAlarm)
                : /the miss rate/.test(reason)
                  ? oneMinus(r.hit)
                  : /opposite of what was asked/.test(reason)
                    ? oneMinus(answer)
                    : /the base rate/.test(reason)
                      ? r.base
                      : null;
      expect(named, `unread reason “${reason}”`).not.toBeNull();
      expect(same(v, named!), `${opt.text}: ${reason}`).toBe(true);
      expect(same(v, answer)).toBe(false);
    }
  });

  it.each(sample.map((p) => [p.id, p] as const))('%s: the picture, counted, agrees with the text', (_, p) => {
    const r = read(p);
    const v = p.explanation.answerVisual as IconArrayVisual;
    expect(v.kind).toBe('icon-array');
    const k = (ch: string) => [...v.icons].filter((x) => x === ch).length;
    const [H, M, Fa, Q] = ['H', 'M', 'F', 'Q'].map(k);
    expect(H + M + Fa + Q).toBe(v.icons.length);
    if (r.mode === 'twice') {
      // the picture is what the first check flagged, sorted by the second check
      expect(same(f(H + M, H + M + Fa + Q), bayes(r).once)).toBe(true);
      expect(same(f(H, H + M), r.hit2!)).toBe(true);
      expect(same(f(Fa, Fa + Q), r.falseAlarm2!)).toBe(true);
    } else {
      expect(same(f(H + M, v.icons.length), r.base)).toBe(true);
      expect(same(f(H, H + M), r.hit)).toBe(true);
      expect(same(f(Fa, Fa + Q), r.falseAlarm)).toBe(true);
    }
    // the picture is in the question only at tier 1
    expect(p.display.blocks.some((b) => b.type === 'visual')).toBe(p.difficulty === 1);
  });
});
