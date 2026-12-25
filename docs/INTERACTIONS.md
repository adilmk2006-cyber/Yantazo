# New interaction types and visual kinds — shared design (Phase 2, F2/F3)

This fixes the shapes and rules every new family shares. Each type is **built
with the first family that needs it** (engine types, `checkResponse`,
`correctResponse`, `wrongResponse`, `validatePuzzle` rules, an input component,
`PuzzlePlayer` wiring, a result view and UI tests), but it must follow this
design so later families reuse it unchanged.

Common rules for every new type:

- **Partial credit** uses the existing `CheckResult.score` (fraction right), so
  XP rules stay unchanged.
- **Exactly one defensible answer** unless the type says "any valid answer"
  (`expression`, `moves`, `game-play`); then the checker validates the
  player's answer against the rules and the prompt says "any valid answer is
  accepted".
- `correctResponse` returns a perfect answer; `wrongResponse` returns a
  definitely wrong one (used by `runCategorySuite`).
- The **result view** shows the correct solution beside the player's own, with
  every wrong cell or step marked by shape and text, not colour alone.

## Keyboard, pointer and screen-reader contract (all grid-like inputs)

| Need | Behaviour |
|---|---|
| Focus | Roving tab stop: the grid is one Tab stop; arrow keys move between cells; Tab leaves the grid. |
| Entry | Digits or letters enter a symbol; Backspace/Delete clears; Space toggles a shade; `X` marks a cell empty; `N` toggles notes mode on number grids. |
| Pointer | Click/tap selects a cell; drag shades a run on nonograms; tap rotates a pipe tile. Touch targets ≥ 40 px; the grid scales to fit 390 px without horizontal scroll. |
| Screen readers | `role="grid"` / `role="gridcell"` with labels such as "Row 2, column 3, empty, cage 12 plus". Clues are readable text. Changes are announced in an `aria-live="polite"` region. |
| Editing | Undo/redo (Ctrl+Z / Ctrl+Y and buttons), Clear, and an optional "highlight conflicts" toggle that shows only rule conflicts already on the board, never solution information; it is off by default when hints are disabled. |
| Pause | Pausing hides the grid like any other puzzle. Saving mid-puzzle is not required. |

## Interaction types

### `grid-entry` — sudoku, skyscrapers, KenKen, kakuro, magic squares

```ts
interaction: {
  type: 'grid-entry';
  rows: number; cols: number;
  symbols: string[];            // what may be typed, in order ('1'..'6', 'A'..'D', 'circle')
  keys: string[];               // the key that enters each symbol (single characters; never N or space)
  symbolNames: string[];        // spoken names, parallel to symbols (themes: 'diamond')
  givens: (string | null)[];    // rows*cols; null = player fills it
  boxes?: number[];             // box id per cell (thick outlines between boxes)
  cages?: { cells: number[]; label: string }[];          // '12+', '3÷', '7'
  edges?: { top: (string | null)[]; bottom: (string | null)[]; left: (string | null)[]; right: (string | null)[] };
  marks?: { cells: number[]; style: 'even' | 'diagonal' }[];       // parity shading, diagonals
  glyphs?: Record<string, ShapeKind>;                               // draw a symbol as a shape
  unique?: number[][];          // groups that may not repeat a symbol — for the conflict aid only
  sumCages?: boolean;           // cage labels are plain totals — for the conflict aid only
  edgeRule?: 'visible';         // edge clues count visible heights — for the conflict aid only
  cageRule?: 'arith';           // cage labels are KenKen targets ("7+", "2−", bare = hidden op) — for the conflict aid only
  cageLines?: 'dashed' | 'none'; // dashed cage outlines (killer) or labels only, with `boxes` = cage ids for thick borders (KenKen)
  blocked?: { cell: number; across?: number; down?: number }[];   // Kakuro clue cells (built in W9): '' in givens and solution
  lines?: { cells: number[][]; total?: number };                  // magic squares (W10), for the conflict aid only
}
answer:   { type: 'grid-entry'; solution: string[] }
response: { type: 'grid-entry'; cells: (string | null)[] }
```

