// @vitest-environment jsdom
/**
 * "Show me" (11.1): for every animated family the last picture must be the
 * answer. The pictures are read back from what is drawn (positions, letters,
 * labels), and compared with the puzzle's own answer or with a separate
 * calculation, never with the numbers the animation was made from.
 */
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { searchLights } from '../../engine/curios/lightsCheck';
import { readLabel, restingTimes } from '../../engine/games/trafficCheck';
import { buildPuzzle, getGenerator } from '../../engine/registry';
import type { Choice, Difficulty, Puzzle, RoadsVisual, Visual } from '../../engine/types';
import { RejectCandidate } from '../../engine/util';
import { VisualView } from '../render/VisualView';
import { canShow, SHOW_ME_GENERATORS } from './available';
import { buildShow } from './build';
import { tell } from './steps';
import type { Show } from './types';
import { drawAt } from './types';

const PER_TIER = Number(process.env.MV_SHOWS ?? 6);
const TIERS: Difficulty[] = [1, 2, 3, 4];

function puzzles(id: string, d: Difficulty): Puzzle[] {
  const def = getGenerator(id)!;
  const out: Puzzle[] = [];
  for (let k = 0; k < PER_TIER * 12 && out.length < PER_TIER; k++) {
    try {
      const p = buildPuzzle(def, `show-${d}-${k}`, d);
      if (canShow(p)) out.push(p);
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  return out;
}

const dom = (el: ReactElement): HTMLElement => {
  const box = document.createElement('div');
  box.innerHTML = renderToStaticMarkup(el);
  return box;
};
const lastPicture = (s: Show) => dom(drawAt(s, s.frames.length - 1, 1));
const all = (root: ParentNode, q: string) => [...root.querySelectorAll(q)];
const num = (el: Element, name: string) => Number(el.getAttribute(name));
const points = (el: Element): [number, number][] =>
  el
    .getAttribute('points')!
    .trim()
    .split(/\s+/)
    .map((q) => q.split(',').map(Number) as [number, number]);
const centre = (ps: [number, number][]): [number, number] => [ps.reduce((s, q) => s + q[0], 0) / ps.length, ps.reduce((s, q) => s + q[1], 0) / ps.length];
const right = (p: Puzzle): Choice => {
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
  const id = p.answer.correct;
  return p.interaction.choices.find((c) => c.id === id)!;
};
const value = (p: Puzzle) => {
  if (p.answer.type !== 'number') throw new Error('not a number');
  return p.answer.value;
};
/** Squares as a sorted list of cells, moved so that the smallest row and column are 0. */
const shape = (cells: [number, number][]) => {
  const [x0, y0] = [Math.min(...cells.map((c) => c[0])), Math.min(...cells.map((c) => c[1]))];
  return cells
    .map(([x, y]) => `${x - x0},${y - y0}`)
    .sort()
    .join(' ');
};
const optionCells = (v: Visual | undefined) => {
  if (v?.kind !== 'cells') throw new Error('no shape');
  return v.layers[0].cells as [number, number][];
};
/** The squares of a drawn shape, as whole cells. */
const drawnCells = (g: Element): [number, number][] => {
  const cs = all(g, 'polygon').map(points);
  const side = Math.max(...cs[0].map((q) => q[0])) - Math.min(...cs[0].map((q) => q[0]));
  const u = side / 0.9;
  const mids = cs.map(centre);
  const [x0, y0] = [Math.min(...mids.map((m) => m[0])), Math.min(...mids.map((m) => m[1]))];
  return mids.map(([x, y]) => {
    const c = [(x - x0) / u, (y - y0) / u];
    c.forEach((v) => expect(Math.abs(v - Math.round(v))).toBeLessThan(0.05));
    return c.map(Math.round) as [number, number];
  });
};

/** The three faces of a cube drawing: what is printed and which way is up on the screen. */
interface Face {
  print: string;
  up: [number, number];
}
const faceOf = (g: Element): Face => {
  const inner = g.querySelector('[transform^="matrix"]')!;
  const [a, b, c, d] = inner
    .getAttribute('transform')!
    .match(/-?[\d.]+/g)!
    .map(Number);
  const text = inner.querySelector('text');
  const quarter = text ? Number(text.getAttribute('data-rot')) : 0;
  const [ux, uy] = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ][((quarter % 4) + 4) % 4];
  const v = [a * ux + c * uy, b * ux + d * uy];
  const len = Math.hypot(v[0], v[1]);
  return { print: text ? text.textContent! : inner.querySelector('path')!.getAttribute('d')!, up: [v[0] / len, v[1] / len] };
};

/** The best way to play on, worked out from the rules by trying everything. */
function winsBy(p: Puzzle): (heaps: number[]) => boolean {
  const { variant, k } = p.hidden as { variant: string; k?: number };
  const memo = new Map<string, boolean>();
  const go = (hs: number[]): boolean => {
    if (hs.every((x) => x === 0)) return variant === 'misere';
    const key = hs.join();
    if (!memo.has(key)) {
      let won = false;
      for (let i = 0; i < hs.length && !won; i++) for (let t = 1; t <= Math.min(hs[i], variant === 'subtract' ? k! : 99) && !won; t++) won = !go(hs.map((x, j) => (j === i ? x - t : x)));
      if (variant === 'wythoff') for (let t = 1; t <= Math.min(...hs) && !won; t++) won = !go(hs.map((x) => x - t));
      memo.set(key, won);
    }
    return memo.get(key)!;
  };
  return go;
}

const CHECK: Record<string, (p: Puzzle, d: HTMLElement, s: Show) => void> = {
  'spatial.cube': cube,
  'spatial.cubeplus': cube,

  'spatial.folding': (p, d) => {
    const { mode } = p.hidden as { mode: string };
    const ghost = d.querySelector('.paper-ghost')!;
    const holes = (v: Visual | undefined) => {
      if (v?.kind !== 'paper') throw new Error('no paper');
      return { n: v.n, at: v.holes.map((h) => `${h.x.toFixed(1)},${h.y.toFixed(1)}`).sort(), square: v.holes.some((h) => h.shape === 'square'), region: v.region };
    };
    // "which fold and punch gives this sheet?" asks the other way round: there the sheet is in the question
    const given = p.display.blocks.flatMap((b) =>
      b.type === 'visual' ? [b.visual] : b.type === 'gallery' ? b.items.map((i) => i.visual) : b.type === 'sequence' ? b.items.flatMap((x) => (x ? [x] : [])) : [],
    );
    const want = holes(mode === 'reverse' ? given[given.length - 1] : right(p).visual);
    const [x0, y0, u] = [num(ghost, 'x'), num(ghost, 'y'), num(ghost, 'width') / want.n];
    const drawn = all(d, '.sm-hole, .sm-cut');
    expect(
      drawn
        .map((h) => centre(points(h)))
        .map(([x, y]) => `${((x - x0) / u).toFixed(1)},${((y - y0) / u).toFixed(1)}`)
        .sort(),
    ).toEqual(want.at);
    expect(drawn.some((h) => h.classList.contains('sm-cut'))).toBe(want.square);
    // the paper is open exactly as far as in the answer
    const area = (ps: [number, number][]) => Math.abs(ps.reduce((s, [x, y], i) => s + x * ps[(i + 1) % ps.length][1] - y * ps[(i + 1) % ps.length][0], 0)) / 2;
    expect(area(points(d.querySelector('.sm-sheet')!)) / u ** 2).toBeCloseTo(area(want.region), 1);
  },

  'spatial.rotation': (p, d) => {
    const live = all(d, '[data-live]');
    expect(shape(drawnCells(live[live.length - 1]))).toBe(shape(optionCells(right(p).visual)));
  },

  'spatial.path': (p, d) => {
    if (p.interaction.type !== 'cell' || p.answer.type !== 'cell') throw new Error('no grid');
    const token = d.querySelector('.sm-token')!;
    expect(num(token, 'data-y') * p.interaction.cols + num(token, 'data-x')).toBe(p.answer.index);
    // and the end square is drawn round the walker
    const box = d.querySelector('[data-end]')!;
    const [tx, ty] = token
      .getAttribute('transform')!
      .match(/-?[\d.]+/g)!
      .map(Number);
    expect(num(box, 'x') + num(box, 'width') / 2).toBeCloseTo(tx, 1);
    expect(num(box, 'y') + num(box, 'height') / 2).toBeCloseTo(ty, 1);
  },

  'spatial.assembly': (p, d) => {
    const gap = all(d, 'rect.cell-ghost').map((r) => `${Math.round(num(r, 'x') + num(r, 'width') / 2)},${Math.round(num(r, 'y') + num(r, 'height') / 2)}`);
    const piece = all(d.querySelector('[data-live]')!, 'polygon')
      .map(points)
      .map(centre)
      .map(([x, y]) => `${Math.round(x)},${Math.round(y)}`);
    expect(piece.sort()).toEqual(gap.sort());
    // the piece is the one in the correct option, turned but not flipped
    const cells = optionCells(right(p).visual);
    const turns = [0, 1, 2, 3].map((k) =>
      shape(
        cells.map(
          ([x, y]) =>
            [
              [x, y],
              [-y, x],
              [-x, -y],
              [y, -x],
            ][k] as [number, number],
        ),
      ),
    );
    expect(turns).toContain(shape(drawnCells(d.querySelector('[data-live]')!)));
  },

  'riddle.matchsticks': (p, d) => {
    const lines = (root: Element) =>
      all(root, '.stick')
        .map((l) => {
          // each character of an equation is drawn in a group of its own, moved along
          const dx = Number(/translate\(([\d.]+) 0\)/.exec(l.closest('[transform]')?.getAttribute('transform') ?? '')?.[1] ?? 0);
          const a = [num(l, 'x1') + dx, num(l, 'y1')];
          const b = [num(l, 'x2') + dx, num(l, 'y2')];
          return [a, b]
            .map((q) => q.map((v) => Math.round(v)).join())
            .sort()
            .join(' ');
        })
        .sort();
    const v = right(p).visual!;
    expect(lines(d)).toEqual(lines(dom(<VisualView v={v} />)));
  },

  'visual.matrix': figureInGap,
  'visual.sequence': figureInGap,

  'wing.nonogram': (p, d) => {
    if (p.answer.type !== 'grid-shade' || p.interaction.type !== 'grid-shade') throw new Error('no grid');
    const { rows, cols } = p.interaction;
    const bg = d.querySelector('.sm-grid-bg')!;
    const on = new Set(all(d, '.sm-px').map((r) => Math.round((num(r, 'y') - num(bg, 'y')) / 10) * cols + Math.round((num(r, 'x') - num(bg, 'x')) / 10)));
    expect(Array.from({ length: rows * cols }, (_, i) => on.has(i))).toEqual(p.answer.solution);
  },

  'game.nim': (p, d) => {
    const { heaps, question } = p.hidden as { heaps: number[]; question: string };
    const wins = winsBy(p);
    const shown = all(d, '[data-winning]').map((x) => ({ text: x.textContent!, move: x.getAttribute('data-winning')! }));
    for (const { move } of shown) {
      const [from, take] = [move.split(':')[0].split('+').map(Number), Number(move.split(':')[1])];
      expect(wins(heaps.map((x, i) => (from.includes(i) ? x - take : x)))).toBe(false);
    }
    if (question === 'count') expect(new Set(shown.map((x) => x.move)).size).toBe(value(p));
    else if (question === 'move') expect(shown.map((x) => x.text)).toEqual([right(p).text]);
    else if (wins(heaps)) expect(right(p).text!.toLowerCase()).toBe(`the first player, by starting: ${shown[0].text.toLowerCase()}`);
    else {
      expect(shown).toHaveLength(0);
      expect(right(p).text).toMatch(/^The second player/);
    }
  },

  'wing.gears': (p, d) => {
    const { question } = p.hidden as { question: string };
    const gears = all(d, '[data-gear]');
    const turn = (name: string) => gears.find((g) => g.getAttribute('data-gear') === name)!.getAttribute('data-turn');
    const WORD: Record<string, string> = { cw: 'clockwise', acw: 'anticlockwise' };
    if (question === 'direction') expect(WORD[turn(/does gear (\w) turn/.exec(p.prompt)![1])!]).toBe(right(p).text!.toLowerCase());
    else if (question === 'jam') {
      const text = right(p).text!;
      if (text === 'It jams') expect(gears.every((g) => g.getAttribute('data-turn') === 'jam')).toBe(true);
      else
        expect(text).toBe(
          `Everything turns; ${gears.length ? gears.map((g) => g.getAttribute('data-gear')!).sort()[gears.length - 1] : ''} turns ${WORD[turn(gears.map((g) => g.getAttribute('data-gear')!).sort()[gears.length - 1])!]}`,
        );
    } else {
      const lit = all(d, '.gr-gear.is-lit').map((g) => g.getAttribute('data-gear'));
      expect(lit).toHaveLength(1);
      if (question === 'fastest') expect(right(p).text).toBe(`Gear ${lit[0]}`);
      else expect(p.prompt).toContain(`does gear ${lit[0]} make`);
    }
  },

  'wing.probability': (p, d) => {
    const lit = all(d, '[data-door]').filter((g) => g.querySelector('.sm-line-lit'));
    expect(lit.length).toBeGreaterThan(0);
    for (const g of lit) expect(g.querySelector('.sm-chance')!.textContent).toBe(right(p).text);
    // the bars add up: together the doors hold the whole chance
    const sum = all(d, '.sm-chance').reduce(
      (s, x) =>
        s +
        x
          .textContent!.split('/')
          .map(Number)
          .reduce((a, b) => a / b),
      0,
    );
    expect(sum).toBeCloseTo(1, 6);
    // stay or switch, as the question asks
    const yours = lit.some((g) => g.querySelector('.ch-pick'));
    expect(yours).toBe(/stay with door 1/i.test(p.prompt));
  },

  'game.traffic': (p, d) => {
    const { question, cars } = p.hidden as { question: string; cars: number };
    const v = p.display.blocks.flatMap((b) => (b.type === 'visual' && b.visual.kind === 'roads' ? [b.visual as RoadsVisual] : []))[0];
    // read the number on each road from its label
    const tags = all(d, '.rd-tag').map((g) => ({
      load: Number((g.querySelector('.rd-load')?.textContent ?? '0').split(' ')[0]),
      closed: /closed/.test(g.textContent!),
      isNew: g.classList.contains('is-new'),
    }));
    const name = (i: number) => `${v.nodes[v.roads[i].a].label} → ${v.nodes[v.roads[i].b].label}`;
    // what arrives at a stop leaves it again
    v.nodes.forEach((_, n) => {
      const [into, out] = [v.roads.reduce((s, r, i) => s + (r.b === n ? tags[i].load : 0), 0), v.roads.reduce((s, r, i) => s + (r.a === n ? tags[i].load : 0), 0)];
      if (n === 0) expect(out).toBe(cars);
      else if (n === v.nodes.length - 1) expect(into).toBe(cars);
      else expect(into).toBe(out);
    });
    // minutes from the start along every road that is used
    const times = new Set<number>();
    const walk = (at: number, t: number, seen: number[]) => {
      if (at === v.nodes.length - 1) times.add(t);
      else v.roads.forEach((r, i) => r.a === at && tags[i].load > 0 && !seen.includes(r.b) && walk(r.b, t + readLabel(r.label)(tags[i].load), [...seen, r.b]));
    };
    walk(0, 0, [0]);
    const longest = Math.max(...times);
    if (question === 'time' || question === 'after') expect([...times]).toEqual([value(p)]);
    else if (question === 'split') {
      const stop = v.nodes.findIndex((n) => n.label === /through (\w)\b/.exec(p.prompt)![1]);
      expect(v.roads.reduce((s, r, i) => s + (r.b === stop ? tags[i].load : 0), 0)).toBe(value(p));
    } else if (question === 'effect') {
      const before = Math.max(...restingTimes(v, cars, (_, state) => state !== undefined)[0].times);
      expect(right(p).text!.startsWith(longest < before ? 'It helps' : longest > before ? 'It hurts' : 'It changes nothing')).toBe(true);
    } else {
      const shut = tags.flatMap((t, i) => (t.closed ? [name(i)] : []));
      expect(shut).toEqual(right(p).text!.startsWith('None of them') ? [] : [right(p).text]);
      const before = Math.max(...restingTimes(v, cars, () => false)[0].times);
      if (shut.length) expect(longest).toBeLessThan(before);
    }
  },

  'wing.lights': (p, d) => {
    const {
      question,
      board: b,
      lights,
      fewest,
    } = p.hidden as { question: string; board: { rows: number; cols: number; shape: string; wrap: boolean; states: number }; lights: number[]; fewest: number };
    expect(all(d, '[data-light]').every((g) => g.getAttribute('data-light') === '.')).toBe(true);
    const presses = all(d, '[data-pressed]').reduce((s, r) => s + Number(/×(\d)/.exec(r.parentElement!.textContent!)?.[1] ?? 1), 0);
    expect(presses).toBe(fewest);
    if (b.rows * b.cols <= 16) expect(presses).toBe(searchLights(b.rows, b.cols, b.shape === 'x', b.wrap, b.states, lights).fewest);
    if (question === 'always') {
      const at = all(d, '[data-light]').findIndex((g) => g.querySelector('.sm-right'));
      expect(right(p).text).toMatch(new RegExp(`^R${Math.floor(at / b.cols) + 1}C${(at % b.cols) + 1} `));
      expect(all(d, '[data-light]')[at].querySelector('[data-pressed]')).toBeTruthy();
    }
  },

  'wing.mines': (p, d) => {
    if (p.interaction.type !== 'mines' || p.answer.type !== 'mines') throw new Error('no field');
    const { rows, cols } = p.interaction;
    const mines = new Set(p.answer.mines);
    const want = Array.from({ length: rows * cols }, (_, i) => {
      if (mines.has(i)) return 'M';
      let n = 0;
      for (let r = -1; r <= 1; r++)
        for (let c = -1; c <= 1; c++) {
          const [y, x] = [Math.floor(i / cols) + r, (i % cols) + c];
          if (y >= 0 && y < rows && x >= 0 && x < cols && mines.has(y * cols + x)) n++;
        }
      return String(n);
    });
    expect(all(d, '[data-field]').map((g) => g.getAttribute('data-field'))).toEqual(want);
    expect(all(d, '.mf-ball')).toHaveLength(mines.size);
  },
};

function cube(p: Puzzle, d: HTMLElement) {
  const front = all(d, '[data-front]').map((g) => ({ g, at: centre(points(g.querySelector('polygon')!)) }));
  expect(front).toHaveLength(3);
  // top is highest on the screen; of the other two, left is further left
  const [top, ...rest] = [...front].sort((a, b) => a.at[1] - b.at[1]);
  const [left, side] = rest.sort((a, b) => a.at[0] - b.at[0]);
  const v = right(p).visual!;
  if (v.kind === 'net') {
    // "which is opposite?": the answer is on top, and the square asked about is out of sight underneath
    const [answer] = v.cells;
    expect(faceOf(top.g).print).toBe(
      dom(<VisualView v={v} />)
        .querySelector('path')!
        .getAttribute('d'),
    );
    const net = p.display.blocks.flatMap((b) => (b.type === 'visual' && b.visual.kind === 'net' ? [b.visual] : []))[0];
    expect(top.g.getAttribute('data-cell')).toBe(String(net.cells.findIndex((c) => c.symbol === answer.symbol)));
    return;
  }
  if (v.kind !== 'cube') throw new Error('no cube');
  const option = dom(<VisualView v={v} />);
  for (const [name, face] of [
    ['top', top],
    ['left', left],
    ['right', side],
  ] as const) {
    const want = faceOf(option.querySelector(`[data-side="${name}"]`)!);
    const got = faceOf(face.g);
    expect(got.print).toBe(want.print);
    // letters must also stand the same way round (the option's drawing is a touch flatter)
    if (v.letters) expect(got.up[0] * want.up[0] + got.up[1] * want.up[1]).toBeGreaterThan(0.99);
  }
}

function figureInGap(p: Puzzle, d: HTMLElement) {
  const option = right(p);
  const drawn = d.querySelector('[data-answer] svg')!;
  // the shading patterns have generated names, which differ from one drawing to the next
  const marks = (svg: Element) => svg.innerHTML.replace(/id="[^"]*?(-dots|-stripes)?"/g, 'id="$1"').replace(/url\(#[^)]*?(-dots|-stripes)?\)/g, 'url(#$1)');
  expect(marks(drawn)).toBe(marks(dom(<VisualView v={option.visual!} size="md" />).querySelector('svg')!));
  expect(d.querySelector('[data-answer]')!.closest('.sm-cell')!.textContent).toContain(`Option ${option.label}`);
  // the panels that were given are untouched
  const block = p.display.blocks[0];
  const given = block.type === 'matrix' ? block.cells : block.type === 'sequence' ? block.items : [];
  const gap = given.indexOf(null);
  expect(Number(d.querySelector('[data-answer]')!.closest('.sm-cell')!.getAttribute('data-cell'))).toBe(gap);
}

describe('every animated family ends on the answer', () => {
  it('has a check for every family', () => expect(Object.keys(CHECK).sort()).toEqual([...SHOW_ME_GENERATORS].sort()));

  for (const id of SHOW_ME_GENERATORS)
    it(id, () => {
      let seen = 0;
      for (const d of TIERS)
        for (const p of puzzles(id, d)) {
          const where = `${id} ${p.seed} tier ${d}`;
          const s = buildShow(p);
          expect(s, where).not.toBeNull();
          if (!s) continue;
          seen++;
          const steps = p.explanation.steps;
          expect(s.frames.length, where).toBeGreaterThan(1);
          let at = 0;
          s.frames.forEach((f, i) => {
            expect(f.state.length, where).toBe(s.frames[0].state.length);
            expect(f.state.every(Number.isFinite), where).toBe(true);
            // in step with the numbered explanation, and never back again
            expect(f.step === null || (f.step >= at && f.step < steps.length), `${where} frame ${i} step ${f.step}`).toBe(true);
            at = f.step ?? at;
            expect(f.caption, where).toMatch(/^[A-Z0-9(].*[.?!)]$/s);
            expect(f.caption, where).not.toMatch(/undefined|NaN|null|\.\.|\s{2}/);
            for (const t of i ? [0, 0.35, 0.8, 1] : [1]) expect(renderToStaticMarkup(drawAt(s, i, t)), `${where} frame ${i} at ${t}`).not.toMatch(/undefined|NaN|Infinity/);
          });
          // every step is lit up in turn, except a closing remark about the other options, which has no picture
          for (const rest of steps.slice(at + 1)) expect(rest, where).toMatch(/\bother\b|mirror/i);
          expect(steps.length - 1 - at, where).toBeLessThanOrEqual(1);
          try {
            CHECK[id](p, lastPicture(s), s);
          } catch (e) {
            throw new Error(`${where}: ${(e as Error).message}`, { cause: e });
          }
        }
      expect(seen).toBeGreaterThanOrEqual(PER_TIER);
    });
});

describe('sharing the pictures over the steps', () => {
  it('told moves get their own picture; a summed-up run gets a few, beside its summary', () => {
    const steps = ['How to read it.', 'a', 'b', 'Then five more.', 'z', 'The rest follows.'];
    const moves = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'z', 'y', 'x'];
    const got = tell(moves, (m) => m, steps, 3);
    expect(got.map((g) => [g.moves.join(''), g.step, g.exact])).toEqual([
      ['a', 1, true],
      ['b', 2, true],
      ['cd', 3, false],
      ['ef', 3, false],
      ['g', 3, false],
      ['z', 4, true],
      ['y', 5, false],
      ['x', 5, false],
    ]);
    // nothing is lost or repeated
    expect(got.flatMap((g) => g.moves)).toEqual(moves);
  });
});
