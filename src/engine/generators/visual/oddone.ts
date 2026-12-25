/**
 * Odd one out: every panel but one shares a structural property (mirror
 * symmetry, being a rotation of one arrangement, dots matching sides …).
 * A property library is evaluated over all panels; the puzzle is rejected if
 * any other property — including superficial ones such as "the only panel with
 * a star" — singles out a panel.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Figure, Glyph, Puzzle, ShapeKind } from '../../types';
import type { Rng } from '../../rng';
import { figureKey, mirrorFigure, rotateFigure, shapeInfo, PLAIN_SHAPES, ORIENTABLE_SHAPES, CHIRAL_SHAPES, SIDE_SERIES, SHADE_NAMES, withArticle } from '../../visual/shapes';
import type { FigureLine } from '../../types';
import { variant, wording } from '../../wording';
import { slotXY } from '../../visual/attributes';
import { capitalize, counted, mod, range, reject } from '../../util';

type Principle = 'mirror' | 'symmetry' | 'sides' | 'largest' | 'pair' | 'mirrorlines' | 'parity' | 'enclosure' | 'crossings' | 'loops';

interface Built {
  panels: Figure[];
  odd: number;
  /** A finer label for the fingerprint (e.g. "lines2", "even"). */
  variant?: string;
  rule: string;
  oddReason: string;
  normalReason: (i: number) => string;
  hint2: string;
  hint3: string;
}

const isDot = (g: Glyph) => g.r <= 5;

function rotationClass(f: Figure): string {
  return range(8)
    .map((k) => figureKey(rotateFigure(f, k)))
    .sort()[0];
}

function isSymmetric(f: Figure): boolean {
  return figureKey(mirrorFigure(f)) === figureKey(f);
}

function bigPolygon(f: Figure): Glyph | undefined {
  return f.glyphs.find((g) => g.r >= 30);
}

function largestIsSolid(f: Figure): boolean {
  const main = f.glyphs.filter((g) => !isDot(g));
  const max = Math.max(...main.map((g) => g.r));
  const largest = main.filter((g) => g.r === max);
  return largest.length === 1 && largest[0].shade === 3 && main.filter((g) => g.shade === 3).length === 1;
}

function hasExactPair(f: Figure): boolean {
  const counts = new Map<string, number>();
  for (const g of f.glyphs) if (!isDot(g)) counts.set(g.shape, (counts.get(g.shape) ?? 0) + 1);
  return [...counts.values()].filter((c) => c === 2).length === 1 && f.glyphs.filter((g) => !isDot(g)).length === 3;
}

/** Lines of mirror symmetry: vertical, horizontal and the two diagonals (each tested by turning the panel and mirroring it). */
function mirrorAxes(f: Figure): string[] {
  const names = ['vertical', 'diagonal (top-left to bottom-right)', 'horizontal', 'diagonal (top-right to bottom-left)'];
  return [0, 1, 2, 3]
    .filter((k) => {
      const r = rotateFigure(f, k);
      return figureKey(mirrorFigure(r)) === figureKey(r);
    })
    .map((k) => names[k]);
}

/** Points where two of the panel's lines cross (not at their ends). */
function crossings(f: Figure): number {
  const ls = f.lines ?? [];
  let n = 0;
  for (let i = 0; i < ls.length; i++)
    for (let j = i + 1; j < ls.length; j++) {
      const a = ls[i];
      const b = ls[j];
      const d = (a.x2 - a.x1) * (b.y2 - b.y1) - (a.y2 - a.y1) * (b.x2 - b.x1);
      if (Math.abs(d) < 1e-9) continue;
      const t = ((b.x1 - a.x1) * (b.y2 - b.y1) - (b.y1 - a.y1) * (b.x2 - b.x1)) / d;
      const u = ((b.x1 - a.x1) * (a.y2 - a.y1) - (b.y1 - a.y1) * (a.x2 - a.x1)) / d;
      if (t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98) n++;
    }
  return n;
}

/** Separate pieces the panel's lines form (lines sharing an end point are joined). */
function pieces(f: Figure): number {
  const ls = f.lines ?? [];
  if (!ls.length) return 0;
  const key = (x: number, y: number) => `${Math.round(x)},${Math.round(y)}`;
  const parent = new Map<string, string>();
  const find = (k: string): string => (parent.get(k) === k ? k : (parent.set(k, find(parent.get(k)!)), parent.get(k)!));
  for (const l of ls) for (const k of [key(l.x1, l.y1), key(l.x2, l.y2)]) if (!parent.has(k)) parent.set(k, k);
  for (const l of ls) parent.set(find(key(l.x1, l.y1)), find(key(l.x2, l.y2)));
  return new Set([...parent.keys()].map(find)).size;
}

