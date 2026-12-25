import type { GeneratorDef } from '../generator';
import { fluidClassify } from './fluid/classify';
import { fluidEquations } from './fluid/equations';
import { fluidFunction } from './fluid/functions';
import { fluidTransform } from './fluid/transform';
import { lateralThinking } from './lateral';
import { logicGrid } from './logic/grid';
import { logicImplication } from './logic/implication';
import { logicSyllogism } from './logic/syllogism';
import { logicTwist } from './logic/twist';
import { logicTruth } from './logic/truth';
import { logicOrder, logicSchedule, logicSeating } from './logic/positional';
import { obsChange, obsDifference, obsLocation, obsProperties, obsRecall, obsRecords } from './observation';
import { obsScene } from './observation/scenes2';
import { riddleClassic } from './riddle/classic';
import { riddleMatchsticks } from './riddle/matchsticks';
import { riddleNumeric } from './riddle/numeric';
import { riddleSequence } from './riddle/sequences';
import { riddleSquares } from './riddle/squares';
import { riddleAnagram, riddleLetters, riddleWhatAmI } from './riddle/words';
import { spatialAssembly } from './spatial/assembly';
import { spatialCube } from './spatial/cube';
import { spatialCubePlus } from './spatial/cubeplus';
import { spatialBlocks } from './spatial/blocks';
import { spatialFolding } from './spatial/folding';
import { spatialPath } from './spatial/path';
import { spatialRotation } from './spatial/rotation';
import { visualAnalogy } from './visual/analogy';
import { visualMatrix } from './visual/matrix';
import { visualOddOne } from './visual/oddone';
import { visualSequence } from './visual/sequence';
import { visualEmbedded } from './visual/embedded';
import { wingKenken } from './wing/kenken';
import { wingNonogram } from './wing/nonogram';
import { wingProbability } from './wing/probability';
import { wingWason } from './wing/wason';
import { wingCipher } from './wing/cipher';
import { wingOneStroke } from './wing/onestroke';
import { wingKakuro } from './wing/kakuro';
import { wingMagic } from './wing/magic';
import { wingSuspects } from './wing/suspects';
import { wingCryptarithm } from './wing/cryptarithm';
import { wingBaserate } from './wing/baserate';
import { wingSimpson } from './wing/simpson';
import { wingClock } from './wing/clock';
import { wingCalendar } from './wing/calendar';
import { wingMake24 } from './wing/make24';
import { wingLadder } from './wing/ladder';
import { wingWords } from './wing/words';
import { wingCoins } from './wing/coins';
import { wingRiver } from './wing/river';
import { wingGears } from './wing/gears';
import { wingDominoes } from './wing/dominoes';
import { wingIllusion } from './wing/illusion';
import { wingVenn } from './wing/venn';
import { gameNim } from './games/nim';
import { gameMatrix } from './games/matrix';
import { gamePirates } from './games/pirates';
import { gameTruel } from './games/truel';
import { gameKnowledge } from './games/knowledge';
import { gameHats } from './games/hats';
import { gamePlay } from './games/play';
import { gameCracker } from './games/cracker';
import { gameAuction } from './games/auction';
import { wingLights } from './wing/lights';
import { wingPipes } from './wing/pipes';
import { wingSlitherlink } from './wing/slitherlink';
import { wingNurikabe } from './wing/nurikabe';
import { wingHashi } from './wing/hashi';
import { wingStarBattle } from './wing/starbattle';
import { wingMines } from './wing/mines';
import { gameMatching } from './games/matching';
import { gameTraffic } from './games/traffic';
import { gameVoting } from './games/voting';
import { wingSkyscrapers } from './wing/skyscrapers';
import { wingSudoku } from './wing/sudoku';

export const GENERATORS: GeneratorDef[] = [
  visualMatrix,
  visualAnalogy,
  visualSequence,
  visualEmbedded,
  visualOddOne,
  fluidTransform,
  fluidFunction,
  fluidClassify,
  fluidEquations,
  logicOrder,
  logicSeating,
  logicSchedule,
  logicGrid,
  logicTruth,
  logicImplication,
  logicSyllogism,
  logicTwist,
  spatialRotation,
  spatialFolding,
  spatialCube,
  spatialCubePlus,
  spatialBlocks,
  spatialPath,
  spatialAssembly,
  obsRecall,
  obsLocation,
  obsDifference,
  obsChange,
  obsProperties,
  obsRecords,
  obsScene,
  riddleSequence,
  riddleNumeric,
  riddleMatchsticks,
  riddleSquares,
  riddleWhatAmI,
  riddleLetters,
  riddleAnagram,
  riddleClassic,
  lateralThinking,
  // Curiosity Wing
  wingSudoku,
  wingSkyscrapers,
  wingKenken,
  wingNonogram,
  wingProbability,
  wingWason,
  wingCipher,
  wingOneStroke,
  wingKakuro,
  wingMagic,
  wingSuspects,
  wingCryptarithm,
  wingBaserate,
  wingSimpson,
  wingClock,
  wingCalendar,
  wingMake24,
  wingLadder,
  gameNim,
  gameMatrix,
  gamePirates,
  wingWords,
  wingCoins,
  wingRiver,
  wingGears,
  wingDominoes,
  wingIllusion,
  wingVenn,
  gameTruel,
  gameKnowledge,
  gameHats,
  gamePlay,
  gameVoting,
  gameTraffic,
  gameMatching,
  gameCracker,
  wingMines,
  wingLights,
  wingPipes,
  gameAuction,
  wingSlitherlink,
  wingNurikabe,
  wingHashi,
  wingStarBattle,
];
