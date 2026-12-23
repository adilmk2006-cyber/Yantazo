/**
 * Independent ground truth for E3 (`spatial.cubeplus`), sharing no geometry
 * with the engine.
 *
 * A net is folded physically with 4×4 matrices: the first square lies flat,
 * print facing the viewer (+z); each flap turns 90° away from the viewer
 * about its hinge, so the print ends up outside. Screen-down is physical −y.
 * Each square's outward normal and the direction of "up" for its print are
 * tracked.
 *
 *  - notnet: each option shape is folded; exactly one does not close.
 *  - opposite / pairs: every assignment of the pictured symbols to the six
 *    outward directions is tried against the drawn views.
 *  - roll: the moves are read from the text and applied with rotations.
 *  - letters: each option is rendered to SVG; the face polygons, the face
 *    matrices and each letter's turn are read back, and the drawn direction
 *    of each letter's top is compared with the folded cube seen from the
 *    corner (projection onto the screen).
 */
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Puzzle, Visual } from '../../types';
import { VisualView } from '../../../ui/render/VisualView';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(10, Math.round(Number(process.env.MV_SEEDS ?? 40) / 4));
type V = [number, number, number];
type M = number[][];
const NAME: Record<string, string> = { circle: 'disc', ring: 'ring', cross: 'plus', xmark: 'cross (×)', square: 'square', diamond: 'diamond', dots4: 'four dots', star4: 'star' };
const byName = (n: string) => Object.keys(NAME).find((k) => NAME[k] === n.toLowerCase())!;

const mul = (a: M, b: M): M => a.map((row) => b[0].map((_, j) => row.reduce((s, v, k) => s + v * b[k][j], 0)));
const ap = (m: M, v: number[], w: number) => [0, 1, 2].map((i) => m[i][0] * v[0] + m[i][1] * v[1] + m[i][2] * v[2] + m[i][3] * w);
const R = (v: number[]): V => v.map((x) => Math.round(x * 1e6) / 1e6 + 0) as V;
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const same = (a: number[], b: number[]) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
function turnAbout([x, y, z]: V, hinge: V): M {
  // +90° about axis through the hinge point (Rodrigues with cos 0, sin 1)
  const r = [
    [x * x, x * y - z, x * z + y],
    [y * x + z, y * y, y * z - x],
    [z * x - y, z * y + x, z * z],
  ];
  const t = (p: V): M => [
    [1, 0, 0, p[0]],
    [0, 1, 0, p[1]],
    [0, 0, 1, p[2]],
    [0, 0, 0, 1],
  ];
  return mul(
    t(hinge),
    mul(
      [
        [...r[0], 0],
        [...r[1], 0],
        [...r[2], 0],
        [0, 0, 0, 1],
      ],
      t([-hinge[0], -hinge[1], -hinge[2]]),
    ),
  );
}
function fold(cells: [number, number][]) {
  const flat = ([x, y]: [number, number]): V => [x + 0.5, -(y + 0.5), 0];
  const at = new Map(cells.map((c, i) => [`${c[0]},${c[1]}`, i]));
  const T: (M | null)[] = cells.map(() => null);
  T[0] = [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];
  const q = [0];
  while (q.length) {
    const p = q.shift()!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const c = at.get(`${cells[p][0] + dx},${cells[p][1] + dy}`);
      if (c === undefined || T[c]) continue;
      const d: V = [dx, -dy, 0];
      const f = flat(cells[p]);
      T[c] = mul(T[p]!, turnAbout([-d[1], d[0], 0], [f[0] + d[0] / 2, f[1] + d[1] / 2, 0]));
      q.push(c);
    }
  }
  return cells.map((_, i) => ({
    normal: R(ap(T[i]!, [0, 0, 1], 0)),
    up: (r: number) =>
      R(
        ap(
          T[i]!,
          [
            [0, 1, 0],
            [1, 0, 0],
            [0, -1, 0],
            [-1, 0, 0],
          ][r],
          0,
        ),
      ),
  }));
}
const closes = (cells: [number, number][]) => new Set(fold(cells).map((f) => f.normal.join())).size === 6;
const units: V[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];
const rotations: M[] = [];
for (const a of units)
  for (const b of units)
    if (dot(a, b) === 0) {
      const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      rotations.push([0, 1, 2].map((i) => [a[i], b[i], c[i], 0]).concat([[0, 0, 0, 1]]));
    }