/** Is the small dot inside the big outline? (Distance from the centre against the outline's inner radius.) */
function dotInside(f: Figure): boolean | null {
  const big = bigPolygon(f);
  const dot = f.glyphs.find(isDot);
  if (!big || !dot) return null;
  const sides = shapeInfo(big.shape).sides;
  const inner = sides >= 3 && sides <= 8 ? big.r * Math.cos(Math.PI / sides) : big.r;
  return Math.hypot(dot.x - big.x, dot.y - big.y) + dot.r < inner;
}

/** Structural and surface properties evaluated for ambiguity. */
function propertyTable(panels: Figure[]): { name: string; values: (boolean | string | number)[]; surface: boolean }[] {
  const props: { name: string; values: (boolean | string | number)[]; surface: boolean }[] = [];
  const shapes = new Set(panels.flatMap((p) => p.glyphs.filter((g) => !isDot(g)).map((g) => g.shape)));
  for (const s of shapes) props.push({ name: `has-${s}`, values: panels.map((p) => p.glyphs.some((g) => !isDot(g) && g.shape === s)), surface: true });
  for (let sh = 0; sh < 4; sh++) props.push({ name: `shade-${sh}`, values: panels.map((p) => p.glyphs.some((g) => !isDot(g) && g.shade === sh)), surface: true });
  props.push({ name: 'count', values: panels.map((p) => p.glyphs.filter((g) => !isDot(g)).length), surface: true });
  props.push({ name: 'dots', values: panels.map((p) => p.glyphs.filter(isDot).length), surface: true });
  props.push({ name: 'symmetric', values: panels.map(isSymmetric), surface: false });
  props.push({ name: 'rotation-class', values: panels.map(rotationClass), surface: false });
  props.push({ name: 'largest-solid', values: panels.map(largestIsSolid), surface: false });
  props.push({ name: 'exact-pair', values: panels.map(hasExactPair), surface: false });
  props.push({ name: 'mirror-lines', values: panels.map((p) => mirrorAxes(p).length), surface: false });
  props.push({ name: 'dots-parity', values: panels.map((p) => p.glyphs.filter(isDot).length % 2), surface: false });
  props.push({ name: 'dot-inside', values: panels.map((p) => String(dotInside(p))), surface: false });
  props.push({ name: 'crossings', values: panels.map(crossings), surface: false });
  props.push({ name: 'pieces', values: panels.map(pieces), surface: false });
  props.push({ name: 'line-count', values: panels.map((p) => (p.lines ?? []).length), surface: true });
  props.push({
    name: 'dots-match-sides',
    values: panels.map((p) => {
      const big = bigPolygon(p);
      return !!big && shapeInfo(big.shape).sides === p.glyphs.filter(isDot).length;
    }),
    surface: false,
  });
  return props;
}

/** Index singled out by a property (one panel differs from all the others), or -1. */
function singledOut(values: (boolean | string | number)[]): number {
  const counts = new Map<string, number[]>();
  values.forEach((v, i) => {
    const k = String(v);
    counts.set(k, [...(counts.get(k) ?? []), i]);
  });
  if (counts.size !== 2) return -1;
  const groups = [...counts.values()];
  const single = groups.find((g) => g.length === 1);
  const other = groups.find((g) => g.length > 1);
  return single && other ? single[0] : -1;
}

function mirroredGlyph(g: Glyph): Glyph {
  return { ...g, x: 100 - g.x, rot: mod(-g.rot, 8), mirror: !g.mirror };
}

