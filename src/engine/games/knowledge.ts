/**
 * G5 — common-knowledge puzzles. Candidates are pairs [first part, second
 * part]; person P is told the first part of the true candidate, person Q the
 * second. Both know the list and that the other was told the other part.
 * Statements are public: each removes the candidates in which it would be
 * false (evaluated against the candidates still possible at that moment).
 *
 * Atoms: 'dont' (the speaker cannot tell which it is), 'know' (the speaker
 * can), 'otherDont' (the speaker is sure the other cannot tell yet). A
 * statement is a conjunction of atoms said by one person.
 */
export type Cand = [string, string];
export type Who = 0 | 1;
export type Atom = 'dont' | 'know' | 'otherDont';
export interface Statement {
  who: Who;
  atoms: Atom[];
}

/** Candidates the speaker cannot tell apart from `c`, within `W`. */
export const block = (W: Cand[], who: Who, c: Cand) => W.filter((x) => x[who] === c[who]);

export function holds(W: Cand[], s: Statement, c: Cand): boolean {
  const mine = block(W, s.who, c);
  const other: Who = s.who === 0 ? 1 : 0;
  return s.atoms.every((a) => (a === 'dont' ? mine.length > 1 : a === 'know' ? mine.length === 1 : mine.every((x) => block(W, other, x).length > 1)));
}

/** Run the dialogue: the candidates left after each statement. */
export function run(W0: Cand[], dialogue: Statement[]): Cand[][] {
  const out: Cand[][] = [];
  let W = W0;
  for (const s of dialogue) {
    W = W.filter((c) => holds(W, s, c));
    out.push(W);
  }
  return out;
}

export const candKey = (c: Cand) => `${c[0]}|${c[1]}`;