// the viewer looks at the corner from (1, 1, 1); screen right and screen up (y up)
const SR: V = [-1 / Math.SQRT2, 1 / Math.SQRT2, 0];
const SU: V = [-1 / Math.sqrt(6), -1 / Math.sqrt(6), 2 / Math.sqrt(6)];
const toScreen = (v: number[]) => [dot(v, SR), -dot(v, SU)]; // SVG y grows down
const cos = (a: number[], b: number[]) => (a[0] * b[0] + a[1] * b[1]) / Math.hypot(a[0], a[1]) / Math.hypot(b[0], b[1]);

/** Read a rendered cube picture: for each drawn face, its outward direction (from where it is drawn) and its letter's drawn direction. */
function readCube(v: Visual) {
  const svg = renderToStaticMarkup(createElement(VisualView, { v }));
  const faces = [...svg.matchAll(/<g data-side="(\w+)"><polygon points="([^"]+)"[^>]*>(?:<\/polygon>)?<g transform="matrix\(([^)]+)\)"><text[^>]*data-letter="(\w)" data-rot="(\d)"/g)];
  expect(faces.length).toBe(3);
  return faces.map(([, , pts, mat, letter, rot]) => {
    const p = pts.split(' ').map((xy) => xy.split(',').map(Number));
    const centre = [p.reduce((s, q) => s + q[0], 0) / p.length - 50, p.reduce((s, q) => s + q[1], 0) / p.length - 50];
    const normal = units.reduce((best, n) => (cos(toScreen(n), centre) > cos(toScreen(best), centre) ? n : best));
    const [a, b, c, d] = mat.split(' ').map(Number);
    let [x, y] = [0, -1];
    for (let k = 0; k < Number(rot); k++) [x, y] = [-y, x]; // clockwise on screen
    return { normal, letter, dir: [a * x + c * y, b * x + d * y] };
  });
}