function buildMirror(rng: Rng, n: number, hard: boolean): Built {
  const glyphs: Glyph[] = [];
  const slots = rng.sample([0, 1, 2, 3, 5, 6, 7, 8], hard ? 3 : 2);
  const chiral = rng.pick(CHIRAL_SHAPES);
  slots.forEach((slot, i) => {
    const [x, y] = slotXY(slot);
    const shape: ShapeKind = i === 0 && !hard ? chiral : rng.pick(i === 0 ? ORIENTABLE_SHAPES : [...PLAIN_SHAPES, ...ORIENTABLE_SHAPES]);
    glyphs.push({ shape, x, y, r: 11, rot: shapeInfo(shape).orientable ? rng.int(0, 7) : 0, shade: rng.int(0, 3) });
  });
  const base: Figure = { glyphs };
  const mirrored = mirrorFigure(base);
  const baseRots = new Set(range(8).map((k) => figureKey(rotateFigure(base, k))));
  if (range(8).some((k) => baseRots.has(figureKey(rotateFigure(mirrored, k))))) reject('arrangement is not chiral');
  const steps = rng.sample(hard ? range(8) : [0, 2, 4, 6], n - 1);
  if (steps.length < n - 1) reject('not enough rotations');
  const odd = rng.int(0, n - 1);
  const oddStep = rng.pick(hard ? range(8) : [0, 2, 4, 6]);
  const panels: Figure[] = [];
  let s = 0;
  const stepOf: number[] = [];
  for (let i = 0; i < n; i++) {
    if (i === odd) {
      panels.push(rotateFigure(mirrored, oddStep));
      stepOf.push(oddStep);
    } else {
      panels.push(rotateFigure(base, steps[s]));
      stepOf.push(steps[s++]);
    }
  }
  return {
    panels,
    odd,
    rule: 'Every other panel shows the same arrangement, only rotated. The odd panel is a mirror image of that arrangement — no rotation can turn it into the others.',
    oddReason: 'it is a reflection of the shared arrangement, so it cannot be rotated to match the others',
    normalReason: (i) => {
      const ref = odd === 0 ? 1 : 0;
      const turn = mod(stepOf[i] - stepOf[ref], 8) * 45;
      return i === ref ? 'it shows the shared arrangement' : `it is the same arrangement as panel ${ref + 1}, rotated ${turn}° clockwise`;
    },
    hint2: 'Try mentally rotating one panel to match another. Do all of them line up?',
    hint3: 'One panel can only be matched by flipping it over as well as turning it.',
  };
}

function symmetricPanel(rng: Rng, shapes: ShapeKind[]): Figure {
  const glyphs: Glyph[] = [];
  const pairs = rng.sample(
    [
      [0, 2],
      [3, 5],
      [6, 8],
    ],
    rng.int(1, 2),
  );
  for (const [a] of pairs) {
    const shape = rng.pick(shapes);
    const [x, y] = slotXY(a);
    const g: Glyph = { shape, x, y, r: 11, rot: shapeInfo(shape).orientable ? rng.int(0, 7) : 0, shade: rng.int(0, 3) };
    glyphs.push(g, mirroredGlyph(g));
  }
  for (const c of rng.sample([1, 4, 7], rng.int(1, 2))) {
    const shape = rng.pick(shapes.filter((s) => shapeInfo(s).achiral));
    const [x, y] = slotXY(c);
    glyphs.push({ shape, x, y, r: 11, rot: shapeInfo(shape).orientable ? rng.pick([0, 4]) : 0, shade: rng.int(0, 3) });
  }
  return { glyphs };
}

function buildSymmetry(rng: Rng, n: number): Built {
  const shapes = [...rng.sample(PLAIN_SHAPES, 3), ...rng.sample(ORIENTABLE_SHAPES, 2)];
  const panels = range(n).map(() => symmetricPanel(rng, shapes));
  const odd = rng.int(0, n - 1);
  const p = panels[odd];
  // break the symmetry with a single small change
  const idx = rng.int(0, p.glyphs.length - 1);
  const g = p.glyphs[idx];
  let changed: Glyph;
  let change: string;
  if (shapeInfo(g.shape).orientable && rng.chance(0.6)) {
    const choices = range(8).filter((r) => r !== g.rot);
    changed = { ...g, rot: rng.pick(choices) };
    change = `the ${shapeInfo(g.shape).name} has been turned`;
  } else {
    const shade = rng.pick([0, 1, 2, 3].filter((s) => s !== g.shade));
    changed = { ...g, shade };
    change = `one ${shapeInfo(g.shape).name} is ${SHADE_NAMES[shade]} instead of ${SHADE_NAMES[g.shade]}`;
  }
  panels[odd] = { glyphs: p.glyphs.map((x, i) => (i === idx ? changed : x)) };
  if (isSymmetric(panels[odd])) reject('change kept symmetry');
  return {
    panels,
    odd,
    rule: 'Every other panel is mirror-symmetric about a vertical line through its centre.',
    oddReason: `it is not symmetric: ${change}`,
    normalReason: () => 'its left half is an exact mirror image of its right half',
    hint2: 'Imagine a vertical mirror line down the middle of each panel.',
    hint3: 'Compare each shape on the left with its partner on the right — shading and direction must mirror exactly.',
  };
}

