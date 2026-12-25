# MINDVAULT

An endless reasoning and puzzle game that runs entirely in the browser, plus a separate campaign of hand-written murder mysteries.

- **Endless Reasoning**: puzzles are generated on demand from seeded rule systems. Each one is checked for a single defensible answer before you see it, and comes with three progressive hints and a full explanation.
- **The Curiosity Wing**: five rooms of classic puzzles, paradoxes, codes, mechanisms and games — sudoku, Slitherlink, Star Battle, Monty Hall, ciphers, river crossings, auctions and more — generated and checked like everything else.
- **Murder Mysteries**: eleven authored cases, including whodunits, a howdunit, a two-culprit case, a "prove it" case where the killer is known from the start, and one where you must decide whether there was a murder at all. Every case is checked by a formal verifier.
- **The Vault Heist**: a new weekly heist with five to seven doors, each a puzzle, and a final lock built from the key fragments you earn.
- **Made to keep**: back up your progress to a file, send a friend the same puzzle or a challenge as a link, and let the review deck bring back what you missed. No account, no server.

Statistics in MINDVAULT are practice statistics. They are **not** an IQ score or a validated measure of intelligence.

## Running it locally

Requirements: Node.js 20.19+ or 22.12+ (needed by Vite 7) and npm.

```bash
npm install          # the repo's .npmrc sets legacy-peer-deps
npm run dev          # http://localhost:5173 with hot reload
```

Production build:

```bash
npm run build        # type-checks, then builds into dist/
npm run preview      # serves dist/ at http://localhost:4173
```

`dist/` is a static site that uses relative paths and a hash router, so it can be hosted from any folder or static host.

Single-file build:

```bash
npm run build:single # builds dist-single/index.html and copies it to mindvault.html
```

`mindvault.html` is the whole game in one self-contained file (about 1.1 MB): every script, style and the icon are inlined, and it makes no network requests. The script and stylesheet are stored deflate-compressed inside the page and unpacked at start-up — the page they unpack to is about 2.6 MB — so the file is already close to its compressed size. Open it straight from disk (`file://`) or send it to someone. Progress is saved in the browser's local storage for that file. It has no service worker or install manifest — it doesn't need them. A built copy is committed at the repo root; rebuild it after changing the game.

Offline play: in a production build, a service worker precaches every built file on the first visit. After that the whole game works without a network, including the mysteries and puzzle generation. The dev server does not register the service worker.

## What's in the game

### Endless Reasoning

There are 84 generator families across twelve categories — 40 in Endless Reasoning and 44 in the Curiosity Wing.

| Category             | Families                                                                                                                                                                   |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Visual patterns      | 3×3 matrices (Raven-style attribute rules), 2×2 visual analogies, visual sequences, odd one out, hidden shapes                                                             |
| Fluid reasoning      | symbol transformation rules, number machines, rule induction (accepted/rejected cards), symbol equations                                                                   |
| Logic & deduction    | ordering, round-table seating, weekly schedules, logic grids, truth-tellers and liars, logical implication, syllogisms, logic twists (find the lie, the redundant clue, …) |
| Spatial              | rotation & reflection, paper folding, cube nets, cubes in motion, block stacks, grid navigation, shape assembly                                                            |
| Observation & memory | sequence recall, location memory, spot the difference, change detection, detail recall, comparing records, scene memory                                                    |
| Riddles & teasers    | number sequences, numerical teasers, matchstick equations, counting figures, "What am I?", letter riddles, anagrams, classic riddles                                       |
| Lateral thinking     | yes/no investigation scenarios, multiple-choice explanations, free-text explanations with self-comparison                                                                  |

### The Curiosity Wing

A second wing of five rooms, opened alongside Endless Reasoning. Its puzzles are built and verified by the same engine but are drawn from the classics rather than from abstract rule systems.

