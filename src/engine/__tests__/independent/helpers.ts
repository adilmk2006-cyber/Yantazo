/**
 * Shared helpers for the independent ground-truth tests. They only generate
 * puzzles; every check in this folder re-derives answers with its own code.
 */
import { GENERATORS } from '../../generators';
import { buildPuzzle } from '../../registry';
import type { Difficulty, Puzzle } from '../../types';
import { RejectCandidate } from '../../util';

export const SEEDS = Number(process.env.MV_SEEDS ?? 40);

/** Valid puzzles of one generator, across every tier it supports. */
export function samplePuzzles(id: string, perTier = SEEDS, tag = 'ind'): Puzzle[] {
  const def = GENERATORS.find((g) => g.id === id);
  if (!def) throw new Error(`unknown generator ${id}`);
  const out: Puzzle[] = [];
  for (const d of [1, 2, 3, 4] as Difficulty[]) {
    if ((def.minDifficulty ?? 1) > d) continue;
    for (let i = 0; i < perTier; i++) {
      try {
        out.push(buildPuzzle(def, `${tag}-${d}-${i}`, d));
      } catch (e) {
        if (!(e instanceof RejectCandidate)) throw e;
      }
    }
  }
  return out;
}

/** Text of a list block (ordered instructions, premises, clues). */
export function listItems(p: Puzzle): string[] {
  for (const b of p.display.blocks) if (b.type === 'list') return b.items;
  return [];
}

export function correctChoice(p: Puzzle) {
  if (p.interaction.type !== 'choice' && p.interaction.type !== 'investigation') throw new Error('not a choice puzzle');
  if (p.answer.type !== 'choice') throw new Error('not a choice answer');
  const id = p.answer.correct;
  return p.interaction.choices.find((c) => c.id === id)!;
}

export type Pt = [number, number];

/** Translate cells so the smallest x and y are 0, then sort: shape identity up to translation. */
export function shapeKey(cells: readonly Pt[]): string {
  const minX = Math.min(...cells.map((c) => c[0]));
  const minY = Math.min(...cells.map((c) => c[1]));
  return cells
    .map(([x, y]) => [x - minX, y - minY])
    .sort((a, b) => a[1] - b[1] || a[0] - b[0])
    .map((c) => c.join(','))
    .join(' ');
}
