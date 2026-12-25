/**
 * Phase 11.1 — "Show me": the solution played on the puzzle's own drawing.
 *
 * A show is a list of frames. Each frame is a finished picture: a caption, the
 * explanation step it belongs to, and a list of numbers that place whatever
 * moves (angles, positions, how far a fold is closed). `draw` turns any point
 * between two frames into a picture, so the moving version and the
 * reduced-motion stills come from the same frames. Everything is worked out
 * here from the puzzle's `display`, `hidden` and `explanation`; puzzles carry
 * no fields for it.
 */
import type { ReactElement } from 'react';
import type { Puzzle } from '../../engine/types';

export interface ShowFrame {
  /** What happens in this picture; shown under it and announced. */
  caption: string;
  /** The explanation step it goes with (index into `explanation.steps`). */
  step: number | null;
  /** Numbers that are blended from the frame before. Same length in every frame. */
  state: number[];
}

export interface DrawAt {
  /** The frame being moved to, or being shown. */
  i: number;
  /** 0 = still at the frame before, 1 = arrived. */
  t: number;
  /** `state`, blended between the two frames. */
  state: number[];
}

export interface Show {
  frames: ShowFrame[];
  draw(at: DrawAt): ReactElement;
}

export type Builder = (p: Puzzle) => Show | null;

/** Blends two states. */
export const mix = (a: readonly number[], b: readonly number[], t: number) => b.map((x, k) => (a[k] ?? x) + (x - (a[k] ?? x)) * t);

/** Smooth start and stop. */
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** The picture at frame i, t of the way from the frame before. */
export function drawAt(show: Show, i: number, t: number): ReactElement {
  const to = show.frames[i].state;
  const from = i > 0 ? show.frames[i - 1].state : to;
  return show.draw({ i, t, state: t >= 1 ? to : mix(from, to, ease(t)) });
}