| Room                | Families                                                                                                                                                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Grid Classics       | mini sudoku, skyscrapers, KenKen, nonograms, kakuro, magic squares and triangles, suspect grids, Minesweeper without guessing, pipes, Slitherlink, Nurikabe, Hashi, Star Battle                                                             |
| Chance & Paradox    | Monty Hall and friends, the Wason selection task, the base-rate trap, Simpson's paradox                                                                                                                                                     |
| Codes & Wordplay    | substitution ciphers, cryptarithms, word ladders, word squares and wordplay                                                                                                                                                                 |
| Curios & Mechanisms | one-stroke drawings and bridges, clocks, calendars, make 24, the counterfeit coin, river crossings, gears and belts, domino tilings, measured illusions, Venn regions, Lights Out                                                           |
| Games & Strategy    | take-away games, payoff matrices, backward induction, truels, who-knows-what, hat puzzles, voting paradoxes, selfish traffic, stable matching, auctions, Vault Cracker (find the code), and "beat the computer" where you play the game out |

Every room is open from the start; each has its own accent, illustration and room card.

**Puzzle contents.** Every puzzle has:

- an id, seed and generator version;
- a category and difficulty;
- instructions and locally drawn SVG visuals;
- a hidden rule and the answer, or a list of accepted answers;
- three progressive hints;
- an explanation with the answer, rule, steps, why each alternative fails, and the skills involved;
- a structural fingerprint used to avoid repetition.

**Play options:** Show Hint, Reveal Answer (which ends the attempt as unsolved), Skip (not counted as wrong), Pause (hides the puzzle and stops the timer), Save, and Replay.

**Show me.** After an answer or a reveal, sixteen families can play the solution on their own drawing, picture by picture, next to the matching line of the explanation: cube nets fold, gears turn, grids fill. Play, pause, step and change the speed; with reduced motion the same pictures are stills.

**Session setup.** Choose a single category or mix any of them. Mixed play never repeats a category twice in a row. Other options:

- a fixed difficulty, or adaptive difficulty tracked separately for each category;
- timed or untimed;
- hints on or off;
- a session of 10, 25 or unlimited puzzles.

**Daily challenge.** Five puzzles from different categories, rising in difficulty. They are derived from the date, so everyone running the same version of the game gets the same set. The day's puzzle references are stored the first time you open it, so an update can never change the day under you.

### The Vault Heist

A weekly heist, generated from the ISO week:

- five to seven doors, each a puzzle from a different category, in a rising difficulty ramp, mixing Endless and Wing rooms;
- one of eight themes (museum, liner, clockwork, orbital station, tomb, observatory, mint, library), with its own map, door shapes and lines; consecutive weeks never share a theme or a lock;
- a key fragment for every door you open, and a **final lock** — a combination dial, a route through rooms, or a word lock — whose clues are exactly those fragments. The lock is built so that the fragments together leave exactly one answer, every fragment is needed, and without them there are at least 1,296 codes (combination dial) or 120 arrangements (route and word locks) to choose from;
- a wrong answer trips the alarm and a backup puzzle takes the door's place; revealing an answer earns the fragment but marks the heist assisted; three attempts at the final lock;
- stage attempts earn ordinary XP, and opening the vault adds a flat bonus. A practice heist can be played at any time for half XP.

The week's puzzles and lock are stored the first time you open the heist, so updates cannot change a heist in progress.

### Your progress

A Progress screen with a level ring, personal bests, accuracy by category and tier as small multiples, solving times kept apart from accuracy, the families you practise most, and a badge per achievement. The **practice profile** is a radar chart of your first attempts per category: this week, this month or all time, each against the period before (or your first 30 days). You can step back through the last 12 weeks and months, categories you have not played are marked as blind spots, and the same numbers are in a table for screen readers. Home looks back on each finished week and month.

**Review deck.** A puzzle you miss on the first attempt comes back after 1, 3, 7 and 14 days, as a new puzzle of the same kind, so you practise the skill rather than remember the answer. Pass the last step and it counts as mastered. It holds up to 60 kinds of puzzle and can be switched off.