Built with W1 (`src/ui/play/GridEntry.tsx`, helpers in `src/engine/grids/entry.ts`).
Kakuro (W9) adds `blocked`: clue cells are drawn as lighter shaded tiles split
by a diagonal (across total above it, down total below), stay in the roving
focus so screen readers can read them ("Row 1, column 2, clue down 9"), take
no digit, and every open cell's label names its runs ("across total 16 in 2
cells, down total 7 in 3 cells"). The conflict aid flags repeats in a run and
runs over (or, when full, off) their total.
The board is the static `numgrid` picture with a layer of focusable cells on
top. The conflict aid checks only `unique` groups, `even` marks, (with
`sumCages`) cage totals, (with `cageRule`) KenKen cage arithmetic and (with
`edgeRule`) the visible count of every full line against what is on the board; it starts on when hints
are allowed and off otherwise. Edge cells name their clues ("top clue 3") and
the full clue list is read out once. The result view draws the player's grid
(wrong or empty cells crossed and listed by name) beside the solution.

Correct when every playable cell that is not a given equals the solution;
`score` = right empty cells ÷ empty cells. Validation: lengths match, givens
agree with the solution, every solution symbol is in `symbols`, cages and boxes
cover only playable cells.

### `grid-shade` — nonograms, suspect grid, Nurikabe

```ts
interaction: {
  type: 'grid-shade';
  rows: number; cols: number;
  rowClues: number[][]; colClues: number[][];     // nonograms ([] means a 0 / empty line)
  cellNoun?: string;                              // theme word: 'pixel', 'tile', 'stitch'
  people?: { name: string; job: string; clue: string | null }[];  // suspect grid (W11): one per cell
  fixed?: ('on' | 'off' | null)[];                // suspect grid: people known from the start (locked)
  board?: MarkBoard;                              // boards with their own rules (12.2): numbers of islands
}
answer:   { type: 'grid-shade'; solution: boolean[] }   // true = shaded
response: { type: 'grid-shade'; cells: ('on' | 'off' | null)[] }  // off = crossed out (marked empty)
```

Correct when every cell's shaded state equals the solution; crossed-out and
blank cells both count as empty. `score` = cells right ÷ cells. Submitting
needs at least one shaded cell.

Built with W4 (`src/ui/play/GridShade.tsx`). The clues are real row and
column headers (`rowheader` / `columnheader`, "Row 2 clue: 3, 1"), so screen
readers announce them while moving through the cells. Keys: Space (or F)
fills, X crosses out, Backspace/Delete clear, arrows / Home / End move,
Ctrl+Z / Ctrl+Y undo and redo. Pointer: a Fill or Cross tool; tapping a cell
toggles it and a drag paints a run along the row or column it starts in (one
undo step per drag). "Check lines" (on by default only with hints) marks a
line complete when its runs equal the clue and flags a line that can no
longer fit — judged from the board only. Grids wider than 8 offer "Bigger
cells" (40 px), scrolling inside their own box; otherwise the grid shrinks to
the screen (about 20 px a cell for 15 columns on a 390 px phone — a deliberate
trade-off recorded in docs/PROGRESS.md). The result view shows the player's
picture with wrong cells crossed beside the solution, which is named and
revealed with a short animation (none with reduced motion).

**Suspect grid (W11, `src/ui/play/SuspectGrid.tsx`).** When `people` is
present the same interaction is played as a grid of person cards: 'on' marks
a criminal, 'off' an innocent. Every person must be marked before the answer
can be sent; `score` counts only the people the player had to mark (those in
`fixed` are shown as "Known innocent" / "Known criminal" and locked), with
the detail "15 of 19 people right". The cards are one Tab stop with roving
focus: arrows / Home / End move, C marks a criminal, I an innocent, Space
applies the chosen tool, Backspace/Delete clear, Ctrl+Z / Ctrl+Y undo and
redo; a tap applies the tool (Criminal / Innocent radio pair) and a second
tap clears. Each card's label reads "Row 2, column 3: Ada, baker. Says:
“…” Marked criminal." The selected person's clue is repeated under the grid
(phones see it without scrolling), their clue is highlighted in the list
beside it, and their neighbours — diagonals included — get a dashed outline.
A polite live region announces each change. The result view shows the
player's marks as `persons` cards (wrong ones outlined and crossed) beside
the solution.

