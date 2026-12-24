/** Pipes (10.7) in words: how a tile lies, and why a step is certain. */
import type { PipeKind } from '../types';
import type { PipesSpec, PipeStep } from './pipes';
import { across, beside, DIRS, DOWN, LEFT, RIGHT, startWays, UP } from './pipes';
import { gridCellName } from './entry';
import { listJoin } from '../util';

export const KIND_WORD: Record<PipeKind, string> = { blocked: 'blocked cell', end: 'end', straight: 'straight pipe', corner: 'corner', tee: 'T-piece', cross: 'cross' };
const DIR_WORD: Record<number, string> = { [UP]: 'up', [RIGHT]: 'right', [DOWN]: 'down', [LEFT]: 'left' };
const WALL_WORD: Record<number, string> = { [UP]: 'above', [RIGHT]: 'on its right', [DOWN]: 'below', [LEFT]: 'on its left' };

/** "up and right" */
export const pointsText = (mask: number) => listJoin([UP, DOWN, LEFT, RIGHT].filter((d) => mask & d).map((d) => DIR_WORD[d]));

/** Why walls and neighbours leave one way: "has a wall above, is met by R2C2 and gets nothing from R3C3". */
function sidesText(s: PipesSpec, ways: number[][], cell: number): string {
  const name = (i: number) => gridCellName(i, s.cols);
  const walls: string[] = [];
  const blocked: string[] = [];
  const met: string[] = [];
  const shut: string[] = [];
  for (const d of DIRS) {
    const known = across(s, ways, cell, d);
    if (known === null) continue;
    const to = beside(s.rows, s.cols, cell, d);
    if (to < 0) walls.push(WALL_WORD[d]);
    else if (s.kinds[to] === 'blocked') blocked.push(WALL_WORD[d]);
    else (known ? met : shut).push(name(to));
  }
  return listJoin([
    ...(walls.length ? [`has a wall ${listJoin(walls)}`] : []),
    ...(blocked.length ? [`has a blocked cell ${listJoin(blocked)}`] : []),
    ...(met.length ? [`is met by ${listJoin(met)}`] : []),
    ...(shut.length ? [`gets nothing from ${listJoin(shut)}`] : []),
  ]);
}

/** How many single-tile steps are told in full before the rest are summed up. */
const FULL = 3;

/** The whole solution in words; runs of simple steps are summed up. */
export function tellPipes(s: PipesSpec, steps: readonly PipeStep[]): string[] {
  const name = (i: number) => gridCellName(i, s.cols);
  const what = (i: number) => `the ${KIND_WORD[s.kinds[i]]} at ${name(i)}`;
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const ways = startWays(s);
  const out: string[] = [];
  let told = 0;
  let run: number[] = [];
  const flush = () => {
    if (run.length) out.push(`Walls and neighbours settle the next ${run.length === 1 ? 'tile' : `${run.length} tiles`} the same way: ${listJoin(run.map(name))}.`);
    run = [];
  };
  for (const x of steps) {
    const settles = x.left.length === 1;
    if (x.level === 1) {
      // a tile that is only half known shows up in the reasons of its neighbours
      if (settles) {
        if (told < FULL) {
          out.push(`${cap(what(x.cell))} ${sidesText(s, ways, x.cell)}, so it points ${pointsText(x.left[0])}.`);
          told++;
        } else run.push(x.cell);
      }
    } else {
      flush();
      const others = x.group.filter((i) => i !== x.cell);
      const why =
        x.level === 2
          ? `it would be shut off together with ${others.length > 6 ? `${others.length} other tiles` : listJoin(others.map(name))}, away from the rest`
          : `the pipes would run in a ring, and then some tile could not be joined`;
      out.push(`If ${what(x.cell)} pointed ${pointsText(x.out[0])}, ${why}. ${settles ? `So it points ${pointsText(x.left[0])}.` : 'So it does not.'}`);
    }
    ways[x.cell] = x.left;
  }
  flush();
  return out;
}