**Backup and restore.** Settings → Data saves everything to one JSON file and reads it back. A backup is checked and cleaned before anything is replaced, you see what is in it first, and backups made by older versions work. A reminder after 30 days is optional.

### Playing with others

Everything travels inside the link; there is no server.

- **Share a puzzle** as a link that opens the very same puzzle.
- **Challenge a friend** with up to five puzzles and compare results. Your results are in the link; a name is optional and is only what you type.
- **Share cards.** The daily, a heist, a finished session or a challenge, as a picture or as text. A card never shows an answer.

Links are treated as untrusted: they have a length limit, only known puzzle families and versions are accepted, and a damaged link says so.

### Settings

Sound (ten short tones made by the browser, off by default) and vibration, text size, high contrast, reduced motion, colour palettes that are safe for red-green or blue-yellow colour vision, a parchment style for the mysteries, and a short tour that can be taken again at any time. Press `?` on any screen for the keyboard shortcuts that work there.

**Difficulty tiers:** Initiate, Analyst, Investigator, Mastermind. Each tier changes rule count, number of distractors, depth of the deduction chain, grid size and exposure time, calibrated per family.

### Murder Mysteries

| #   | Case                     | Setting                                                         | Format                         |
| --- | ------------------------ | --------------------------------------------------------------- | ------------------------------ |
| 1   | The Keeper of Gull Rock  | a tidal-island lighthouse museum and a rising sea               | whodunit                       |
| 2   | The Silent Auction       | a gallery charity gala and an office door that logs every code  | whodunit                       |
| 3   | Cue Thirty-Four          | a theatre dress rehearsal and a falling counterweight           | whodunit                       |
| 4   | Death Under the Perseids | a mountain observatory during a meteor shower                   | whodunit                       |
| 5   | The Northern Star        | an overnight sleeper train with a locked connecting door        | whodunit                       |
| 6   | The Victoria House       | a tropical glasshouse and a thermometer that noticed every door | whodunit                       |
| 7   | Tracks in the Snow       | a snowbound alpine chalet and a sauna hut across the yard       | whodunit (footprints)          |
| 8   | The Long Think           | an international chess open and a twenty-three-minute move      | prove it (the killer is known) |
| 9   | Dead Air                 | a local radio station and a pre-recorded interview              | two culprits                   |
| 10  | The Lost Hour            | an overnight crossing on the night the clocks go back           | accident or murder?            |
| 11  | The Night Shift          | a hospital ward, a locked drug cabinet and an infusion pump     | howdunit                       |

**Investigation.** Interview suspects, inspect evidence, and pin items to the board. Pair a statement with a piece of evidence to test whether they contradict each other — a confirmed contradiction gets a red tag, a lie about something else gets a "not the murder" marker. Not every lie is a confession: the red herrings are deliberate.

Also:

- **Present evidence** to a suspect to unlock what they did not volunteer; some evidence only turns up once someone mentions it.
- A **means / motive / opportunity notebook** that fills itself from what you have found, and never shows you anything you have not.
- A **floor plan** for the cases that turn on where people were, placing people by evidence (filled markers) and by their own claims (hollow ones).
- A **timeline** rail that keeps undiscovered entries as locked placeholders and marks the crossing of midnight.

Then accuse: name the culprit (or culprits, or nobody), the method and your key evidence.

**Scoring.** Your first accusation in each case is recorded separately from replays. You can replay a case, or give up and read the full solution.

## Architecture

