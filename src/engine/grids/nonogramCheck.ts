/**
 * Independent nonogram solver for the verifier. It shares no code with
 * `nonogram.ts`: every row's possible patterns are listed outright (as bit
 * masks), rows are chosen one after another, and each column is followed as
 * a running list of block lengths that must stay a prefix of its clue; the
 * columns are compared with their clues exactly at the end.
 */
function patterns(clue: readonly number[], width: number): number[] {
  const out: number[] = [];
  const place = (j: number, from: number, mask: number) => {
    if (j === clue.length) return void out.push(mask);
    const len = clue[j];
    const rest = clue.slice(j + 1).reduce((a, b) => a + b + 1, 0);
    for (let s = from; s + len + rest <= width; s++) {
      let m = mask;
      for (let c = s; c < s + len; c++) m |= 1 << c;
      place(j + 1, s + len + 1, m);
    }
  };
  place(0, 0, 0);
  return out;
}

/** All solutions up to `limit`, each a row-major boolean array. */
export function nonoBruteForce(rowClues: readonly (readonly number[])[], colClues: readonly (readonly number[])[], limit = 2): boolean[][] {
  const R = rowClues.length;
  const C = colClues.length;
  const options = rowClues.map((clue) => patterns(clue, C));
  const found: boolean[][] = [];
  // per column: finished blocks so far and the length of the block still open (0 = none)
  const done: number[][] = Array.from({ length: C }, () => []);
  const open = new Array<number>(C).fill(0);
  const chosen: number[] = [];
  const columnStillFits = (c: number, rowsLeft: number) => {
    const clue = colClues[c];
    const d = done[c];
    for (let b = 0; b < d.length; b++) if (d[b] !== clue[b]) return false;
    if (d.length > clue.length) return false;
    if (open[c] && (d.length >= clue.length || open[c] > clue[d.length])) return false;
    // room left: the open block's remainder plus every later block with its gap
    const idx = d.length;
    let need = 0;
    if (open[c]) {
      need += clue[idx] - open[c];
      for (let b = idx + 1; b < clue.length; b++) need += 1 + clue[b];
    } else for (let b = idx; b < clue.length; b++) need += (b > idx ? 1 : 0) + clue[b];
    return need <= rowsLeft;
  };
  const walk = (r: number) => {
    if (found.length >= limit) return;
    if (r === R) {
      for (let c = 0; c < C; c++) {
        const blocks = open[c] ? [...done[c], open[c]] : done[c];
        if (blocks.length !== colClues[c].length || blocks.some((b, k) => b !== colClues[c][k])) return;
      }
      found.push(chosen.flatMap((m) => Array.from({ length: C }, (_, c) => ((m >> c) & 1) === 1)));
      return;
    }
    for (const m of options[r]) {
      const savedDone = done.map((d) => d.length);
      const savedOpen = open.slice();
      let ok = true;
      for (let c = 0; c < C && ok; c++) {
        if ((m >> c) & 1) open[c]++;
        else if (open[c]) {
          done[c].push(open[c]);
          open[c] = 0;
        }
        ok = columnStillFits(c, R - r - 1);
      }
      if (ok) {
        chosen.push(m);
        walk(r + 1);
        chosen.pop();
      }
      for (let c = 0; c < C; c++) {
        done[c].length = savedDone[c];
        open[c] = savedOpen[c];
      }
    }
  };
  walk(0);
  return found;
}
