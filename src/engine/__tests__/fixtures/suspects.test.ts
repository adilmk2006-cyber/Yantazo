/**
 * Hand-checked fixtures for W11 suspect grids. The boards, clues and
 * answers below were worked out by hand (the working is in the comments);
 * the tests check the engine agrees: neighbour geometry, what every clue
 * says and means, the step-by-step deductions and their wording.
 *
 * All three boards are 3 rows × 4 columns, numbered in reading order:
 *
 *      Ada  0  Ben  1  Cleo 2  Dev  3        bakers:  Ada, Dev, Gus, Jun
 *      Edie 4  Femi 5  Gus  6  Hana 7        farmers: Ben, Edie, Hana, Kai
 *      Ivo  8  Jun  9  Kai 10  Lena 11       nurses:  Cleo, Femi, Ivo, Lena
 */
import { describe, expect, it } from 'vitest';
import type { Board, SuspectClue } from '../../grids/suspects';
import { clueText, compile, deduce, modelsOf, narrateStep, neighboursOf } from '../../grids/suspects';

const board: Board = {
  rows: 3,
  cols: 4,
  names: ['Ada', 'Ben', 'Cleo', 'Dev', 'Edie', 'Femi', 'Gus', 'Hana', 'Ivo', 'Jun', 'Kai', 'Lena'],
  jobs: ['baker', 'farmer', 'nurse', 'baker', 'farmer', 'nurse', 'baker', 'farmer', 'nurse', 'baker', 'farmer', 'nurse'],
};
const n = 12;
const P = Object.fromEntries(board.names.map((x, i) => [x, i])) as Record<string, number>;
const assignment = (...criminals: string[]) => criminals.reduce((x, name) => x | (1 << P[name]), 0);
const blank = (): (SuspectClue | null)[] => new Array(n).fill(null);

/** Every assignment that fits, by plain counting over all 2^12 (no engine search). */
function fits(clues: (SuspectClue | null)[], known: [string, boolean][] = []): number[] {
  const tests = clues.filter(Boolean).map((c) => compile(board, c!));
  const out: number[] = [];
  for (let x = 0; x < 1 << n; x++) if (known.every(([name, c]) => (((x >> P[name]) & 1) === 1) === c) && tests.every((t) => t(x))) out.push(x);
  return out;
}

describe('suspect grid geometry', () => {
  it('neighbours include diagonals: 3 in a corner, 5 on an edge, 8 inside', () => {
    const names = (i: number) => neighboursOf(board, i).map((p) => board.names[p]);
    expect(names(P.Ada)).toEqual(['Ben', 'Edie', 'Femi']);
    expect(names(P.Ben)).toEqual(['Ada', 'Cleo', 'Edie', 'Femi', 'Gus']);
    expect(names(P.Femi)).toEqual(['Ada', 'Ben', 'Cleo', 'Edie', 'Gus', 'Ivo', 'Jun', 'Kai']);
    expect(names(P.Lena)).toEqual(['Gus', 'Hana', 'Kai']);
  });
});