function dotsRing(n: number, phase: number): Glyph[] {
  return range(n).map((i) => {
    const a = (2 * Math.PI * i) / n + phase;
    return { shape: 'circle', x: Math.round((50 + 13 * Math.sin(a)) * 10) / 10, y: Math.round((54 - 13 * Math.cos(a)) * 10) / 10, r: 3.5, rot: 0, shade: 3 } satisfies Glyph;
  });
}

function buildSides(rng: Rng, n: number): Built {
  const polys = range(n).map(() => rng.pick(SIDE_SERIES));
  const odd = rng.int(0, n - 1);
  const oddSides = shapeInfo(polys[odd]).sides;
  const oddDots = oddSides + rng.pick([-1, 1]);
  const panels = polys.map((poly, i): Figure => {
    const dots = i === odd ? oddDots : shapeInfo(poly).sides;
    return { glyphs: [{ shape: poly, x: 50, y: 52, r: 42, rot: 0, shade: 0 }, ...dotsRing(dots, (rng.int(0, 5) * Math.PI) / 9)] };
  });
  const describe = (i: number) => {
    const info = shapeInfo(polys[i]);
    return `${withArticle(info.name)} (${info.sides} sides) with ${panels[i].glyphs.length - 1} dots`;
  };
  return {
    panels,
    odd,
    rule: 'In every other panel, the number of dots equals the number of sides of the outer shape.',
    oddReason: `it shows ${describe(odd)}`,
    normalReason: (i) => `${describe(i)} — they match`,
    hint2: 'Count two different things in each panel and compare them.',
    hint3: 'Count the sides of each outer shape.',
  };
}

function buildLargest(rng: Rng, n: number): Built {
  const radii = [8, 12, 17];
  const shapes = rng.sample(PLAIN_SHAPES, 4);
  const odd = rng.int(0, n - 1);
  const panels = range(n).map((i): Figure => {
    const slots = rng.sample([0, 2, 4, 6, 8, 1, 7], 3);
    const solidAt = i === odd ? rng.int(0, 1) : 2;
    const glyphs = slots.map((slot, k): Glyph => {
      const [x, y] = slotXY(slot);
      return { shape: rng.pick(shapes), x, y, r: radii[k], rot: 0, shade: k === solidAt ? 3 : rng.int(0, 2) };
    });
    return { glyphs };
  });
  return {
    panels,
    odd,
    rule: 'In every other panel, the largest shape is the only solid one.',
    oddReason: 'its solid shape is not the largest one',
    normalReason: (i) => `its largest shape (${withArticle(shapeInfo(panels[i].glyphs.find((g) => g.r === 17)!.shape).name)}) is the solid one`,
    hint2: 'Compare sizes and shading together rather than shapes.',
    hint3: 'In each panel, find the biggest shape. What is special about it?',
  };
}

function buildPair(rng: Rng, n: number): Built {
  const shapes = rng.sample(PLAIN_SHAPES, 5);
  const odd = rng.int(0, n - 1);
  const panels = range(n).map((i): Figure => {
    const slots = rng.sample([0, 1, 2, 3, 4, 5, 6, 7, 8], 3);
    let kinds: ShapeKind[];
    if (i === odd) kinds = rng.sample(shapes, 3);
    else {
      const [a, b] = rng.sample(shapes, 2);
      kinds = rng.shuffle([a, a, b]);
    }
    return {
      glyphs: slots.map((slot, k) => {
        const [x, y] = slotXY(slot);
        return { shape: kinds[k], x, y, r: 11, rot: 0, shade: rng.int(0, 3) };
      }),
    };
  });
  return {
    panels,
    odd,
    rule: 'Every other panel contains exactly two shapes of the same kind plus one different shape.',
    oddReason: 'all three of its shapes are different',
    normalReason: (i) => {
      const counts = new Map<string, number>();
      for (const g of panels[i].glyphs) counts.set(g.shape, (counts.get(g.shape) ?? 0) + 1);
      const pair = [...counts.entries()].find(([, c]) => c === 2)![0] as ShapeKind;
      return `it has a pair of ${shapeInfo(pair).plural}`;
    },
    hint2: 'Ignore shading and position; look only at which kinds of shape appear.',
    hint3: 'Count how many times each kind of shape appears in a panel.',
  };
}

