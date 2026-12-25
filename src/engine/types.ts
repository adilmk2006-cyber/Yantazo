/**
 * Core data model shared by every generator, the validation layer and the UI.
 * Everything in a Puzzle is plain JSON so it can be snapshotted if needed,
 * but normally only (generator, version, difficulty, seed) is persisted.
 */

/** The seven Endless Reasoning categories. */
export type EndlessCategory = 'visual' | 'fluid' | 'logic' | 'lateral' | 'riddle' | 'spatial' | 'observation';
/** The five rooms of the Curiosity Wing. */
export type WingCategory = 'grids' | 'chance' | 'codes' | 'curios' | 'games';
export type Category = EndlessCategory | WingCategory;

/**
 * The seven Endless categories only. The daily challenge, the Endless setup
 * and the "Explorer" and "Polymath" achievements depend on this list, so the
 * Wing rooms are kept in WING_CATEGORIES.
 */
export const CATEGORIES: readonly Category[] = ['visual', 'fluid', 'logic', 'lateral', 'riddle', 'spatial', 'observation'];
/** The Curiosity Wing rooms. A room is shown only once at least one of its families exists. */
export const WING_CATEGORIES: readonly Category[] = ['grids', 'chance', 'codes', 'curios', 'games'];
/** Every category: profiles, stores and statistics loop over this. */
export const ALL_CATEGORIES: readonly Category[] = [...CATEGORIES, ...WING_CATEGORIES];

export type Difficulty = 1 | 2 | 3 | 4;

export const DIFFICULTIES: readonly Difficulty[] = [1, 2, 3, 4];

export const DIFFICULTY_NAMES: Record<Difficulty, string> = {
  1: 'Initiate',
  2: 'Analyst',
  3: 'Investigator',
  4: 'Mastermind',
};

export const DIFFICULTY_BLURBS: Record<Difficulty, string> = {
  1: 'Simple patterns, clear rules and short deductions.',
  2: 'More conditions, plausible distractors and moderate reasoning chains.',
  3: 'Multiple interacting rules and multi-step deductions.',
  4: 'Complex but fair puzzles that combine several observations.',
};

export type Skill =
  | 'pattern recognition'
  | 'abstract reasoning'
  | 'fluid reasoning'
  | 'rule induction'
  | 'deduction'
  | 'constraint satisfaction'
  | 'spatial visualisation'
  | 'mental rotation'
  | 'lateral thinking'
  | 'verbal reasoning'
  | 'numerical reasoning'
  | 'working memory'
  | 'visual attention'
  | 'observation'
  | 'hypothesis testing';

/** Every skill, for checks at run time (the explanation's skills must come from here). */
export const SKILLS: readonly Skill[] = [
  'pattern recognition',
  'abstract reasoning',
  'fluid reasoning',
  'rule induction',
  'deduction',
  'constraint satisfaction',
  'spatial visualisation',
  'mental rotation',
  'lateral thinking',
  'verbal reasoning',
  'numerical reasoning',
  'working memory',
  'visual attention',
  'observation',
  'hypothesis testing',
];

/* ------------------------------------------------------------------ */
/* Visual primitives                                                   */
/* ------------------------------------------------------------------ */

export type ShapeKind =
  | 'circle'
  | 'square'
  | 'triangle'
  | 'diamond'
  | 'pentagon'
  | 'hexagon'
  | 'star'
  | 'cross'
  | 'heart'
  | 'arrow'
  | 'semicircle'
  | 'drop'
  | 'lshape'
  | 'flag'
  | 'ring'
  | 'xmark'
  | 'star4'
  | 'dots4';

/** 0 outline, 1 dotted, 2 striped, 3 solid. Each level also has its own colour. */
export type Shade = 0 | 1 | 2 | 3;

export interface Glyph {
  shape: ShapeKind;
  /** Centre in a 0..100 view box. */
  x: number;
  y: number;
  /** Radius in view-box units. */
  r: number;
  /** Clockwise rotation in 45° steps (0..7). */
  rot: number;
  /** Reflected about its own vertical axis before rotating. */
  mirror?: boolean;
  shade: number;
  /** Optional emphasis ring used in explanations (never before answering). */
  highlight?: boolean;
}

export interface FigureLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  dashed?: boolean;
}

export interface Figure {
  glyphs: Glyph[];
  frame?: 'none' | 'grid3' | 'grid4' | 'ring8';
  lines?: FigureLine[];
}

export type CubeSymbol = 'circle' | 'ring' | 'cross' | 'xmark' | 'square' | 'diamond' | 'dots4' | 'star4';

export interface CellLayer {
  cells: [number, number][];
  style: 'solid' | 'ghost' | 'striped' | 'accent' | 'outline';
}

export interface PaperHole {
  x: number;
  y: number;
  /** E7: a whole square cut out (snipped), centred at (x, y); otherwise a round punched hole. */
  shape?: 'square';
}

