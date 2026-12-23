/**
 * E3 — cube puzzles, part 2 (spatial, `choice`; new id).
 *
 *  - notnet: which shape of six squares cannot fold into a cube? (The others
 *    are real nets in random orientations.)
 *  - opposite / pairs: from two or three views of the same cube, which
 *    symbol is opposite a given one, or which three pairs are opposite.
 *  - roll: a cube rolls along a path on a grid; which symbol ends on top?
 *  - letters (tier 4): a net of letters, each turned some way; which view
 *    shows the folded cube, letters turned correctly?
 *
 * Folding and views come from `spatial/cubeplus.ts` (frames composed flap by
 * flap). `verify()` re-derives each answer another way: membership of
 * `allNets()`; enumerating every labelling of the faces against
 * `isValidView`; 3D rotation matrices for rolling; and a second fold that
 * rolls the cube's frame across the net with transposed matrices.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { CubeSymbol, Puzzle, Skill, Visual } from '../../types';
import type { Cell } from '../../spatial/poly';
import { normalize, polyKey, rotateTimes, mirrorH } from '../../spatial/poly';
import { allNets, foldNet, isValidView, opposite } from '../../spatial/cube';
import type { DiceState, Dir, Face, View, Vec } from '../../spatial/cubeplus';
import { allViews, collision, cubeFromNet, eq, neg, roll, ROTATIONS, STEP, viewKey, viewOf, X, Y, Z } from '../../spatial/cubeplus';
import { capitalize, listJoin, reject } from '../../util';
import { variant, wording } from '../../wording';

type Mode = 'notnet' | 'opposite' | 'pairs' | 'roll' | 'letters';
const SYMBOLS: CubeSymbol[] = ['circle', 'ring', 'cross', 'xmark', 'square', 'diamond', 'dots4', 'star4'];
const NAME: Record<CubeSymbol, string> = { circle: 'disc', ring: 'ring', cross: 'plus', xmark: 'cross (×)', square: 'square', diamond: 'diamond', dots4: 'four dots', star4: 'star' };
const LETTERS = ['F', 'G', 'J', 'L', 'P', 'R'];
const nm = (x: string) => NAME[x as CubeSymbol];
/** "goes" / "go" etc.: "four dots" is plural. */
const verb = (x: string, one: string, many: string) => (x === 'dots4' ? many : one);
const place = ([x, y]: Cell) => `row ${y + 1}, column ${x + 1}`;

export interface CubePlusHidden {
  mode: Mode;
  /** notnet: the option shapes (cells), in option order. */
  shapes?: Cell[][];
  /** opposite / pairs: the six symbols and the views, as [left, right, top] symbols. */
  symbols?: string[];
  views?: [string, string, string][];
  asked?: string;
  /** pairs: the offered pairings, each three [a, b] pairs. */
  pairings?: [string, string][][];
  /** roll: start state and moves. */
  start?: DiceState;
  moves?: Dir[];
  /** letters: the net and the offered views. */
  net?: Cell[];
  letters?: string[];
  turns?: number[];
  offered?: View[];
  /** Option texts in order (opposite / roll) — the symbol or letter names. */
  options?: string[];
  correct: number;
  [k: string]: unknown;
}

let HEXES: Cell[][] | null = null;
/** Every fixed hexomino. */
function allHexominoes(): Cell[][] {
  if (HEXES) return HEXES;
  let level = new Map<string, Cell[]>([['0,0', [[0, 0]]]]);
  for (let size = 1; size < 6; size++) {
    const next = new Map<string, Cell[]>();
    for (const poly of level.values())
      for (const [x, y] of poly)
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          if (poly.some((c) => c[0] === x + dx && c[1] === y + dy)) continue;
          const grown = normalize([...poly, [x + dx, y + dy]]);
          next.set(polyKey(grown), grown);
        }
    level = next;
  }
  HEXES = [...level.values()];
  return HEXES;
}
const freeKey = (cells: Cell[]) => [0, 1, 2, 3].flatMap((k) => [polyKey(rotateTimes(cells, k)), polyKey(rotateTimes(mirrorH(cells), k))]).sort()[0];
const has2x2 = (cells: Cell[]) => {
  const s = new Set(cells.map((c) => `${c[0]},${c[1]}`));
  return cells.some(([x, y]) => s.has(`${x + 1},${y}`) && s.has(`${x},${y + 1}`) && s.has(`${x + 1},${y + 1}`));
};
/** Which candidate each built choice shows, matched by its picture. */
const byVisual = <T>(choices: { visual?: Visual }[], cands: T[], vis: (c: T) => Visual) => choices.map((c) => cands.find((x) => JSON.stringify(vis(x)) === JSON.stringify(c.visual))!);
const blankNet = (cells: Cell[], marked?: number[]): Visual => ({ kind: 'net', blank: true, cells: cells.map(([x, y]) => ({ x, y, symbol: 'square' as CubeSymbol })), ...(marked ? { marked } : {}) });