**Boards with their own rules (12.2, `src/ui/play/MarkBoardInput.tsx`).**
With `board: { kind: 'islands', clues, isle }` (Nurikabe) the row and column
clues are empty and the engine judges the board by rules (`judgeIslands`);
`isle` and `cellNoun` are the theme's words for a numbered area and for the
shaded part. Only a completely right board scores (1 or 0), because most
cells are right by accident. The same keys as above, plus a tap that goes
from shaded to dot (not shaded) to blank; cells with a number stay unshaded.
“Check rules” (on at first only with hints) puts a “!” on full 2 × 2 squares
and on numbers that no longer fit, and greys complete ones, from the marks
alone. With `board: { kind: 'stars', regions, area }` (Star Battle) `regions`
gives the region of every cell, numbered in reading order and shown with thick
borders and a letter in the first cell; `cellNoun` and `area` are the theme's
words for a star and a region. The same keys and taps put a star, a dot (no
star here) or nothing; it can be submitted once there are as many stars as
rows, and the check puts a “!” on stars that touch or share a row, column or
region. The result view shows the player's board as a `marked` drawing with
the wrong cells crossed.

### `grid-press` — Lights Out *(built, 10.6)*

```ts
interaction: { type: 'grid-press'; rows: number; cols: number; shape: 'plus' | 'x'; wrap: boolean; states: 2 | 3; lights: number[] }   // 0 is off
answer:   { type: 'grid-press'; fewest: number; example: number[] }
response: { type: 'grid-press'; presses: number[] }   // cells, in the order they were pressed
```

A press moves the cell and its neighbours (straight or diagonal, across the
edges when `wrap`) one state on: on ↔ off, or off → dim → bright → off.
`playLights` (`curios/lights.ts`) replays the presses; any list of up to 500
that ends with every light off is right, and the result reads “Solved in N
presses (fewest: M)”. `score` is 1 or 0. Complete when every light is off, so
an unfinished board cannot be submitted by accident. Input
(`ui/play/LightsInput.tsx`): the grid contract above; Enter or Space presses,
Backspace or Ctrl+Z takes the last press back; “Take back a press” and “Start
again” buttons. The cells a press would switch are outlined around the cell
with the focus or under the mouse, and a small number counts the presses of
each cell. On, dim and off differ in fill and icon (sun, half, moon).

### `grid-rotate` — pipes *(built, 10.7)*

```ts
type PipeKind = 'end' | 'straight' | 'corner' | 'tee' | 'cross' | 'blocked'
interaction: { type: 'grid-rotate'; rows: number; cols: number; tiles: { kind: PipeKind; rot: 0 | 1 | 2 | 3; fixed?: boolean }[]; source: number }
answer:   { type: 'grid-rotate'; rotations: number[] }   // one way to turn them (for reveal)
response: { type: 'grid-rotate'; rotations: number[] }   // quarter turns clockwise, one per tile
```

Not turned, an end points up, a straight pipe up and down, a corner up and
right, a T-piece up, right and down. Checked by **rules**, not by comparing
rotations (`judgeTurns` in `grids/pipes.ts`): every tile is joined to the
source, no pipe ends at a wall, a blocked cell or a closed side, and the
`fixed` tiles were left alone. A straight pipe turned halfway is the same
network, so both turns are right. `score` is 1 or 0. Complete when the network
is finished, so an unfinished board cannot be submitted by accident. Input
(`ui/play/PipesInput.tsx`): the grid contract above; Enter, Space or a tap
turns the tile clockwise, B or a right-click turns it back; “Start again”
restores the first position. Pipes joined to the source have a filled core;
the source is a square, outlets have round ends, locked tiles have bolts in
the corners and blocked cells are hatched. Each cell says its kind, the ways
it points, and whether it is locked and joined.

### `grid-edges` — one loop along the lines *(built, 12.2)*

```ts
interaction: { type: 'grid-edges'; rows: number; cols: number; clues: (number | null)[] }
answer:   { type: 'grid-edges'; edges: boolean[] }                // is each side part of the loop?
response: { type: 'grid-edges'; edges: ('on' | 'off' | null)[] }  // line, cross, blank
```

Sides are numbered as in `shapeOf` (`grids/slither.ts`): all horizontal ones
row by row from the top, then all vertical ones row by row. Checked by
**rules** (`judgeLoop`): the lines form one closed loop and every number has
that many lines round its cell; crosses are notes and never count. `score` is
1 or 0. Complete as soon as the lines form one closed loop without loose ends,
whether or not it fits the numbers. Input (`ui/play/EdgesInput.tsx`): the grid
contract above, with the cells as grid cells; W, A, S and D change the top,
left, bottom and right side of the cell (line → cross → blank), Backspace
blanks all four, Ctrl+Z / Ctrl+Y undo and redo. A tap changes the nearest
side; a right-click crosses it out. “Check numbers” (on at first only when
hints are allowed) greys a number that has its lines and puts a “!” on one
that no longer fits, from the drawing alone, never from the solution.

