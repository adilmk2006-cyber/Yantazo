import type { GeneratorDef } from '../../generator';
import type { Puzzle } from '../../types';
import type { Geometry, PositionalHidden } from '../../logic/positional';
import { buildPositional, verifyPositional } from '../../logic/positional';
import { variant, wording } from '../../wording';

/** Title variants (E10) for the round table and the weekly schedule; the line puzzles already take their title from their theme. */
const TITLES: Partial<Record<Geometry, string[]>> = {
  circle: ['Round-table seating', 'Who sits where?', 'Around the table'],
  week: ['Inspection schedule', 'Who goes on which day?', 'The weekly rota'],
};

function answerPositions(p: Puzzle): number[] | null {
  const h = p.hidden as unknown as PositionalHidden;
  if (p.answer.type === 'order') {
    const pos = new Array<number>(h.names.length).fill(-1);
    p.answer.solution.forEach((item, slot) => {
      if (item >= 0) pos[item] = slot;
    });
    return pos;
  }
  if (p.answer.type === 'assign') return p.answer.solution.map((row) => row[0]);
  return null;
}

function verify(p: Puzzle): string[] {
  const pos = answerPositions(p);
  if (!pos) return ['wrong answer type'];
  return verifyPositional(p.hidden as unknown as PositionalHidden, pos);
}

function def(id: string, geometry: Geometry, family: string, description: string, weight: number, version: number): GeneratorDef {
  return {
    id,
    category: 'logic',
    version,
    family,
    description,
    weight,
    candidates: 4,
    generate: ({ rng, difficulty }) => {
      const p = buildPositional(rng, difficulty, geometry);
      const titles = TITLES[geometry];
      return titles ? { ...p, title: variant(wording(rng), titles) } : p;
    },
    verify,
  };
}

export const logicOrder = def('logic.order', 'line', 'Ordering & sequencing', 'Queues, towers, races and rows solved from relative clues.', 1.2, 1);
// v2 (seating, schedule): varied titles (E10).
export const logicSeating = def('logic.seating', 'circle', 'Seating arrangements', 'Round-table seating with clockwise, opposite and adjacency clues.', 0.9, 2);
export const logicSchedule = def('logic.schedule', 'week', 'Scheduling', 'Weekly schedules with free days, gaps and before/after clues.', 0.9, 2);
