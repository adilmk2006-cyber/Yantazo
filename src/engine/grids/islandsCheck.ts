/**
 * Second method for Nurikabe, used only by `verify()`: lists every shape each
 * island could have on an empty board, then tries every way to choose one
 * shape per number. Shapes that touch rule each other out, and a branch ends
 * when a 2 × 2 square can no longer get an island cell. What is left over
 * must hang together.
 */
import { neighbours, shapesOf, squares } from './islands';

export function countIslands(rows: number, cols: number, clues: readonly (number | null)[], most = 2): number {
  const near = neighbours(rows, cols);
  const boxes = squares(rows, cols);
  const spec = { rows, cols, clues: clues.slice() };
  const empty = new Uint8Array(clues.length);
  const at = clues.flatMap((k, i) => (k === null ? [] : [i]));
  // a shape and its border, as sets of cells
  const all = at.map((c) =>
    shapesOf(spec, empty, c, 1e6).map((cells) => {
      const mine = new Uint8Array(clues.length);
      cells.forEach((i) => {
        near[i].forEach((j) => (mine[j] = 2));
      });
      cells.forEach((i) => (mine[i] = 1));
      return { cells, mine };
    }),
  );
  type Shape = (typeof all)[number][number];
  let found = 0;
  const place = (lists: { list: Shape[] }[], land: Uint8Array) => {
    if (found >= most) return;
    if (!lists.length) {
      const sea: number[] = [];
      land.forEach((x, i) => !x && sea.push(i));
      const seen = new Set(sea.slice(0, 1));
      for (const i of seen) for (const j of near[i]) if (!land[j]) seen.add(j);
      if (sea.length && seen.size === sea.length && boxes.every((q) => q.some((i) => land[i]))) found++;
      return;
    }
    // every square still needs an island cell that some shape can give
    const can = land.slice();
    for (const l of lists) for (const x of l.list) for (const i of x.cells) can[i] = 1;
    if (boxes.some((q) => q.every((i) => !can[i]))) return;
    const k = lists.reduce((b, l, i) => (l.list.length < lists[b].list.length ? i : b), 0);
    const others = lists.filter((_, i) => i !== k);
    for (const x of lists[k].list) {
      const left = others.map((l) => ({ list: l.list.filter((y) => y.cells.every((i) => !x.mine[i])) }));
      if (left.some((l) => !l.list.length)) continue;
      const next = land.slice();
      x.cells.forEach((i) => (next[i] = 1));
      place(left, next);
    }
  };
  place(
    all.map((list) => ({ list })),
    new Uint8Array(clues.length),
  );
  return found;
}