/** Shapes that look the same under every quarter turn and mirror (safe for symmetry counting). */
const D4_SHAPES: ShapeKind[] = ['circle', 'square', 'ring', 'cross', 'xmark', 'star4'];

function buildMirrorLines(rng: Rng, n: number): Built {
  const common = rng.pick([1, 2, 4]);
  const oddCount = rng.pick([0, 1, 2, 4].filter((c) => c !== common));
  const glyph = (slot: number, shape: ShapeKind, shade: number): Glyph => {
    const [x, y] = slotXY(slot);
    return { shape, x, y, r: 11, rot: 0, shade };
  };
  const pick = () => ({ shape: rng.pick(D4_SHAPES), shade: rng.int(0, 3) });
  const differ = (a: { shape: ShapeKind; shade: number }) => {
    let b = pick();
    for (let t = 0; t < 20 && b.shape === a.shape && b.shade === a.shade; t++) b = pick();
    return b;
  };
  /** Slots 0 1 2 / 3 4 5 / 6 7 8. */
  const panel = (lines: number): Figure => {
    const centre = pick();
    const glyphs: Glyph[] = rng.chance(0.7) ? [glyph(4, centre.shape, centre.shade)] : [];
    if (lines === 4) {
      const c = pick();
      const e = pick();
      [0, 2, 6, 8].forEach((s) => glyphs.push(glyph(s, c.shape, c.shade)));
      if (rng.chance(0.6)) [1, 3, 5, 7].forEach((s) => glyphs.push(glyph(s, e.shape, e.shade)));
    } else if (lines === 2) {
      const top = pick();
      const side = differ(top);
      [1, 7].forEach((s) => glyphs.push(glyph(s, top.shape, top.shade)));
      [3, 5].forEach((s) => glyphs.push(glyph(s, side.shape, side.shade)));
      if (rng.chance(0.5)) {
        const c = pick();
        [0, 2, 6, 8].forEach((s) => glyphs.push(glyph(s, c.shape, c.shade)));
      }
    } else if (lines === 1) {
      const a = pick();
      const b = differ(a);
      [0, 2].forEach((s) => glyphs.push(glyph(s, a.shape, a.shade)));
      [6, 8].forEach((s) => glyphs.push(glyph(s, b.shape, b.shade)));
      if (rng.chance(0.5)) glyphs.push(glyph(7, pick().shape, pick().shade));
    } else {
      for (const s of rng.sample([0, 1, 2, 3, 5, 6, 7, 8], 3)) glyphs.push(glyph(s, pick().shape, pick().shade));
    }
    return { glyphs };
  };
  const odd = rng.int(0, n - 1);
  const panels = range(n).map((i) => panel(i === odd ? oddCount : common));
  const counts = panels.map((p) => mirrorAxes(p).length);
  if (counts.some((c, i) => c !== (i === odd ? oddCount : common))) reject('symmetry count drifted');
  const say = (k: number) => (k === 0 ? 'no line of symmetry' : k === 1 ? 'exactly one line of symmetry' : `exactly ${k} lines of symmetry`);
  return {
    panels,
    odd,
    variant: `lines${common}`,
    rule: `Every other panel has ${say(common)}.`,
    oddReason: `it has ${say(oddCount)}${oddCount ? ` (${mirrorAxes(panels[odd]).join(', ')})` : ''}`,
    normalReason: (i) => `it has ${say(common)} (${mirrorAxes(panels[i]).join(', ')})`,
    hint2: 'Try folding each panel in your mind: down the middle, across the middle, and along both diagonals.',
    hint3: 'Count, for each panel, how many of those folds make the two halves match exactly.',
  };
}

/** n shapes drawn from two kinds, each kind at least twice (so no shape alone singles out a panel). */
function spread(rng: Rng, n: number, kinds: ShapeKind[]): ShapeKind[] {
  const [a, b] = rng.sample(kinds, 2);
  const na = rng.int(2, n - 2);
  return rng.shuffle([...Array(na).fill(a), ...Array(n - na).fill(b)]);
}