```
src/
  engine/              pure TypeScript, no React
    rng.ts             seeded PRNG (mulberry32 + cyrb53 hash)
    types.ts           Puzzle, Visual, Interaction, Answer, Explanation …
    generator.ts       generator contract + shared choice builder
    registry.ts        buildPuzzle / regeneratePuzzle / generatePuzzle (bounded retries)
    validation.ts      shared validator every puzzle must pass
    answers.ts         answer checking, free-text normalisation and matching
    diversity.ts       fingerprints, bounded history, novelty scoring
    visual/            attribute + rule engine for visual puzzles
    logic/             CSP solver (solution counting + narrated deduction)
    spatial/           polyominoes, cube nets and folding
    content/           authored riddles, lateral cases, word lists
    grids/             solvers, second checkers and wording for the logic grids
    generators/        the 84 generator families, by category
    heist/             the Vault Heist's final locks (combination, route, word)
  mysteries/           case data, types, the formal case verifier and its report
  state/               storage wrapper, progression, persisted collections, daily set, heist, review deck, links, backup
  ui/                  React screens, puzzle player, inputs, SVG renderers
    art/               original SVG illustrations (case covers, badges, category art)
    mysteries/         the case screens: board, notebook, floor plan, accusation
  styles/              design tokens, then one stylesheet per area
build/sw-template.js   service worker template (vite.config.ts fills in the file list)
scripts/verify-case.mjs  the npm run verify:case command
```

### How a puzzle is made and checked

1. **Seeding.** A puzzle is a pure function of `(generator, version, difficulty, seed)`. The RNG is seeded from the generator, difficulty and seed, so the same reference always rebuilds the same puzzle. A reference from a different generator version is refused rather than rebuilt differently.
2. **Generation.** `generate()` builds a candidate. It throws `RejectCandidate` when the candidate is unsound: for example, more than one rule fits, a distractor is also correct, or a clue set does not pin down a unique solution.
3. **Generator check.** Each generator's own `verify()` re-derives the answer independently:
   - Logic puzzles go through the CSP solver, which counts solutions and must find exactly one.
   - Visual puzzles use rule-hypothesis enumeration: every rule that fits the shown cells must predict the same answer.
   - Truth-teller and implication puzzles are checked exhaustively over all assignments.
   - Cube nets are checked by folding.
   - Matchstick equations enumerate every possible single move.
   - Grid classics (sudoku, skyscrapers, KenKen, kakuro, nonograms, magic squares) are re-solved by an exhaustive or constraint solver that must find exactly one solution.
   - Slitherlink, Nurikabe, Hashi, Star Battle, pipes and Minesweeper are worked out with certain steps only, which gives the tier (the hardest technique needed) and the explanation in words. For the four logic grids a second, differently written method counts the solutions and must find exactly one.
   - Chance puzzles are checked by enumerating the whole sample space. The strategy games are solved over the whole game tree and checked a second way, for example against the theory of Nim or by trying every split of the coins.
   - Syllogisms are checked with a second theory that never enumerates models; cube and block puzzles by a second fold and by brute force over stacks; hidden shapes by turning the target in screen coordinates.
   - Cipher, word-ladder and word-square puzzles are re-derived against the word list.
4. **Shared check.** `validatePuzzle()` then enforces the general contract:
   - exactly one correct option, and a reason for every distractor;
   - hints that don't leak the answer;
   - an explanation that names the answer;
   - JSON-serialisable output.
5. **Bounded retries.** Generation retries with fresh seeds, up to 80 attempts per generator and a 4-second hard limit. It never loops forever.

### Anti-repetition and memory

- **Fingerprints.** Each puzzle carries a fingerprint: a structural key (the rule combination), feature tokens and an exact-detail key.
- **History.** A bounded history of recent fingerprints (40 per category, 220 in total) penalises exact repeats, recently seen structures and overused features. Selection prefers under-used combinations.
- **Reset.** You can reset this history from History or Settings.
- **Storage.** Only puzzle references and seeds are stored, never puzzle bodies. Everything persisted is bounded: 100 recent puzzles, 100 saved, 30 sessions, 60 daily records and 20 accusations per case, 60 review items, 20 challenges, and 62 days plus 12 weeks and 12 months of practice counts. A long session stays in the tens of kilobytes.
- **Generation and storage failures.** Puzzles are generated one at a time, with one prefetched. Storage writes go through a defensive wrapper:
  - if writes fail, it falls back to memory;
  - when the quota is hit, it trims the larger lists and retries;
  - corrupted data is sanitised on load.