export type Visual =
  | BallotsVisual
  | BidsVisual
  | LoopVisual
  | MarkedVisual
  | LinksVisual
  | RoadsVisual
  | RankingsVisual
  | CodeBoardVisual
  | MinefieldVisual
  | LightsVisual
  | PipesVisual
  | { kind: 'figure'; figure: Figure }
  | {
      kind: 'cells';
      w: number;
      h: number;
      layers: CellLayer[];
      marks?: { x: number; y: number; text: string }[];
      gridLines?: boolean;
      /** Draw inside a square frame at least this many cells wide, so options share one scale. */
      frame?: number;
    }
  | {
      kind: 'paper';
      /** Paper is n×n units. */
      n: number;
      /** Outline of the visible (folded) paper, in paper units. */
      region: [number, number][];
      /** Dashed outline of the original square. */
      ghost?: boolean;
      foldLine?: [number, number, number, number];
      /** Arrow showing the fold motion: from → to (paper units). */
      arrow?: [number, number, number, number];
      holes: PaperHole[];
    }
  | {
      kind: 'cube';
      top: CubeSymbol;
      left: CubeSymbol;
      right: CubeSymbol;
      /** E3: letters drawn instead of the symbols, each turned rot quarter turns clockwise in its face's box. */
      letters?: { top: string; left: string; right: string };
      rot?: { top: number; left: number; right: number };
    }
  | {
      kind: 'net';
      cells: { x: number; y: number; symbol: CubeSymbol; letter?: string; rot?: number }[];
      /** E3: draw the squares only (no symbols). */
      blank?: boolean;
      /** E3: squares to mark (a dot pattern and the label "same face"). */
      marked?: number[];
    }
  | { kind: 'tokens'; tokens: string[]; style: 'letter' | 'symbol' }
  | { kind: 'matchsticks'; text: string; highlight?: { from?: [number, number]; to?: [number, number] } }
  | { kind: 'num-triangle'; corners: [string, string, string]; center: string }
  | {
      kind: 'path-grid';
      rows: number;
      cols: number;
      start: [number, number];
      facing: 0 | 1 | 2 | 3;
      blocked?: [number, number][];
      landmarks?: { x: number; y: number; label: string }[];
      path?: [number, number][];
      end?: [number, number];
      labels?: boolean;
    }
  | { kind: 'text'; text: string; big?: boolean }
  | NumGridVisual
  | PixelsVisual
  | ChanceVisual
  | CipherVisual
  | GraphVisual
  | BridgesVisual
  | MagicVisual
  | PersonsVisual
  | SumVisual
  | IconArrayVisual
  | ClockVisual
  | HeapsVisual
  | PayoffVisual
  | GameTreeVisual
  | ScaleVisual
  | GearsVisual
  | BoardVisual
  | IllusionVisual
  | VennVisual
  | DuelVisual
  | HatsVisual
  | StackVisual
  | LatticeVisual
  | ObsSceneVisual
  | CalendarVisual;

/** An analogue clock face (W15). */
/**
 * Rankings by blocs of voters (10.1), and counts of them as bars. The question
 * shows `blocs`; the explanation shows `rounds`, one group of bars per round.
 */
export interface BallotsVisual {
  kind: 'ballots';
  names: string[];
  /** Who votes: "pupils", "members". */
  voters: string;
  blocs?: { n: number; rank: number[] }[];
  /** `votes` is null for a name that is not in the round; `out` leaves after it. */
  rounds?: { title: string; votes: (number | null)[]; out: number[]; win?: number }[];
}

/** Islands with numbers and the bridges between them (12.2 Hashi). */
export interface LinksVisual {
  kind: 'links';
  rows: number;
  cols: number;
  /** Cell and number of each island. */
  islands: { at: number; n: number }[];
  /** One or two bridges between two cells; `from` comes first in reading order. */
  spans: { from: number; to: number; n: number }[];
}

/** A board with shaded cells or stars (12.2 Nurikabe, Star Battle). */
export interface MarkedVisual {
  kind: 'marked';
  rows: number;
  cols: number;
  mark: 'shade' | 'star';
  /** Region of every cell: thick borders, and a letter in the first cell of each. */
  regions?: number[];
  /** Numbers in the cells, one entry per cell. */
  clues?: (number | null)[];
  /** Marked cells. */
  on: number[];
  /** Cells the player marked as not shaded. */
  off?: number[];
  /** Cells that differ from the solution. */
  wrong?: number[];
}

/** Slitherlink (12.2): numbers, and the edges (numbered as in `grids/slither.ts`) that are drawn or crossed out. */
export interface LoopVisual {
  kind: 'loop';
  rows: number;
  cols: number;
  clues: (number | null)[];
  on: number[];
  off?: number[];
}

/**
 * Bidders with their bids, values or estimates as bars (12.1); null is a
 * sealed envelope. Also used for "how many ways" bars in an explanation.
 */
export interface BidsVisual {
  kind: 'bids';
  /** What the numbers are: "Bids", "Private values", "The highest of the 3 estimates". */
  title: string;
  unit: 'pounds' | 'ways';
  rows: { name: string; amount: number | null; note?: string }[];
  winners?: number[];
  /** Price marks drawn across the bars, e.g. the reserve or the price paid. */
  marks?: { at: number; label: string }[];
}

/**
 * One-way roads between places (10.2); the first node is the start and the
 * last one the end. Every road carries its label. A new road is dashed, a
 * closed one is dashed with a cross. `load` adds the cars on it (solutions).
 */
export interface RoadsVisual {
  kind: 'roads';
  nodes: { x: number; y: number; label: string }[];
  roads: { a: number; b: number; label: string; state?: 'new' | 'closed'; load?: string }[];
}

/**
 * Two sides that rank each other (10.3), as two columns of ranked lists.
 * `pairs[i]` is the right-hand partner of the left side's number i; each pair
 * is a line with a letter, and the letter is on both cards too.
 */
export interface RankingsVisual {
  kind: 'rankings';
  left: { title: string; names: string[]; ranks: number[][] };
  right: { title: string; names: string[]; ranks: number[][] };
  pairs?: number[];
}

/**
 * A Minesweeper field (10.5), one character per cell: `#` closed, `0`–`8`
 * open, `F` flag, `M` mine, `X` the mine that was opened, `W` a flag where
 * there is no mine, `S` closed but certainly safe, `D` closed but certainly a
 * mine.
 */
export interface MinefieldVisual {
  kind: 'minefield';
  rows: number;
  cols: number;
  total: number;
  cells: string;
}

/**
 * Pipes (10.7). `tiles`: one hexadecimal digit per cell with its openings (1
 * up, 2 right, 4 down, 8 left), `.` for a blocked cell.
 */
