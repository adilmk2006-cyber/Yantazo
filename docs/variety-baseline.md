# Variety baseline (Phase 2, before Phase 4 expansion)

Generated with `VARIETY=1 VARIETY_OUT=docs/variety-baseline.md npx vitest run src/engine/__tests__/variety.test.ts` (300 valid puzzles per generator and tier). "Distinct puzzles" counts distinct fingerprints (structure + features + detail), so reshuffled options of the same puzzle are not counted twice; the number in brackets counts distinct visible content. Summary: 72 of 136 generator-tiers meet both A5 thresholds (≥ 40 distinct puzzles and ≥ 4 distinct structures). Weakest: spatial.folding (32 distinct per tier), riddle.squares d1 (7), riddle.classic (19–38), riddle.whatami (23–39), spatial.assembly d1 (22); most families have 1–3 structures per tier and a single title and prompt. Long-session simulation (200 mixed puzzles, two seeds): 0 repeats within 100 puzzles, longest same-structure run below 3.

| generator | tier | yield % | distinct puzzles (content) | distinct structures | top-3 structures share | distinct titles | distinct prompts | p95 ms | rejection reasons (top 3) |
|---|---|---|---|---|---|---|---|---|---|
| visual.matrix | 1 | 99 | 300/300 (300) | 22 | 36% | 1 | 1 | 0.4 | 1× ambiguous size; 1× ambiguous count; 1× ambiguous innerShade |
| visual.matrix | 2 | 86 | 300/300 (300) | 103 | 12% | 1 | 1 | 0.4 | 31× too shallow; 7× ambiguous shade; 5× ambiguous size |
| visual.matrix | 3 | 79 | 300/300 (300) | 164 | 7% | 1 | 1 | 0.5 | 56× not complex enough; 15× ambiguous shade; 8× ambiguous innerShade |
| visual.matrix | 4 | 85 | 300/300 (300) | 134 | 8% | 1 | 1 | 0.4 | 28× not complex enough; 16× ambiguous shade; 6× ambiguous size |
| visual.analogy | 1 | 72 | 300/300 (300) | 18 | 54% | 1 | 1 | 1.3 | 43× no op; 35× transform not applicable; 18× ambiguous analogy |
| visual.analogy | 2 | 75 | 300/300 (300) | 9 | 60% | 1 | 1 | 1.4 | 37× not enough distractors; 29× transform not applicable; 29× no op |
| visual.analogy | 3 | 72 | 300/300 (300) | 37 | 19% | 1 | 1 | 1.8 | 61× transform not applicable; 31× no op; 26× not enough distractors |
| visual.analogy | 4 | 67 | 300/300 (300) | 96 | 9% | 1 | 1 | 2.3 | 101× transform not applicable; 47× no op |
| visual.sequence | 1 | 100 | 299/300 (300) | 9 | 55% | 1 | 1 | 0.3 | — |
| visual.sequence | 2 | 81 | 300/300 (300) | 59 | 17% | 1 | 1 | 0.2 | 70× prefer mixed rule kinds |
| visual.sequence | 3 | 85 | 300/300 (300) | 169 | 6% | 2 | 2 | 0.3 | 54× prefer mixed rule kinds |
| visual.sequence | 4 | 91 | 300/300 (300) | 133 | 9% | 2 | 2 | 0.2 | 30× prefer mixed rule kinds |
| visual.oddone | 1 | 72 | 300/300 (300) | 3 | 100% | 1 | 1 | 9.4 | 23× property has-triangle also singles out a panel; 20× property has-square also singles out a panel; 14× duplicate panels |
| visual.oddone | 2 | 70 | 300/300 (300) | 5 | 73% | 1 | 1 | 10.7 | 21× property has-square also singles out a panel; 13× property shade-# also singles out a panel; 12× change kept symmetry |
| visual.oddone | 3 | 89 | 300/300 (300) | 4 | 79% | 1 | 1 | 6.6 | 7× property has-pentagon also singles out a panel; 6× duplicate panels; 5× property has-square also singles out a panel |
| visual.oddone | 4 | 89 | 300/300 (300) | 4 | 79% | 1 | 1 | 6.5 | 7× duplicate panels; 6× property has-square also singles out a panel; 5× property has-pentagon also singles out a panel |
| fluid.transform | 1 | 100 | 300/300 (300) | 6 | 65% | 1 | 1 | 0.1 | — |
| fluid.transform | 2 | 93 | 300/300 (300) | 14 | 32% | 1 | 1 | 1 | 15× rule reducible to fewer steps; 5× could not build examples; 2× ambiguous rule |
| fluid.transform | 3 | 93 | 300/300 (300) | 14 | 31% | 1 | 1 | 1.4 | 16× rule reducible to fewer steps; 5× could not build examples |
| fluid.transform | 4 | 81 | 300/300 (300) | 24 | 17% | 1 | 1 | 74.1 | 63× rule reducible to fewer steps; 5× ambiguous rule; 3× could not build examples |
| fluid.function | 1 | 98 | 300/300 (300) | 3 | 100% | 2 | 3 | 0.3 | 7× a hint states the numeric answer |
| fluid.function | 2 | 99 | 300/300 (300) | 7 | 53% | 2 | 3 | 0.2 | 3× a hint states the numeric answer; 1× trivial |
| fluid.function | 3 | 96 | 300/300 (300) | 10 | 40% | 2 | 3 | 0.2 | 11× a hint states the numeric answer; 1× ambiguous number rule |
| fluid.function | 4 | 98 | 300/300 (300) | 13 | 34% | 2 | 3 | 0.2 | 5× a hint states the numeric answer |
| fluid.classify | 1 | 100 | 300/300 (300) | 4 | 82% | 1 | 1 | 0.4 | — |
| fluid.classify | 2 | 65 | 300/300 (300) | 10 | 62% | 1 | 2 | 1.5 | 160× rule too lopsided |
| fluid.classify | 3 | 70 | 300/300 (300) | 24 | 34% | 1 | 2 | 1.5 | 128× rule too lopsided |
| fluid.classify | 4 | 81 | 300/300 (300) | 24 | 38% | 1 | 2 | 1.3 | 72× rule too lopsided |
| fluid.equations | 1 | 99 | 256/300 (300) | 1 | 100% | 1 | 1 | 0.1 | 4× a hint states the numeric answer |
| fluid.equations | 2 | 100 | 300/300 (300) | 1 | 100% | 1 | 1 | 0.4 | 1× a hint states the numeric answer |
| fluid.equations | 3 | 98 | 300/300 (300) | 1 | 100% | 1 | 1 | 0.5 | 6× a hint states the numeric answer |
| fluid.equations | 4 | 98 | 300/300 (300) | 1 | 100% | 1 | 1 | 4.9 | 6× a hint states the numeric answer |
| logic.order | 1 | 100 | 300/300 (300) | 64 | 34% | 4 | 300 | 0.7 | — |
| logic.order | 2 | 100 | 300/300 (300) | 162 | 8% | 4 | 300 | 1.5 | — |
| logic.order | 3 | 99 | 300/300 (300) | 195 | 8% | 4 | 300 | 2.9 | 3× no unique clue set |
| logic.order | 4 | 93 | 300/300 (300) | 162 | 9% | 4 | 300 | 11.3 | 16× no unique clue set; 8× too direct for Mastermind |
| logic.seating | 1 | 100 | 300/300 (300) | 17 | 57% | 1 | 300 | 0.5 | — |
| logic.seating | 2 | 100 | 300/300 (300) | 35 | 26% | 1 | 300 | 1.1 | — |
| logic.seating | 3 | 96 | 300/300 (300) | 64 | 17% | 1 | 300 | 3.5 | 14× no unique clue set |
| logic.seating | 4 | 83 | 300/300 (300) | 76 | 15% | 1 | 300 | 11 | 33× no unique clue set; 30× too direct for Mastermind |
| logic.schedule | 1 | 100 | 300/300 (300) | 58 | 22% | 1 | 299 | 0.5 | — |
| logic.schedule | 2 | 100 | 300/300 (300) | 140 | 9% | 1 | 300 | 0.7 | — |
| logic.schedule | 3 | 98 | 300/300 (300) | 135 | 10% | 1 | 300 | 1.4 | 5× no unique clue set |
| logic.schedule | 4 | 92 | 300/300 (300) | 118 | 10% | 1 | 300 | 2.4 | 19× no unique clue set; 7× too direct for Mastermind |
| logic.grid | 1 | 100 | 300/300 (300) | 2 | 100% | 1 | 300 | 0.7 | — |
| logic.grid | 2 | 97 | 300/300 (300) | 57 | 68% | 2 | 300 | 1.6 | 9× not solvable step by step |
| logic.grid | 3 | 97 | 300/300 (300) | 61 | 61% | 2 | 300 | 7.6 | 9× no unique clue set |
| logic.grid | 4 | 91 | 300/300 (300) | 75 | 50% | 2 | 300 | 65.9 | 28× no unique clue set; 2× solver budget exceeded |
| logic.truth | 1 | 86 | 300/300 (300) | 9 | 64% | 2 | 300 | 0.2 | 49× need a mix of liars and truth-tellers |
| logic.truth | 2 | 87 | 300/300 (300) | 29 | 56% | 2 | 300 | 0.2 | 45× need a mix of liars and truth-tellers |
| logic.truth | 3 | 92 | 300/300 (300) | 64 | 51% | 2 | 299 | 0.3 | 27× need a mix of liars and truth-tellers |
| logic.truth | 4 | 90 | 300/300 (300) | 85 | 50% | 2 | 300 | 0.3 | 35× need a mix of liars and truth-tellers |
| logic.implication | 1 | 100 | 300/300 (300) | 2 | 100% | 1 | 1 | 0.2 | — |
| logic.implication | 2 | 100 | 300/300 (300) | 9 | 36% | 1 | 1 | 0.2 | — |
| logic.implication | 3 | 100 | 300/300 (300) | 27 | 17% | 1 | 1 | 0.2 | — |
| logic.implication | 4 | 100 | 300/300 (300) | 96 | 8% | 1 | 1 | 0.3 | — |
| spatial.rotation | 1 | 81 | 108/300 (285) | 2 | 100% | 2 | 2 | 0.5 | 69× shape must be chiral and rotation-asymmetric |
| spatial.rotation | 2 | 53 | 258/300 (300) | 4 | 79% | 4 | 15 | 0.7 | 267× shape must be chiral and rotation-asymmetric |
| spatial.rotation | 3 | 88 | 287/300 (300) | 3 | 100% | 3 | 14 | 1.5 | 40× shape must be chiral and rotation-asymmetric |
| spatial.rotation | 4 | 81 | 288/300 (300) | 3 | 100% | 3 | 14 | 1.8 | 71× shape must be chiral and rotation-asymmetric |
| spatial.folding | 1 | 100 | 32/300 (252) | 2 | 100% | 1 | 1 | 0.1 | — |
| spatial.folding | 2 | 100 | 32/300 (242) | 2 | 100% | 1 | 1 | 0.1 | — |
| spatial.folding | 3 | 100 | 32/300 (292) | 3 | 100% | 1 | 1 | 0.2 | — |
| spatial.folding | 4 | 75 | 32/300 (285) | 3 | 100% | 1 | 1 | 0.2 | 99× not enough distractors |
| spatial.cube | 1 | 100 | 300/300 (300) | 1 | 100% | 1 | 8 | 0.1 | — |
| spatial.cube | 2 | 100 | 300/300 (300) | 2 | 100% | 2 | 9 | 0.2 | — |
| spatial.cube | 3 | 100 | 300/300 (300) | 1 | 100% | 1 | 1 | 0.1 | — |
| spatial.cube | 4 | 100 | 300/300 (300) | 1 | 100% | 1 | 1 | 0.1 | — |
| spatial.path | 1 | 93 | 276/300 (276) | 2 | 100% | 1 | 1 | 0.1 | 24× ends where it started |
| spatial.path | 2 | 98 | 298/300 (298) | 2 | 100% | 1 | 4 | 0.1 | 7× ends where it started |
| spatial.path | 3 | 96 | 300/300 (300) | 4 | 95% | 1 | 4 | 0.1 | 14× ends where it started |
| spatial.path | 4 | 95 | 300/300 (300) | 8 | 85% | 1 | 4 | 0.1 | 15× ends where it started |
| spatial.assembly | 1 | 100 | 22/300 (300) | 1 | 100% | 1 | 1 | 2.3 | — |
| spatial.assembly | 2 | 100 | 42/300 (300) | 1 | 100% | 1 | 1 | 2.3 | — |
| spatial.assembly | 3 | 100 | 128/300 (300) | 1 | 100% | 1 | 1 | 2.2 | — |
| spatial.assembly | 4 | 100 | 162/300 (300) | 1 | 100% | 1 | 1 | 2.1 | — |
| observation.recall | 1 | 100 | 278/300 (299) | 1 | 100% | 1 | 1 | 0 | — |
| observation.recall | 2 | 100 | 300/300 (300) | 1 | 100% | 1 | 1 | 0 | — |
| observation.recall | 3 | 100 | 300/300 (300) | 2 | 100% | 2 | 2 | 0 | — |
| observation.recall | 4 | 100 | 300/300 (300) | 2 | 100% | 2 | 2 | 0 | — |
| observation.location | 1 | 100 | 300/300 (300) | 2 | 100% | 2 | 37 | 0.1 | — |
| observation.location | 2 | 100 | 300/300 (300) | 2 | 100% | 2 | 37 | 0.1 | — |
| observation.location | 3 | 100 | 300/300 (300) | 2 | 100% | 2 | 37 | 0.1 | — |
| observation.location | 4 | 100 | 300/300 (300) | 2 | 100% | 2 | 37 | 0 | — |
| observation.difference | 1 | 100 | 300/300 (300) | 1 | 100% | 1 | 1 | 0.1 | — |
| observation.difference | 2 | 98 | 300/300 (300) | 1 | 100% | 1 | 1 | 0.1 | 7× diff count mismatch |
| observation.difference | 3 | 96 | 300/300 (300) | 1 | 100% | 1 | 1 | 0.1 | 14× diff count mismatch |
| observation.difference | 4 | 100 | 300/300 (300) | 1 | 100% | 1 | 1 | 0.1 | — |
| observation.change | 1 | 100 | 300/300 (300) | 3 | 100% | 1 | 1 | 0.1 | — |
| observation.change | 2 | 100 | 300/300 (300) | 3 | 100% | 1 | 1 | 0.1 | — |
| observation.change | 3 | 100 | 300/300 (300) | 5 | 72% | 1 | 1 | 0.1 | — |
| observation.change | 4 | 100 | 300/300 (300) | 5 | 71% | 1 | 1 | 0.1 | — |
| observation.properties | 1 | 100 | 300/300 (300) | 2 | 100% | 1 | 43 | 0.1 | — |
| observation.properties | 2 | 100 | 300/300 (300) | 2 | 100% | 1 | 45 | 0.1 | — |
| observation.properties | 3 | 93 | 300/300 (300) | 3 | 100% | 1 | 75 | 0.1 | 23× no right neighbour |
| observation.properties | 4 | 87 | 300/300 (300) | 1 | 100% | 1 | 36 | 0.1 | 46× no right neighbour |
| observation.records | 1 | 100 | 300/300 (300) | 2 | 100% | 1 | 1 | 0.1 | — |
| observation.records | 2 | 100 | 300/300 (300) | 2 | 100% | 1 | 1 | 0 | — |
| observation.records | 3 | 98 | 300/300 (300) | 2 | 100% | 1 | 1 | 0.1 | 5× no discrepancy created |
| observation.records | 4 | 97 | 300/300 (300) | 2 | 100% | 1 | 1 | 0.1 | 8× no discrepancy created |
| riddle.sequence | 1 | 100 | 148/300 (267) | 2 | 100% | 1 | 1 | 0.1 | — |
| riddle.sequence | 2 | 100 | 202/300 (293) | 5 | 64% | 1 | 1 | 0.1 | 1× ambiguous sequence |
| riddle.sequence | 3 | 99 | 230/300 (292) | 6 | 57% | 1 | 1 | 0.1 | 3× ambiguous sequence |
| riddle.sequence | 4 | 93 | 235/300 (296) | 18 | 25% | 2 | 2 | 9.8 | 19× terms out of range; 2× ambiguous sequence |
| riddle.numeric | 1 | 93 | 225/300 (292) | 5 | 75% | 1 | 225 | 0.1 | 16× a hint states the numeric answer; 6× template parameters failed |
| riddle.numeric | 2 | 98 | 205/300 (290) | 10 | 43% | 1 | 216 | 0 | 5× a hint states the numeric answer; 2× template parameters failed |
| riddle.numeric | 3 | 92 | 252/300 (298) | 16 | 28% | 1 | 264 | 0.1 | 18× template parameters failed; 9× a hint states the numeric answer |
| riddle.numeric | 4 | 92 | 235/300 (297) | 11 | 39% | 1 | 251 | 0.1 | 21× template parameters failed; 5× a hint states the numeric answer |
| riddle.matchsticks | 1 | 86 | 214/300 (300) | 3 | 100% | 1 | 1 | 1.9 | 50× not enough distractors |
| riddle.matchsticks | 2 | 81 | 116/300 (288) | 3 | 100% | 1 | 1 | 6 | 72× no single-move equation with strong distractors |
| riddle.matchsticks | 3 | 79 | 134/300 (297) | 3 | 100% | 1 | 1 | 13 | 78× no single-move equation with strong distractors |
| riddle.matchsticks | 4 | 89 | 253/300 (299) | 3 | 100% | 1 | 1 | 11.6 | 38× no single-move equation with strong distractors |
| riddle.squares | 1 | 100 | 7/300 (141) | 7 | 54% | 2 | 2 | 0.1 | — |
| riddle.squares | 2 | 95 | 60/300 (239) | 16 | 29% | 2 | 2 | 0.1 | 10× a hint states the numeric answer; 6× a missing cell would be invisible |
| riddle.squares | 3 | 87 | 128/300 (260) | 18 | 22% | 2 | 2 | 0.1 | 36× a missing cell would be invisible; 7× figure falls apart; 3× a hint states the numeric answer |
| riddle.squares | 4 | 73 | 172/300 (290) | 8 | 44% | 2 | 2 | 0.1 | 101× a missing cell would be invisible; 9× figure falls apart |
| riddle.whatami | 1 | 100 | 39/300 (298) | 1 | 100% | 1 | 1 | 0.1 | — |
| riddle.whatami | 2 | 100 | 38/300 (300) | 1 | 100% | 1 | 1 | 0 | — |
| riddle.whatami | 3 | 100 | 23/300 (299) | 2 | 100% | 1 | 1 | 0 | — |
| riddle.whatami | 4 | 100 | 23/300 (300) | 2 | 100% | 1 | 1 | 0.1 | — |
| riddle.letters | 1 | 97 | 300/300 (300) | 2 | 100% | 1 | 1 | 1.4 | 10× a hint reveals the answer "clue"; a hint reveals |
| riddle.letters | 2 | 97 | 300/300 (300) | 2 | 100% | 1 | 1 | 0.6 | 10× a hint reveals the answer "clue"; a hint reveals |
| riddle.letters | 3 | 100 | 300/300 (300) | 2 | 100% | 1 | 1 | 1 | — |
| riddle.letters | 4 | 100 | 300/300 (300) | 2 | 100% | 1 | 1 | 0.4 | — |
| riddle.anagram | 1 | 97 | 283/300 (300) | 5 | 65% | 1 | 5 | 0.2 | 9× another category word uses the same letters |
| riddle.anagram | 2 | 98 | 296/300 (300) | 10 | 47% | 1 | 5 | 0.2 | 5× another category word uses the same letters |
| riddle.anagram | 3 | 100 | 299/300 (300) | 5 | 68% | 1 | 5 | 0.2 | — |
| riddle.anagram | 4 | 97 | 299/300 (300) | 5 | 63% | 1 | 5 | 0.3 | 10× not enough options |
| riddle.classic | 1 | 100 | 19/300 (223) | 3 | 100% | 1 | 2 | 0.2 | — |
| riddle.classic | 2 | 100 | 38/300 (256) | 4 | 98% | 2 | 2 | 0.1 | — |
| riddle.classic | 3 | 100 | 44/300 (255) | 5 | 94% | 2 | 2 | 0.1 | — |
| riddle.classic | 4 | 100 | 26/300 (236) | 5 | 78% | 2 | 2 | 0 | — |
| lateral.scenario | 1 | 100 | 48/300 (258) | 16 | 46% | 2 | 20 | 0.1 | — |
| lateral.scenario | 2 | 100 | 72/300 (296) | 18 | 35% | 2 | 22 | 0.1 | — |
| lateral.scenario | 3 | 100 | 63/300 (231) | 18 | 34% | 2 | 43 | 0 | — |
| lateral.scenario | 4 | 100 | 44/300 (161) | 10 | 42% | 2 | 28 | 0 | — |
