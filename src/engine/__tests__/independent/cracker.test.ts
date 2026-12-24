/**
 * 10.4 independent check. It has its own way of marking a guess (crossing
 * symbols off two lists), reads the lock's rules from the prompt, and lists
 * every code itself. Deduction puzzles must leave one code; playable locks
 * must be winnable in the guesses allowed whatever the code is.
 */
import { describe, expect, it } from 'vitest';
import { checkResponse, correctResponse, wrongResponse } from '../../answers';
import { nextGuess, opening, SETTINGS, SPARE } from '../../games/cracker';
import type { CodeBoardVisual, Puzzle } from '../../types';
import { correctChoice, samplePuzzles } from './helpers';

const WORDS: Record<string, number> = { three: 3, four: 4, five: 5 };

/** Marks by crossing off: first the places that match, then any partner left over. */
function mark(code: string[], guess: string[]): string {
  const c: (string | null)[] = [...code];
  const g: (string | null)[] = [...guess];
  let exact = 0;
  let near = 0;
  c.forEach((s, i) => {
    if (s === g[i]) {
      exact++;
      c[i] = g[i] = null;
    }
  });
  g.forEach((s) => {
    if (s === null) return;
    const k = c.indexOf(s);
    if (k >= 0) {
      near++;
      c[k] = null;
    }
  });
  return `${exact} exact, ${near} misplaced`;
}

function everyCode(symbols: string[], length: number, repeats: boolean): string[][] {
  const out: string[][] = [];
  const total = symbols.length ** length;
  for (let n = 0; n < total; n++) {
    const c: string[] = [];
    for (let i = 0, x = n; i < length; i++, x = Math.floor(x / symbols.length)) c.push(symbols[x % symbols.length]);
    if (repeats || new Set(c).size === length) out.push(c);
  }
  return out;
}

const board = (p: Puzzle): CodeBoardVisual => {
  const b = p.display.blocks.find((x) => x.type === 'visual');
  if (b?.type !== 'visual' || b.visual.kind !== 'code-board') throw new Error('no board');
  return b.visual;
};
const rules = (p: Puzzle) => {
  const length = WORDS[/(three|four|five) (?:places|symbols)/.exec(p.prompt)![1]];
  const once = p.prompt.includes('No symbol appears twice.');
  expect(once).not.toBe(p.prompt.includes('A symbol can appear more than once.'));
  return { length, repeats: !once };
};
const words = (symbols: string[], code: number[]) => code.map((i) => symbols[i]);

const all = samplePuzzles('game.cracker');
const deduce = all.filter((p) => p.interaction.type === 'choice');
const play = all.filter((p) => p.interaction.type === 'code-guess');

describe('deduction: one code fits the marks', () => {
  it('has a fair number of both forms', () => {
    expect(deduce.length).toBeGreaterThan(all.length * 0.25);
    expect(play.length).toBeGreaterThan(all.length * 0.35);
  });
  it.each(deduce.map((p) => [p.id, p] as const))('%s', (_, p) => {
    const v = board(p);
    const { length, repeats } = rules(p);
    const rows = v.rows.map((r) => ({ guess: words(v.symbols, r.code), text: `${r.mark!.exact} exact, ${r.mark!.near} misplaced` }));
    const agrees = (c: string[], skip = -1) => rows.every((r, k) => k === skip || mark(c, r.guess) === r.text);
    const codes = everyCode(v.symbols, length, repeats);
    const fit = codes.filter((c) => agrees(c));
    expect(fit).toHaveLength(1);
    // no guess is there for show
    rows.forEach((_, k) => expect(codes.filter((c) => agrees(c, k)).length, `without guess ${k + 1}`).toBeGreaterThan(1));
    if (p.interaction.type !== 'choice') return;
    const optionCode = (c: { visual?: unknown }) => words(v.symbols, (c.visual as CodeBoardVisual).rows[0].code);
    expect(optionCode(correctChoice(p))).toEqual(fit[0]);
    expect(p.explanation.answer).toContain(fit[0].join(', '));
    for (const c of p.interaction.choices) {
      const o = optionCode(c);
      if (o.join() === fit[0].join()) continue;
      // the reason names a guess that really rules the option out, with the marks it would have earned
      const why = p.explanation.alternatives.find((a) => a.choiceId === c.id)!.reason;
      const m = /^Guess (\d) rules it out: it would have earned (.+ misplaced), not (.+ misplaced)\.$/.exec(why)!;
      const row = rows[Number(m[1]) - 1];
      expect(m.slice(2)).toEqual([mark(o, row.guess), row.text]);
      expect(m[2]).not.toBe(m[3]);
    }
    // the numbers quoted in the second hint
    const h = /Guess (\d) tells you most\. On its own it leaves (\d+) of the (\d+)/.exec(p.hints[1])!;
    const alone = rows.map((r) => codes.filter((c) => mark(c, r.guess) === r.text).length);
    expect(Number(h[3])).toBe(codes.length);
    expect(Number(h[2])).toBe(alone[Number(h[1]) - 1]);
    expect(Number(h[2])).toBe(Math.min(...alone));
  });

  it('the options do not give the code away: picking the one most like the others is no better than a guess', () => {
    let hits = 0;
    let chance = 0;
    for (const p of deduce) {
      if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') continue;
      const v = board(p);
      const codes = p.interaction.choices.map((c) => ({ id: c.id, code: words(v.symbols, (c.visual as CodeBoardVisual).rows[0].code) }));
      const like = codes.map((a) => codes.reduce((s, b) => s + a.code.filter((x, i) => x === b.code[i]).length, 0));
      const top = codes.filter((_, i) => like[i] === Math.max(...like));
      const right = p.answer.correct;
      if (top.some((t) => t.id === right)) hits += 1 / top.length;
      chance += 1 / codes.length;
    }
    expect(hits / deduce.length).toBeLessThan(chance / deduce.length + 0.2);
  });
});

