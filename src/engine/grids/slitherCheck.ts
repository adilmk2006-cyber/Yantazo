/**
 * The second method for Slitherlink (12.2), used by `verify()`: no lines and
 * no deductions. A loop splits the cells into an inside and an outside, so
 * this counts the ways to colour the cells, one by one in reading order,
 * and keeps only what the rest of the board can still depend on: the colour
 * of the last cell in every column, which of them hang together, and how
 * many sides each number has so far.
 *
 * A colouring is a loop when all inside cells hang together, all outside
 * cells hang together with the space round the board, and no two cells of
 * one colour meet only at a corner between two of the other.
 */
interface State {
  /** Per column: group of the last cell. 0 is the outside of the board, −1 stands for none yet; odd groups are inside. */
  group: number[];
  /** Per column: sides of that cell's number counted so far. */
  sides: number[];
  /** The group of the cell diagonally up and to the left of the next one. */
  corner: number;
  /** The inside is finished: no more inside cells may come. */
  closed: boolean;
  ways: number;
}
const inside = (g: number) => g > 0 && g % 2 === 1;

export function countLoops(rows: number, cols: number, clues: readonly (number | null)[]): number {
  let states = new Map<string, State>();
  const add = (into: Map<string, State>, x: State) => {
    // rename the groups in order of appearance, so that equal situations look equal
    const names = new Map<number, number>([[0, 0]]);
    let [odd, even] = [1, 2];
    const name = (g: number) => {
      if (!names.has(g)) {
        names.set(g, inside(g) ? odd : even);
        if (inside(g)) odd += 2;
        else even += 2;
      }
      return names.get(g)!;
    };
    const group = x.group.map(name);
    const corner = inside(x.corner) ? 1 : 0;
    const key = `${group}|${x.sides}|${corner}|${x.closed}`;
    const old = into.get(key);
    if (old) old.ways += x.ways;
    else into.set(key, { ...x, group, corner });
  };
  add(states, { group: new Array<number>(cols).fill(0), sides: new Array<number>(cols).fill(0), corner: 0, closed: false, ways: 1 });
  for (let i = 0; i < rows * cols; i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const next = new Map<string, State>();
    for (const x of states.values())
      for (const now of [false, true]) {
        if (now && x.closed) continue;
        const up = x.group[c];
        const left = c > 0 ? x.group[c - 1] : 0;
        const diagonal = c > 0 ? inside(x.corner) : false;
        const [u, l] = [inside(up), inside(left)];
        // two and two across a dot: the lines would cross there
        if (u === l && now === diagonal && u !== now) continue;
        const group = x.group.slice();
        const sides = x.sides.slice();
        // the number above is complete now
        if (r > 0) {
          const n = sides[c] + (u !== now ? 1 : 0);
          const k = clues[i - cols];
          if (k !== null && k !== n) continue;
        }
        if (c > 0 && l !== now) sides[c - 1]++;
        let own = now ? 901 : 902;
        // the edge of the board belongs to the outside
        if (!now && (r === 0 || c === 0 || c === cols - 1 || r === rows - 1)) own = 0;
        group[c] = own;
        const join = (g: number) => {
          const mine = group[c];
          if (g === mine) return;
          const [keep, drop] = g === 0 || mine === 0 ? [0, g === 0 ? mine : g] : [mine, g];
          for (let k = 0; k < cols; k++) if (group[k] === drop) group[k] = keep;
        };
        if (u === now && r > 0) join(up);
        if (l === now && c > 0) join(left);
        sides[c] = (u !== now ? 1 : 0) + (l !== now ? 1 : 0) + (c === cols - 1 && now ? 1 : 0);
        // the group above has no cell left at the front: it can never grow or join again
        let closed = x.closed;
        if (r > 0 && u !== now && !group.includes(up)) {
          if (!u) {
            if (up !== 0) continue;
          } else {
            if (group.some(inside)) continue;
            closed = true;
          }
        }
        add(next, { group, sides, corner: up, closed, ways: x.ways });
      }
    states = next;
  }
  let total = 0;
  for (const x of states.values()) {
    if (new Set(x.group.filter(inside)).size > 1 || x.group.some((g) => g > 0 && !inside(g))) continue;
    if (!x.closed && !x.group.some(inside)) continue;
    // the bottom row: the edge of the board is below it
    const fits = range0(cols).every((c) => {
      const k = clues[(rows - 1) * cols + c];
      return k === null || k === x.sides[c] + (inside(x.group[c]) ? 1 : 0);
    });
    if (fits) total += x.ways;
  }
  return total;
}
const range0 = (n: number) => Array.from({ length: n }, (_, i) => i);