function buildParity(rng: Rng, n: number): Built {
  const evenCommon = rng.chance(0.5);
  const odd = rng.int(0, n - 1);
  const pickCount = (even: boolean) => rng.pick(even ? [2, 4, 6] : [1, 3, 5, 7]);
  const counts = range(n).map((i) => pickCount(i === odd ? !evenCommon : evenCommon));
  const shapes = spread(rng, n, PLAIN_SHAPES);
  const shade = rng.int(0, 2);
  const panels = counts.map((k, i): Figure => ({ glyphs: [{ shape: shapes[i], x: 50, y: 52, r: rng.pick([30, 34, 38]), rot: 0, shade }, ...dotsRing(k, (rng.int(0, 5) * Math.PI) / 9)] }));
  const word = (k: number) => (k % 2 === 0 ? 'an even number' : 'an odd number');
  return {
    panels,
    odd,
    variant: evenCommon ? 'even' : 'odd',
    rule: `Every other panel has ${evenCommon ? 'an even' : 'an odd'} number of dots.`,
    oddReason: `it has ${counted(counts[odd], 'dot')} — ${word(counts[odd])}`,
    normalReason: (i) => `it has ${counted(counts[i], 'dot')} — ${word(counts[i])}`,
    hint2: 'Ignore the big shapes; count something small in every panel.',
    hint3: 'The counts are all different — look at a property of each count rather than the counts themselves.',
  };
}

function buildEnclosure(rng: Rng, n: number): Built {
  const insideCommon = rng.chance(0.65);
  const odd = rng.int(0, n - 1);
  const outlines: ShapeKind[] = ['circle', 'square', 'hexagon', 'pentagon'];
  const kinds = spread(rng, n, outlines);
  const panels = range(n).map((i): Figure => {
    const shape = kinds[i];
    const r = 34;
    const inside = i === odd ? !insideCommon : insideCommon;
    const sides = shapeInfo(shape).sides;
    const inner = sides >= 3 ? r * Math.cos(Math.PI / sides) : r;
    let x: number;
    let y: number;
    if (inside) {
      const a = rng.next() * 2 * Math.PI;
      const d = rng.next() * (inner - 12);
      x = Math.round((50 + d * Math.cos(a)) * 10) / 10;
      y = Math.round((52 + d * Math.sin(a)) * 10) / 10;
    } else {
      [x, y] = rng.pick([
        [12, 12],
        [88, 12],
        [12, 90],
        [88, 90],
      ]);
    }
    return {
      glyphs: [
        { shape, x: 50, y: 52, r, rot: 0, shade: 0 },
        { shape: 'circle', x, y, r: 4, rot: 0, shade: 3 },
      ],
    };
  });
  return {
    panels,
    odd,
    variant: insideCommon ? 'inside' : 'outside',
    rule: `In every other panel the dot is ${insideCommon ? 'inside' : 'outside'} the big outline.`,
    oddReason: `its dot is ${insideCommon ? 'outside' : 'inside'} the outline`,
    normalReason: () => `its dot is ${insideCommon ? 'inside' : 'outside'} the outline`,
    hint2: 'The outlines differ, and so do the dot positions — look at how the two relate.',
    hint3: 'For each panel, is the dot inside the big shape or outside it?',
  };
}

function randomLines(rng: Rng, k: number): FigureLine[] {
  const pt = () => [rng.int(12, 88), rng.int(12, 88)];
  return range(k).map(() => {
    let a = pt();
    let b = pt();
    for (let t = 0; t < 20 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 40; t++) [a, b] = [pt(), pt()];
    return { x1: a[0], y1: a[1], x2: b[0], y2: b[1] };
  });
}

function buildCrossings(rng: Rng, n: number): Built {
  const common = rng.int(1, 3);
  const oddCount = rng.pick([common - 1, common + 1].filter((c) => c >= 0));
  const odd = rng.int(0, n - 1);
  const panels = range(n).map((i): Figure => {
    const want = i === odd ? oddCount : common;
    for (let t = 0; t < 400; t++) {
      const lines = randomLines(rng, rng.int(3, 4));
      const f: Figure = { glyphs: [], lines };
      // keep crossings clear: no two lines starting near the same point
      if (crossings(f) === want && lines.every((a, ai) => lines.every((b, bi) => ai === bi || Math.hypot(a.x1 - b.x1, a.y1 - b.y1) > 8))) return f;
    }
    reject('no line set with that many crossings');
  });
  const say = (k: number) => (k === 0 ? 'no crossings' : k === 1 ? 'exactly one crossing' : `exactly ${k} crossings`);
  return {
    panels,
    odd,
    variant: `x${common}`,
    rule: `In every other panel the lines cross each other ${common === 1 ? 'exactly once' : `exactly ${common} times`}.`,
    oddReason: `its lines have ${say(oddCount)}`,
    normalReason: () => `its lines have ${say(common)}`,
    hint2: 'The number of lines varies, so count something else.',
    hint3: 'Count the points where two lines cross each other.',
  };
}

