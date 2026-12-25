/** Which puzzles have a "Show me". Kept apart from the drawings, which load only when one is opened. */
import type { Puzzle } from '../../engine/types';

const mode = (p: Puzzle) => (p.hidden as { mode?: string }).mode;

const SHOWN: Record<string, (p: Puzzle) => boolean> = {
  'spatial.cube': () => true,
  'spatial.cubeplus': (p) => mode(p) === 'letters',
  'spatial.folding': () => true,
  'spatial.rotation': () => true,
  'spatial.path': () => true,
  'spatial.assembly': () => true,
  'riddle.matchsticks': () => true,
  'visual.matrix': () => true,
  'visual.sequence': () => true,
  'wing.nonogram': () => true,
  'game.nim': () => true,
  'wing.gears': () => true,
  // only the doors have a drawing on which something happens
  'wing.probability': (p) => (p.hidden as { scenario?: { mode: string } }).scenario?.mode === 'monty',
  'game.traffic': () => true,
  'wing.lights': () => true,
  'wing.mines': () => true,
};

export const SHOW_ME_GENERATORS = Object.keys(SHOWN);
export const canShow = (p: Puzzle) => SHOWN[p.generator]?.(p) ?? false;