export interface PipesVisual {
  kind: 'pipes';
  rows: number;
  cols: number;
  tiles: string;
  source: number;
  locked?: number[];
}

/**
 * A Lights Out board (10.6), one character per cell: `.` off, `o` dim, `*` on
 * (or bright). `presses`: how often each cell is pressed, drawn as a frame.
 * `tags`: letters of the answer options.
 */
export interface LightsVisual {
  kind: 'lights';
  rows: number;
  cols: number;
  cells: string;
  presses?: number[];
  tags?: { cell: number; text: string }[];
}

/**
 * Guesses at a hidden code with their feedback (10.4). A row without a mark is
 * just a code (answer options). `left`: codes that still fit after the row.
 */
export interface CodeBoardVisual {
  kind: 'code-board';
  symbols: string[];
  rows: { code: number[]; mark?: { exact: number; near: number }; left?: number }[];
  /** Also list every symbol with its name. */
  legend?: boolean;
}

/** Heaps of counters for take-away games (G1): one row per heap, labelled A, B, …; `taken` greys out counters just removed. */
export interface HeapsVisual {
  kind: 'heaps';
  heaps: number[];
  skin: 'counters' | 'coins' | 'matchsticks' | 'stones';
  /** Counters just removed, drawn hollow and crossed (by shape, not colour). */
  taken?: number[];
}

/** A payoff matrix (G2): the row player picks a row, the column player a column; each box is [row payoff, column payoff]. */
export interface PayoffVisual {
  kind: 'payoff';
  rowPlayer: string;
  colPlayer: string;
  rows: string[];
  cols: string[];
  pay: [number, number][][];
  /** What the numbers are ("points", "profit in £100s"). */
  unit: string;
  /** Boxes ringed in the answer (stable outcomes), marked by a double border and the word "stable". */
  ring?: [number, number][];
  /** Strategies crossed out after elimination, marked by strike-through and the word "removed". */
  struck?: { rows: number[]; cols: number[] };
}

export interface GameTreeNodeV {
  id: string;
  /** 0 = first player, 1 = second player (decision nodes only). */
  player?: 0 | 1;
  moves?: { action: string; to: GameTreeNodeV }[];
  /** Leaves: [first player's payoff, second player's payoff]. */
  payoff?: [number, number];
}

/** A small game tree (G3): decision nodes with the mover's name, moves labelled, payoffs at the leaves. */
export interface GameTreeVisual {
  kind: 'game-tree';
  players: [string, string];
  root: GameTreeNodeV;
  /** Centipede games are drawn along one line; other trees layer by depth. */
  layout?: 'line' | 'layers';
  /** In the answer: the move chosen at each decision node (node id → move index), drawn heavier, doubled and ticked. */
  chosen?: Record<string, number>;
}

/** A balance scale (W19): coins (by number) on each pan and which way it tips. */
export interface ScaleVisual {
  kind: 'scale';
  left: number[];
  right: number[];
  tilt: 'left' | 'right' | 'level';
  /** A heading such as "Weighing 1". */
  title?: string;
}

/** Gears and belts (W21): toothed wheels at positions, joined by meshing, belts or a shared axle. */
export interface GearsVisual {
  kind: 'gears';
  gears: { name: string; teeth: number; x: number; y: number; r: number }[];
  links: { a: number; b: number; kind: 'mesh' | 'open' | 'crossed' | 'axle' }[];
  /** The driving gear's direction (gear 0) and, in answers, every gear's: 'cw', 'acw', or 'jam'. */
  turns: ('cw' | 'acw' | 'jam' | null)[];
  /** Speeds written beside gears in answers ("40 turns a minute"). */
  speeds?: (string | null)[];
}

/** A chequered board with removed squares (W22); answers can show dominoes or mark a bottleneck. */
export interface BoardVisual {
  kind: 'board';
  rows: number;
  cols: number;
  removed: number[];
  /** Dominoes as pairs of squares (answers). */
  dominoes?: [number, number][];
  /** Squares outlined and listed in words (a bottleneck, or the options to remove). */
  marked?: number[];
  markLabel?: string;
}

/**
 * A size illusion (W23), drawn exactly from its geometry: `a` and `b` are the
 * true lengths (or radii) of the two parts compared. With `measure`, rulers
 * show the true sizes (in drawing units).
 */
export interface IllusionVisual {
  kind: 'illusion';
  type: 'muller-lyer' | 'ebbinghaus' | 'ponzo' | 'delboeuf' | 'vertical-horizontal';
  a: number;
  b: number;
  /** The context: fin length (Müller-Lyer), surrounding circle radii (Ebbinghaus), ring radii (Delboeuf). */
  context: number[];
  measure?: boolean;
}

/**
 * A Venn diagram (W24) of 2 or 3 groups inside a box (everyone surveyed).
 * Regions, in order — two groups: only A, only B, both, neither; three: only
 * A, only B, only C, A and B only, A and C only, B and C only, all three,
 * none. `counts` fills regions with numbers (null = blank); `ask` marks one
 * region with "?".
 */
export interface VennVisual {
  kind: 'venn';
  sets: string[];
  counts?: (number | null)[];
  ask?: number;
  /** Regions that make up the asked group when it spans several (e.g. "exactly one"). */
  askRegions?: number[];
  /** Syllogism diagrams (E1): per region, 'empty' (hatched — ruled out) or 'some' (a cross — someone is there). */
  marks?: ('empty' | 'some' | null)[];
}

/** A truel (G4): three shooters at the corners of a triangle with hit chances and their place in the firing order. */
export interface DuelVisual {
  kind: 'duel';
  shooters: { name: string; chance: string }[];
  /** Firing order: indices into shooters. */
  order: number[];
  /** In answers: each shooter's chance of surviving. */
  survive?: string[];
}