function check(p: Puzzle) {
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  const choices = p.interaction.choices;
  const ci = choices.findIndex((c) => c.id === (p.answer as { correct: string }).correct);
  const blocks = p.display.blocks;
  const prompt = p.prompt;
  if (/cannot|can NOT/.test(prompt)) {
    const ok = choices.map((c) => closes((c.visual as Extract<Visual, { kind: 'net' }>).cells.map((x) => [x.x, x.y])));
    expect(ok.filter((x) => !x).length).toBe(1);
    expect(ok[ci]).toBe(false);
    const ans = p.explanation.answerVisual as Extract<Visual, { kind: 'net' }>;
    const f = fold(ans.cells.map((x) => [x.x, x.y]));
    expect(f[ans.marked![0]].normal).toEqual(f[ans.marked![1]].normal);
    return;
  }
  if (/views of the same cube/.test(prompt)) {
    const views = (blocks[0] as { items: { visual: Extract<Visual, { kind: 'cube' }> }[] }).items.map((it) => it.visual);
    const six = /The six faces show: (.+?)\./
      .exec(prompt)![1]
      .split(/, | and /)
      .map(byName);
    expect(new Set(six).size).toBe(6);
    // each drawn face's outward direction, read from the rendered picture's layout (left, right, top)
    const L: V = [1, 0, 0];
    const Rt: V = [0, 1, 0];
    const Tp: V = [0, 0, 1];
    const fits: Record<string, V>[] = [];
    const perms = (xs: V[]): V[][] => (xs.length ? xs.flatMap((x, i) => perms(xs.filter((_, j) => j !== i)).map((r) => [x, ...r])) : [[]]);
    for (const perm of perms(units)) {
      const at: Record<string, V> = Object.fromEntries(six.map((s, i) => [s, perm[i]]));
      // some turn of the cube puts each view's three faces at left, right and top
      if (views.every((v) => rotations.some((rot) => same(ap(rot, at[v.left], 0), L) && same(ap(rot, at[v.right], 0), Rt) && same(ap(rot, at[v.top], 0), Tp)))) fits.push(at);
    }
    expect(fits.length).toBeGreaterThan(0);
    const oppIn = (at: Record<string, V>, s: string) =>
      six.find((x) =>
        same(
          at[x],
          at[s].map((y) => -y),
        ),
      )!;
    const m = /opposite the (.+)\?$/.exec(prompt);
    if (m) {
      const S = byName(m[1]);
      const good = choices.map((c) => fits.every((at) => oppIn(at, S) === byName(c.text!)));
      expect(good.filter(Boolean).length).toBe(1);
      expect(good[ci]).toBe(true);
    } else {
      const pairsOf = (t: string) => t.split('; ').map((pr) => pr.split(' – ').map(byName));
      const good = choices.map((c) => fits.every((at) => pairsOf(c.text!).every(([a, b]) => oppIn(at, a) === b)));
      expect(good.filter(Boolean).length).toBe(1);
      expect(good[ci]).toBe(true);
    }
    return;
  }
  if (/tipped over one edge/.test(prompt)) {
    const moves = /grid — (.+?) — so/.exec(prompt)![1].split(', ');
    let face: Record<string, V>;
    if (blocks[0].type === 'list') {
      const get = (k: string) => byName((blocks[0] as { items: string[] }).items.find((x) => x.startsWith(k))!.split(': ')[1]);
      face = { [get('Top')]: [0, 0, 1], [get('Bottom')]: [0, 0, -1], [get('North')]: [0, 1, 0], [get('South')]: [0, -1, 0], [get('East')]: [1, 0, 0], [get('West')]: [-1, 0, 0] };
    } else {
      const net = (blocks[0] as { visual: Extract<Visual, { kind: 'net' }> }).visual;
      const f = fold(net.cells.map((x) => [x.x, x.y]));
      const m2 = /with the (.+?) on top and the (.+?) facing north/.exec(prompt)!;
      const top = net.cells.findIndex((c) => c.symbol === byName(m2[1]));
      const north = net.cells.findIndex((c) => c.symbol === byName(m2[2]));
      const rot = rotations.find((r) => same(ap(r, f[top].normal, 0), [0, 0, 1]) && same(ap(r, f[north].normal, 0), [0, 1, 0]))!;
      face = Object.fromEntries(net.cells.map((c, i) => [c.symbol, R(ap(rot, f[i].normal, 0))]));
    }
    // rolling towards d turns the top (z) to d: a quarter turn about z × d … written out per direction
    const turn: Record<string, (v: V) => V> = {
      north: ([x, y, z]) => [x, z, -y],
      south: ([x, y, z]) => [x, -z, y],
      east: ([x, y, z]) => [z, y, -x],
      west: ([x, y, z]) => [-z, y, x],
    };
    for (const d of moves) for (const k of Object.keys(face)) face[k] = R(turn[d](face[k]));
    const top = Object.keys(face).find((k) => same(face[k], [0, 0, 1]))!;
    expect(byName(choices[ci].text!)).toBe(top);
    return;
  }
  // letters
  const net = (blocks[0] as { visual: Extract<Visual, { kind: 'net' }> }).visual;
  const f = fold(net.cells.map((x) => [x.x, x.y]));
  const cube = net.cells.map((c, i) => ({ letter: c.letter!, normal: f[i].normal, up: f[i].up(c.rot ?? 0) }));
  const possible = choices.map((c) => {
    const drawn = readCube(c.visual!);
    return rotations.some((rot) =>
      drawn.every((d) => {
        const face = cube.find((x) => x.letter === d.letter)!;
        return same(ap(rot, face.normal, 0), d.normal) && cos(toScreen(ap(rot, face.up, 0)), d.dir) > 0.95;
      }),
    );
  });
  expect(possible.filter(Boolean).length).toBe(1);
  expect(possible[ci]).toBe(true);
}

describe('spatial.cubeplus — independent check', () => {
  const puzzles = samplePuzzles('spatial.cubeplus', PER_TIER, 'ind-cube');
  it('samples every tier and every mode', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    process.stdout.write(`modes: ${[...new Set(puzzles.map((p) => (p.hidden as { mode: string }).mode))].join(',')}\n`);
    expect(new Set(puzzles.map((p) => (p.hidden as { mode: string }).mode)).size).toBe(5);
  });
  for (const p of puzzles) it(`${p.id}: the marked option is the only right one`, () => check(p));
});