describe('what each clue says and means', () => {
  // Criminals for these checks: Ben, Gus and Jun.
  //   Femi's neighbours hold Ben, Gus, Jun (3); Ada's hold Ben (1); Lena's hold Gus (1).
  //   Row 1: Ben (1). Column 2: Ben, Jun (2). Column 4: nobody. Bakers: Gus, Jun (2).
  //   The edge (everyone but Femi and Gus): Ben, Jun (2).
  const x = assignment('Ben', 'Gus', 'Jun');
  const cases: [SuspectClue, number, string, boolean][] = [
    [{ kind: 'neigh', of: P.Femi, count: 3 }, P.Femi, 'Exactly 3 of my neighbours are criminals.', true],
    [{ kind: 'neigh', of: P.Ada, count: 1 }, P.Edie, 'Exactly 1 of Ada’s neighbours is a criminal.', true],
    [{ kind: 'neigh', of: P.Lena, count: 0 }, P.Lena, 'None of my neighbours are criminals.', false],
    [{ kind: 'neigh', of: P.Ada, count: 3 }, P.Ada, 'All of my neighbours are criminals.', false],
    [{ kind: 'row', row: 0, count: 1 }, P.Kai, 'Row 1 has exactly 1 criminal.', true],
    [{ kind: 'col', col: 1, count: 2 }, P.Ada, 'Column 2 has exactly 2 criminals.', true],
    [{ kind: 'col', col: 3, count: 0 }, P.Ada, 'There are no criminals in column 4.', true],
    [{ kind: 'row', row: 2, count: 4 }, P.Ada, 'Everyone in row 3 is a criminal.', false],
    [{ kind: 'job', job: 'baker', count: 2 }, P.Ada, 'Exactly 2 of the bakers are criminals.', true],
    [{ kind: 'job', job: 'nurse', count: 0 }, P.Ada, 'None of the nurses are criminals.', true],
    [{ kind: 'job', job: 'farmer', count: 4 }, P.Ada, 'All of the farmers are criminals.', false],
    [{ kind: 'pair', a: P.Ada, b: P.Ben, rel: 'one' }, P.Kai, 'Exactly one of Ada and Ben is a criminal.', true],
    [{ kind: 'pair', a: P.Gus, b: P.Jun, rel: 'both' }, P.Kai, 'Gus and Jun are both criminals.', true],
    [{ kind: 'pair', a: P.Ada, b: P.Cleo, rel: 'neither' }, P.Kai, 'Ada and Cleo are both innocent.', true],
    [{ kind: 'pair', a: P.Ada, b: P.Cleo, rel: 'atleast' }, P.Kai, 'At least one of Ada and Cleo is a criminal.', false],
    // row 2's only criminal is Gus, a baker
    [{ kind: 'rowjob', row: 1, job: 'baker' }, P.Ada, 'Every criminal in row 2 is a baker.', true],
    [{ kind: 'rowjob', row: 0, job: 'baker' }, P.Ada, 'Every criminal in row 1 is a baker.', false],
    [{ kind: 'edge', count: 2 }, P.Ada, 'Exactly 2 of the people around the edge of the grid are criminals.', true],
    [{ kind: 'edge', count: 0 }, P.Ada, 'Nobody around the edge of the grid is a criminal.', false],
    // Femi has 3 criminal neighbours, Ada 1
    [{ kind: 'more', a: P.Femi, b: P.Ada }, P.Kai, 'Femi has more criminal neighbours than Ada.', true],
    [{ kind: 'more', a: P.Ada, b: P.Lena }, P.Kai, 'Ada has more criminal neighbours than Lena.', false],
  ];
  it.each(cases)('%j', (clue, speaker, text, holds) => {
    expect(clueText(board, clue, speaker)).toBe(text);
    expect(compile(board, clue)(x)).toBe(holds);
  });

  it('“every criminal in row r is a …” is also true of a row with no criminals (the loose reading)', () => {
    // Row 3 (Ivo, Jun, Kai, Lena) with nobody a criminal: no criminal there is anything but a baker.
    expect(compile(board, { kind: 'rowjob', row: 2, job: 'baker' })(assignment('Ben'))).toBe(true);
  });

  it('picks “an” before a vowel', () => {
    const stage: Board = { ...board, jobs: board.jobs.map((j) => (j === 'farmer' ? 'usher' : j)) };
    expect(clueText(stage, { kind: 'rowjob', row: 0, job: 'usher' }, P.Ada)).toBe('Every criminal in row 1 is an usher.');
    expect(clueText(stage, { kind: 'job', job: 'usher', count: 1 }, P.Ada)).toBe('Exactly 1 of the ushers is a criminal.');
  });
});