/** Line figures on a dot lattice (E5): square (points (i, j)) or triangular (axial (q, r)); `highlight` segments are drawn thick and dashed. */
export interface LatticeVisual {
  kind: 'lattice';
  lattice: 'square' | 'tri';
  /** Square: n × n points; triangular: a triangle of side n. */
  n: number;
  segments: [[number, number], [number, number]][];
  highlight?: [[number, number], [number, number]][];
}

/**
 * Observation scenes (E11). Every attribute that a question can ask about is
 * drawn with a non-colour cue: a lid's shape, a fill height, a pattern, a
 * stamp, a clip, a line's dash style, or printed text.
 */
export interface ObsJar {
  label: string;
  lid: 'cork' | 'metal';
  /** 0 empty, 1 a third, 2 two thirds, 3 full. */
  fill: number;
  band: 'plain' | 'striped' | 'dotted';
}
export interface ObsDeparture {
  time: string;
  to: string;
  platform: number;
  status: 'On time' | 'Delayed' | 'Boarding' | 'Cancelled';
}
export interface ObsDoc {
  kind: 'letter' | 'ticket' | 'receipt' | 'photo' | 'postcard' | 'map';
  stamp: boolean;
  clip: boolean;
}
export interface ObsStop {
  name: string;
  x: number;
  y: number;
}
export interface ObsLine {
  name: string;
  dash: 'solid' | 'dashed' | 'dotted';
  stops: number[];
}
export type ObsSceneVisual =
  /** Jars in slots left to right; null is an empty slot. */
  | { kind: 'obs'; scene: 'shelf'; slots: (ObsJar | null)[] }
  | { kind: 'obs'; scene: 'board'; rows: ObsDeparture[] }
  /** Documents in slots left to right; null is an empty space. */
  | { kind: 'obs'; scene: 'desk'; slots: (ObsDoc | null)[] }
  | { kind: 'obs'; scene: 'map'; stops: ObsStop[]; lines: ObsLine[] };

/** A stack of cubes (E4): heights[y][x] cubes on floor square x (left to right), y (back to front); drawn from the front-right corner. */
export interface StackVisual {
  kind: 'stack';
  heights: number[][];
}

/** Hat puzzles (G6): people in a line (back first, facing the front) or a circle; hats shown by colour, letter and pattern, or hidden. */
export interface HatsVisual {
  kind: 'hats';
  layout: 'line' | 'circle';
  people: { name: string; hat: number | null }[];
  colours: { name: string; letter: string }[];
}

export interface ClockVisual {
  kind: 'clock';
  /** The real time, in minutes after 12:00 (whole minutes). */
  minutes: number;
  /** Drawn as seen in a mirror: numbers reversed, hands reflected. */
  mirror?: boolean;
  /** Shade the smaller angle between the hands. */
  showAngle?: boolean;
}

/** A month as a grid, Monday first (W15). */
export interface CalendarVisual {
  kind: 'calendar';
  year: number;
  /** 1–12 */
  month: number;
  /** Weekday of the 1st, 0 = Monday. */
  first: number;
  days: number;
  /** Marked days, each with a word for why ("given", "asked", "Friday"). */
  marks: { day: number; label: string }[];
}

/**
 * An icon array (W13): one icon per individual, in drawing order — H a true alarm (real, flagged),
 * M a miss (real, not flagged), F a false alarm, Q quiet (neither). Drawn by shape, fill and colour.
 */
export interface IconArrayVisual {
  kind: 'icon-array';
  icons: string;
  cols: number;
  /** What one icon stands for ("emails"). */
  noun: string;
  labels: { hit: string; miss: string; false: string; quiet: string };
  /** What the icons are, when not the whole group ("the 140 emails the first check flagged"). */
  caption?: string;
}

/** A cryptarithm in columns (W12): letters, with digits under them when known. */
export interface SumVisual {
  kind: 'sum';
  operands: string[];
  op: '+' | '−' | '×';
  result: string;
  /** Digits shown under the letters (the answer, or the player's table). */
  digits?: Record<string, string>;
  /** Letters given from the start. */
  given?: string[];
  /** Letters whose digit is wrong (result view). */
  wrong?: string[];
}

/** Suspect cards (W11): name, job and whether the person is a criminal (wrong marks crossed in the result view). */
export interface PersonsVisual {
  kind: 'persons';
  rows: number;
  cols: number;
  people: { name: string; job: string; state: 'criminal' | 'innocent' | null; wrong?: boolean }[];
}

/**
 * A line drawing for one-stroke puzzles: points (in a 100 × 100 box) and
 * the lines between them. Explanations can show each point's number of
 * lines, and a line rubbed out (dashed) or added (bold).
 */
export interface GraphVisual {
  kind: 'graph';
  nodes: { x: number; y: number; label: string }[];
  edges: [number, number][];
  degrees?: boolean;
  removed?: number;
  added?: [number, number];
}

/** A town map with bridges (Königsberg style); regions and bridge slots come from the layout. */
export interface BridgesVisual {
  kind: 'bridges';
  layout: 'one-island' | 'lake' | 'two-islands' | 'chain';
  bridges: { a: number; b: number; slot: number }[];
  degrees?: boolean;
  /** Index of a bridge shown as taken down. */
  removed?: number;
  /** A new bridge, drawn as new. */
  added?: { a: number; b: number; slot: number };
}

/**
 * A coded message with what each symbol decodes to (cipher solutions and the
 * player's letters in the result view). `out` null = not decoded; `key` is
 * the Vigenère key letter used at that position.
 */
export interface CipherVisual {
  kind: 'cipher';
  words: { sym: string; out: string | null; key?: string; wrong?: boolean; given?: boolean }[][];
  /** Symbols are glyph ids from the cipher glyph alphabet. */
  glyphs?: boolean;
}