function loopLines(rng: Rng, cx: number, cy: number, rad: number, k: number): FigureLine[] {
  const angles = range(k)
    .map((i) => (2 * Math.PI * i) / k + (rng.next() - 0.5) * 0.6)
    .sort((a, b) => a - b);
  const pts = angles.map((a) => [Math.round(cx + rad * Math.cos(a)), Math.round(cy + rad * Math.sin(a))]);
  return pts.map((p, i) => ({ x1: p[0], y1: p[1], x2: pts[(i + 1) % k][0], y2: pts[(i + 1) % k][1] }));
}

function buildLoops(rng: Rng, n: number): Built {
  const oneCommon = rng.chance(0.6);
  const odd = rng.int(0, n - 1);
  const panels = range(n).map((i): Figure => {
    const single = i === odd ? !oneCommon : oneCommon;
    const lines = single ? loopLines(rng, 50, 52, 34, 6) : [...loopLines(rng, 30, 34, 17, 3), ...loopLines(rng, 70, 70, 17, 3)];
    return { glyphs: [], lines: rng.chance(0.5) ? lines : lines.map((l) => ({ x1: 100 - l.x1, y1: l.y1, x2: 100 - l.x2, y2: l.y2 })) };
  });
  return {
    panels,
    odd,
    variant: oneCommon ? 'one' : 'two',
    rule: `In every other panel the six lines form ${oneCommon ? 'one closed loop' : 'two separate closed loops'}.`,
    oddReason: `its lines form ${oneCommon ? 'two separate loops' : 'a single loop'}`,
    normalReason: () => `its lines form ${oneCommon ? 'one closed loop' : 'two separate loops'}`,
    hint2: 'Every panel has six lines; look at how they join up.',
    hint3: 'Trace along the lines from one corner: how many separate closed paths are there?',
  };
}

const INTENDED: Record<Principle, string> = {
  mirror: 'rotation-class',
  symmetry: 'symmetric',
  sides: 'dots-match-sides',
  largest: 'largest-solid',
  pair: 'exact-pair',
  mirrorlines: 'mirror-lines',
  parity: 'dots-parity',
  enclosure: 'dot-inside',
  crossings: 'crossings',
  loops: 'pieces',
};

interface OddHidden {
  principle: Principle;
  odd: number;
  [k: string]: unknown;
}