### Accessibility

- Shading is always encoded twice, as a pattern and a colour, and no state is shown by colour alone: selected, correct, wrong, locked and alarmed all differ in shape, border style or wording too.
- Every interaction works from the keyboard, including the grids, the loops, bridges and star boards, the cipher bench, the investigation board and the heist's locks. Grids use roving focus with arrow keys, Home and End.
- Screen-reader labels describe the visuals and options; charts also publish their numbers as a table.
- No screen scrolls sideways at 390 px, and touch targets are at least 40 px, with two exceptions: the cells of large nonograms shrink to fit the phone (a "Bigger cells" button switches to 40 px cells that scroll in their own box), and the cipher bench's letter boxes are 28 px wide so that a word stays on one line.
- Screen and control animations are 400 ms or less. A few one-off moments (a completed day, a verdict stamp, the illusion rulers, the vault opening) take up to 1.2 s, and the Home dial turns slowly in the background. All of it stops under reduced motion.
- Optional settings: larger text (checked at 390 px), high contrast, reduced motion (which follows the system setting by default), a colour palette for red-green or blue-yellow colour vision, and longer memorisation time.

## Testing

```bash
npm test                      # all unit, generator and UI tests (Vitest)
npm run typecheck             # tsc -b
MV_SEEDS=200 npm test         # generator sweep with 200 seeds per generator per difficulty
VARIETY=1 npm test -- variety # variety report: yield, distinct puzzles, structures, p95 time per generator
PROBE=logic npm test -- probe # rejection-rate report for generators whose id starts with "logic"
npm run verify:case -- all    # verify every mystery case and print a report (one id also works)
```

`npm run verify:case` prints, for the chosen case: the verifier's verdict and any problems, the murder window, each suspect's means, access, verified whereabouts and unaccounted time, the candidates the evidence leaves against the expected answer, which methods survive the evidence, how many statements and items are unlocked by others, each elimination and whether the evidence it cites really excludes that suspect, and every contradiction with whether it holds. It exits non-zero if any case fails.

What the suites cover:

- **Generators** (`src/engine/__tests__/gen.*.test.ts`). Every generator is run at every difficulty over many seeds; the default is 40, and `MV_SEEDS` raises it. Each accepted puzzle must:
  - pass the shared validator;
  - accept its correct response and reject a wrong one;
  - have exactly one correct option;
  - rebuild identically from its reference.

  Generators must also stay productive and varied.

- **Independent checks** (`src/engine/__tests__/independent/`): since Phase 1, families are solved a second time from nothing but what the player sees, with a method that shares no code with the generator, and for the newer ones every sentence of the explanation is checked against that solution. `fixtures/` holds puzzles worked by hand, with the working in the comments.
- **Core** (`core.test.ts`):
  - RNG reproducibility;
  - free-text matching;
  - the CSP solver;
  - cube nets: exactly the 11 nets and 24 views;
  - matchstick moves;
  - sequence rules and figure counting;
  - visual rule inference;
  - integrity of the authored content;
  - surface-cue checks: the correct written option must not be systematically the longest, and matchstick options include true equations that can't be reached in one move.
- **Diversity** (`diversity.test.ts`): history bounds and novelty scoring.
- **Mysteries** (`src/mysteries/mysteries.test.ts`, `report.test.ts`): each case passes the formal verifier, which checks that:
  - the evidence leaves exactly the suspects the case's format expects — one culprit, two, or nobody at all;
  - every listed contradiction really holds between a statement's structured claim and a piece of evidence;
  - each elimination cites the evidence that excludes the suspect;
  - every expected culprit is caught in a lie by the evidence;
  - every statement and piece of evidence can actually be reached through the unlock chain (an unlock cycle fails);
  - where evidence rules methods in or out, exactly the true method survives;
  - a "prove it" culprit's own alibi covers the whole window and is broken by the key evidence;
  - floor plans name real rooms and cover every place mentioned in a fact or claim.
