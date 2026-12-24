/**
 * The second checker for the no-guess Minesweeper (10.5), used only by
 * `verify()`. For a claim such as "this cell is safe" it asks whether any
 * arrangement of mines contradicts it. Cells are taken one at a time, and
 * all it remembers is what each number still needs and how many mines have
 * been used, so no arrangement is ever written out.
 */
interface Field {
  rows: number;
  cols: number;
  total: number;
  /** The numbers in the open cells, null for a closed cell. */
  seen: (number | null)[];
}
const touching = (f: Field, i: number, j: number) => i !== j && Math.abs(Math.floor(i / f.cols) - Math.floor(j / f.cols)) <= 1 && Math.abs((i % f.cols) - (j % f.cols)) <= 1;

/** Is there an arrangement that agrees with every open number, has the right total, and makes `cell` a mine (or safe)? */
export function possible(f: Field, cell: number, mine: boolean): boolean {
  const closed = f.seen.flatMap((n, i) => (n === null ? [i] : []));
  const clues = f.seen.flatMap((n, i) => (n === null ? [] : [i])).filter((i) => closed.some((c) => touching(f, i, c)));
  const edge = closed.filter((c) => clues.some((i) => touching(f, i, c)));
  const free = closed.filter((c) => !edge.includes(c));
  // groups of cells that depend on each other, each with the mine counts it allows
  const label = new Map(edge.map((c) => [c, c]));
  const find = (c: number): number => (label.get(c) === c ? c : find(label.get(c)!));
  for (const i of clues) {
    const mine = edge.filter((c) => touching(f, i, c));
    for (const c of mine) label.set(find(c), find(mine[0]));
  }
  let sums = new Set([0]);
  for (const root of new Set(edge.map(find))) {
    const cells = edge.filter((c) => find(c) === root);
    const nums = clues.filter((i) => cells.some((c) => touching(f, i, c)));
    // state: what each number still needs → the numbers of mines used so far
    let states = new Map<string, Set<number>>([[nums.map((i) => f.seen[i]!).join(), new Set([0])]]);
    cells.forEach((c, at) => {
      const next = new Map<string, Set<number>>();
      for (const [key, used] of states)
        for (const put of [0, 1]) {
          if (c === cell && put !== (mine ? 1 : 0)) continue;
          const need = key.split(',').map(Number);
          let fine = true;
          nums.forEach((i, k) => {
            if (!touching(f, i, c)) return;
            need[k] -= put;
            const later = cells.slice(at + 1).filter((x) => touching(f, i, x)).length;
            if (need[k] < 0 || need[k] > later) fine = false;
          });
          if (!fine) continue;
          const k2 = need.join();
          if (!next.has(k2)) next.set(k2, new Set());
          for (const u of used) next.get(k2)!.add(u + put);
        }
      states = next;
    });
    const counts = new Set([...states.values()].flatMap((s) => [...s]));
    sums = new Set([...sums].flatMap((a) => [...counts].map((c) => a + c)));
  }
  const loose = free.includes(cell);
  const room = free.length - (loose ? 1 : 0);
  const fixed = loose && mine ? 1 : 0;
  return [...sums].some((n) => n + fixed <= f.total && f.total - n - fixed <= room);
}
