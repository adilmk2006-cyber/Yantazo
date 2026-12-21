# MINDVAULT improvement programme — progress
Last updated: 2026-12-21 (Phase 3, W1)

## Phase 0 audit (written before any change)
1. `spatial.cube`: `foldNet()` rolls the cube on top of the paper, so the stamped faces are the print folded inward (mirror image of a real net). `verify()` reuses `foldNet`/`isValidView`, so it agrees with the bug → 1.1.
2. Self-consistent verifiers: `riddle.matchsticks` (`singleMoves`), `riddle.squares` (`countShapes`), `spatial.rotation`/`spatial.assembly` (`poly.ts`), `spatial.folding` (its own cell mapping), `logic.truth`/`logic.implication` (their own evaluators) all check answers with the generator's own helpers → 1.2.
3. Daily: `dailyRefs()` re-derives the set from the live generator list and versions, and `DailyRecord` keeps only `results` by index. A version bump or a new Endless generator can change today's set mid-day and attach old results to new puzzles → 1.4.
4. Daily: skipping all five puzzles marks the day "completed", extends the daily streak and can unlock daily achievements without one solve (question for the owner, below).
5. Free-text self-comparison: an unrecognised typed answer shows the accepted answers, and "My answer means the same" then counts as correct with full XP, streak and adaptive credit (only flagged as self-assessed). Question for the owner; XP rules are frozen.
6. Daily determinism also relies on `generatePuzzle` never hitting its 4 s hard limit; a very slow device could pick a different seed. Stored refs (1.4) remove the risk once a day is opened.
7. `PuzzlePlayer.isComplete` needs at least one selection for `multi`, and `wrongResponse()` for an empty `multi` answer equals the correct one: future "none of them" answers must be an explicit option.
8. Authored pools (`riddle.classic` ≈ 45, `lateral.scenario` 22 + 2 parametric) are drawn with plain `rng.pick`, not decks, so they repeat sooner than needed → F4/E9.
9. `sessionConfig` has one sessionStorage key and filters to `CATEGORIES`; the Wing needs its own key and list → F1.
10. `global.css` (2,665 lines) has colour variables but ad-hoc spacing, type sizes, radii and motion; the font stack starts with 'Inter'/'JetBrains Mono' (never loaded, only used if installed locally) → F6.
11. The "follow system" reduced-motion setting is read when settings change, not when the OS setting changes mid-session (minor).
12. `npm audit`: 3 dev-only advisories published since the last session — vite 7.3.7 (critical, dev server RCE when exposed to a network), ws 8.22 via jsdom (high), semver 6 (moderate). Nothing ships in the built game; fix in Phase 1 by updating dev dependencies only.
13. No generator uses `Math.random`/`Date.now` (only the `randomSeed()` fallback and history timestamps, outside generation).
14. Probe, 60 seeds per generator and tier: lowest yield 60% (`spatial.rotation` d2), slowest p95 candidate 55 ms (`fluid.transform` d4), no generic distractor reasons.
15. Cube views only use rotation-symmetric symbols, so in-plane face orientation is untested; E3 (arrows) will need it.
16. The original brief (with its section 12) is not stored in the repository; I follow the merged rules in A4.

## Baseline (Phase 0)
tests: 250 passed / 1 skipped (13 files, 1 skipped), typecheck: clean, build: ok (no warnings), build:single: ok, mindvault.html size: 783 KB (782,910 bytes)

## Phase status
- Phase 0: done — baseline and audit recorded.
- Phase 1: done — cube handedness fixed; 3 more bugs found and fixed by independent tests (squares, matchsticks, location hint); answer-key test; daily stability.
- Phase 2: done — Wing plumbing, interaction design, wording + decks, variety reporting, tokens + primitives.
- Phase 3: in progress — the Curiosity Wing (Tier A first). Done: W1.
- Phase 4: not started — Endless expansion.
- Phase 5: not started — practice-profile radar.
- Phase 5B: not started — Vault Heist.
- Phase 6: not started — visual redesign.
- Phase 7: not started — only on the owner's confirmation.
- Phase 8: not started — hardening and release.