/** Scene pictures for the Chance room: doors, dice, cards, coins, children, colour picks. */
export type ChanceVisual =
  | { kind: 'chance'; scene: 'doors'; n: number; picked: number; open: number[] }
  | { kind: 'chance'; scene: 'dice'; dice: { face: number | null; label?: string }[] }
  | { kind: 'chance'; scene: 'special-dice'; dice: { name: string; faces: number[] }[] }
  | { kind: 'chance'; scene: 'cards'; cards: { rank: string; suit: 'spades' | 'hearts' | 'diamonds' | 'clubs' }[]; hidden: number }
  | { kind: 'chance'; scene: 'coins'; rows: { label: string; coins: ('H' | 'T' | null)[] }[] }
  | { kind: 'chance'; scene: 'children'; kids: { label: string; known: string | null }[] }
  | { kind: 'chance'; scene: 'colours'; people: number; colours: number };

/** A black-and-white pixel picture (nonogram solutions and the player's grid in the result view). */
export interface PixelsVisual {
  kind: 'pixels';
  rows: number;
  cols: number;
  cells: boolean[];
  /** Cells marked wrong in the result view. */
  wrong?: number[];
  /** Spoken name ("a fish"), only on pictures shown after solving. */
  name?: string;
}

/**
 * A grid of symbols (sudoku-like puzzles, their solutions and the player's
 * grid in the result view). Symbols are drawn as text unless `glyphs` maps a
 * symbol to a shape.
 */
export interface NumGridVisual {
  kind: 'numgrid';
  rows: number;
  cols: number;
  values: (string | null)[];
  /** Box id per cell: thick lines are drawn between different boxes. */
  boxes?: number[];
  cages?: { cells: number[]; label: string }[];
  /** 'dashed' (default): cages drawn as dashed outlines over the grid; 'none': only their labels (their borders come from `boxes`). */
  cageLines?: 'dashed' | 'none';
  /** Cells drawn shaded (with a pattern) — e.g. "must be even". */
  shaded?: number[];
  /** Both long diagonals are part of the rules. */
  diagonals?: boolean;
  /** Givens are drawn bold. */
  given?: boolean[];
  /** Cells marked wrong in the result view (drawn with a cross and a dashed outline). */
  wrong?: number[];
  /** Edge clues around the grid (skyscrapers). */
  edges?: { top: (string | null)[]; bottom: (string | null)[]; left: (string | null)[]; right: (string | null)[] };
  glyphs?: Record<string, ShapeKind>;
  /** Spoken names for symbols (screen readers). */
  names?: Record<string, string>;
  /** Black cells, with Kakuro clues (across total in the upper right, down total in the lower left). */
  blocked?: { cell: number; across?: number; down?: number }[];
  /** The cell a question asks about, marked with a star. */
  star?: number;
}

/** A magic triangle (9 circles, three sides) or a five-point magic star (10 points, five lines). */
export interface MagicVisual {
  kind: 'magic';
  shape: 'triangle' | 'star';
  values: (number | null)[];
  /** The position a question asks about, marked with a star and a question mark. */
  star?: number;
}

/* ------------------------------------------------------------------ */
/* Presentation                                                        */
/* ------------------------------------------------------------------ */

export type Block =
  | { type: 'text'; text: string; tone?: 'lead' | 'note' | 'quote' | 'warning' }
  | { type: 'list'; items: string[]; ordered?: boolean; title?: string }
  | { type: 'matrix'; cols: number; cells: (Visual | null)[] }
  | { type: 'sequence'; items: (Visual | null)[] }
  | {
      type: 'gallery';
      items: { visual: Visual; caption?: string; tag?: 'accepted' | 'rejected' }[];
      size?: 'sm' | 'md' | 'lg';
    }
  | { type: 'pairs'; pairs: { input: Visual; output: Visual | null }[]; caption?: string }
  | { type: 'table'; headers: string[]; rows: string[][]; caption?: string; /** the first cell of each row heads it */ rowHeaders?: boolean }
  | { type: 'visual'; visual: Visual; caption?: string; size?: 'sm' | 'md' | 'lg' }
  | { type: 'equations'; lines: string[][] }
  | { type: 'statements'; items: { speaker: string; text: string }[] };

export interface Display {
  blocks: Block[];
  /** Observation puzzles: shown first for `exposureMs`, then hidden before the question. */
  memorize?: { blocks: Block[]; exposureMs: number; instruction: string };
}

export interface Choice {
  id: string;
  label: string;
  text?: string;
  visual?: Visual;
}

export interface InvestigationQuestion {
  id: string;
  text: string;
  answer: 'yes' | 'no' | 'irrelevant';
  note?: string;
}

export type Interaction =
  | { type: 'choice'; choices: Choice[]; columns?: number }
  | { type: 'multi'; choices: Choice[]; instruction: string; look?: 'cards' }
  | { type: 'text'; placeholder?: string; fallback?: Choice[] }
  | { type: 'number'; placeholder?: string; fallback?: Choice[] }
  | { type: 'order'; items: string[]; slots: string[]; circular?: boolean }
  | { type: 'assign'; rows: string[]; rowHeader: string; columns: { name: string; options: string[] }[] }
  | { type: 'cell'; base: Visual; rows: number; cols: number }
  | { type: 'sequence'; palette: { id: string; visual: Visual; name: string }[]; length: number }
  | { type: 'glyphs'; figure: Figure; count: number }
  | { type: 'investigation'; questions: InvestigationQuestion[]; choices: Choice[] }
  | { type: 'open'; placeholder?: string }
  | GridEntryInteraction
  | GridShadeInteraction
  | MappingInteraction
  | ExpressionInteraction
  | LadderInteraction
  | MovesInteraction
  | GamePlayInteraction
  | CodeGuessInteraction
  | MinesInteraction
  | GridPressInteraction
  | GridEdgesInteraction
  | IslandLinksInteraction
  | GridRotateInteraction;