### `island-links` — bridges between numbered islands *(built, 12.2)*

```ts
interaction: { type: 'island-links'; rows: number; cols: number; islands: { at: number; n: number }[];
               nouns: { isle: string; link: string } }         // what islands and bridges are called in the theme
answer:   { type: 'island-links'; links: number[] }              // 0, 1 or 2 per pair of neighbours
response: { type: 'island-links'; links: number[] }
```

Islands are listed in reading order. Pairs are numbered as in `mapOf`
(`grids/links.ts`): island by island, first the neighbour to the right, then
the one below. Checked by **rules** (`judgeLinks`): every number is right, no
two bridges cross, and everything hangs together. `score` is 1 or 0. Complete
as soon as all islands hang together, whether or not the numbers fit. Input
(`ui/play/LinksInput.tsx`): the grid contract above, over all cells of the
map; on an island W, A, S and D change the bridges up, left, down and right
(one → two → none), Backspace takes all of its bridges away, Ctrl+Z / Ctrl+Y
undo and redo. A tap between two islands does the same. A bridge that would
cross another one is refused with a message. “Check numbers” (on at first only
when hints are allowed) greys a number that is right and puts a “!” on one
that has too many or cannot be reached any more, from the drawing alone, never
from the solution. The generator avoids maps where two pairs would have to
share the only cell between two islands, so there is always room to tap.

### `mapping` — cryptarithms, substitution ciphers (built in W7)

```ts
interaction: { type: 'mapping'; from: string[]; to: string[]; given?: Record<string, string>; distinct: boolean;
               acceptsText?: { placeholder: string }; bench?: CipherBench;
               sum?: { operands: string[]; op: '+' | '−' | '×'; result: string } }   // W12 letter sums
CipherBench: { words: string[][]; glyphs?: boolean; dial?: { start: number }; keyed?: boolean }
answer:   { type: 'mapping'; solution: Record<string, string>; text?: { canonical: string; accepted: string[] } }
response: { type: 'mapping'; map: Record<string, string | null>; text?: string }
```

Correct when every non-given symbol maps to its solution value (`score` =
right ÷ non-given), **or** when the typed `text` matches the message — by
the usual `textMatches` normalisation, or letter for letter once spaces and
punctuation are ignored (so a rail-fence answer typed without gaps counts).
A wrong typed message never makes a right table wrong. `validatePuzzle`
checks that the solution covers exactly `from`, uses values from `to`, is
one-to-one when `distinct`, agrees with every given, leaves something open,
stores the plaintext when text is accepted, that no hint spells out the
message, and that the workbench shows only listed symbols.

**Cipher workbench** (`CipherBench.tsx`, when `bench` is set):
- The code text with an entry box under every symbol (letters, or glyphs
  from the cipher glyph alphabet, named for screen readers). Typing a letter
  decodes every copy of that symbol; given symbols are read-only and marked
  by a dashed underline as well as colour. The boxes are real text inputs
  (phones show their keyboard) but one tab stop: ←/→ (or ↑/↓) move,
  Home/End jump, Backspace clears or, on an empty box, steps back. A letter
  used for two symbols is flagged "!" and in the box's label.
- `keyed` (Vigenère): `from` lists key positions; a key row of entry boxes,
  with the message decoded live underneath (and announced politely).
- A frequency chart of the code symbols (counts as text), and for Caesar
  codes a shift dial: an SVG wheel that is a keyboard slider (←/→, Home)
  with "code D is plain A, …" as its value text, plus ◀/▶ buttons and a
  code/plain strip.
- A plaintext box under the tools; typing the message is an answer in its
  own right.
- Result view: the player's table as a `cipher` picture with wrong or empty
  entries crossed (and named in its description), beside the solution.

**Sum workbench** (`SumBench.tsx`, when `sum` is set — W12 cryptarithms):
`from` is the sum's letters in reading order and `to` the ten digits
(validated: the table and the sum list the same letters).
- The calculation as a `sum` picture with the digits typed so far under its
  letters, live; given letters are underlined.
- One box per letter (real text inputs with a numeric keyboard): typing a
  digit fills it and moves to the next letter; ←/→ move, Home/End jump,
  Backspace clears or, on an empty box, steps back; typing over a given
  letter only says it is given. Each box's label names the letter, whether
  it starts a number, and any clash.