/** A cube with the six symbols on the faces ±X, ±Y, ±Z (orientation is irrelevant for symmetric symbols). */
function symbolCube(syms: string[]): Face[] {
  const normals: Vec[] = [X, neg(X), Y, neg(Y), Z, neg(Z)];
  return normals.map((n, i) => ({ normal: n, label: syms[i], up: eq(n, Z) || eq(n, neg(Z)) ? Y : Z }));
}

const DIRS: Dir[] = ['north', 'south', 'east', 'west'];

export const spatialCubePlus: GeneratorDef = {
  id: 'spatial.cubeplus',
  category: 'spatial',
  version: 1,
  family: 'Cubes in motion',
  description: 'Shapes that fold and shapes that do not, cubes seen from several sides, rolling cubes and turned letters.',
  weight: 1,
  candidates: 5,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const mode: Mode = rng.pick(
      ({ 1: ['notnet', 'opposite', 'roll'], 2: ['notnet', 'opposite', 'roll'], 3: ['pairs', 'roll', 'opposite'], 4: ['letters', 'letters', 'roll', 'pairs'] } as Record<number, Mode[]>)[difficulty],
    );

    if (mode === 'notnet') {
      const nets = allNets();
      const netKeys = new Set(nets.map(polyKey));
      const bad = allHexominoes().filter((h) => !netKeys.has(polyKey(h)) && (difficulty === 1 || !has2x2(h)) && Math.max(...h.map((c) => c[0])) <= 4 && Math.max(...h.map((c) => c[1])) <= 3);
      const odd = rng.pick(bad);
      const good: Cell[][] = [];
      for (const n of rng.shuffle(nets)) if (good.length < 3 && !good.some((g) => freeKey(g) === freeKey(n))) good.push(n);
      const clash = collision(odd);
      if (!clash) reject('a non-net without a collision');
      const built = buildChoices(
        { key: 'odd', visual: blankNet(odd), text: undefined },
        good.map((g, i) => {
          const f = foldNet(g)!;
          const a = f.findIndex((face) => face === 0);
          const b = f.findIndex((face) => face === 1);
          return {
            key: `n${i}`,
            visual: blankNet(g),
            reason: `It folds into a closed cube: every square lands on a different face (the squares at ${place(g[a])} and ${place(g[b])} end up opposite each other).`,
          };
        }),
        rng,
      );
      const shapes = byVisual(built.choices, [odd, ...good], (c) => blankNet(c));
      return {
        title: variant(w, ['Not a cube', 'Which will not fold?', 'Odd net out']),
        prompt: variant(w, [
          'Three of these shapes fold into a cube. Which one cannot?',
          'Each shape is cut from paper and folded along the lines. Which one cannot make a closed cube?',
          'Which shape of six squares can NOT be folded into a cube?',
        ]),
        display: { blocks: [{ type: 'text', text: 'Fold along the lines between squares; the squares may not overlap or be cut.' }] },
        interaction: { type: 'choice', choices: built.choices, columns: 2 },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          'Pick one square as the bottom and fold the others up around it, one at a time.',
          has2x2(odd) ? 'Four squares meeting at one corner can never all lie flat on a cube.' : 'Watch for two squares that would end up on the same side of the cube.',
          'A row of squares wraps round the cube: the first and the fifth square of a straight row land on the same face.',
        ],
        explanation: {
          answer: `Option ${built.correctLabel}: two of its squares land on the same face.`,
          answerVisual: blankNet(odd, clash),
          rule: 'A shape of six squares folds into a cube only if every square lands on a different face.',
          steps: [
            ...(has2x2(odd) ? ['It has a 2 × 2 block of squares: four faces cannot meet at one corner of a cube.'] : []),
            `Folding it up square by square, the marked squares (${place(odd[clash[0]])} and ${place(odd[clash[1]])}) land on the same face of the cube, so one face is covered twice and another is left open.`,
          ],
          alternatives: built.alternatives,
          skills: ['spatial visualisation', 'mental rotation'] as Skill[],
        },
        metrics: { rules: 1, steps: 2, choices: 4 },
        fingerprint: { structure: `cubeplus|notnet|${has2x2(odd) ? 'block' : 'overlap'}|${freeKey(odd)}`, features: ['mode:notnet'], detail: [odd, ...good].map(freeKey).join('|') },
        hidden: { mode, shapes, correct: built.choices.findIndex((c) => c.id === built.correctId) } satisfies CubePlusHidden,
      };
    }

    if (mode === 'opposite' || mode === 'pairs') {
      const syms = rng.sample(SYMBOLS, 6);
      const cube = symbolCube(syms);
      const k = mode === 'pairs' || difficulty >= 3 ? 3 : 2;
      const pickViews = (): View[] => {
        const views: View[] = [];
        for (const r of rng.shuffle(ROTATIONS)) {
          const v = viewOf(cube, r);
          const set = [v.left, v.right, v.top].sort().join();
          if (!views.some((x) => [x.left, x.right, x.top].sort().join() === set)) views.push(v);
          if (views.length === k) break;
        }
        return views;
      };
      const seenIn = (ts: string[][], s: string) => new Set(ts.filter((t) => t.includes(s)).flatMap((t) => t.filter((x) => x !== s)));
      const matchings = (xs: string[]): [string, string][][] => {
        if (!xs.length) return [[]];
        const [a, ...rest] = xs;
        return rest.flatMap((b) => matchings(rest.filter((x) => x !== b)).map((m) => [[a, b] as [string, string], ...m]));
      };
      /** Pairings with no pair ever seen side by side. */
      const openPairings = (ts: string[][]) => matchings(syms).filter((m) => m.every(([a, b]) => !seenIn(ts, a).has(b)));
      const decided = (vs: View[]) => {
        const ts = vs.map((v) => [v.left, v.right, v.top]);
        return mode === 'pairs' ? openPairings(ts).length === 1 : syms.some((x) => seenIn(ts, x).size === 4);
      };
      let views = pickViews();
      for (let t = 0; t < 40 && !decided(views); t++) views = pickViews();
      const triples = views.map((v) => [v.left, v.right, v.top] as [string, string, string]);
      const seenWith = (s: string) => seenIn(triples, s);
      const oppOf = (s: string) => cube.find((f) => eq(f.normal, neg(cube.find((g) => g.label === s)!.normal)))!.label;
      const viewBlock = {
        type: 'gallery' as const,
        size: 'sm' as const,
        items: views.map((v, i) => ({ visual: { kind: 'cube' as const, left: v.left as CubeSymbol, right: v.right as CubeSymbol, top: v.top as CubeSymbol }, caption: `View ${i + 1}` })),
      };
      const listSyms = `The six faces show: ${listJoin(syms.map((s) => NAME[s as CubeSymbol]))}.`;
      if (mode === 'opposite') {
        const askable = syms.filter((s) => seenWith(s).size === 4);
        if (!askable.length) reject('nothing determined by the views');
        const S = rng.pick(askable);
        const O = oppOf(S);
        const others = rng.sample([...seenWith(S)], 3);
        const viewWith = (a: string) => triples.findIndex((t) => t.includes(a) && t.includes(S)) + 1;
        const built = buildChoices(
          { key: O, text: capitalize(NAME[O as CubeSymbol]) },
          others.map((o) => ({
            key: o,
            text: capitalize(NAME[o as CubeSymbol]),
            reason: `View ${viewWith(o)} shows the ${NAME[o as CubeSymbol]} next to the ${NAME[S as CubeSymbol]}: they share an edge, so they are not opposite.`,
          })),
          rng,
        );
        const opts = built.choices.map((c) => [O, ...others].find((x) => capitalize(NAME[x as CubeSymbol]) === c.text)!);
        return {
          title: variant(w, ['Same cube, different views', 'Opposite faces', 'Round the cube']),
          prompt: `${views.length === 2 ? 'Two' : 'Three'} views of the same cube are shown. ${listSyms} Which symbol is opposite the ${NAME[S as CubeSymbol]}?`,
          display: { blocks: [viewBlock] },
          interaction: { type: 'choice', choices: built.choices, columns: 2 },
          answer: { type: 'choice', correct: built.correctId },
          hints: [
            'Two faces seen together in one view share an edge — so they cannot be opposite.',
            `List every symbol you can see next to the ${NAME[S as CubeSymbol]}.`,
            'A face has four neighbours and one opposite face.',
          ],
          explanation: {
            answer: `Option ${built.correctLabel}: ${NAME[O as CubeSymbol]}.`,
            rule: 'Faces seen together in a view share an edge; each face has four neighbours, and the one face never seen beside it is opposite.',
            steps: [
              ...triples.map((t, i) =>
                t.includes(S)
                  ? `View ${i + 1}: the ${NAME[S as CubeSymbol]} is beside the ${t
                      .filter((x) => x !== S)
                      .map((x) => NAME[x as CubeSymbol])
                      .join(' and the ')}.`
                  : `View ${i + 1} does not show the ${NAME[S as CubeSymbol]}.`,
              ),
              `So its four neighbours are the ${[...seenWith(S)].map((x) => NAME[x as CubeSymbol]).join(', ')} — leaving the ${NAME[O as CubeSymbol]} opposite.`,
            ],
            alternatives: built.alternatives,
            skills: ['spatial visualisation', 'deduction'] as Skill[],
          },
          metrics: { rules: 2, steps: k + 1, choices: 4 },
          fingerprint: {
            structure: `cubeplus|opposite|v${k}|seen${triples.filter((t) => t.includes(S)).length}|${triples.some((t) => t.includes(O)) ? 'oppseen' : 'opphidden'}`,
            features: ['mode:opposite'],
            detail: `${syms.join(',')}|${triples.map((t) => t.join('/')).join('|')}|${S}`,
          },
          hidden: { mode, symbols: syms, views: triples, asked: S, options: opts, correct: opts.indexOf(O) } satisfies CubePlusHidden,
        };
      }
      // pairs: exactly one way to pair the faces avoids every pair seen side by side
      const open = openPairings(triples);
      if (open.length !== 1) reject('pairs not all determined');
      const right = open[0];
      const pairKey = (m: [string, string][]) =>
        m
          .map((p) => [...p].sort().join('–'))
          .sort()
          .join(',');
      const wrong = rng.shuffle(matchings(syms).filter((m) => pairKey(m) !== pairKey(right))).slice(0, 3);
      const say = (m: [string, string][]) => m.map(([a, b]) => `${NAME[a as CubeSymbol]} – ${NAME[b as CubeSymbol]}`).join('; ');
      const clashIn = (m: [string, string][]) => {
        for (const [a, b] of m) {
          const v = triples.findIndex((t) => t.includes(a) && t.includes(b));
          if (v >= 0) return `View ${v + 1} shows the ${NAME[a as CubeSymbol]} next to the ${NAME[b as CubeSymbol]}, so they cannot be opposite.`;
        }
        return '';
      };
      const built = buildChoices(
        { key: pairKey(right), text: say(right) },
        wrong.map((m) => ({ key: pairKey(m), text: say(m), reason: clashIn(m) })),
        rng,
      );
      const pairings = built.choices.map((c) => [right, ...wrong].find((m) => say(m) === c.text)!);
      return {
        title: variant(w, ['Three views, three pairs', 'Opposite pairs', 'Pair the faces']),
        prompt: `Three views of the same cube are shown. ${listSyms} Which list pairs every symbol with the one opposite it?`,
        display: { blocks: [viewBlock] },
        interaction: { type: 'choice', choices: built.choices, columns: 1 },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          'Faces seen together in one view share an edge, so they cannot be opposite.',
          'Collect, for each symbol, every symbol you see beside it.',
          'Each face has four neighbours; the one symbol never seen beside it is opposite.',
        ],
        explanation: {
          answer: `Option ${built.correctLabel}: ${say(right)}.`,
          rule: 'Faces seen together in a view share an edge; each face has four neighbours and one opposite.',
          steps: (() => {
            const known = right.filter(([a, b]) => seenWith(a).size === 4 || seenWith(b).size === 4);
            const lines = known.map(([a, b]) => {
              const [x, y] = seenWith(a).size === 4 ? [a, b] : [b, a];
              return `The ${nm(x)} is seen beside the ${[...seenWith(x)].map(nm).join(', ')} — four neighbours — so the ${nm(y)} is opposite it.`;
            });
            const rest = right.filter((pr) => !known.includes(pr));
            if (rest.length === 1) lines.push(`That leaves the ${nm(rest[0][0])} and the ${nm(rest[0][1])} as the last pair.`);
            else if (rest.length > 1) lines.push(`Of the ways to pair the rest, only ${say(rest)} keeps apart every two symbols seen side by side.`);
            return lines;
          })(),
          alternatives: built.alternatives,
          skills: ['spatial visualisation', 'deduction'] as Skill[],
        },
        metrics: { rules: 2, steps: 3, choices: 4 },
        fingerprint: { structure: `cubeplus|pairs|v${k}`, features: ['mode:pairs'], detail: `${syms.join(',')}|${triples.map((t) => t.join('/')).join('|')}` },
        hidden: { mode, symbols: syms, views: triples, pairings, correct: pairings.indexOf(right) } satisfies CubePlusHidden,
      };
    }

    if (mode === 'roll') {
      const size = difficulty <= 2 ? 5 : 6;
      const len = difficulty === 1 ? rng.int(2, 3) : difficulty === 2 ? rng.int(3, 5) : difficulty === 3 ? rng.int(5, 7) : rng.int(6, 8);
      let pos: [number, number] = [rng.int(1, size - 2), rng.int(1, size - 2)];
      const path: [number, number][] = [pos];
      const moves: Dir[] = [];
      for (let t = 0; t < 200 && moves.length < len; t++) {
        const d = rng.pick(DIRS);
        const nx: [number, number] = [pos[0] + STEP[d][0], pos[1] + STEP[d][1]];
        if (nx[0] < 0 || nx[1] < 0 || nx[0] >= size || nx[1] >= size || path.some((p) => p[0] === nx[0] && p[1] === nx[1])) continue;
        moves.push(d);
        path.push(nx);
        pos = nx;
      }
      if (moves.length < len) reject('path boxed in');
      const syms = rng.sample(SYMBOLS, 6);
      const start: DiceState = { top: syms[0], bottom: syms[1], north: syms[2], south: syms[3], east: syms[4], west: syms[5] };
      const states = [start];
      for (const d of moves) states.push(roll(states[states.length - 1], d));
      const end = states[states.length - 1];
      const ans = end.top;
      const sideOf = (s: string) => (['bottom', 'north', 'south', 'east', 'west'] as const).find((k) => end[k] === s)!;
      const others = rng.sample([end.bottom, end.north, end.south, end.east, end.west], 3);
      const slip = states[states.length - 2].top;
      const built = buildChoices(
        { key: ans, text: capitalize(NAME[ans as CubeSymbol]) },
        others.map((o) => ({
          key: o,
          text: capitalize(NAME[o as CubeSymbol]),
          reason: `At the end the ${nm(o)} ${verb(o, 'is', 'are')} ${sideOf(o) === 'bottom' ? 'on the bottom' : `on the ${sideOf(o)} side`}${o === slip ? ' — on top one roll too early, before the last move' : o === start.top ? ' — the face that started on top' : ''}.`,
        })),
        rng,
      );
      const useNet = difficulty >= 3;
      let startBlock;
      let startText: string;
      if (useNet) {
        // a net whose fold puts the start state's faces where they belong
        const net = rng.pick(allNets());
        const faces = foldNet(net)!; // existing fold: body face id per cell (0 bottom, 1 top, 2 north, 3 south, 4 east, 5 west)
        const byFace = [start.bottom, start.top, start.north, start.south, start.east, start.west];
        startBlock = { type: 'visual' as const, visual: { kind: 'net' as const, cells: net.map(([x, y], i) => ({ x, y, symbol: byFace[faces[i]] as CubeSymbol })) } };
        startText = `This net folds into the cube. It starts on the circled square with the ${nm(start.top)} on top and the ${nm(start.north)} facing north (up the page).`;
      } else {
        startBlock = {
          type: 'list' as const,
          title: 'At the start',
          items: [
            `Top: ${nm(start.top)}`,
            `Bottom: ${nm(start.bottom)}`,
            `North side: ${nm(start.north)}`,
            `South side: ${nm(start.south)}`,
            `East side: ${nm(start.east)}`,
            `West side: ${nm(start.west)}`,
          ],
        };
        startText = 'The cube starts on the circled square, faces as listed.';
      }
      const grid: Visual = { kind: 'path-grid', rows: size, cols: size, start: path[0], facing: 0, path, end: path[path.length - 1] };
      return {
        title: variant(w, ['Rolling cube', 'Tip and roll', 'Where does it land?']),
        prompt: `A cube is tipped over one edge at a time along the path on the grid — ${moves.join(', ')} — so that each roll brings it onto the next square. ${startText} North is up the page. Which symbol is on top when it reaches the end?`,
        display: { blocks: [startBlock, { type: 'visual' as const, visual: grid, caption: `Path: ${moves.join(' → ')}` }] },
        interaction: { type: 'choice', choices: built.choices, columns: 2 },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          'Rolling north tips the top face over onto the north side, and the south face comes up on top.',
          'Only four faces move in a roll: the two side faces along the axis stay where they are.',
          'Keep a list of all six faces and update it after every roll.',
        ],
        explanation: {
          answer: `Option ${built.correctLabel}: ${NAME[ans as CubeSymbol]}.`,
          rule: 'Each roll turns the cube a quarter turn: the face on top goes to the side it rolls towards, and the face on the opposite side comes up.',
          steps: [
            ...(useNet
              ? [
                  `Folded, with the ${nm(start.top)} on top and the ${nm(start.north)} to the north: the ${nm(start.south)} ${verb(start.south, 'faces', 'face')} south, the ${nm(start.east)} east, the ${nm(start.west)} west, and the ${nm(start.bottom)} ${verb(start.bottom, 'is', 'are')} underneath.`,
                ]
              : []),
            ...moves.map(
              (d, i) =>
                `Roll ${i + 1}, ${d}: the ${nm(states[i].top)} ${verb(states[i].top, 'goes', 'go')} to the ${d} side and the ${nm(states[i + 1].top)} ${verb(states[i + 1].top, 'comes', 'come')} up.`,
            ),
          ],
          alternatives: built.alternatives,
          skills: ['spatial visualisation', 'mental rotation', 'working memory'] as Skill[],
        },
        metrics: { rules: 2, steps: moves.length, choices: 4 },
        fingerprint: {
          structure: `cubeplus|roll|${useNet ? 'net' : 'list'}|len${moves.length}|turns${moves.filter((d, i) => i > 0 && d !== moves[i - 1]).length}`,
          features: ['mode:roll'],
          detail: `${moves.join('')}|${Object.values(start).join(',')}`,
        },
        hidden: (() => {
          const options = built.choices.map((c) => [ans, ...others].find((x) => capitalize(NAME[x as CubeSymbol]) === c.text)!);
          return { mode, start, moves, options, correct: options.indexOf(ans) } satisfies CubePlusHidden;
        })(),
      };
    }

    // letters: which view shows the folded cube?
    const net = rng.pick(allNets());
    const letters = rng.shuffle(LETTERS);
    const turns = net.map(() => rng.int(0, 3));
    const cube = cubeFromNet(net, letters, turns);
    const views = allViews(cube);
    const truth = rng.pick(views);
    const valid = new Set(views.map((v) => viewKey(v, true)));
    const validFaces = new Set(views.map((v) => viewKey(v, false)));
    const cands: { v: View; kind: 'turn' | 'mirror' }[] = [];
    for (const side of rng.shuffle(['left', 'right', 'top'] as const)) {
      for (const d of [1, 2, 3]) {
        const v: View = { ...truth, rot: { ...truth.rot, [side]: (truth.rot[side] + d) % 4 } };
        if (!valid.has(viewKey(v, true))) cands.push({ v, kind: 'turn' });
      }
    }
    // a mirror image: the same three letters going round the corner the other way
    const mirror: View = { left: truth.right, right: truth.left, top: truth.top, rot: { left: truth.rot.right, right: truth.rot.left, top: truth.rot.top } };
    if (validFaces.has(viewKey(mirror, false))) reject('mirror is a real view');
    const chosen: { v: View; kind: 'turn' | 'mirror' }[] = [{ v: mirror, kind: 'mirror' }];
    for (const c of rng.shuffle(cands))
      if (chosen.length < 3 && !chosen.some((x) => viewKey(x.v, true) === viewKey(c.v, true)) && !chosen.some((x) => x.kind === 'turn' && changedSide(x.v, truth) === changedSide(c.v, truth)))
        chosen.push(c);
    if (chosen.length < 3) reject('not enough wrong views');
    const cubeVis = (v: View): Visual => ({ kind: 'cube', top: 'square', left: 'square', right: 'square', letters: { top: v.top, left: v.left, right: v.right }, rot: v.rot });
    // where each letter's top points on the real cube, in words
    const pointsTo = (letter: string) => {
      const f = cube.find((x) => x.label === letter)!;
      const toward = cube.find((x) => eq(x.normal, f.up))!.label;
      return `the top of the ${letter} points towards the ${toward}`;
    };
    const built = buildChoices(
      { key: viewKey(truth, true), visual: cubeVis(truth) },
      chosen.map((c) => {
        if (c.kind === 'mirror')
          return {
            key: viewKey(c.v, true),
            visual: cubeVis(c.v),
            reason: `The ${c.v.left}, ${c.v.right} and ${c.v.top} do meet at a corner, but round that corner they run the other way: this is a mirror image of the cube.`,
          };
        const side = changedSide(c.v, truth)!;
        return { key: viewKey(c.v, true), visual: cubeVis(c.v), reason: `The right letters, but the ${c.v[side]} is turned wrongly: on the folded cube ${pointsTo(c.v[side])}.` };
      }),
      rng,
    );
    const offered = byVisual(built.choices, [truth, ...chosen.map((x) => x.v)], cubeVis);
    return {
      title: variant(w, ['Letter cube', 'Fold and turn', 'Which way up?']),
      prompt: variant(w, [
        'The net is folded into a cube with the letters on the outside. Which picture shows that cube?',
        'Fold this net into a cube, letters outside. Which view is possible — with every letter turned the right way?',
        'Which of these cubes can be made by folding the net (letters facing out)?',
      ]),
      display: {
        blocks: [{ type: 'visual' as const, visual: { kind: 'net' as const, cells: net.map(([x, y], i) => ({ x, y, symbol: 'square' as CubeSymbol, letter: letters[i], rot: turns[i] })) } }],
      },
      interaction: { type: 'choice', choices: built.choices, columns: 2 },
      answer: { type: 'choice', correct: built.correctId },
      hints: [
        'First check which three letters can meet at a corner — and in which order round the corner.',
        'Then check each letter’s turn: on the net, see which neighbouring square the top of the letter points to.',
        'Letters whose squares touch on the net share that edge on the cube, so the direction a letter points relative to its neighbour does not change when you fold.',
      ],
      explanation: {
        answer: `Option ${built.correctLabel}: ${truth.top} on top, ${truth.left} on the left and ${truth.right} on the right.`,
        rule: 'A view is possible only if its three letters meet at a corner in the right order round the corner and each letter is turned as it is on the folded cube.',
        steps: [`On the folded cube, ${[truth.top, truth.left, truth.right].map(pointsTo).join('; ')}.`, 'Only the marked view shows the three letters in that order and turned that way.'],
        alternatives: built.alternatives,
        skills: ['spatial visualisation', 'mental rotation'] as Skill[],
      },
      metrics: { rules: 2, steps: 3, choices: 4 },
      fingerprint: {
        structure: `cubeplus|letters|${freeKey(net)}|${chosen
          .map((c) => c.kind)
          .sort()
          .join('+')}`,
        features: ['mode:letters'],
        detail: `${freeKey(net)}|${letters.join('')}|${turns.join('')}|${viewKey(truth, true)}`,
      },
      hidden: { mode, net, letters, turns, offered, correct: offered.findIndex((v) => viewKey(v, true) === viewKey(truth, true)) } satisfies CubePlusHidden,
    };
  },
  verify(p: Puzzle) {
    return verifyCubePlus(p);
  },
};