export type PipeKind = 'end' | 'straight' | 'corner' | 'tee' | 'cross' | 'blocked';
/** Slitherlink (12.2): draw or cross out the sides of the cells until the lines make one loop that fits the numbers. */
export interface GridEdgesInteraction {
  type: 'grid-edges';
  rows: number;
  cols: number;
  /** One per cell; null is an empty cell. */
  clues: (number | null)[];
}

/** Hashi (12.2): no, one or two bridges between islands that see each other. */
export interface IslandLinksInteraction {
  type: 'island-links';
  rows: number;
  cols: number;
  /** Islands in reading order: cell and number of bridges. */
  islands: { at: number; n: number }[];
  /** What islands and bridges are called in this theme. */
  nouns: { isle: string; link: string };
}

/** Pipes (10.7): turn the tiles until every tile is joined to the source and nothing leaks. */
export interface GridRotateInteraction {
  type: 'grid-rotate';
  rows: number;
  cols: number;
  /** `rot`: quarter turns clockwise at the start. `fixed` tiles lie right and cannot be turned. */
  tiles: { kind: PipeKind; rot: 0 | 1 | 2 | 3; fixed?: boolean }[];
  source: number;
}

/** Lights Out (10.6): a press moves the cell and its neighbours one state on; get every light off. */
export interface GridPressInteraction {
  type: 'grid-press';
  rows: number;
  cols: number;
  shape: 'plus' | 'x';
  /** The left edge touches the right one, and the top the bottom. */
  wrap: boolean;
  states: 2 | 3;
  /** Lights at the start: 0 is off. */
  lights: number[];
}

/** No-guess Minesweeper (10.5): open every safe cell. The cells in `open` are open from the start. */
export interface MinesInteraction {
  type: 'mines';
  rows: number;
  cols: number;
  /** How many mines there are; the player is told. */
  total: number;
  open: number[];
}

/** Crack a hidden code (10.4): each guess gets feedback, worked out by the engine. Find the code within `limit` guesses. */
export interface CodeGuessInteraction {
  type: 'code-guess';
  /** Names of the symbols, from `content/codeSymbols.ts`; codes and guesses use their numbers. */
  symbols: string[];
  length: number;
  repeats: boolean;
  limit: number;
}

/** Play a take-away game against the computer (G7): you move first from a winning position; the computer replies perfectly. Win within `limit` of your moves. */
export interface GamePlayInteraction {
  type: 'game-play';
  spec: import('./games/play').PlaySpec;
  limit: number;
}

/** River crossings and the torch bridge (W20): a list of crossings; any list that keeps the rules and gets everyone across within the limit is right. */
export interface MovesInteraction {
  type: 'moves';
  spec: import('./curios/river').RiverSpec;
  /** Most crossings allowed (boats) or most minutes (torch). */
  limit: number;
}

/** A word ladder (W17): type the words between `from` and `to`; any valid ladder of at most `maxSteps` steps is right. */
export interface LadderInteraction {
  type: 'ladder';
  from: string;
  to: string;
  maxSteps: number;
}

/** Build an expression from given numbers (W16 make-24); any valid expression reaching the target is right. */
export interface ExpressionInteraction {
  type: 'expression';
  numbers: number[];
  operators: ('+' | '−' | '×' | '÷')[];
  target: number;
}

/**
 * Map symbols to values (cipher letters → plain letters, key positions → key
 * letters; see docs/INTERACTIONS.md). Ciphers may also accept the plaintext.
 */
export interface MappingInteraction {
  type: 'mapping';
  /** Symbols to map, in the order the workbench first shows them. */
  from: string[];
  /** Values a symbol can take. */
  to: string[];
  /** Symbols already decided. */
  given?: Record<string, string>;
  /** No two symbols may share a value. */
  distinct: boolean;
  /** The plaintext may be typed instead of (or as well as) the table. */
  acceptsText?: { placeholder: string };
  bench?: CipherBench;
  /** Cryptarithms (W12): the sum being decoded; `from` are its letters, `to` the digits. */
  sum?: { operands: string[]; op: '+' | '−' | '×'; result: string };
}

/** What the cipher workbench shows. */
export interface CipherBench {
  /** The ciphertext, word by word, as symbols (letters or glyph ids). */
  words: string[][];
  /** Symbols are glyph ids (`from` holds the same ids). */
  glyphs?: boolean;
  /** Show the Caesar shift dial, starting at this shift. */
  dial?: { start: number };
  /** Vigenère: `from` is the key's positions; letter i of the message uses key position i mod the key length. */
  keyed?: boolean;
}

/** Shade cells of a grid (nonograms; see docs/INTERACTIONS.md). */
export interface GridShadeInteraction {
  type: 'grid-shade';
  rows: number;
  cols: number;
  rowClues: number[][];
  colClues: number[][];
  /** What a shaded cell is called in this theme ("tile", "stitch", "pixel"). */
  cellNoun?: string;
  /**
   * Suspect grids (W11): one person per cell — 'on' marks a criminal, 'off'
   * an innocent — with their name, job and clue (null: says nothing). The
   * row and column clues are then empty and unused.
   */
  people?: { name: string; job: string; clue: string | null }[];
  /** Cells settled from the start (shown and locked). */
  fixed?: ('on' | 'off' | null)[];
  /** Boards checked by their own rules (12.2); the row and column clues are then empty and unused. */
  board?: MarkBoard;
}

/**
 * Nurikabe: one entry per cell, the size of its island; `isle` is what a numbered area is called.
 * Star Battle: the region of every cell, numbered in reading order; `area` is what a region is called.
 */
