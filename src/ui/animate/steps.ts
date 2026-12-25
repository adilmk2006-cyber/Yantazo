/** Ties the moves of a replayed solution to the numbered explanation. */

/** `text`, if it is one of the steps; `last` otherwise stays where a summary line is being told. */
export interface Told<S> {
  /** Moves shown together in one picture. */
  moves: S[];
  /** The explanation step they belong to. */
  step: number;
  /** The explanation tells this move word for word. */
  exact: boolean;
}

/**
 * Explanations tell the first and the hard moves one by one and sum up the
 * runs between them in one line. Told moves get a picture each; a summed-up
 * run gets at most `most` pictures, all beside its summary line.
 */
export function tell<S>(moves: readonly S[], text: (m: S) => string, steps: readonly string[], most = 4): Told<S>[] {
  const out: Told<S>[] = [];
  let at = 0;
  for (let i = 0; i < moves.length; ) {
    const k = steps.indexOf(text(moves[i]), at);
    if (k >= 0) {
      out.push({ moves: [moves[i++]], step: k, exact: true });
      at = k + 1;
      continue;
    }
    const from = i;
    while (i < moves.length && steps.indexOf(text(moves[i]), at) < 0) i++;
    const run = moves.slice(from, i);
    const size = Math.ceil(run.length / most);
    const step = Math.min(at, steps.length - 1);
    for (let j = 0; j < run.length; j += size) out.push({ moves: run.slice(j, j + size), step, exact: false });
  }
  return out;
}