describe('fixture 1 — single clues settle everyone', () => {
  // Criminals: Ben, Hana, Jun. Ada is known to be innocent.
  //   Ben: "None of my neighbours are criminals."    → Cleo, Edie, Femi, Gus innocent (Ada is already known).
  //   Ada: "Exactly 1 of my neighbours is a criminal." Edie and Femi are innocent → Ben.
  //   Hana: "None of my neighbours are criminals."   → Dev, Kai, Lena innocent (Cleo, Gus already known).
  //   Ivo: "Exactly 1 of my neighbours is a criminal." Edie and Femi are innocent → Jun.
  //   Jun: "None of my neighbours are criminals."    → Ivo innocent.
  //   Lena: "Exactly 1 of my neighbours is a criminal." Gus and Kai are innocent → Hana.
  const clues = blank();
  clues[P.Ada] = { kind: 'neigh', of: P.Ada, count: 1 };
  clues[P.Ben] = { kind: 'neigh', of: P.Ben, count: 0 };
  clues[P.Hana] = { kind: 'neigh', of: P.Hana, count: 0 };
  clues[P.Ivo] = { kind: 'neigh', of: P.Ivo, count: 1 };
  clues[P.Jun] = { kind: 'neigh', of: P.Jun, count: 0 };
  clues[P.Lena] = { kind: 'neigh', of: P.Lena, count: 1 };
  const answer = assignment('Ben', 'Hana', 'Jun');

  it('has exactly the one answer', () => {
    expect(fits(clues, [['Ada', false]])).toEqual([answer]);
    expect(modelsOf(board, clues, new Map([[P.Ada, false]]), 5)).toEqual([answer]);
  });

  it('is settled by single clues in the order worked above, in words', () => {
    const d = deduce(board, clues, new Map([[P.Ada, false]]), new Set(['single']));
    expect(d.complete).toBe(true);
    expect(d.steps.every((s) => s.technique === 'single')).toBe(true);
    expect(d.steps.map((s) => narrateStep(board, clues, s))).toEqual([
      'Ben says “None of my neighbours are criminals.” So Cleo, Edie, Femi and Gus are innocent.',
      'Ada says “Exactly 1 of my neighbours is a criminal.” We already know Edie and Femi are innocent, so Ben is a criminal.',
      'Hana says “None of my neighbours are criminals.” So Dev, Kai and Lena are innocent.',
      'Ivo says “Exactly 1 of my neighbours is a criminal.” We already know Edie and Femi are innocent, so Jun is a criminal.',
      'Jun says “None of my neighbours are criminals.” So Ivo is innocent.',
      'Lena says “Exactly 1 of my neighbours is a criminal.” We already know Gus and Kai are innocent, so Hana is a criminal.',
    ]);
  });
});

describe('fixture 2 — two clues together', () => {
  // Criminal: Ada only. Lena is known to be innocent.
  //   Gus: "There are no criminals in row 2."  → Edie, Femi, Gus, Hana innocent.
  //   Hana: "There are no criminals in row 3." → Ivo, Jun, Kai innocent.
  //   Now nobody can be settled by one clue:
  //     Ivo: "Exactly one of Ada and Ben is a criminal."   (either could be)
  //     Jun: "Row 1 has exactly 1 criminal."               (any of Ada, Ben, Cleo, Dev)
  //     Kai: "Exactly 1 of the bakers is a criminal."      (Gus and Jun are innocent: Ada or Dev)
  //   Ivo + Jun: the row's one criminal is Ada or Ben, so Cleo and Dev are innocent.
  //   Then Kai: Dev is innocent → Ada; and Ivo: Ada is a criminal → Ben is innocent.
  const clues = blank();
  clues[P.Gus] = { kind: 'row', row: 1, count: 0 };
  clues[P.Hana] = { kind: 'row', row: 2, count: 0 };
  clues[P.Ivo] = { kind: 'pair', a: P.Ada, b: P.Ben, rel: 'one' };
  clues[P.Jun] = { kind: 'row', row: 0, count: 1 };
  clues[P.Kai] = { kind: 'job', job: 'baker', count: 1 };
  const answer = assignment('Ada');
  const known = new Map([[P.Lena, false]]);

  it('has exactly the one answer', () => {
    expect(fits(clues, [['Lena', false]])).toEqual([answer]);
  });

  it('single clues alone stop short; the pair step finishes it', () => {
    const singles = deduce(board, clues, known, new Set(['single']));
    expect(singles.complete).toBe(false);
    expect([...singles.known.keys()].sort((a, b) => a - b)).toEqual([P.Edie, P.Femi, P.Gus, P.Hana, P.Ivo, P.Jun, P.Kai, P.Lena]);
    const d = deduce(board, clues, known, new Set(['single', 'pair']));
    expect(d.complete).toBe(true);
    const pair = d.steps.find((s) => s.technique === 'pair')!;
    expect(narrateStep(board, clues, pair)).toBe(
      'Put Ivo’s clue (“Exactly one of Ada and Ben is a criminal.”) together with Jun’s (“Row 1 has exactly 1 criminal.”). Only one arrangement fits both clues, so Cleo and Dev are innocent.',
    );
    expect(d.steps.slice(d.steps.indexOf(pair) + 1).map((s) => narrateStep(board, clues, s))).toEqual([
      'Kai says “Exactly 1 of the bakers is a criminal.” We already know Dev, Gus and Jun are innocent, so Ada is a criminal.',
      'Ivo says “Exactly one of Ada and Ben is a criminal.” We already know Ada is a criminal, so Ben is innocent.',
    ]);
  });
});