export type MarkBoard = { kind: 'islands'; clues: (number | null)[]; isle: string } | { kind: 'stars'; regions: number[]; area: string };

/** Fill a grid of symbols (see docs/INTERACTIONS.md). */
export interface GridEntryInteraction {
  type: 'grid-entry';
  rows: number;
  cols: number;
  /** Symbols the player may enter, in display order. */
  symbols: string[];
  /** Key that enters each symbol (parallel to `symbols`). */
  keys: string[];
  /** Spoken / written names, parallel to `symbols` (themes: "diamond"). */
  symbolNames: string[];
  /** Pre-filled cells; null = the player fills it. */
  givens: (string | null)[];
  boxes?: number[];
  cages?: { cells: number[]; label: string }[];
  /** How cages are drawn: dashed outlines (killer sudoku) or only labels with `boxes` giving thick borders (KenKen). */
  cageLines?: 'dashed' | 'none';
  edges?: { top: (string | null)[]; bottom: (string | null)[]; left: (string | null)[]; right: (string | null)[] };
  marks?: { cells: number[]; style: 'even' | 'diagonal' }[];
  glyphs?: Record<string, ShapeKind>;
  /**
   * Cell groups that may not repeat a symbol (rows, columns, boxes, …). Used
   * only by the optional "highlight conflicts" aid, never for checking.
   */
  unique?: number[][];
  /** Cage labels are plain totals of numeric symbols (killer cages), for the same aid. */
  sumCages?: boolean;
  /** Edge clues count visible heights (skyscrapers), for the same aid: a full line must match its clues. */
  edgeRule?: 'visible';
  /**
   * Cage labels are KenKen targets ("7+", "2−", "6×", "3÷", "4"; a bare number on a
   * bigger cage means the operation is hidden), for the same aid: a full cage must reach its target.
   */
  cageRule?: 'arith';
  /**
   * Black cells (Kakuro): never filled, held as '' in `givens` and the
   * solution. A clue cell carries the total of the run of white cells to its
   * right (`across`) and/or below it (`down`); the conflict aid checks those
   * runs for repeats and totals.
   */
  blocked?: { cell: number; across?: number; down?: number }[];
  /** Magic squares: these lines must reach the total (or, with no total, all match) — for the conflict aid only. */
  lines?: { cells: number[][]; total?: number };
}

export type Answer =
  | { type: 'choice'; correct: string }
  | { type: 'multi'; correct: string[] }
  | { type: 'text'; accepted: string[]; canonical: string; alternatives?: string[]; fallbackCorrect?: string }
  | { type: 'number'; value: number; fallbackCorrect?: string }
  | { type: 'order'; solution: number[] }
  | { type: 'assign'; solution: number[][] }
  | { type: 'cell'; index: number }
  | { type: 'sequence'; items: string[] }
  | { type: 'glyphs'; indices: number[] }
  | { type: 'self'; model: string; keyPoints: string[] }
  | { type: 'grid-entry'; solution: string[] }
  | { type: 'grid-shade'; solution: boolean[] }
  | { type: 'mapping'; solution: Record<string, string>; text?: { canonical: string; accepted: string[] } }
  /** One solution, for reveal; any valid expression is accepted. */
  | { type: 'expression'; example: string }
  /** One shortest ladder, both ends included, for reveal; any valid ladder is accepted. */
  | { type: 'ladder'; example: string[] }
  /** One best list of crossings (item ids per crossing), and its count or time. */
  | { type: 'moves'; example: string[][]; best: number }
  /** Your moves in one perfect game, [heap, amount] each; any winning game is accepted. */
  | { type: 'game-play'; line: [number, number][] }
  /** The hidden code, and the guesses of one good game (the code itself last). */
  | { type: 'code-guess'; code: number[]; line: number[][] }
  /** Where the mines are. */
  | { type: 'mines'; mines: number[] }
  /** The fewest presses, and one way to do it. Any presses that turn every light off are right. */
  | { type: 'grid-press'; fewest: number; example: number[] }
  /** One way to turn the tiles; every way that meets the rules is right. */
  | { type: 'grid-rotate'; rotations: number[] }
  /** Which edges the loop uses; edges are numbered as in `grids/slither.ts`. */
  | { type: 'grid-edges'; edges: boolean[] }
  /** One entry per pair of neighbours, in the order of `mapOf` (`grids/links.ts`). */
  | { type: 'island-links'; links: number[] };

export type PlayerResponse =
  | { type: 'choice'; id: string; viaFallback?: boolean }
  | { type: 'multi'; ids: string[] }
  | { type: 'text'; text: string }
  | { type: 'number'; value: number }
  | { type: 'order'; slots: (number | null)[] }
  | { type: 'assign'; table: (number | null)[][] }
  | { type: 'cell'; index: number }
  | { type: 'sequence'; items: string[] }
  | { type: 'glyphs'; indices: number[] }
  | { type: 'self'; text: string; verdict: 'match' | 'partial' | 'miss' }
  | { type: 'grid-entry'; cells: (string | null)[] }
  /** 'on' = shaded, 'off' = marked empty, null = undecided (counts as empty). */
  | { type: 'grid-shade'; cells: ('on' | 'off' | null)[] }
  /** The table as filled in, and the plaintext if one was typed. */
  | { type: 'mapping'; map: Record<string, string | null>; text?: string }
  | { type: 'expression'; text: string }
  /** The words typed between the two ends (blanks ignored). */
  | { type: 'ladder'; rungs: string[] }
  | { type: 'moves'; moves: string[][] }
  /** Your moves, [heap, amount] each; the computer's replies follow from them. */
  | { type: 'game-play'; moves: [number, number][] }
  /** The player's guesses only. */
  | { type: 'code-guess'; guesses: number[][] }
  /** What the player did, in order: [cell, 0] presses a cell, [cell, 1] puts a flag on it or takes it off. */
  | { type: 'mines'; moves: [number, 0 | 1][] }
  /** The cells pressed, in order. */
  | { type: 'grid-press'; presses: number[] }
  /** How every tile lies: quarter turns clockwise. */
  | { type: 'grid-rotate'; rotations: number[] }
  /** 'on' = drawn, 'off' = crossed out, null = undecided (counts as not drawn). */
  | { type: 'grid-edges'; edges: ('on' | 'off' | null)[] }
  | { type: 'island-links'; links: number[] };

