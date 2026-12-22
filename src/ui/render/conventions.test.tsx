/**
 * Renderer conventions, measured from the SVG the game actually draws.
 *
 * The engine assumes: glyph `rot` turns clockwise on screen in 45° steps;
 * `mirror` reflects before rotating; stripes keep one screen angle however a
 * glyph is turned; each shape's symmetry table (period, achiral) matches its
 * outline; cube faces, the walker's arrow, cell grids and matchstick segments
 * sit where the engine's text says they are. Every check here parses the
 * rendered markup and does its own geometry.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CubeSymbol, Figure, Glyph, ShapeKind, Visual } from '../../engine/types';
import { directionName, flipFigure, mirrorFigure, rotateFigure, shapeInfo } from '../../engine/visual/shapes';
import { FigureView, PathGrid, VisualView } from './VisualView';
import { cubeSymbolShape, shapePath } from './shapes';
import { GLYPHS } from '../../engine/codes/glyphs';
import { MAPS } from '../../engine/content/onestroke';
import { magicLetters, magicPoints } from '../../engine/grids/magic';

type P = [number, number];
type Affine = [number, number, number, number, number, number]; // a b c d e f (SVG matrix)

const compose = (m: Affine, n: Affine): Affine => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const applyM = (m: Affine, [x, y]: P): P => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** Parses an SVG transform list (translate, rotate, scale, matrix). Leftmost applies last. */
function parseTransform(t: string): Affine {
  let m: Affine = [1, 0, 0, 1, 0, 0];
  for (const [, name, args] of t.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const v = args.split(/[\s,]+/).filter(Boolean).map(Number);
    let n: Affine;
    if (name === 'translate') n = [1, 0, 0, 1, v[0], v[1] ?? 0];
    else if (name === 'scale') n = [v[0], 0, 0, v[1] ?? v[0], 0, 0];
    else if (name === 'rotate') {
      const a = (v[0] * Math.PI) / 180;
      n = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0];
    } else if (name === 'matrix') n = v as Affine;
    else throw new Error(`unsupported transform ${name}`);
    m = compose(m, n);
  }
  return m;
}

/** Samples an absolute SVG path made of M, L, C, A and Z commands. */
function samplePath(d: string, per = 24): P[] {
  const tokens = d.match(/[MLCAZ]|-?\d*\.?\d+(?:e-?\d+)?/gi)!;
  const out: P[] = [];
  let i = 0;
  let cur: P = [0, 0];
  let start: P = [0, 0];
  const num = () => Number(tokens[i++]);
  const line = (to: P) => {
    for (let k = 1; k <= per; k++) out.push([cur[0] + ((to[0] - cur[0]) * k) / per, cur[1] + ((to[1] - cur[1]) * k) / per]);
    cur = to;
  };
  while (i < tokens.length) {
    const cmd = tokens[i++];
    if (cmd === 'M') {
      cur = [num(), num()];
      start = cur;
      out.push(cur);
    } else if (cmd === 'L') line([num(), num()]);
    else if (cmd === 'Z' || cmd === 'z') line(start);
    else if (cmd === 'C') {
      const c1: P = [num(), num()];
      const c2: P = [num(), num()];
      const to: P = [num(), num()];
      for (let k = 1; k <= per; k++) {
        const t = k / per;
        const u = 1 - t;
        out.push([u * u * u * cur[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * to[0], u * u * u * cur[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * to[1]]);
      }
      cur = to;
    } else if (cmd === 'A') {
      let rx = num();
      let ry = num();
      num(); // x-axis rotation (always 0 here)
      const large = num();
      const sweep = num();
      const to: P = [num(), num()];
      // endpoint → centre parameterisation (SVG 1.1, F.6.5) with φ = 0
      const x1p = (cur[0] - to[0]) / 2;
      const y1p = (cur[1] - to[1]) / 2;
      const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
      if (lam > 1) {
        rx *= Math.sqrt(lam);
        ry *= Math.sqrt(lam);
      }
      const num2 = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
      const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
      const co = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num2 / den));
      const cxp = (co * rx * y1p) / ry;
      const cyp = (-co * ry * x1p) / rx;
      const cx = cxp + (cur[0] + to[0]) / 2;
      const cy = cyp + (cur[1] + to[1]) / 2;
      const ang = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
      const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
      let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
      if (!sweep && dt > 0) dt -= 2 * Math.PI;
      if (sweep && dt < 0) dt += 2 * Math.PI;
      for (let k = 1; k <= per; k++) {
        const t = t1 + (dt * k) / per;
        out.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
      }
      cur = to;
    } else throw new Error(`unsupported path command ${cmd}`);
  }
  return out;
}

