/**
 * 10.6 independent check. This file switches lights with its own code and
 * tries sets of presses: one by one on boards with up to 16 two-state cells
 * or 9 three-state cells; on larger boards every set is split into an upper
 * and a lower part, and the two lists are matched (which still covers every
 * set of presses). No equations are solved.
 */
import { describe, expect, it } from 'vitest';
import { checkResponse, correctResponse, wrongResponse } from '../../answers';
import type { LightsVisual, Puzzle } from '../../types';
import { correctChoice, listItems, samplePuzzles } from './helpers';

const all = samplePuzzles('wing.lights');

interface Board {
  rows: number;
  cols: number;
  diagonal: boolean;
  joined: boolean;
  states: number;
  lights: number[];
}
/** The board as the player sees it: the drawing or the playable grid, and the rules in words. */
function read(p: Puzzle): Board {
  const rules = listItems(p).join(' ');
  const shown = p.display.blocks.flatMap((b) => (b.type === 'visual' ? [b.visual as LightsVisual] : []))[0];
  const states = /dim to bright/.test(rules) ? 3 : 2;
  const it = p.interaction;
  if (it.type === 'grid-press') {
    expect([it.states, it.shape === 'x', it.wrap]).toEqual([states, /diagonally/.test(rules), /edges are joined/.test(rules)]);
    return { rows: it.rows, cols: it.cols, diagonal: it.shape === 'x', joined: it.wrap, states, lights: it.lights };
  }
  const value = (x: string) => (x === '.' ? 0 : x === 'o' ? 1 : states - 1);
  return { rows: shown.rows, cols: shown.cols, diagonal: /diagonally/.test(rules), joined: /edges are joined/.test(rules), states, lights: [...shown.cells].map(value) };
}
function shape(b: Board, cell: number): number[] {
  const r = Math.floor(cell / b.cols);
  const c = cell % b.cols;
  const moves = b.diagonal ? ['-1,-1', '-1,1', '1,-1', '1,1'] : ['-1,0', '1,0', '0,-1', '0,1'];
  const out = [cell];
  for (const m of moves) {
    const [dr, dc] = m.split(',').map(Number);
    const y = r + dr;
    const x = c + dc;
    const inside = y >= 0 && y < b.rows && x >= 0 && x < b.cols;
    if (inside) out.push(y * b.cols + x);
    else if (b.joined) out.push(((y + b.rows) % b.rows) * b.cols + ((x + b.cols) % b.cols));
  }
  return out;
}
const press = (b: Board, now: number[], cell: number) => {
  for (const i of shape(b, cell)) now[i] = (now[i] + 1) % b.states;
};

interface Found {
  solutions: number;
  fewest: number;
  /** Shortest solutions, as presses per cell. */
  shortest: number[][];
}
const digits = (code: number, states: number, n: number) => Array.from({ length: n }, (_, i) => Math.floor(code / states ** i) % states);

/** Every set of presses, one after another. */
function tryAll(b: Board): Found {
  const n = b.lights.length;
  const out: Found = { solutions: 0, fewest: Infinity, shortest: [] };
  const reach = b.lights.map((_, i) => shape(b, i));
  const now = b.lights.slice();
  const put = now.map(() => 0);
  let on = now.filter(Boolean).length;
  let made = 0;
  const total = b.states ** n;
  for (let code = 0; ; code++) {
    if (on === 0) {
      out.solutions++;
      if (made < out.fewest) Object.assign(out, { fewest: made, shortest: [] });
      if (made === out.fewest) out.shortest.push(put.slice());
    }
    if (code + 1 === total) return out;
    // count up by one, pressing as the digits change (a digit that wraps to 0 is pressed once more)
    for (let i = 0; ; i++) {
      for (const x of reach[i]) {
        const old = now[x];
        now[x] = old + 1 === b.states ? 0 : old + 1;
        on += (now[x] ? 1 : 0) - (old ? 1 : 0);
      }
      if (++put[i] < b.states) {
        made++;
        break;
      }
      made -= b.states - 1;
      put[i] = 0;
    }
  }
}

/** The effect of every set of presses in one part of the board, as one number per set. */
const parts = new Map<string, Float64Array>();
function effects(b: Board, from: number, to: number): Float64Array {
  const key = `${b.rows}x${b.cols}${b.diagonal}${b.joined}${b.states}:${from}`;
  const known = parts.get(key);
  if (known) return known;
  const out = new Float64Array(b.states ** (to - from));
  const now = b.lights.map(() => 0);
  const put = now.map(() => 0);
  const weight = now.map((_, i) => b.states ** i);
  let code = 0;
  for (let k = 0; ; k++) {
    out[k] = code;
    if (k + 1 === out.length) break;
    for (let i = from; ; i++) {
      for (const x of shape(b, i)) {
        code -= now[x] * weight[x];
        now[x] = (now[x] + 1) % b.states;
        code += now[x] * weight[x];
      }
      put[i] = (put[i] + 1) % b.states;
      if (put[i]) break;
    }
  }
  parts.set(key, out);
  return out;
}
/** Matches every set in the upper part with the sets in the lower part that finish the job. */
function tryHalves(b: Board): Found {
  const n = b.lights.length;
  const cut = Math.ceil(n / 2);
  const upper = effects(b, 0, cut);
  const lower = effects(b, cut, n);
  const want = b.lights.map((v) => (b.states - v) % b.states);
  // what the lower part has to do for each upper set; most needs are never met, so look only for effects that occur
  const occurs = new Map<number, number[]>();
  lower.forEach((e, k) => {
    const l = occurs.get(e);
    if (l) l.push(k);
    else occurs.set(e, [k]);
  });
  const out: Found = { solutions: 0, fewest: Infinity, shortest: [] };
  const code = b.states === 2 ? want.reduce((a, v, i) => a + v * 2 ** i, 0) : 0;
  upper.forEach((e, k) => {
    let rest: number;
    if (b.states === 2) {
      // subtraction modulo 2, in two parts because the codes have up to 36 binary digits
      const low = 2 ** 18;
      rest = ((Math.floor(e / low) ^ Math.floor(code / low)) >>> 0) * low + ((e % low) ^ (code % low));
    } else rest = digits(e, 3, n).reduce((a, v, i) => a + ((want[i] - v + 3) % 3) * 3 ** i, 0);
    for (const j of occurs.get(rest) ?? []) {
      const x = [...digits(k, b.states, cut), ...digits(j, b.states, n - cut)];
      const made = x.reduce((a, v) => a + v, 0);
      out.solutions++;
      if (made < out.fewest) Object.assign(out, { fewest: made, shortest: [] });
      if (made === out.fewest) out.shortest.push(x);
    }
  });
  return out;
}
const solve = (b: Board): Found => (b.states ** b.lights.length <= 2 ** 16 ? tryAll(b) : tryHalves(b));