describe('playing: the marks and the answer', () => {
  it.each(play.map((p) => [p.id, p] as const))('%s', (_, p) => {
    if (p.interaction.type !== 'code-guess' || p.answer.type !== 'code-guess') throw new Error('not a lock');
    const it = p.interaction;
    const { length, repeats } = rules(p);
    expect([it.length, it.repeats]).toEqual([length, repeats]);
    expect(p.prompt).toContain(`at most ${it.limit} guesses`);
    const secret = words(it.symbols, p.answer.code);
    expect(p.explanation.answer).toBe(`The code is ${secret.join(', ')}.`);
    // the example game on the board: right marks, right counts, and each guess still possible when made
    const v = p.explanation.answerVisual as CodeBoardVisual;
    let left = everyCode(it.symbols, length, repeats);
    const total = left.length;
    v.rows.forEach((r) => {
      const g = words(v.symbols, r.code);
      expect(left.some((c) => c.join() === g.join())).toBe(true);
      const m = mark(secret, g);
      expect(m).toBe(`${r.mark!.exact} exact, ${r.mark!.near} misplaced`);
      left = left.filter((c) => mark(c, g) === m);
      expect(r.left).toBe(left.length);
    });
    expect(left).toEqual([secret]);
    expect(checkResponse(p, correctResponse(p)!).correct).toBe(true);
    expect(checkResponse(p, { type: 'code-guess', guesses: [p.answer.code] }).correct).toBe(true);
    expect(checkResponse(p, wrongResponse(p)!).correct).toBe(false);
    // no hint gives a position, and the third names a symbol that is in the code
    const named = it.symbols.filter((s) => new RegExp(`\\b${s}\\b`).test(p.hints[2]));
    expect(named).toHaveLength(1);
    expect(secret).toContain(named[0]);
    expect(p.hints.slice(0, 2).join(' ')).not.toMatch(new RegExp(`\\b(${it.symbols.join('|')})\\b`));
    expect(p.hints[1]).toContain(`of the ${total} possible codes`);
  });
});

describe('every lock is winnable, checked with this file’s own marks', () => {
  const locks = ([1, 2, 3, 4] as const).flatMap((d) => SETTINGS[d].map((s) => [`tier ${d}: ${s.length} places, ${s.symbols} symbols`, s] as const));
  it.each(locks)('%s', (_, s) => {
    const symbols = 'ABCDEFGH'.slice(0, s.symbols).split('');
    const start = everyCode(symbols, s.length, s.repeats).sort((a, b) => a.join('').localeCompare(b.join('')));
    const num = (c: string[]) => c.map((x) => symbols.indexOf(x));
    const won = `${s.length} exact, 0 misplaced`;
    let biggestFirst = 0;
    const deepest = (left: string[][], g: string[], depth: number): number => {
      expect(left.length === start.length || left.some((c) => c.join() === g.join())).toBe(true);
      const groups = new Map<string, string[][]>();
      for (const c of left) {
        const m = mark(c, g);
        if (!groups.has(m)) groups.set(m, []);
        groups.get(m)!.push(c);
      }
      if (depth === 1) biggestFirst = Math.max(...[...groups].filter(([m]) => m !== won).map(([, x]) => x.length));
      return Math.max(
        depth,
        ...[...groups]
          .filter(([m]) => m !== won)
          .map(([, x]) =>
            deepest(
              x,
              nextGuess(x.map(num)).map((i) => symbols[i]),
              depth + 1,
            ),
          ),
      );
    };
    const worst = deepest(
      start,
      opening(s).map((i) => symbols[i]),
      1,
    );
    expect(worst).toBe(s.worst);
    expect(worst).toBeLessThan(s.worst + SPARE);
    // the number quoted in the second hint of a lock like this one
    for (const p of play) {
      if (p.interaction.type !== 'code-guess' || p.interaction.symbols.length !== s.symbols || p.interaction.length !== s.length || p.interaction.repeats !== s.repeats) continue;
      expect(p.hints[1]).toContain(`at most ${biggestFirst} of the ${start.length} possible codes`);
      expect(p.interaction.limit).toBe(worst + SPARE);
    }
  });
});