describe('fixture 3 — a what-if step', () => {
  // Criminals: Ada and Cleo. Gus is known to be innocent.
  //   Hana: "There are no criminals in column 4." → Dev, Hana, Lena innocent.
  //   Kai:  "There are no criminals in row 2."    → Edie, Femi innocent.
  //   Lena: "There are no criminals in row 3."    → Ivo, Jun, Kai innocent.
  //   Left: Ada, Ben and Cleo, with
  //     Dev:  "Exactly one of Ada and Ben is a criminal."
  //     Edie: "Exactly one of Ben and Cleo is a criminal."
  //     Femi: "At least one of Ada and Cleo is a criminal."
  //   No clue, and no two clues, settle anyone: each pair still allows two or three arrangements.
  //   Suppose Ada were innocent: Dev's clue makes Ben a criminal, Edie's then makes Cleo innocent,
  //   and Femi's clue fails. So Ada is a criminal; then Ben is innocent and Cleo a criminal.
  const clues = blank();
  clues[P.Dev] = { kind: 'pair', a: P.Ada, b: P.Ben, rel: 'one' };
  clues[P.Edie] = { kind: 'pair', a: P.Ben, b: P.Cleo, rel: 'one' };
  clues[P.Femi] = { kind: 'pair', a: P.Ada, b: P.Cleo, rel: 'atleast' };
  clues[P.Hana] = { kind: 'col', col: 3, count: 0 };
  clues[P.Kai] = { kind: 'row', row: 1, count: 0 };
  clues[P.Lena] = { kind: 'row', row: 2, count: 0 };
  const answer = assignment('Ada', 'Cleo');
  const known = new Map([[P.Gus, false]]);

  it('has exactly the one answer', () => {
    expect(fits(clues, [['Gus', false]])).toEqual([answer]);
  });

  it('single clues and pairs stop with Ada, Ben and Cleo open; a what-if settles Ada', () => {
    const easy = deduce(board, clues, known, new Set(['single', 'pair']));
    expect(easy.complete).toBe(false);
    expect([P.Ada, P.Ben, P.Cleo].some((p) => easy.known.has(p))).toBe(false);
    expect(easy.known.size).toBe(9);
    const d = deduce(board, clues, known, new Set(['single', 'pair', 'probe']));
    expect(d.complete).toBe(true);
    const probe = d.steps.find((s) => s.technique === 'probe')!;
    expect(narrateStep(board, clues, probe)).toBe(
      'Suppose Ada were innocent. Then Ben would be a criminal, and Cleo innocent — and Femi’s clue (“At least one of Ada and Cleo is a criminal.”) could no longer be true. So Ada is a criminal.',
    );
    expect(d.known.get(P.Ben)).toBe(false);
    expect(d.known.get(P.Cleo)).toBe(true);
  });

  it('a contradiction is reported, not glossed over', () => {
    // Ada innocent and "at least one of Ada and Cleo" with Cleo innocent too: no way to fit.
    const d = deduce(board, clues, new Map([...known, [P.Ada, false], [P.Cleo, false]]), new Set(['single']));
    expect(d.contradiction).toBe(true);
  });
});