describe('every light can be switched off, and nothing shorter works', () => {
  it.each(all.map((p) => [p.id, p] as const))('%s', (_, p) => {
    const b = read(p);
    const found = solve(b);
    expect(found.solutions).toBeGreaterThan(0);
    // the presses named in the explanation, replayed
    const now = b.lights.slice();
    const named = p.explanation.steps.flatMap((s) => {
      const m = /^Press R(\d+)C(\d+)\. (.+)$/.exec(s);
      return m ? [{ cell: (Number(m[1]) - 1) * b.cols + Number(m[2]) - 1, then: m[3] }] : [];
    });
    expect(named).toHaveLength(found.fewest);
    for (const { cell, then } of named) {
      press(b, now, cell);
      const on = now.filter(Boolean).length;
      if (on === 0) expect(then).toBe('Every light is off.');
      else if (on > 8) expect(then).toBe(`${on} lights are still on.`);
      else expect([...then.matchAll(/R(\d+)C(\d+)/g)].map((m) => (Number(m[1]) - 1) * b.cols + Number(m[2]) - 1)).toEqual(now.flatMap((v, i) => (v ? [i] : [])));
    }
    expect(now.some(Boolean)).toBe(false);
    // the solution count it states
    const steps = p.explanation.steps.join(' ');
    if (found.solutions === 1) expect(steps).toContain('exactly one solution');
    else expect(steps).toContain(`gives other solutions: ${found.solutions} in all`);

    const it = p.interaction;
    if (it.type === 'grid-press') {
      expect(checkResponse(p, correctResponse(p)!)).toMatchObject({ correct: true, detail: `Solved in ${found.fewest} presses (fewest: ${found.fewest})` });
      expect(checkResponse(p, wrongResponse(p)!).correct).toBe(false);
      // any solution is right, however long and in any order
      const longer = [...named.map((x) => x.cell).reverse(), ...Array.from({ length: b.states }, () => 0)];
      expect(checkResponse(p, { type: 'grid-press', presses: longer })).toMatchObject({ correct: true, detail: `Solved in ${longer.length} presses (fewest: ${found.fewest})` });
    } else if (it.type === 'number') {
      expect(checkResponse(p, { type: 'number', value: found.fewest }).correct).toBe(true);
      expect(p.explanation.answer.startsWith(`${found.fewest} presses`)).toBe(true);
    } else {
      // exactly one of the options is in every shortest solution
      expect(it.type).toBe('choice');
      if (it.type !== 'choice') return;
      const cellOf = (text: string) => {
        const m = /^R(\d+)C(\d+) \(row \1, column \2\)$/.exec(text)!;
        return (Number(m[1]) - 1) * b.cols + Number(m[2]) - 1;
      };
      const inAll = it.choices.filter((c) => found.shortest.every((x) => x[cellOf(c.text!)] > 0));
      expect(inAll.map((c) => c.id)).toEqual([correctChoice(p).id]);
      // the letters in the drawing are the letters of the options
      const v = p.display.blocks.flatMap((x) => (x.type === 'visual' ? [x.visual as LightsVisual] : []))[0];
      expect(v.tags!.map((t) => t.cell)).toEqual(it.choices.map((c) => cellOf(c.text!)));
      expect(v.tags!.map((t) => t.text)).toEqual(['A', 'B', 'C', 'D']);
      for (const a of p.explanation.alternatives) {
        const c = it.choices.find((x) => x.id === a.choiceId)!;
        const presses = [...a.reason.matchAll(/R(\d+)C(\d+)( \(twice\))?/g)].flatMap((m) => {
          const i = (Number(m[1]) - 1) * b.cols + Number(m[2]) - 1;
          return m[3] ? [i, i] : [i];
        });
        expect(presses).toHaveLength(found.fewest);
        expect(presses).not.toContain(cellOf(c.text!));
        const lamps = b.lights.slice();
        for (const i of presses) press(b, lamps, i);
        expect(lamps.some(Boolean)).toBe(false);
      }
    }
  });
});

describe('tiers', () => {
  it('get larger boards, more kinds of switching and more presses', () => {
    const at = (d: number) => all.filter((p) => p.difficulty === d).map(read);
    expect(at(1).every((b) => b.lights.length <= 12 && !b.diagonal && !b.joined && b.states === 2)).toBe(true);
    expect(at(2).every((b) => b.lights.length <= 16 && !b.joined && b.states === 2)).toBe(true);
    expect(at(3).every((b) => b.lights.length >= 16 && !b.joined && b.states === 2)).toBe(true);
    expect(at(4).every((b) => b.joined || b.states === 3 || b.lights.length === 36)).toBe(true);
  });
});