## Item log (newest first)
- [done] W1 `wing.sudoku` (grids, `grid-entry`) — 4×4 at tier 1, 6×6 at tiers 2–4; variants classic / diagonal / even-cell (tiers 1–3) and killer-lite / even-cell (tier 4, on a diagonal grid 35% of the time); themes digits / letters / shapes (shapes are typed 1–N, with a spoken legend in the rules). Graded by technique with a human-style solver (`src/engine/grids/sudoku.ts`): tier 1 naked singles only; tier 2 needs hidden singles; tier 3 a pointing pair / box–line reduction or a naked pair; tier 4 a cage or even-cell deduction — and each tier is checked NOT solvable with the tier below. Verification: `verify()` re-solves with an independent bitmask brute force (`grids/sudokuCheck.ts`, reading order, no shared code); `independent/grids.test.ts` re-reads every puzzle from what the player sees (rules list, givens, boxes, marks, cage labels) with a third solver (column-major search) and its own singles propagator to re-grade the tier (mutation-checked: disabling the lower-tier check fails it); 5 hand-checked fixtures with written working in `fixtures/sudoku.test.ts` (naked singles; diagonal hidden single; cage deduction; even cells; 6×6 box geometry) plus conflict-aid and narration fixtures. Explanation: at least the first 6 steps and everything up to the last non-single step, routine singles summarised, long chains capped at 9 lines plus a counted summary naming the remaining deductions; "the remaining cells follow by singles" is only said when true (tested). `grid-entry` input (`src/ui/play/GridEntry.tsx`): one Tab stop with roving focus, arrows / Home / End, symbol keys, Backspace/Delete, N for notes, Ctrl+Z / Ctrl+Y, 44 px palette, Erase / Undo / Redo / Clear grid, a conflict aid that flags only rule breaks already on the board (on by default only when hints are on), a polite live region, cell labels like "Row 2, column 3, empty, must be even, cage 7"; the result view shows the player's grid (wrong or empty cells crossed and named) beside the solution. `numgrid` visual with its description in the engine; a convention test parses the drawn SVG. UI tests: keyboard-only play, pointer play, wrong answer + result view, screen-reader labels and announcements, variant and shape labels, notes / undo / redo / clear, conflicts on and off, reveal. The answer-key test fills the grid by keyboard from the solution picture. Variety (300 per tier): yield 100 / 100 / 98 / 100%, distinct 299 / 300 / 300 / 300, structures 6 / 9 / 11 / 11, p95 per candidate ≤ 81 ms; `generatePuzzle` p95 ≤ 167 ms (tier 3). Surface-cue test: not applicable (no options). Commit: see the next log line.
- [done] F6 tokens and primitives — `src/styles/tokens.css` (colour identity unchanged; spacing 4–64, type scale 0.75–3 rem, line heights, weights, system-only font stacks, radii 6/10/14/20/pill, three elevation recipes, z-index scale, motion 120/200/320 ms with one easing, breakpoints documented; old names kept as aliases) and `src/styles/components.css`; primitives in `src/ui/primitives`: Button, IconButton, Card, Panel, Badge, Chip, Tabs + TabPanel, Toggle, SegmentedControl, Dialog (focus trap, Esc, focus return), ToastRegion, ProgressBar, EmptyState, Tooltip (keyboard). Tests: loading/busy, icon names, tabs roving focus, switch text state, radio-group arrows, dialog trap/Esc/return, progress values, chips/badges text, tooltip focus/Esc. Existing screens keep their styles until Phase 6; the Wing's empty state already uses EmptyState.
- [done] F5 variety reporting — `src/engine/__tests__/variety.test.ts` (+ `variety-lib.ts`): `VARIETY=1` prints yield, distinct puzzles (fingerprints; content in brackets), distinct structures, top-3 structure share, distinct titles and prompts, p95 ms and top rejection reasons per generator and tier (`VARIETY_N`, `VARIETY_ONLY`, `VARIETY_OUT`). The long-session simulation (200 mixed puzzles through the real `generatePuzzle` + history, two seeds) runs in every test pass and fails on any repeat within 100 puzzles or a structure three times in a row; it passes. Baseline saved in `docs/variety-baseline.md`: 72 of 136 generator-tiers meet both A5 thresholds; weakest are spatial.folding (32 distinct per tier), riddle.squares d1 (7), riddle.classic (19–38), riddle.whatami (23–39), spatial.assembly d1 (22).
- [done] F4 wording and decks — `src/engine/wording.ts`: `wording(rng)` (a fork, so phrasing never shifts puzzle content) and `variant(rng, list)`; generators declare their own TITLES / PROMPTS / THEMES. Decks: `GeneratorDef.deck` (pool, version, size per tier), deck seeds `deck:<pool>.d<tier>:<index>:<rand>` parsed by `buildPuzzle` into `ctx.deck`, `generatePuzzle({ decks })` deals one candidate per draw; the game context persists only `{ seed, position, version, size }` per pool (sanitised, at most 40 pools) and clears it with "reset history" or a full reset. First user: `riddle.classic` (no version bump: seeds without a deck prefix take the original path, tested). Tests: wording fork independence, full pass without repeats, reshuffle, version/size change, seed parsing, sanitiser, replay of deck seeds, provider in the game context.
- [done] F2/F3 design — `docs/INTERACTIONS.md` fixes the shapes, checking rules and keyboard/pointer/screen-reader contract of `grid-entry`, `grid-shade`, `grid-rotate`, `mapping`, `expression`, `moves`, `groups` and `game-play`, and the 25 new visual kinds. Each is built with its first family (no pipes family is planned, so `grid-rotate` stays design-only).
- [done] F1 Curiosity Wing plumbing — categories `grids`, `chance`, `codes`, `curios`, `games` (`WING_CATEGORIES`, `ALL_CATEGORIES`; `CATEGORIES` stays the 7 Endless ones); profiles and stores loop over `ALL_CATEGORIES` (old-profile test); separate session-storage keys per section; routes `#/curiosities` and `#/curiosities/play` (setup reuses EndlessSetup with `section="wing"`, play reuses EndlessSession); nav item and Home entrance appear only once a room has a family (UI test); 5 icons; room accents gold/coral/lilac/mint/sky, all ≥ 7.8:1 on every panel surface (contrast test reads the stylesheet); achievements Curious Mind and Grand Tour (need all five rooms, so they become earnable once every room exists); Wing attempts recorded as `mode: 'wing'` (XP rules untouched). `gen.<room>.test.ts` files are added with each room's first family, since `runCategorySuite` requires at least one generator.
- [done] dev dependencies — `npm audit fix` (package-lock only): vite 7.3.7→7.3.8, ws 8.22→8.23.4, semver 6.3.1→6.3.2; `npm audit` now reports 0 vulnerabilities (audit item 12).
- [done] 1.4 daily stability — `DailyRecord` stores the day's five refs when first opened (sanitiser accepts old records without them; `refs` and `retired` validated); a stored ref that no longer rebuilds is shown as "Retired by an update" and does not count, and the day completes without it (`dailyComplete`). `dailyRefs` now uses the frozen `DAILY_POOL_EPOCHS` (one epoch from 2000-01-01 with the 34 current Endless generators) and gives each slot its own generator choice and seed list (`daily<date>s<slot>k<n>`), so a new generator, a version bump or a behaviour change in one generator cannot move another slot. Tests: `src/state/daily.test.ts` (same date across simulated updates, epochs, version bumps, contained behaviour change, old/malformed records, completion rule) and a UI test that completes a day with one retired puzzle. Note: today's set changes once, with this update, for anyone who opened the daily before it (their results stay attached by position).
- [done] 1.3 end-to-end answer key — `src/ui/answerkey.test.tsx` plays one puzzle per generator and per interaction type (plus the multiple-choice fallback of every text/number puzzle) through the real PuzzlePlayer, picks the answer by what is rendered and expects "Correct!". Choice answers are located by: drawing equal to the answer picture (13 families), text or drawing name named in the explanation (15), and for `spatial.assembly` only by the engine option's own drawing (its geometry is proven in 1.2 instead). Cube options are also read face by face from the SVG and checked against the explanation sentence; swapping the renderer's left/right faces makes this test (and the 1.2 renderer test) fail.
- [done] 1.2 convention audit — independent tests in `src/engine/__tests__/independent/` and `src/ui/render/conventions.test.tsx` (each re-reads the puzzle as the player sees it and re-solves it with separately written code). Results:
  - spatial.path: checked, no issue (re-walked from the instruction text; arrow drawn N/E/S/W for facing 0–3).
  - spatial.rotation + poly.ts: checked, no issue (independent rotate/flip; rotateCW is clockwise on screen, mirrorH is left↔right, "flip top↔bottom" is vertical; analogies have one fitting move).
  - spatial.folding: checked, no issue (arrows point the way the fold text says and cross the fold line; a geometric unfold of the drawn holes matches exactly one option; no hole on a fold line).
  - spatial.assembly: checked, no issue (exactly one piece fits by turning only; board is the full rectangle).
  - visual.* glyphs: checked, no issue (rot is clockwise in 45° steps from "up"; mirror applies before rotating; rotate/mirror/flipFigure move the drawing as named; stripes keep one screen angle; every shape's period/achiral entry matches its drawn outline).
  - observation.location: bug found → fixed, v1→v2 (hint 1 called the middle row of 3×3/5×5 grids "the bottom half") — commit 564798f.
  - riddle.matchsticks: bug found → fixed, v2→v3 (moves inside one character were never searched, so some puzzles had a second fix and some "needs two moves" reasons were wrong); rendered sticks match DIGIT_SEGMENTS — commit 06ef461.
  - riddle.squares: bug found → fixed, v1→v2 (a missing cell boxed in by other cells is invisible in the drawing but was removed from the count: 21 of ~200 sampled tier-3/4 answers disagreed with the picture; verify() now counts from drawn lines) — commit 5e3da55.
  - logic.truth / logic.implication: checked, no issue (statements and premises parsed from the text, every case brute-forced).
  - Each failing test was seen failing on the old code before its fix.
- [done] 1.1 spatial.cube handedness — foldNet now rolls with screen y flipped; spatial.cube v1→v2. Independent 3D fold test (cubefold.test.ts, 6,720 view checks over all 56 fixed nets + the hand-checked fixture + 120+ generated puzzles) fails on the old code (3 of 4 tests) and passes on the fix — commit a080658
- [done] phase0.baseline — numbers and audit recorded

## Checkpoint reports (newest first)

```
PHASE 2 CHECKPOINT
Branch: improve/phase-2-foundations   Commits: 217914c a3788f2 3a06648 d620b31 5def2f4 + this one
npm test:            351/353, 2 skipped, 0 failed
MV_SEEDS=200 sweep:  pass (351/353, 2 skipped: probe and the VARIETY report)
npm run typecheck:   clean
npm run build:       ok (no warnings)
npm run build:single: ok, mindvault.html = 803 KB (works from file:// with network blocked)
New/changed generators: riddle.classic dealt from per-tier decks (no output change for existing seeds)
Version bumps: none
Storage changes: profile categories for the 5 Wing rooms — sanitizeProfile — old-profile test; decks {seed, position, version, size} per pool — sanitizeDecks — tests
Dropped or deferred: grid-rotate stays design-only (no pipes family is planned)
Variety baseline: docs/variety-baseline.md — 72 of 136 generator-tiers meet both A5 thresholds; long-session simulation passes
Open questions for the owner: unchanged (see below)
```

```
PHASE 1 CHECKPOINT
Branch: improve/phase-1-correctness   Commits: 77efa3a a080658 5e3da55 06ef461 564798f ea504a4 10aa190 f425389 + this one
npm test:            326/327, 1 skipped, 0 failed
MV_SEEDS=200 sweep:  pass (326/327, 1 skipped)
npm run typecheck:   clean
npm run build:       ok (no warnings)
npm run build:single: ok, mindvault.html = 786 KB (works from file:// with network blocked)
New/changed generators: spatial.cube (fold handedness), riddle.squares (invisible holes rejected), riddle.matchsticks (in-character moves), observation.location (middle-row hint)
Version bumps: spatial.cube v1→v2, riddle.squares v1→v2, riddle.matchsticks v2→v3, observation.location v1→v2 (all bug fixes)
Storage changes: DailyRecord gains optional refs and retired — sanitizeDaily accepts old records — daily.test.ts + UI test
Dropped or deferred: none
Open questions for the owner: see below
```

## Known issues / decisions waiting for the owner
- W1 decision — no 4×4 at tier 2: an exhaustive check (all 41,400 uniquely solvable given-sets of two representative 4×4 grids) shows every classic 4×4 falls to naked singles, so a 4×4 can never need the tier-2 technique. Tier 2 is 6×6 only; the programme's "4×4 at tiers 1–2" yields to "grade by technique".
- W1 decision — no classic grid at tier 3: 0 of 150 classic 6×6 attempts needed a pair technique (2 of 300 minimal unique classic grids do), so tier 3 deals diagonal and even-cell grids in equal shares. A small bank of classic tier-3 grids with symmetry transforms could add them later.
- Daily completion by skipping (audit 4): should a day count as "completed" (streak, achievements) if every puzzle was skipped? Currently yes. I have not changed it.
- Self-assessed text answers (audit 5): they currently earn full XP, streak and adaptive credit. Changing that would change XP/adaptive behaviour, so I have left it.
- The brief's section 12 is not in the repository (audit 16). If it adds rules beyond A4, please add the brief under `docs/`.
