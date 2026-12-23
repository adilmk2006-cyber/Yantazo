/**
 * W22 — hand-checked domino facts: the mutilated chessboard (opposite
 * corners: 32 of one colour, 30 of the other — impossible), Gomory's
 * theorem (one square of each colour removed — always possible, checked on
 * a sample), a stranded corner square with balanced colours, and a
 * bottleneck with no stranded square.
 */
import { describe, expect, it } from 'vitest';
import type { Board } from '../../curios/dominoes';
import { bottleneck, components, counts, tile } from '../../curios/dominoes';
import { canTile } from '../../curios/dominoesCheck';

const board = (rows: number, cols: number, removed: number[]): Board => ({ rows, cols, removed: new Set(removed) });

describe('domino fixtures (hand-checked)', () => {
  it('the mutilated chessboard cannot be covered', () => {
    const b = board(8, 8, [0, 63]);
    expect(counts(b)).toEqual({ shaded: 32, white: 30 });
    expect(tile(b)).toBeNull();
  });

  it('a chessboard missing one square of each colour can always be covered (Gomory)', () => {
    for (const [a, c] of [
      [0, 1],
      [0, 62],
      [27, 35], // r3c3 white, r4c3 shaded
      [9, 46], // r1c1 white, r5c6 shaded
      [7, 15], // r0c7 shaded, r1c7 white
    ]) {
      const b = board(8, 8, [a, c]);
      expect(counts(b).shaded).toBe(counts(b).white);
      expect(tile(b), `${a},${c}`).not.toBeNull();
      expect(canTile(8, 8, b.removed)).toBe(true);
    }
  });

  it('balanced colours, but a stranded corner square', () => {
    // 4×4: remove B4 and A3 (both next to A4) and two more to balance: A4 is stranded
    // squares: A4=0, B4=1, A3=4. Remove 1 (shaded) and 4 (shaded), and 15 (white) and 10 (white).
    const b = board(4, 4, [1, 4, 10, 15]);
    expect(counts(b).shaded).toBe(counts(b).white);
    expect(tile(b)).toBeNull();
    expect(components(b).some((g) => g.length === 1 && g[0] === 0)).toBe(true);
    expect(canTile(4, 4, b.removed)).toBe(false);
  });

  it('small cases and the bottleneck size', () => {
    // 2×3 with the two middle squares removed leaves two 1×2 ends — possible
    expect(tile(board(2, 3, [1, 4]))).not.toBeNull();
    // 3×3 minus the centre and a corner: 7 squares — odd, impossible
    expect(tile(board(3, 3, [4, 0]))).toBeNull();
    // when the colours balance but no covering exists, the bottleneck has one more square than it touches
    const bn = bottleneck(board(4, 4, [1, 4, 10, 15]));
    expect(bn!.touch.length).toBe(bn!.set.length - 1);
  });
});