export const visualOddOne: GeneratorDef = {
  id: 'visual.oddone',
  category: 'visual',
  // v2: five more rule families (lines of symmetry, odd/even counts, inside/outside, crossings, closed loops) and varied wording.
  // v3: "1 dot" was "1 dots".
  version: 3,
  family: 'Odd one out',
  description: 'All panels but one share a structural property.',
  weight: 0.9,
  candidates: 6,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const n = difficulty <= 2 ? 5 : 6;
    const principles: Principle[] =
      difficulty === 1
        ? ['mirror', 'sides', 'pair', 'parity', 'enclosure']
        : difficulty === 2
          ? ['mirror', 'symmetry', 'sides', 'largest', 'pair', 'parity', 'enclosure', 'loops']
          : difficulty === 3
            ? ['mirror', 'symmetry', 'largest', 'sides', 'mirrorlines', 'crossings', 'loops']
            : ['mirror', 'symmetry', 'largest', 'mirrorlines', 'crossings', 'parity'];
    const principle = rng.pick(principles);
    const intended: Record<Principle, string> = INTENDED;
    // Panels are random within the principle, so a bounded number of internal
    // re-draws is used to find a set where nothing else singles out a panel.
    let built: Built | null = null;
    let lastProblem = '';
    for (let attempt = 0; attempt < 30 && !built; attempt++) {
      let cand: Built;
      try {
        cand = (
          {
            mirror: () => buildMirror(rng, n, difficulty >= 3),
            symmetry: () => buildSymmetry(rng, n),
            sides: () => buildSides(rng, n),
            largest: () => buildLargest(rng, n),
            pair: () => buildPair(rng, n),
            mirrorlines: () => buildMirrorLines(rng, n),
            parity: () => buildParity(rng, n),
            enclosure: () => buildEnclosure(rng, n),
            crossings: () => buildCrossings(rng, n),
            loops: () => buildLoops(rng, n),
          } satisfies Record<Principle, () => Built>
        )[principle]();
      } catch (e) {
        lastProblem = (e as Error).message;
        continue;
      }
      const keys = cand.panels.map(figureKey);
      if (new Set(keys).size !== keys.length) {
        lastProblem = 'duplicate panels';
        continue;
      }
      const table = propertyTable(cand.panels);
      const main = table.find((t) => t.name === intended[principle])!;
      if (singledOut(main.values) !== cand.odd) {
        lastProblem = 'intended property does not single out the odd panel';
        continue;
      }
      const clash = table.find((t) => {
        if (t.name === main.name) return false;
        const s = singledOut(t.values);
        return s !== -1 && (t.surface || s !== cand.odd);
      });
      if (clash) {
        lastProblem = `property ${clash.name} also singles out a panel`;
        continue;
      }
      built = cand;
    }
    if (!built) reject(lastProblem || 'no balanced panel set');
    const { panels, odd } = built;
    const keys = panels.map(figureKey);

    const visuals = panels.map((f) => ({ kind: 'figure' as const, figure: f }));
    const choices = buildChoices(
      { key: keys[odd], visual: visuals[odd] },
      panels
        .map((_, i) => i)
        .filter((i) => i !== odd)
        .map((i) => ({ key: keys[i], visual: visuals[i], reason: capitalize(`${built.normalReason(i)}.`) })),
      rng,
    );

    return {
      title: variant(w, ['Odd one out', 'Which does not belong?', 'Spot the odd panel']),
      prompt: variant(w, [
        `All but one of these ${n} panels follow the same hidden rule. Which panel is the odd one out?`,
        `${n} panels, one hidden rule — and one panel that breaks it. Which?`,
        `Which of these ${n} panels does not fit the rule the others share?`,
      ]),
      display: { blocks: [{ type: 'text', text: 'Shading, position, shape and the number of things may vary freely unless they are part of the rule.', tone: 'note' }] },
      interaction: { type: 'choice', choices: choices.choices, columns: n === 6 ? 3 : 5 },
      answer: { type: 'choice', correct: choices.correctId },
      hints: ['Look for a structural property, not a single surface detail — every shape and shading appears in more than one panel.', built.hint2, built.hint3],
      explanation: {
        answer: `Option ${choices.correctLabel} — ${built.oddReason}.`,
        answerVisual: visuals[odd],
        rule: built.rule,
        steps: [
          built.rule,
          ...choices.choices
            .filter((c) => c.id !== choices.correctId)
            .slice(0, 3)
            .map((c) => `Option ${c.label}: ${choices.alternatives.find((a) => a.choiceId === c.id)!.reason}`),
          `Option ${choices.correctLabel} breaks the rule: ${built.oddReason}.`,
          'The generator also checked that no other property (for example being the only panel with a particular shape or shading) singles out a different panel.',
        ],
        alternatives: choices.alternatives,
        skills:
          principle === 'mirror' || principle === 'mirrorlines' ? ['mental rotation', 'visual attention', 'abstract reasoning'] : ['abstract reasoning', 'visual attention', 'pattern recognition'],
      },
      metrics: { rules: 1, steps: principle === 'mirror' || principle === 'sides' ? 3 : 2, choices: n },
      fingerprint: {
        structure: `odd|${principle}${built.variant ? `:${built.variant}` : ''}|${n}`,
        features: [`principle:${principle}`, `panels:${n}`],
        detail: keys.join('|'),
      },
      hidden: { principle, odd } satisfies OddHidden,
    };
  },
  verify(p: Puzzle) {
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') return ['wrong interaction'];
    const panels = p.interaction.choices.map((c) => (c.visual?.kind === 'figure' ? c.visual.figure : { glyphs: [] }));
    const h = p.hidden as unknown as OddHidden;
    const name = INTENDED[h.principle];
    const prop = propertyTable(panels).find((t) => t.name === name)!;
    const s = singledOut(prop.values);
    if (s < 0 || p.interaction.choices[s].id !== p.answer.correct) return ['recomputed odd panel does not match the answer'];
    return [];
  },
};