function changedSide(v: View, t: View): 'left' | 'right' | 'top' | undefined {
  return (['left', 'right', 'top'] as const).find((s) => v.rot[s] !== t.rot[s]);
}

/* ---------------- verification by other routes ---------------- */

export function verifyCubePlus(p: Puzzle): string[] {
  const h = p.hidden as unknown as CubePlusHidden;
  const errs: string[] = [];
  if (h.mode === 'notnet') {
    const keys = new Set(allNets().map(polyKey));
    const isNet = h.shapes!.map((s) => keys.has(polyKey(normalize(s))));
    if (isNet.filter((x) => !x).length !== 1 || isNet[h.correct]) errs.push('not exactly one non-net, or it is not the marked one');
    return errs;
  }
  if (h.mode === 'opposite' || h.mode === 'pairs') {
    // every assignment of the six symbols to the faces 0–5 that makes each view a valid corner
    const labels = h.symbols!;
    if (new Set(labels).size !== 6 || !h.views!.flat().every((x) => labels.includes(x))) return ['the puzzle does not use six symbols'];
    const perms = (xs: number[]): number[][] => (xs.length ? xs.flatMap((x) => perms(xs.filter((y) => y !== x)).map((p) => [x, ...p])) : [[]]);
    const fits = perms([0, 1, 2, 3, 4, 5]).filter((face) => h.views!.every(([l, r, t]) => isValidView(face[labels.indexOf(l)], face[labels.indexOf(r)], face[labels.indexOf(t)])));
    if (!fits.length) return ['no labelling fits the views'];
    const oppIn = (face: number[], a: string) => labels[face.indexOf(opposite(face[labels.indexOf(a)]))];
    if (h.mode === 'opposite') {
      const ok = h.options!.map((o) => fits.every((f) => oppIn(f, h.asked!) === o));
      if (ok.filter(Boolean).length !== 1 || !ok[h.correct]) errs.push('the opposite face is not fixed, or not the marked one');
      if (h.options!.some((o, i) => i !== h.correct && fits.some((f) => oppIn(f, h.asked!) === o))) errs.push('a wrong option can be opposite');
      return errs;
    }
    const ok = h.pairings!.map((m) => fits.every((f) => m.every(([a, b]) => oppIn(f, a) === b)));
    const possible = h.pairings!.map((m) => fits.some((f) => m.every(([a, b]) => oppIn(f, a) === b)));
    if (ok.filter(Boolean).length !== 1 || !ok[h.correct] || possible.filter(Boolean).length !== 1) errs.push('the pairing is not fixed, or not the marked one');
    return errs;
  }
  if (h.mode === 'roll') {
    // 3D rotation matrices: x east, y north, z up; each face starts with its outward normal
    type M = number[][];
    const mul = (a: M, v: number[]) => a.map((row) => row.reduce((s, x, k) => s + x * v[k], 0));
    const rollMat: Record<Dir, M> = {
      north: [
        [1, 0, 0],
        [0, 0, 1],
        [0, -1, 0],
      ], // z → y
      south: [
        [1, 0, 0],
        [0, 0, -1],
        [0, 1, 0],
      ], // z → −y
      east: [
        [0, 0, 1],
        [0, 1, 0],
        [-1, 0, 0],
      ], // z → x
      west: [
        [0, 0, -1],
        [0, 1, 0],
        [1, 0, 0],
      ], // z → −x
    };
    const s = h.start!;
    let faces: [string, number[]][] = [
      [s.top, [0, 0, 1]],
      [s.bottom, [0, 0, -1]],
      [s.north, [0, 1, 0]],
      [s.south, [0, -1, 0]],
      [s.east, [1, 0, 0]],
      [s.west, [-1, 0, 0]],
    ];
    for (const d of h.moves!) faces = faces.map(([n, v]) => [n, mul(rollMat[d], v)]);
    const top = faces.find(([, v]) => v[2] === 1)![0];
    if (h.options![h.correct] !== top) errs.push('the marked symbol is not on top');
    if (h.options!.filter((o) => o === top).length !== 1) errs.push('the top symbol is offered more than once');
    return errs;
  }
  // letters: a second fold — roll the cube's frame across the net (transposed matrices)
  type M = number[][];
  const T = (a: M): M => a[0].map((_, j) => a.map((row) => row[j]));
  const mm = (a: M, b: M): M => a.map((row) => b[0].map((_, j) => row.reduce((s, x, k) => s + x * b[k][j], 0)));
  const mv = (a: M, v: number[]) => a.map((row) => row.reduce((s, x, k) => s + x * v[k], 0));
  const qt = (k: number[]): M => {
    // right-handed quarter turn about unit axis k: v ↦ k×v + k(k·v)
    const col = (v: number[]) => [
      k[1] * v[2] - k[2] * v[1] + k[0] * (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]),
      k[2] * v[0] - k[0] * v[2] + k[1] * (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]),
      k[0] * v[1] - k[1] * v[0] + k[2] * (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]),
    ];
    const cols = [col([1, 0, 0]), col([0, 1, 0]), col([0, 0, 1])];
    return [0, 1, 2].map((i) => cols.map((c) => c[i]));
  };
  const net = h.net!;
  const idx = new Map(net.map((c, i) => [`${c[0]},${c[1]}`, i]));
  const O: (M | null)[] = net.map(() => null); // world ← body, while the cube rests on each cell
  O[0] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const queue = [0];
  while (queue.length) {
    const pI = queue.shift()!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const c = idx.get(`${net[pI][0] + dx},${net[pI][1] + dy}`);
      if (c === undefined || O[c]) continue;
      const d = [dx, -dy, 0];
      O[c] = mm(qt([d[1] * 1 - 0, -d[0], 0].map((x) => x || 0)), O[pI]!); // tip towards d: axis d × z
      queue.push(c);
    }
  }
  const upFlat = (r: number) =>
    [
      [0, 1, 0],
      [1, 0, 0],
      [0, -1, 0],
      [-1, 0, 0],
    ][r];
  const body = net.map((_, i) => ({ label: h.letters![i], normal: mv(T(O[i]!), [0, 0, 1]), up: mv(T(O[i]!), upFlat(h.turns![i])) }));
  const same = (a: number[], b: number[]) => a.every((x, i) => x === b[i]);
  if (new Set(body.map((b) => b.normal.join())).size !== 6) return ['the net does not fold'];
  // all 24 turns of the cube: integer matrices with orthogonal unit columns and determinant 1
  const units = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  const rots: M[] = [];
  for (const a of units)
    for (const b of units) {
      if (a.reduce((s, x, i) => s + x * b[i], 0) !== 0) continue;
      const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      rots.push([0, 1, 2].map((i) => [a[i], b[i], c[i]]));
    }
  const boxUp: Record<'left' | 'right' | 'top', number[]> = { left: [0, 0, 1], right: [0, 0, 1], top: [0, -1, 0] };
  const boxN: Record<'left' | 'right' | 'top', number[]> = { left: [1, 0, 0], right: [0, 1, 0], top: [0, 0, 1] };
  const turnOf = (side: 'left' | 'right' | 'top', up: number[]) => {
    const u = boxUp[side];
    const n = boxN[side];
    const r = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]];
    return [u, r, u.map((x) => -x), r.map((x) => -x)].findIndex((v) => same(v, up));
  };
  const possible = new Set(
    rots.map((R) => {
      const at = (side: 'left' | 'right' | 'top') => body.find((b) => same(mv(R, b.normal), boxN[side]))!;
      return (['left', 'right', 'top'] as const).map((s) => `${at(s).label}${turnOf(s, mv(R, at(s).up))}`).join('/');
    }),
  );
  const key = (v: View) => `${v.left}${v.rot.left}/${v.right}${v.rot.right}/${v.top}${v.rot.top}`;
  const ok = h.offered!.map((v) => possible.has(key(v)));
  if (ok.filter(Boolean).length !== 1 || !ok[h.correct]) errs.push('not exactly one possible view, or it is not the marked one');
  return errs;
}