- **Visual regression** (`src/ui/render/visuals.snapshot.test.tsx`): every visual kind and block type is rendered from fixed fixtures at two sizes and compared with stored SVG snapshots, so a refactor cannot silently change a diagram.
- **Keyboard** (`src/ui/keyboard.test.tsx`): one puzzle of every interaction type is answered and submitted using key events only, checking as it goes that every enabled control is reachable — a native control, tabindex 0, or a correct roving-focus set. It also walks Settings, the practice-profile chart and a whole mystery by keyboard.
- **The Vault Heist** (`src/state/heistPlay.test.ts`, `src/ui/screens/Heist.test.tsx`): the plan's rules and determinism, the lock rules over 200 weeks with an independent checker, the rewards and achievements, an `xpFor` snapshot proving existing modes are unchanged, and a fixture heist played from the landing page to the opened vault by keyboard for each lock type.
- **State** (`src/state/state.test.ts`):
  - XP and levels;
  - first attempts kept separate from replays and practice;
  - skip and reveal semantics;
  - adaptive promotion and demotion;
  - daily streaks and the deterministic daily set;
  - sanitisers and bounded memory;
  - storage failure handling: corrupt JSON, quota errors with retry, unserialisable values.
- **UI** (`src/ui/ui.test.tsx`, run in jsdom):
  - answering correctly and incorrectly, and seeing the explanation;
  - progressive hints and the reveal confirmation;
  - typed answers, self-comparison and the multiple-choice fallback;
  - the memorise phase;
  - home and navigation, and starting a session;
  - a full mystery accusation flow, with the first result kept separate;
  - the screen error boundary;
  - the redesign itself (`redesign.test.tsx`, `Screens6d.test.tsx`, `CaseScreen.test.tsx`, `Phase7.test.tsx`): navigation and its menus, hint cards, outcome states, Home, the session summary, the achievement badges, History's filters and its "unavailable after an update" state, Settings' confirmation dialogs, the investigation board, the notebook, the floor plan and every case format.

## Known limitations

- **Lateral thinking and classic riddles draw on finite authored sets.** There are 51 lateral scenarios plus two parametric families, and 94 classic riddles, alongside generated word and number riddles. They are dealt from shuffled decks. The anti-repetition history keeps repeats apart, but these categories will recycle sooner than the generated ones.
- **Free-text answers are matched heuristically.** Matching uses normalisation, light stemming, small edit distances and negation checks against explicit accepted answers. When an answer isn't recognised, the game shows the accepted answers and lets you compare your own wording. Answers you count yourself are marked self-assessed. Open lateral explanations are always self-assessed against key points.
- **Difficulty and adaptivity are design heuristics, not psychometric calibration.**
  - Tiers are set by generator parameters.
  - Adaptive play promotes when your average over the last six first attempts is at least 0.78, with at least five attempts.
  - It demotes when that average is 0.3 or below.
- **Daily-challenge consistency.** The set is the same for everyone on the same version of the game. Once you have opened a day, its five puzzles are stored and stay put; a later generator change can only affect days you have not opened. Older saved puzzles from a changed generator are shown as unavailable rather than silently altered.
- **Three easy tiers repeat quickly.** In 300 puzzles, Initiate-tier counting figures give only 7 different puzzles, shape assembly 22 and classic riddles 34. The anti-repetition history spreads them out, but it cannot add more.
- **The mysteries are a finite campaign by design.** Eleven cases, hand-written and verified; they do not regenerate.
- **A heist's backup puzzles can reuse a door's own generator.** Backups are drawn first from generators the week uses nowhere else; where a category has none left at that tier, the backup comes from the door's own generator with a different seed (about 9% of backups).