- "Digits used" lists which letter holds each digit. A digit given to two
  letters and a leading letter set to 0 are flagged with "!" and in a
  sentence ("5 is used for both E and N…", "S starts a number, so it can't
  be 0").
- "Check the columns" (on by default only with hints): ✓ or ✗ under each
  column once its digits and everything to its right are known — judged
  from the board only, so it never reveals a digit — with the same verdicts
  in a list for screen readers ("units adds up", "tens not known yet").
- Result view: the player's digits as a `sum` picture, wrong or missing ones
  struck through and crossed (and named in its description), beside the
  solution.

### `expression` — make-24 and friends (any valid answer) *(built, W16)*

```ts
interaction: { type: 'expression'; numbers: number[]; operators: ('+' | '−' | '×' | '÷')[]; target: number }
answer:   { type: 'expression'; example: string }   // one solution, for reveal
response: { type: 'expression'; text: string }
```

Parsed and evaluated with **exact rationals** by a small parser (no `eval`;
`curios/make24.ts` `parse`/`judge`). Correct when every number is used exactly
once, only allowed operators appear, no division by zero occurs, and the value
equals the target exactly. Brackets are always allowed (the `parentheses` flag
of the first design was dropped: no puzzle forbids them). `*`, `x`, `/` and `-`
are read as × ÷ −; a leading minus is refused (numbers are used as given).

UI (`ui/play/ExpressionInput.tsx`): a text box plus keys for each distinct
number (struck through when used up, a ×2 badge for repeats), the allowed
signs, brackets, delete and clear. A polite live line says what the typed
calculation makes so far and which numbers are left — judged from what is
typed only, so it never reveals a solution. A wrong submission names the
reason ("it makes 22, not 24", "÷ is not allowed in this puzzle", "it must use
… each once").

### `ladder` — word ladders (any valid answer) *(built, W17)*

```ts
interaction: { type: 'ladder'; from: string; to: string; maxSteps: number }
answer:   { type: 'ladder'; example: string[] }   // one shortest ladder, both ends included, for reveal
response: { type: 'ladder'; rungs: string[] }     // the words typed between the ends; blanks skipped
```

Added for W17 (the brief allowed `text`, but a typed ladder needs rung-by-rung
checking, not a list of accepted strings). Correct when every rung is a word
(`codes/ladder.ts` `isRung`: the dictionary without capitalised names), each
step changes exactly one letter, no word repeats, and there are at most
`maxSteps` steps. `wrongResponse` drops the last rung (the final step then
changes two or more letters).

UI (`ui/play/LadderInput.tsx`): the start word, one box per possible rung
(`maxSteps − 1`), the end word, in a list labelled "Ladder from A to B". Each
box is marked live, with a ✓/✗ symbol and words (and a dashed border when
off), by what the letters alone show: the length, and how many letters changed
from the word above. Dictionary membership is only judged on submit, so the
input never hints at which words exist. The result names the first broken
rung ("ZZZZ is not in the word list", "COT → DOG changes 2 letters").

### `moves` — river crossings, torch bridge (any valid answer) *(built, W20)*

```ts
interaction: { type: 'moves'; spec: RiverSpec; limit: number }        // crossings, or minutes for the torch
answer:   { type: 'moves'; example: string[][]; best: number }       // item ids per crossing
response: { type: 'moves'; moves: string[][] }
```

`RiverSpec` (`curios/river.ts`) has a kind — escort ("X harms Y" without the
escort), outnumber, couples or torch — the items (who can row, crossing
times, groups), the capacity and the clash list. The checker (`judgeMoves`)
replays the moves: valid when everyone is across with no rule broken within
the limit; it names the first broken rule. The optimum (`best`) comes from a
Dijkstra/BFS search, re-checked in `verify()` by a level-by-level search (or
repeated relaxation for the torch) and in tests by an independent model.
`wrongResponse` drops the last crossing.

UI (`ui/play/RiverInput.tsx`): the two banks as groups, the one with the boat
or lantern marked with a double border and in words; a toggle button
(`aria-pressed`) per person or thing on that bank; "Cross the river/bridge
(names)" (disabled with the reason spoken when the boat rule is broken),
"Undo last crossing", a numbered list of crossings (→ / ←), and a polite live
line with the count or minutes so far, the reason when a crossing breaks a
bank rule, or "Everyone is across" — all rules are stated, so this gives
nothing away. Banks stack on narrow screens.

### `groups` — word grouping (conditional), card sorting

```ts
interaction: { type: 'groups'; items: string[]; groupCount: number; groupSize: number }
answer:   { type: 'groups'; groups: number[][] }        // item indices
response: { type: 'groups'; assignment: (number | null)[] }   // item → group slot
```

Order-insensitive partition equality; `score` = correct groups ÷ groups.

### `game-play` — play to win against perfect play *(built, G7)*

```ts
interaction: { type: 'game-play'; spec: PlaySpec; limit: number }   // games/play.ts: nim | pile | race
answer:   { type: 'game-play'; line: [heap, amount][] }   // your moves in one perfect game, for reveal
response: { type: 'game-play'; moves: [heap, amount][] }  // your moves only
```

Built differently from the design above: the response holds only your
moves. The computer's replies are a fixed function of the position (a
winning move when it has one — lowest heap, smallest amount — otherwise the
smallest amount from the largest heap), so `judgePlay` replays your moves
and regenerates the replies; nothing the computer "did" can be forged.
Every move must be legal; you are right when you make the last move within
`limit` (the longest any perfect game can take, so it never binds on
perfect play). `score` = your moves that left the computer a losing
position ÷ your moves. Input (`ui/play/GamePlayInput.tsx`): the heaps (or
a running-total track for races), a "Choose a heap" radio group (Nim only),
a "How many to take / add" radio group and a "Make move" button; the
computer's reply is announced in a polite live region and listed; moves
cannot be taken back. Complete when the game is over.

### `code-guess` — crack a hidden code *(built, 10.4)*

```ts
interaction: { type: 'code-guess'; symbols: string[]; length: number; repeats: boolean; limit: number }
answer:   { type: 'code-guess'; code: number[]; line: number[][] }   // the code, and one good game for reveal
response: { type: 'code-guess'; guesses: number[][] }                // the guesses only
```

Codes and guesses are numbers into `symbols`, whose outlines are in
`content/codeSymbols.ts` (each a different shape, none a plain circle). The
response holds no marks: `judgeGuesses` (`games/cracker.ts`) marks every
guess again from the code, refuses guesses the lock does not take, more
guesses than `limit`, and anything after the code was found. You are right
when the last guess is the code; `score` is 0 otherwise. The attempt ends by
itself when the code is found or the guesses run out, and is complete only
then. `limit` is the worst case of one fixed way of playing, proven over every
possible code (`fixtures/cracker.test.ts`, and again with separate marks in
`independent/cracker.test.ts`), plus two spare guesses. Input
(`ui/play/CodeGuessInput.tsx`): a button per position, a button per symbol,
“Check guess” and “Clear a symbol”; the number keys choose a symbol and
Backspace clears one. Marks are filled pegs and hollow rings with the same in
words, and are read out in a polite live region. After the game the result
shows the player's guesses with how many codes still fitted after each.

### `mines` — no-guess Minesweeper *(built, 10.5)*

```ts
interaction: { type: 'mines'; rows: number; cols: number; total: number; open: number[] }   // open: cells open at the start
answer:   { type: 'mines'; mines: number[] }
response: { type: 'mines'; moves: [cell: number, 0 | 1][] }   // 0 presses a cell, 1 puts up or takes down a flag
```

The response holds only what the player did. `playMines` (`grids/mines.ts`)
replays it: a press opens a closed cell (and spreads from empty cells) or,
on a number with as many flags around it as it says, its other neighbours;
a flagged cell cannot be pressed. Opening a mine ends the attempt; opening
every safe cell wins it. Moves outside the field or after the end make the
answer wrong. `score` is 1 or 0. Complete when the attempt is over. Every
field can be finished without a guess: `solveMines` only takes certain steps,
and its hardest technique is the tier. Input (`ui/play/MinesInput.tsx`): the
grid contract above (one Tab stop, arrows, Home/End), Enter or Space opens, F
flags; right-click or a held touch flags too, or the “Place flags” tool. On a
phone, fields wider than eight cells start with “Bigger cells” on, because a
slip would end the attempt. After a mine the result shows the field just
before it, with the cells that were certain and why.

## Visual kinds (F3)

Every kind is SVG in `VisualView.tsx`, in the existing style (same stroke
weights, shade pattern + colour pairs, label typography), and has an
aria-label generator in the engine (like `describeGlyph`) so labels are tested.

| Kind | Shape (sketch) | First user |
|---|---|---|
| `numgrid` | rows, cols, cell values, starred target, box lines, cage outlines + labels, kakuro clue triangles, edge clues | W1–W3, W9, W10 |
| `nonogram` | rows, cols, clues, shaded cells | W4 |
| `persons` *(built)* | suspect cards in a rows × cols grid: name, job, state (criminal / innocent / unmarked) and a `wrong` flag for the result view (dashed outline and ✗, never colour alone); described by `describePersons` ("Row 1: Ada (baker), criminal; …") | W11 |
| `sum` *(built)* | a cryptarithm in columns: the words right-aligned, the operator beside the last, a rule, the result; optional digits under the letters, given letters underlined, wrong ones struck through and crossed; described by `describeSum` ("SEND (9567) plus MORE (1085) equals MONEY (10652), written in columns.") | W12 |
| `pipes` | tiles with their openings, source, locked tiles | wing.pipes |
| `loop` | dots, numbers, the lines of a loop, crosses on ruled-out sides | wing.slitherlink |
| `marked` | board with numbers, shaded cells, the player's dots, wrong cells; or regions with letters and stars | wing.nurikabe, wing.starbattle |
| `links` | numbered islands with one or two lines between them (`bridges` below is the river town) | wing.hashi |
| `graph` *(built)* | points (x, y, letter) and lines in a 100 × 100 box; optional counts beside each point (odd ones ringed), a line rubbed out (dashed, ×) or added (bold); described by `describeGraph` | W8 |
| `bridges` *(built)* | a river town from a fixed layout (one island, lake, two islands, island chain): land shapes, numbered bridges on slots between facing regions (several per pair), optional counts, a bridge taken down or added; described by `describeBridges`. Bridges got their own kind instead of curved graph edges: a map reads far better than a graph with multi-edges | W8 |
| `clock` *(built)* | an analogue face at a time (whole minutes after 12:00; the hour hand between the numbers), optionally seen in a mirror (the whole face reflected, numbers and hands), optionally with the smaller angle between the hands shaded; described by `describeClock` ("A clock seen in a mirror: … the hands appear to show 2:35.") | W15 |
| `calendar` *(built)* | a month grid, Monday first (year, month, weekday of the 1st, length), with marked days ringed and bold — never colour alone — and their reason in a key; described by `describeCalendar` ("January 2033: 31 days, starting on a Saturday. Sunday: the 2nd, 9th, …") | W15 |
| `venn` *(built)* | `ui/render/VennView.tsx`: two or three labelled circles inside a box for everyone asked; region numbers at fixed points; the asked region shows "?" (several regions asked together are ringed with dashes); answers fill in every region; described by `describeVenn`, which names the asked region in words; syllogism diagrams (E1) carry `marks` instead of counts — a region ruled out is hatched (a pattern clipped to its circles), a region that must hold someone gets a ×, and the description lists both in words | W24, E1 |
| `cube` / `net` letters *(built)* | E3 extensions of the existing cube and net pictures (no new kind): faces may carry letters (F, G, J, L, P, R — asymmetric) turned a number of quarter turns (`rot`); a net may be drawn blank, with collision squares marked; letter cubes are described by where each letter's top points ("its top points towards the R"), letter nets by each letter's turn | E3 |
| `stack` *(built)* | `ui/render/StackView.tsx`: a height map of cubes drawn from the front-right corner (isometric), floor squares first and cubes back to front, each with its top, right and front faces (shaded and outlined, as solid blocks are drawn); the front and right floor edges labelled FRONT and RIGHT; the description names the floor and the support rule but not the heights | E4 |
| `lattice` *(built)* | `ui/render/LatticeView.tsx`: line figures on a square (n × n) or triangular dot lattice; the hidden shape in answers is drawn thick and dashed (a pattern, not only a colour); the description lists every line by its end points (A1–B2 on square grids, row/dot on triangles) | E5 |
| `illusion` *(built)* | `ui/render/IllusionView.tsx`: Müller-Lyer, Ebbinghaus, Ponzo, Delboeuf and vertical–horizontal, drawn exactly from the stored sizes on a light card; the two compared parts carry `data-part` and `data-size` so tests measure the drawing itself. With `measure`, a ruler with ticks every 10 units and the size written on it appears under each part, sliding in unless motion is reduced (OS setting or the app's own); described by `describeIllusion` (and the measurements, once shown) | W23 |
| `cards` | face values (Wason cards, playing cards) | W5, W6 |
| `dice` | faces showing, optional highlight | W5 |
| `doors` | n doors (also boxes, envelopes skins), opened/closed, revealed content | W5 |
| `coins` | sequences of heads/tails, or coin rows | W5, W19 |
| `scale` *(built)* | `ui/render/ScaleView.tsx`: a balance with numbered coins on each pan, the beam tipped towards the heavier pan, and the result written underneath ("Left pan down", "Balanced") so it never depends on the drawing; described by `describeScale`. The result view can add a sandbox (`explanation.sandbox`, `ui/play/ScaleSandbox.tsx`): coin buttons cycle off → left → right (each labelled "Coin 3: on the left pan"), selects choose the fake and heavier/lighter, and the outcome is announced politely | W19 |
| `board` *(built)* | `ui/render/BoardView.tsx`: a chequered board with column letters and row numbers; shaded squares are darker **and** hatched (never colour alone), removed squares are blank with a cross, answers draw dominoes as rounded outlines or mark squares with a thick dashed outline; described by `describeBoard` (removed squares, colour counts, dominoes, marks) | W22 |
| `gears` *(built)* | `ui/render/GearsView.tsx`: toothed outlines at real positions (meshing gears touch), letter and tooth count on each, open belts as two straight runs and crossed belts as a dashed X, a smaller gear on a shared axle drawn on top with a dotted rim and named under the pair; direction arrows always with the word ("clockwise, 72 a minute") — never colour alone; described by `describeGears` | W21 |
| `blocks` | isometric cube stacks with optional view arrows | E4 |
| `views` | orthographic front/side/top grids | E4 |
| `river` | two banks, boat, tokens | W20 |
| `icon-array` *(built)* | one icon per individual, up to 1,000, as a letter string in drawing order (H true alarm, M miss, F false alarm, Q quiet) with a column count; shape says alarm or not (triangle / circle), fill says real or not (filled / hollow), colour repeats both; a legend with counts; an optional caption when the icons are not the whole group; described by `describeIconArray` ("100 bags, one icon each: 13 forbidden item, beeped (true alarm); …") | W13 |
| `lattice-figure` | segments on a square or triangular lattice | E5 |
| `heaps` *(built)* | one row per heap, lettered A–D with its count, drawn as counters, coins (dashed rim), matchsticks or stones; counters just taken are hollow and crossed (shape, not colour); described by `describeHeaps` ("3 bowls — bowl A: 3 stones; bowl B: 7 stones; …") | G1, G7 |
| `payoff` *(built)* | a real HTML table (`ui/render/PayoffTable.tsx`): the row player's strategies as row headers, the column player's as column headers, and in each box the row player's payoff bold at bottom left and the column player's italic at top right, each box also read out in words ("Low prices with High prices: Café Rosa 4, Café Lune 0"); a caption says whose number comes first. Answer tables ring stable boxes with a double border and the word "stable", and strike through removed strategies with the word "removed" — never colour alone; described by `describePayoff` | G2 |
| `game-tree` *(built)* | `ui/render/GameTree.tsx`: decision nodes as circles with the mover's initial, labelled moves, payoff boxes (first player's number first) at the leaves; trees layer by depth, centipede games run along one line with each Take dropping below. In answers the chosen move at every node is drawn heavier with a halo and a ✓ after its label — shape and text, not colour; described by `describeTree` ("Ada chooses: Take → Ada 3, Ben 1; or Pass → Ben chooses: …", with "(chosen)" in answers) | G3 |
| `duel` *(built)* | `ui/render/DuelView.tsx`: three players at the corners of a triangle, each with name, hit chance ("hits 2/3", "hits every time") and a numbered badge for the firing order; answers add each one's chance of winning; described by `describeDuel` | G4 |
| `hats` *(built)* | `ui/render/HatsView.tsx`: people as simple figures in a line (back on the left, "all facing this way →") or round a circle; each hat carries its colour's letter (and the first colour a stripe pattern), so colour is never the only cue; hidden hats are dashed outlines with "?"; described by `describeHats` | G6 |
| `magic` *(built)* | a magic triangle (9 circles) or five-point star (10 circles), lettered in reading order, values or blanks, one starred circle shown as "?"; lines listed by letter in `describeMagic`. Squares use `numgrid` with a new `star` cell | W10 |
| `cipher` *(built)* | code words as symbols (letters or glyph ids), the letter each decodes to, optional key letter, given / wrong marks; HTML (it wraps like text), described by `describeCipher` | W7 |
