/**
 * The second checker of the code cracker (10.4), used only by `verify()`. It
 * works on symbol names and on the feedback text as the player reads it, and
 * builds codes place by place instead of listing them all and filtering.
 */
export interface Row {
  guess: string[];
  text: string;
}

/** The feedback as text: matching places, then what two sorted hands still have in common. */
export function feedbackText(code: readonly string[], guess: readonly string[]): string {
  const exact = code.filter((s, i) => s === guess[i]).length;
  const a = [...code].sort();
  const b = [...guess].sort();
  let shared = 0;
  for (let i = 0, k = 0; i < a.length && k < b.length; )
    if (a[i] === b[k]) {
      shared++;
      i++;
      k++;
    } else if (a[i] < b[k]) i++;
    else k++;
  return `${exact} exact, ${shared - exact} misplaced`;
}

/** Every code that agrees with all rows. */
export function fitting(symbols: readonly string[], length: number, repeats: boolean, rows: readonly Row[]): string[][] {
  const exact = rows.map((r) => Number(r.text.split(' ')[0]));
  const out: string[][] = [];
  const place = (code: string[]) => {
    const i = code.length;
    // no row may have more matching places than it reported, nor be unable to reach that number
    if (
      rows.some((r, k) => {
        const hits = code.filter((s, x) => s === r.guess[x]).length;
        return hits > exact[k] || hits + (length - i) < exact[k];
      })
    )
      return;
    if (i === length) {
      if (rows.every((r) => feedbackText(code, r.guess) === r.text)) out.push(code);
      return;
    }
    for (const s of symbols) if (repeats || !code.includes(s)) place([...code, s]);
  };
  place([]);
  return out;
}
