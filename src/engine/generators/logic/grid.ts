import type { GeneratorDef } from '../../generator';
import type { GridHidden } from '../../logic/grid';
import { buildGrid, verifyGrid } from '../../logic/grid';
import { variant, wording } from '../../wording';

export const logicGrid: GeneratorDef = {
  id: 'logic.grid',
  category: 'logic',
  // v2: varied titles (E10).
  version: 2,
  family: 'Logic grids',
  description: 'Match people to attributes (optionally along a corridor) using a solver-verified clue set.',
  weight: 1.2,
  candidates: 3,
  generate: ({ rng, difficulty }) => {
    const p = buildGrid(rng, difficulty);
    const w = wording(rng);
    const ordered = p.title === 'Corridor logic grid';
    return { ...p, title: ordered ? variant(w, ['Corridor logic grid', 'Who is in which room?', 'Along the corridor']) : variant(w, ['Logic grid', 'Who has what?', 'Match them up']) };
  },
  verify: (p) => (p.answer.type === 'assign' ? verifyGrid(p.hidden as unknown as GridHidden, p.answer.solution) : ['wrong answer type']),
};