/** Largest distance from any point of one cloud to the nearest point of the other (both ways). */
function cloudDistance(a: P[], b: P[]): number {
  const directed = (x: P[], y: P[]) => Math.max(...x.map((p) => Math.min(...y.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])))));
  return Math.max(directed(a, b), directed(b, a));
}

const turnCW = ([x, y]: P, steps: number, about: P = [0, 0]): P => {
  const a = (steps * Math.PI) / 4;
  const dx = x - about[0];
  const dy = y - about[1];
  // on a y-down screen this formula turns clockwise
  return [about[0] + dx * Math.cos(a) - dy * Math.sin(a), about[1] + dx * Math.sin(a) + dy * Math.cos(a)];
};

/** The rendered outline of every glyph in a figure, in screen coordinates. */
function renderedGlyphs(f: Figure): P[][] {
  const html = renderToStaticMarkup(<FigureView figure={f} />);
  return [...html.matchAll(/<path d="([^"]+)" transform="([^"]+)"/g)].map(([, d, t]) => samplePath(d, 12).map((p) => applyM(parseTransform(t), p)));
}

const glyph = (over: Partial<Glyph>): Glyph => ({ shape: 'arrow', x: 50, y: 50, r: 20, rot: 0, shade: 0, ...over });

describe('glyph orientation as drawn', () => {
  it('rot turns clockwise on screen in 45° steps, starting from "up"', () => {
    for (let k = 0; k < 8; k++) {
      const [outline] = renderedGlyphs({ glyphs: [glyph({ rot: k })] });
      // the arrow's tip is its point farthest from the centre
      const tip = outline.reduce((best, p) => (Math.hypot(p[0] - 50, p[1] - 50) > Math.hypot(best[0] - 50, best[1] - 50) ? p : best));
      const expected = turnCW([50, 30], k, [50, 50]);
      expect(Math.hypot(tip[0] - expected[0], tip[1] - expected[1]), `rot ${k}`).toBeLessThan(0.01);
    }
    expect([0, 2, 4, 6].map(directionName)).toEqual(['up', 'right', 'down', 'left']);
  });

  it('mirror reflects the shape about its own vertical axis before rotating', () => {
    const plain = renderedGlyphs({ glyphs: [glyph({ shape: 'flag', rot: 0 })] })[0];
    for (let k = 0; k < 8; k++) {
      const drawn = renderedGlyphs({ glyphs: [glyph({ shape: 'flag', rot: k, mirror: true })] })[0];
      const expected = plain.map(([x, y]) => turnCW([100 - x, y], k, [50, 50]));
      expect(cloudDistance(drawn, expected), `rot ${k}`).toBeLessThan(0.01);
    }
  });

  it('rotateFigure, mirrorFigure and flipFigure move the drawing exactly as named', () => {
    const fig: Figure = {
      glyphs: [glyph({ shape: 'lshape', x: 30, y: 25, r: 12, rot: 1 }), glyph({ shape: 'flag', x: 70, y: 60, r: 14, rot: 3, mirror: true }), glyph({ shape: 'arrow', x: 40, y: 75, r: 10, rot: 6 })],
    };
    const before = renderedGlyphs(fig);
    for (let k = 1; k < 8; k++) {
      const after = renderedGlyphs(rotateFigure(fig, k));
      before.forEach((g, i) => expect(cloudDistance(after[i], g.map((p) => turnCW(p, k, [50, 50]))), `rotate ${k}`).toBeLessThan(0.2));
    }
    const mirrored = renderedGlyphs(mirrorFigure(fig));
    before.forEach((g, i) => expect(cloudDistance(mirrored[i], g.map(([x, y]) => [100 - x, y] as P))).toBeLessThan(0.2));
    const flipped = renderedGlyphs(flipFigure(fig));
    before.forEach((g, i) => expect(cloudDistance(flipped[i], g.map(([x, y]) => [x, 100 - y] as P))).toBeLessThan(0.2));
  });

  it('stripes keep the same screen angle whatever the rotation or mirroring', () => {
    const directions: number[] = [];
    for (let k = 0; k < 8; k++)
      for (const mirror of [false, true]) {
        const html = renderToStaticMarkup(<FigureView figure={{ glyphs: [glyph({ shape: 'lshape', rot: k, mirror, shade: 2 })] }} />);
        const glyphT = parseTransform(html.match(/<path d="[^"]+" transform="([^"]+)"/)![1]);
        // the glyph's own pattern if it has one, else the shared stripes pattern
        const local = html.match(/<pattern id="st[^"]*"[^>]*patternTransform="([^"]+)"/);
        const shared = html.match(/<pattern id="[^"]*-stripes"[^>]*patternTransform="([^"]+)"/);
        const patternT = parseTransform((local ?? shared)![1]);
        // stripes are tall thin bars: direction (0, 1) in pattern space
        const v = applyM(compose([glyphT[0], glyphT[1], glyphT[2], glyphT[3], 0, 0], [patternT[0], patternT[1], patternT[2], patternT[3], 0, 0]), [0, 1]);
        directions.push(((Math.atan2(v[1], v[0]) * 180) / Math.PI + 360) % 180);
      }
    for (const d of directions) expect(Math.abs(d - directions[0])).toBeLessThan(0.5);
  });

  it("each shape's symmetry table matches its drawn outline", () => {
    const kinds: ShapeKind[] = ['circle', 'square', 'triangle', 'diamond', 'pentagon', 'hexagon', 'star', 'cross', 'heart', 'arrow', 'semicircle', 'drop', 'lshape', 'flag', 'ring', 'xmark', 'star4', 'dots4'];
    for (const kind of kinds) {
      const outline = samplePath(shapePath(kind), 40);
      const same = (pts: P[]) => cloudDistance(pts, outline) < 0.04;
      let period = 8;
      for (const k of [1, 2, 4]) {
        if (same(outline.map((p) => turnCW(p, k)))) {
          period = k;
          break;
        }
      }
      expect(period, `${kind} period`).toBe(shapeInfo(kind).period);
      expect(same(outline.map(([x, y]) => [-x, y] as P)), `${kind} mirror symmetry`).toBe(shapeInfo(kind).achiral);
    }
  });
});

describe('other renderers place things where the engine says', () => {
  it('cube views draw the top, left and right symbols on the matching faces', () => {
    const syms: CubeSymbol[] = ['square', 'circle', 'star4'];
    const v: Visual = { kind: 'cube', top: syms[0], left: syms[1], right: syms[2] };
    const html = renderToStaticMarkup(<VisualView v={v} />);
    const faces = [...html.matchAll(/<polygon points="([^"]+)"[^>]*>(?:<\/polygon>)?<g transform="([^"]+)"><path d="([^"]+)"/g)].map(([, pts, t, d]) => {
      const corners = pts.split(' ').map((s) => s.split(',').map(Number) as P);
      const centre: P = [corners.reduce((a, c) => a + c[0], 0) / 4, corners.reduce((a, c) => a + c[1], 0) / 4];
      const symbolAt = applyM(compose(parseTransform(t), parseTransform('translate(0.5 0.5) scale(0.3)')), [0, 0]);
      const symbol = syms.find((s) => shapePath(cubeSymbolShape(s)) === d);
      return { centre, symbolAt, symbol };
    });
    expect(faces).toHaveLength(3);
    const top = faces.reduce((a, b) => (a.centre[1] < b.centre[1] ? a : b));
    const lower = faces.filter((f) => f !== top).sort((a, b) => a.centre[0] - b.centre[0]);
    expect(top.symbol).toBe(v.top);
    expect(lower[0].symbol).toBe(v.left);
    expect(lower[1].symbol).toBe(v.right);
    for (const f of faces) expect(Math.hypot(f.symbolAt[0] - f.centre[0], f.symbolAt[1] - f.centre[1])).toBeLessThan(1);
  });

  it("the walker's arrow points north, east, south and west for facing 0–3", () => {
    const want: P[] = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ];
    for (const facing of [0, 1, 2, 3] as const) {
      const html = renderToStaticMarkup(<PathGrid v={{ kind: 'path-grid', rows: 4, cols: 4, start: [1, 1], facing }} size="md" />);
      const t = parseTransform(html.match(/<g transform="([^"]+)" class="grid-start"/)![1]);
      const centre = applyM(t, [0, 0]);
      const tip = applyM(t, [0, -5]);
      expect(Math.sign(Math.round(tip[0] - centre[0]))).toBe(want[facing][0]);
      expect(Math.sign(Math.round(tip[1] - centre[1]))).toBe(want[facing][1]);
    }
  });

  it('cells grow right with x and down with y', () => {
    const html = renderToStaticMarkup(<VisualView v={{ kind: 'cells', w: 3, h: 2, layers: [{ cells: [[0, 0], [2, 0], [0, 1]], style: 'solid' }] }} />);
    const rects = [...html.matchAll(/<rect x="([\d.]+)" y="([\d.]+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(rects[1][0]).toBeGreaterThan(rects[0][0]); // (2,0) right of (0,0)
    expect(rects[1][1]).toBe(rects[0][1]);
    expect(rects[2][1]).toBeGreaterThan(rects[0][1]); // (0,1) below (0,0)
    expect(rects[2][0]).toBe(rects[0][0]);
  });

  it('matchstick digits draw exactly the seven-segment sticks', () => {
    // where each segment sits in a 26 × 52 digit cell
    const segmentAt = ([x1, y1, x2, y2]: number[]): string => {
      const vertical = x1 === x2;
      const midY = (y1 + y2) / 2;
      if (!vertical) return midY < 13 ? 'a' : midY > 39 ? 'd' : 'g';
      if (x1 > 13) return midY < 26 ? 'b' : 'c';
      return midY < 26 ? 'f' : 'e';
    };
    const SEVEN: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg', '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg' };
    for (const [digit, segs] of Object.entries(SEVEN)) {
      const html = renderToStaticMarkup(<VisualView v={{ kind: 'matchsticks', text: digit }} />);
      const lines = [...html.matchAll(/<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
      expect(lines.map(segmentAt).sort().join(''), `digit ${digit}`).toBe(segs.split('').sort().join(''));
    }
    const count = (text: string) => (renderToStaticMarkup(<VisualView v={{ kind: 'matchsticks', text }} />).match(/<line /g) ?? []).length;
    expect(count('+')).toBe(2);
    expect(count('-')).toBe(1);
    expect(count('=')).toBe(2);
  });

  it('number grids draw cell i at column i mod n, row i div n, with boxes, cages and marks where stated', () => {
    // 4×4, values 0..15 as text so every cell is identifiable
    const values = Array.from({ length: 16 }, (_, i) => String(i));
    const boxes = [0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3];
    const v: Visual = { kind: 'numgrid', rows: 4, cols: 4, values, boxes, cages: [{ cells: [5, 6], label: '9' }], shaded: [15], wrong: [3], given: values.map((_, i) => i === 0) };
    const html = renderToStaticMarkup(<VisualView v={v} />);
    const texts = [...html.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*class="ng-value[^"]*"[^>]*>(\d+)<\/text>/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), i: Number(m[3]) }));
    expect(texts).toHaveLength(16);
    for (const t of texts) {
      const col = Math.floor((t.x - 2) / 20);
      const row = Math.floor((t.y - 2) / 20);
      expect([row, col], `cell ${t.i}`).toEqual([Math.floor(t.i / 4), t.i % 4]);
    }
    // only cell 0 is drawn as a given
    expect((html.match(/ng-value is-given/g) ?? []).length).toBe(1);
    expect(html).toMatch(/class="ng-value is-given"[^>]*>0</);
    // thick box lines exactly between the 2×2 boxes: one vertical and one horizontal line through the middle
    const thick = [...html.matchAll(/<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)" class="ng-line-box"/g)].map((m) => m.slice(1).map(Number));
    expect(thick).toHaveLength(8); // 4 vertical unit segments at x = 42, 4 horizontal at y = 42
    expect(thick.every(([x1, y1, x2, y2]) => (x1 === 42 && x2 === 42) || (y1 === 42 && y2 === 42))).toBe(true);
    // the cage outline surrounds cells 5 and 6 only (row 1, columns 1–2) and carries its label in cell 5
    const cage = [...html.matchAll(/<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)" class="ng-cage"/g)].map((m) => m.slice(1).map(Number));
    expect(cage).toHaveLength(6); // 2 top + 2 bottom + left + right
    for (const [x1, y1, x2, y2] of cage) {
      expect(Math.min(x1, x2)).toBeGreaterThanOrEqual(22);
      expect(Math.max(x1, x2)).toBeLessThanOrEqual(62);
      expect(Math.min(y1, y2)).toBeGreaterThanOrEqual(22);
      expect(Math.max(y1, y2)).toBeLessThanOrEqual(42);
    }
    expect(html).toMatch(/<text x="25" y="28.2" class="ng-cage-label">9<\/text>/);
    // shading on cell 15 (bottom right), the wrong mark on cell 3 (top right)
    expect(html).toMatch(/<rect x="62" y="62" width="20" height="20" fill="url\(#[^)]+\)" class="ng-shaded"/);
    expect(html).toMatch(/<g class="ng-wrong"><rect x="63.2" y="3.2"/);
    // and the spoken description agrees
    expect(html).toContain('Row 1: 0, 1, 2, 3.');
    expect(html).toContain('Shaded (even) cells: R4C4.');
    expect(html).toContain('Cage 9: R2C2, R2C3.');
    expect(html).toContain('Wrong cells: R1C4.');
  });

  it('pixel pictures draw cell i at column i mod n, row i div n, and describe the same picture', () => {
    // an L in a 3×4 picture: column 1 filled in rows 1–3, then row 3 filled across
    const cells = [true, false, false, false, true, false, false, false, true, true, true, false];
    const html = renderToStaticMarkup(<VisualView v={{ kind: 'pixels', rows: 3, cols: 4, cells, wrong: [11] }} />);
    const on = [...html.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="10" height="10" class="px-on"/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(on.map(([x, y]) => (y - 1) / 10 * 4 + (x - 1) / 10)).toEqual([0, 4, 8, 9, 10]);
    expect(html).toContain('3 by 4 picture. Filled cells, row by row (column numbers): row 1: 1; row 2: 1; row 3: 1 to 3. Wrong cells: R3C4.');
    expect(html).toMatch(/<g class="px-wrong"><rect x="31.8" y="21.8"/);
  });

  it('cipher pictures draw what their descriptions say: code above, decoded letter below, glyphs by their paths', () => {
    // letters: "WKH" decoded as THE, its middle letter marked wrong
    const v: Visual = { kind: 'cipher', words: [[{ sym: 'W', out: 'T' }, { sym: 'K', out: 'X', wrong: true }, { sym: 'H', out: 'E' }]] };
    const html = renderToStaticMarkup(<VisualView v={v} />);
    expect(html).toContain('aria-label="Coded message, 1 word: WKH = TXE (wrong: K)."');
    const syms = [...html.matchAll(/<span class="cv-sym">([A-Z])<\/span>/g)].map((m) => m[1]);
    const outs = [...html.matchAll(/<span class="cv-out">([A-Z])/g)].map((m) => m[1]);
    expect(syms.join('')).toBe('WKH');
    expect(outs.join('')).toBe('TXE');
    expect(html.match(/class="cv-cell is-wrong"/g)).toHaveLength(1);
    // glyphs: each drawn path is the named glyph's own path
    const g = GLYPHS.slice(0, 3);
    const gv: Visual = { kind: 'cipher', glyphs: true, words: [g.map((x, i) => ({ sym: x.id, out: 'ABC'[i] }))] };
    const ghtml = renderToStaticMarkup(<VisualView v={gv} />);
    expect(ghtml).toContain(`aria-label="Coded message, 1 word: (${g.map((x) => x.name).join(', ')}) = ABC."`);
    const paths = [...ghtml.matchAll(/<svg viewBox="0 0 20 20"[^>]*>(?:<path d="([^"]*)"><\/path>)?/g)].map((m) => m[1] ?? '');
    expect(paths).toEqual(g.map((x) => x.d));
  });

  it('one-stroke drawings draw what their descriptions say: the listed lines, the new line, the counts', () => {
    const v: Visual = {
      kind: 'graph',
      nodes: [
        { x: 10, y: 10, label: 'A' },
        { x: 90, y: 10, label: 'B' },
        { x: 50, y: 80, label: 'C' },
      ],
      edges: [
        [0, 1],
        [1, 2],
      ],
      added: [2, 0],
      degrees: true,
    };
    const html = renderToStaticMarkup(<VisualView v={v} />);
    expect(html).toContain('aria-label="A drawing with 3 points and 2 lines: A–B, B–C. A new line C–A is drawn. Lines at each point: A 2, B 2, C 2."');
    const lines = [...html.matchAll(/<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)" class="gr-line( is-added)?"/g)].map((m) => `${m[1]},${m[2]}>${m[3]},${m[4]}${m[5] ? ' new' : ''}`);
    expect(lines).toEqual(['10,10>90,10', '90,10>50,80', '50,80>10,10 new']);
    expect([...html.matchAll(/<tspan class="gr-count"> (\d+)<\/tspan>/g)].map((m) => m[1])).toEqual(['2', '2', '2']);
    // no odd point, so no ring; with C–A rubbed out instead, A and C would be odd and ringed
    expect(html).not.toContain('gr-odd');
    const odd = renderToStaticMarkup(<VisualView v={{ ...v, added: undefined, edges: [[0, 1], [1, 2], [2, 0]], removed: 2 } as Visual} />);
    expect(odd).toContain('The line C–A is rubbed out. Lines at each point: A 1 (odd), B 2, C 1 (odd).');
    expect(odd.match(/class="gr-odd"/g)).toHaveLength(2);
  });

  it('bridge maps put each numbered bridge on its slot, joining the regions the description names', () => {
    const v: Visual = { kind: 'bridges', layout: 'two-islands', bridges: [{ a: 0, b: 2, slot: 0 }, { a: 2, b: 3, slot: 1 }], removed: 1, degrees: true };
    const html = renderToStaticMarkup(<VisualView v={v} />);
    expect(html).toContain('2 bridges: bridge 1 joins A and C; bridge 2 (C–D) is taken down. Bridges on each piece of land: A 1 (odd), B 0, C 1 (odd), D 0.');
    // bridge 1 is the north bank–west island slot 0, bridge 2 the west–east island slot 1 (drawn as taken down)
    const decks = [...html.matchAll(/<g class="br ([^"]*)"><line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)" class="br-deck"/g)].map((m) => `${m[2]},${m[3]}>${m[4]},${m[5]}${m[1].includes('is-removed') ? ' down' : ''}`);
    expect(decks).toEqual([MAPS['two-islands'].slots['0-2'][0], MAPS['two-islands'].slots['2-3'][1]].map(([a, b, c, d], i) => `${a},${b}>${c},${d}${i === 1 ? ' down' : ''}`));
    expect([...html.matchAll(/class="br-num">([\d+]+)</g)].map((m) => m[1])).toEqual(['1', '2']);
  });

  it('kakuro clue tiles put the across total above the diagonal and the down total below it, as described', () => {
    const v: Visual = { kind: 'numgrid', rows: 3, cols: 3, values: ['', '', '', '', '1', '2', '', '8', '9'], blocked: [{ cell: 0 }, { cell: 1, down: 9 }, { cell: 2, down: 11 }, { cell: 3, across: 3 }, { cell: 6, across: 17 }] };
    const html = renderToStaticMarkup(<VisualView v={v} />);
    expect(html).toContain('Row 1: (black), (clue down 9), (clue down 11). Row 2: (clue across 3), 1, 2. Row 3: (clue across 17), 8, 9.');
    // cell 1 (top row) sits at x 22..42, y 2..22 (margin 2, 20 per cell): its down total is drawn low and on the left
    expect(html).toMatch(/<text x="24.2" y="19.4" class="ng-clue">9<\/text>/);
    // cell 3 sits at y 22..42: an across total is drawn high and on the right, right-aligned
    expect(html).toMatch(/<text x="19.8" y="29.4" text-anchor="end" class="ng-clue">3<\/text>/);
    // a clue tile is crossed by its diagonal; the plain black corner is not
    expect(html.match(/class="ng-block-diag"/g)).toHaveLength(4);
  });

  it('magic triangles and stars put each number in the circle the description names, and the asked circle shows ?', () => {
    for (const shape of ['triangle', 'star'] as const) {
      const n = shape === 'triangle' ? 9 : 10;
      const values = Array.from({ length: n }, (_, i) => (i % 3 === 0 ? null : i + 1));
      const star = values.findIndex((v) => v === null);
      const v: Visual = { kind: 'magic', shape, values, star };
      const html = renderToStaticMarkup(<VisualView v={v} />);
      const pts = magicPoints(shape);
      const letters = magicLetters(shape);
      // each value is drawn at its own circle's centre
      const drawn = [...html.matchAll(/<text x="([\d.]+)" y="([\d.]+)" class="mg-value">([^<]*)<\/text>/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) - 3.3, t: m[3] }));
      expect(drawn).toHaveLength(n);
      drawn.forEach((d, i) => {
        expect(Math.abs(d.x - pts[i].x) + Math.abs(d.y - pts[i].y)).toBeLessThan(0.01);
        expect(d.t).toBe(i === star ? '?' : values[i] === null ? '' : String(values[i]));
      });
      // the description names the asked circle by its drawn letter as starred
      const label = html.match(/aria-label="([^"]*)"/)![1];
      expect(label).toMatch(new RegExp(`line [^:]*${letters[star]}[^:]*:`));
      expect(label.split('starred').length - 1).toBe(shape === 'triangle' ? (star < 3 ? 2 : 1) : 2);
    }
  });

  it('the cipher glyph alphabet has 26 different shapes with 26 different names', () => {
    expect(GLYPHS).toHaveLength(26);
    expect(new Set(GLYPHS.map((x) => x.name)).size).toBe(26);
    expect(new Set(GLYPHS.map((x) => `${x.d}|${JSON.stringify(x.dots ?? [])}`)).size).toBe(26);
  });

  it('chance scenes draw what their descriptions say: open doors, the picked door, dice pips', () => {
    // 5 doors, door 1 picked, doors 3 and 5 open: crosses sit on the open doors' columns, the arrow over door 1
    const doors = renderToStaticMarkup(<VisualView v={{ kind: 'chance', scene: 'doors', n: 5, picked: 0, open: [2, 4] }} />);
    const doorX = [...doors.matchAll(/<rect x="([\d.]+)" y="10" width="26" height="44" rx="2" class="ch-door( is-open)?"/g)].map((m) => ({ x: Number(m[1]), open: !!m[2] }));
    expect(doorX.map((d) => d.open)).toEqual([false, false, true, false, true]);
    const crosses = [...doors.matchAll(/<path d="M([\d.]+) 30l12 12m0 -12l-12 12" class="ch-empty"/g)].map((m) => Number(m[1]) - 7);
    expect(crosses).toEqual([doorX[2].x, doorX[4].x]);
    const pick = doors.match(/<path d="M([\d.]+) 2l-5 -0 5 6 5 -6z" class="ch-pick"/)!;
    expect(Number(pick[1]) - 13).toBe(doorX[0].x);
    expect(doors).toContain('Your pick: door 1. Open and empty: door 3 and door 5.');
    // dice faces 1–6: the number of pips equals the face
    for (let f = 1; f <= 6; f++) {
      const html = renderToStaticMarkup(<VisualView v={{ kind: 'chance', scene: 'dice', dice: [{ face: f }] }} />);
      expect((html.match(/class="ch-pip"/g) ?? []).length, `face ${f}`).toBe(f);
    }
  });

  it('KenKen-style cages: labels only, thick lines exactly where two cages meet', () => {
    // 2×2 grid, cages {0,1} "3+" and {2,3} "1−": one horizontal border between rows 1 and 2
    const v: Visual = { kind: 'numgrid', rows: 2, cols: 2, values: [null, null, null, null], boxes: [0, 0, 1, 1], cages: [{ cells: [0, 1], label: '3+' }, { cells: [2, 3], label: '1−' }], cageLines: 'none' };
    const html = renderToStaticMarkup(<VisualView v={v} />);
    expect(html).not.toContain('class="ng-cage"');
    expect(html).toMatch(/class="ng-cage-label">3\+</);
    expect(html).toMatch(/class="ng-cage-label">1−</);
    const thick = [...html.matchAll(/<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)" class="ng-line-box"/g)].map((m) => m.slice(1).map(Number));
    expect(thick).toEqual([
      [2, 22, 22, 22],
      [22, 22, 42, 22],
    ]);
  });

  it('edge clues sit outside their own row or column, on the named side', () => {
    // distinct clue values so each one can be found: top 1–3, bottom 4–6, left 7–9 (as text)
    const v: Visual = { kind: 'numgrid', rows: 3, cols: 3, values: new Array(9).fill(null), edges: { top: ['1', '2', '3'], bottom: ['4', '5', '6'], left: ['7', '8', '9'], right: [null, 'R', null] } };
    const html = renderToStaticMarkup(<VisualView v={v} />);
    const at = (t: string) => {
      const m = html.match(new RegExp(`<text x="([\\d.]+)" y="([\\d.]+)"[^>]*>${t}</text>`))!;
      return { x: Number(m[1]), y: Number(m[2]) };
    };
    // the grid spans 20..80 in both directions (margin 20, cells of 20)
    const col = (x: number) => Math.floor((x - 20) / 20);
    const row = (y: number) => Math.floor((y - 20) / 20);
    ['1', '2', '3'].forEach((t, c) => {
      expect(col(at(t).x), `top clue ${t}`).toBe(c);
      expect(at(t).y).toBeLessThan(20);
    });
    ['4', '5', '6'].forEach((t, c) => {
      expect(col(at(t).x), `bottom clue ${t}`).toBe(c);
      expect(at(t).y).toBeGreaterThan(80);
    });
    ['7', '8', '9'].forEach((t, r) => {
      expect(row(at(t).y - 4), `left clue ${t}`).toBe(r);
      expect(at(t).x).toBeLessThan(20);
    });
    expect(row(at('R').y - 4)).toBe(1);
    expect(at('R').x).toBeGreaterThan(80);
    expect(html).toContain('Edge clues — top of column 1: 1; top of column 2: 2; top of column 3: 3; bottom of column 1: 4; bottom of column 2: 5; bottom of column 3: 6; left of row 1: 7; left of row 2: 8; left of row 3: 9; right of row 2: R.');
  });
});