export interface Explanation {
  /** Human readable statement of the correct answer. */
  answer: string;
  answerVisual?: Visual;
  /** The governing rule, relationship or decisive clue. */
  rule: string;
  /** Step-by-step demonstration. */
  steps: string[];
  /** An interactive balance in the result (W19): put coins on the pans and choose the fake to see the outcome. */
  sandbox?: { kind: 'scale'; coins: number; fake: { coin: number; heavy: boolean }; known?: 'heavy' | 'light' };
  /** A worked table shown with the steps (e.g. backward induction, one row per stage). */
  table?: { headers: string[]; rows: string[][]; caption?: string };
  /** Why plausible alternatives fail. */
  alternatives: { label: string; reason: string; choiceId?: string }[];
  skills: Skill[];
}

export interface Fingerprint {
  /** Coarse structural class, e.g. "matrix3|single|progression+distribute". */
  structure: string;
  /** Feature tokens used for over-use detection (rule families, mechanisms…). */
  features: string[];
  /** Hash of generator + structure + sorted features + answer structure. */
  key: string;
}

export interface PuzzleMetrics {
  /** Number of governing rules / constraints the player must combine. */
  rules: number;
  /** Rough length of the reasoning chain. */
  steps: number;
  choices?: number;
}

export interface Puzzle {
  id: string;
  seed: string;
  generator: string;
  version: number;
  category: Category;
  difficulty: Difficulty;
  /** Human readable family name ("Matrix reasoning"). */
  family: string;
  title: string;
  prompt: string;
  display: Display;
  interaction: Interaction;
  answer: Answer;
  hints: [string, string, string];
  explanation: Explanation;
  fingerprint: Fingerprint;
  metrics: PuzzleMetrics;
  /** Generator specific solution data used by its verifier. Never shown before answering. */
  hidden: Record<string, unknown>;
}

export type PuzzleDraft = Omit<Puzzle, 'id' | 'seed' | 'generator' | 'version' | 'category' | 'difficulty' | 'fingerprint' | 'family'> & {
  /** `detail` distinguishes exact duplicates; it never contains names or colours alone. */
  fingerprint: { structure: string; features: string[]; detail?: string };
};

/** Minimal data needed to rebuild a puzzle exactly. */
export interface PuzzleRef {
  generator: string;
  version: number;
  difficulty: Difficulty;
  seed: string;
}

export interface CheckResult {
  correct: boolean;
  /** 0..1 partial credit (e.g. ordering with some slots right). */
  score: number;
  /** Optional detail for the result panel. */
  detail?: string;
  /** True when correctness came from the player's own self-assessment. */
  selfAssessed?: boolean;
}

export const CATEGORY_INFO: Record<Category, { name: string; short: string; blurb: string; icon: string }> = {
  visual: {
    name: 'Visual Patterns',
    short: 'Visual',
    blurb: 'Matrices, sequences, analogies and odd-one-out panels built from composable transformations.',
    icon: 'matrix',
  },
  fluid: {
    name: 'Fluid Reasoning',
    short: 'Fluid',
    blurb: 'Infer unfamiliar rules from examples, then apply them to something new.',
    icon: 'fluid',
  },
  logic: {
    name: 'Logic & Deduction',
    short: 'Logic',
    blurb: 'Solver-verified ordering, seating, scheduling, matching, truth-teller and implication puzzles.',
    icon: 'logic',
  },
  lateral: {
    name: 'Lateral Thinking',
    short: 'Lateral',
    blurb: 'Question your assumptions. Investigate with yes/no questions and find the hidden explanation.',
    icon: 'lateral',
  },
  riddle: {
    name: 'Riddles & Teasers',
    short: 'Riddles',
    blurb: 'Wordplay, number sequences, matchsticks and numerical brain teasers.',
    icon: 'riddle',
  },
  spatial: {
    name: 'Spatial Reasoning',
    short: 'Spatial',
    blurb: 'Rotations, mirrors, paper folding, cube nets, assembly and grid navigation.',
    icon: 'spatial',
  },
  observation: {
    name: 'Observation & Memory',
    short: 'Observation',
    blurb: 'Recall sequences and locations, spot differences and catch inconsistencies.',
    icon: 'observation',
  },
  grids: {
    name: 'Grid Classics',
    short: 'Grids',
    blurb: 'Sudoku, skyscrapers, KenKen, nonograms and other logic grids, graded by the techniques they need.',
    icon: 'grids',
  },
  chance: {
    name: 'Chance & Paradox',
    short: 'Chance',
    blurb: 'Monty Hall, the selection task, base rates and other puzzles where intuition and probability disagree.',
    icon: 'chance',
  },
  codes: {
    name: 'Codes & Wordplay',
    short: 'Codes',
    blurb: 'Ciphers, cryptarithms, word ladders and word squares.',
    icon: 'codes',
  },
  curios: {
    name: 'Curios & Mechanisms',
    short: 'Curios',
    blurb: 'One-stroke drawings, clocks and calendars, gears, scales and other mechanical puzzles.',
    icon: 'curios',
  },
  games: {
    name: 'Games & Strategy',
    short: 'Games',
    blurb: 'Take-away games, payoff matrices, rational pirates and other puzzles about perfect play.',
    icon: 'games',
  },
};
