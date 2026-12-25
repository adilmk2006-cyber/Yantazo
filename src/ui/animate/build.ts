/** Builds the show for a puzzle (see `available.ts` for which puzzles have one). */
import type { Puzzle } from '../../engine/types';
import { canShow } from './available';
import { cubeShow } from './cube';
import { doorsShow } from './doors';
import { foldingShow } from './folding';
import { gearsShow } from './gears';
import { lightsShow, minesShow, nonogramShow } from './grids';
import { nimShow } from './heaps';
import { matchstickShow } from './matchsticks';
import { pathShow } from './path';
import { matrixShow, sequenceShow } from './rules';
import { assemblyShow, rotationShow } from './shapes';
import { trafficShow } from './traffic';
import type { Builder, Show } from './types';

const BUILDERS: Record<string, Builder> = {
  'spatial.cube': cubeShow,
  'spatial.cubeplus': cubeShow,
  'spatial.folding': foldingShow,
  'spatial.rotation': rotationShow,
  'spatial.path': pathShow,
  'spatial.assembly': assemblyShow,
  'riddle.matchsticks': matchstickShow,
  'visual.matrix': matrixShow,
  'visual.sequence': sequenceShow,
  'wing.nonogram': nonogramShow,
  'game.nim': nimShow,
  'wing.gears': gearsShow,
  'wing.probability': doorsShow,
  'game.traffic': trafficShow,
  'wing.lights': lightsShow,
  'wing.mines': minesShow,
};

export const buildShow = (p: Puzzle): Show | null => (canShow(p) ? (BUILDERS[p.generator]?.(p) ?? null) : null);
