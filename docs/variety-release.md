| generator | tier | yield % | distinct puzzles (content) | distinct structures | top-3 structures share | distinct titles | distinct prompts | p95 ms | rejection reasons (top 3) |
|---|---|---|---|---|---|---|---|---|---|
| visual.matrix | 1 | 99 | 300/300 (300) | 22 | 36% | 3 | 2 | 0.4 | 1× ambiguous size; 1× ambiguous count; 1× ambiguous innerShade |
| visual.matrix | 2 | 86 | 300/300 (300) | 103 | 12% | 3 | 2 | 0.4 | 31× too shallow; 7× ambiguous shade; 5× ambiguous size |
| visual.matrix | 3 | 79 | 300/300 (300) | 164 | 7% | 3 | 2 | 0.4 | 56× not complex enough; 15× ambiguous shade; 8× ambiguous innerShade |
| visual.matrix | 4 | 85 | 300/300 (300) | 134 | 8% | 3 | 2 | 0.4 | 28× not complex enough; 16× ambiguous shade; 6× ambiguous size |
| visual.analogy | 1 | 72 | 300/300 (300) | 18 | 54% | 3 | 2 | 1.2 | 43× no op; 35× transform not applicable; 18× ambiguous analogy |
| visual.analogy | 2 | 75 | 300/300 (300) | 9 | 60% | 3 | 2 | 1.1 | 37× not enough distractors; 29× transform not applicable; 29× no op |
| visual.analogy | 3 | 72 | 300/300 (300) | 37 | 19% | 3 | 2 | 1.5 | 61× transform not applicable; 31× no op; 26× not enough distractors |
| visual.analogy | 4 | 67 | 300/300 (300) | 96 | 9% | 3 | 2 | 1.6 | 101× transform not applicable; 47× no op |
| visual.sequence | 1 | 100 | 299/300 (300) | 20 | 31% | 3 | 3 | 0.4 | — |
| visual.sequence | 2 | 91 | 300/300 (300) | 59 | 32% | 3 | 3 | 0.3 | 29× prefer mixed rule kinds |
| visual.sequence | 3 | 82 | 300/300 (300) | 130 | 24% | 6 | 6 | 0.3 | 21× prefer mixed rule kinds; 17× ambiguous shade; 13× no kinds for shape |
| visual.sequence | 4 | 90 | 300/300 (300) | 168 | 8% | 6 | 6 | 0.3 | 13× no kinds for shape; 6× ambiguous shade; 6× prefer mixed rule kinds |
| visual.embedded | 1 | 100 | 191/300 (300) | 6 | 92% | 3 | 3 | 2.7 | — |
| visual.embedded | 2 | 91 | 262/300 (300) | 9 | 86% | 3 | 3 | 2.4 | 28× prefer shapes with a mirror image |
| visual.embedded | 3 | 99 | 299/300 (300) | 27 | 42% | 3 | 3 | 2.3 | 2× prefer shapes with a mirror image |
| visual.embedded | 4 | 95 | 299/300 (300) | 51 | 28% | 3 | 6 | 3.9 | 9× prefer shapes with a mirror image; 7× target does not fit |
| visual.oddone | 1 | 86 | 300/300 (300) | 7 | 59% | 3 | 3 | 9.9 | 11× duplicate panels; 8× property has-triangle also singles out a panel; 7× property shade-# also singles out a panel |
| visual.oddone | 2 | 80 | 300/300 (300) | 11 | 41% | 3 | 3 | 10.1 | 10× property has-triangle also singles out a panel; 9× property shade-# also singles out a panel; 8× property has-pentagon also singles out a panel |
| visual.oddone | 3 | 90 | 300/300 (300) | 12 | 49% | 3 | 3 | 11.7 | 11× duplicate panels; 5× property has-square also singles out a panel; 4× property has-hexagon also singles out a panel |
| visual.oddone | 4 | 94 | 300/300 (300) | 11 | 47% | 3 | 3 | 16.5 | 3× property has-star also singles out a panel; 3× change kept symmetry; 2× property has-star# also singles out a panel |
| fluid.transform | 1 | 100 | 300/300 (300) | 6 | 65% | 3 | 2 | 0.2 | — |
| fluid.transform | 2 | 93 | 300/300 (300) | 14 | 32% | 3 | 2 | 0.9 | 15× rule reducible to fewer steps; 5× could not build examples; 2× ambiguous rule |
| fluid.transform | 3 | 93 | 300/300 (300) | 14 | 31% | 3 | 2 | 1.2 | 16× rule reducible to fewer steps; 5× could not build examples |
| fluid.transform | 4 | 81 | 300/300 (300) | 24 | 17% | 3 | 2 | 54.4 | 63× rule reducible to fewer steps; 5× ambiguous rule; 3× could not build examples |
| fluid.function | 1 | 98 | 300/300 (300) | 3 | 100% | 6 | 6 | 0.3 | 7× a hint states the numeric answer |
| fluid.function | 2 | 99 | 300/300 (300) | 7 | 53% | 6 | 6 | 0.2 | 3× a hint states the numeric answer; 1× trivial |
| fluid.function | 3 | 96 | 300/300 (300) | 10 | 40% | 6 | 6 | 0.2 | 11× a hint states the numeric answer; 1× ambiguous number rule |
| fluid.function | 4 | 98 | 300/300 (300) | 13 | 34% | 6 | 6 | 0.2 | 5× a hint states the numeric answer |
| fluid.classify | 1 | 100 | 300/300 (300) | 4 | 82% | 3 | 3 | 0.6 | — |
| fluid.classify | 2 | 65 | 300/300 (300) | 10 | 62% | 3 | 6 | 1.3 | 160× rule too lopsided |
| fluid.classify | 3 | 70 | 300/300 (300) | 24 | 34% | 3 | 6 | 1.2 | 128× rule too lopsided |
| fluid.classify | 4 | 81 | 300/300 (300) | 24 | 38% | 3 | 6 | 1.4 | 72× rule too lopsided |
| fluid.equations | 1 | 99 | 226/300 (300) | 5 | 75% | 6 | 21 | 0.1 | 4× a hint states the numeric answer |
| fluid.equations | 2 | 99 | 211/300 (300) | 5 | 82% | 6 | 21 | 0.3 | 2× a hint states the numeric answer; 1× no balance for the next shape |
| fluid.equations | 3 | 74 | 280/300 (300) | 33 | 29% | 6 | 24 | 3.1 | 68× query out of range; 31× no balance for the next shape; 4× not enough wrong weights |
| fluid.equations | 4 | 88 | 291/300 (300) | 27 | 29% | 6 | 24 | 62.7 | 33× no balance for the next shape; 5× a hint states the numeric answer; 4× not enough wrong weights |
| logic.order | 1 | 100 | 300/300 (300) | 64 | 34% | 4 | 300 | 0.6 | — |
| logic.order | 2 | 100 | 300/300 (300) | 162 | 8% | 4 | 300 | 1.5 | — |
| logic.order | 3 | 99 | 300/300 (300) | 195 | 8% | 4 | 300 | 2.1 | 3× no unique clue set |
| logic.order | 4 | 93 | 300/300 (300) | 162 | 9% | 4 | 300 | 8.3 | 16× no unique clue set; 8× too direct for Mastermind |
| logic.seating | 1 | 100 | 300/300 (300) | 17 | 57% | 3 | 300 | 0.3 | — |
| logic.seating | 2 | 100 | 300/300 (300) | 35 | 26% | 3 | 300 | 0.5 | — |
| logic.seating | 3 | 96 | 300/300 (300) | 64 | 17% | 3 | 300 | 2.3 | 14× no unique clue set |
| logic.seating | 4 | 83 | 300/300 (300) | 76 | 15% | 3 | 300 | 8.5 | 33× no unique clue set; 30× too direct for Mastermind |
| logic.schedule | 1 | 100 | 300/300 (300) | 58 | 22% | 3 | 299 | 0.4 | — |
| logic.schedule | 2 | 100 | 300/300 (300) | 140 | 9% | 3 | 300 | 0.5 | — |
| logic.schedule | 3 | 98 | 300/300 (300) | 135 | 10% | 3 | 300 | 1.2 | 5× no unique clue set |
| logic.schedule | 4 | 92 | 300/300 (300) | 118 | 10% | 3 | 300 | 1.8 | 19× no unique clue set; 7× too direct for Mastermind |
| logic.grid | 1 | 100 | 300/300 (300) | 2 | 100% | 3 | 300 | 0.6 | — |
| logic.grid | 2 | 97 | 300/300 (300) | 57 | 68% | 6 | 300 | 1.6 | 9× not solvable step by step |
| logic.grid | 3 | 97 | 300/300 (300) | 61 | 61% | 6 | 300 | 6.3 | 9× no unique clue set |
| logic.grid | 4 | 91 | 300/300 (300) | 75 | 50% | 6 | 300 | 66.1 | 28× no unique clue set; 2× solver budget exceeded |
| logic.truth | 1 | 86 | 300/300 (300) | 9 | 64% | 9 | 300 | 0.2 | 49× need a mix of liars and truth-tellers |
| logic.truth | 2 | 87 | 300/300 (300) | 29 | 56% | 9 | 300 | 0.1 | 45× need a mix of liars and truth-tellers |
| logic.truth | 3 | 92 | 300/300 (300) | 64 | 51% | 9 | 300 | 0.2 | 27× need a mix of liars and truth-tellers |
| logic.truth | 4 | 90 | 300/300 (300) | 85 | 50% | 9 | 300 | 0.2 | 35× need a mix of liars and truth-tellers |
| logic.implication | 1 | 100 | 300/300 (300) | 2 | 100% | 3 | 3 | 0.2 | — |
| logic.implication | 2 | 100 | 300/300 (300) | 9 | 36% | 3 | 3 | 0.2 | — |
| logic.implication | 3 | 100 | 300/300 (300) | 27 | 17% | 3 | 3 | 0.1 | — |
| logic.implication | 4 | 100 | 300/300 (300) | 96 | 8% | 3 | 3 | 0.2 | — |
| logic.syllogism | 1 | 85 | 300/300 (300) | 16 | 37% | 3 | 199 | 0.2 | 54× nothing new must be true |
| logic.syllogism | 2 | 65 | 260/300 (300) | 60 | 20% | 3 | 190 | 0.2 | 67× nothing new must be true; 40× nothing new must be false; 29× no belief conflict |
| logic.syllogism | 3 | 68 | 259/300 (300) | 90 | 24% | 3 | 139 | 3.1 | 55× nothing new must be true; 39× not enough wrong options; 31× nothing new must be false |
| logic.syllogism | 4 | 73 | 281/300 (300) | 113 | 17% | 3 | 139 | 7.6 | 46× nothing new must be true; 30× not enough wrong options; 27× nothing new must be false |
| logic.twist | 1 | 100 | 300/300 (300) | 100 | 20% | 6 | 300 | 1.4 | — |
| logic.twist | 2 | 98 | 300/300 (300) | 219 | 4% | 9 | 300 | 4 | 3× too open; 2× no contradicting statement |
| logic.twist | 3 | 89 | 300/300 (300) | 230 | 5% | 12 | 300 | 6.7 | 19× too open; 13× set size; 2× no unique clue set |
| logic.twist | 4 | 87 | 300/300 (300) | 200 | 5% | 12 | 300 | 11.3 | 21× too open; 19× set size; 3× no unique clue set |
| spatial.rotation | 1 | 81 | 108/300 (292) | 2 | 100% | 6 | 2 | 0.4 | 69× shape must be chiral and rotation-asymmetric |
| spatial.rotation | 2 | 53 | 258/300 (300) | 4 | 79% | 12 | 15 | 0.5 | 267× shape must be chiral and rotation-asymmetric |
| spatial.rotation | 3 | 88 | 287/300 (300) | 3 | 100% | 9 | 14 | 1.2 | 40× shape must be chiral and rotation-asymmetric |
| spatial.rotation | 4 | 81 | 288/300 (300) | 3 | 100% | 9 | 14 | 1.1 | 71× shape must be chiral and rotation-asymmetric |
| spatial.folding | 1 | 100 | 62/300 (296) | 6 | 78% | 6 | 6 | 0.1 | — |
| spatial.folding | 2 | 100 | 91/300 (299) | 6 | 55% | 9 | 9 | 0.1 | — |
| spatial.folding | 3 | 74 | 77/300 (300) | 7 | 67% | 9 | 9 | 0.3 | 105× not enough other foldings |
| spatial.folding | 4 | 85 | 220/300 (300) | 27 | 30% | 12 | 12 | 0.4 | 35× not enough other foldings; 12× not enough part-unfolded distractors; 6× not enough distractors |
| spatial.cube | 1 | 100 | 300/300 (300) | 1 | 100% | 3 | 16 | 0.1 | — |
| spatial.cube | 2 | 100 | 300/300 (300) | 2 | 100% | 6 | 18 | 0.2 | — |
| spatial.cube | 3 | 100 | 300/300 (300) | 1 | 100% | 3 | 2 | 0.1 | — |
| spatial.cube | 4 | 100 | 300/300 (300) | 1 | 100% | 3 | 2 | 0.1 | — |
| spatial.cubeplus | 1 | 100 | 300/300 (300) | 29 | 50% | 9 | 126 | 1.9 | — |
| spatial.cubeplus | 2 | 100 | 300/300 (300) | 25 | 43% | 9 | 162 | 1.8 | — |
| spatial.cubeplus | 3 | 99 | 300/300 (300) | 17 | 64% | 9 | 299 | 1.4 | 4× path boxed in |
| spatial.cubeplus | 4 | 100 | 300/300 (300) | 24 | 39% | 9 | 135 | 1.4 | 1× path boxed in |
| spatial.blocks | 1 | 77 | 267/300 (300) | 7 | 61% | 6 | 5 | 7.5 | 88× views too alike |
| spatial.blocks | 2 | 85 | 281/300 (300) | 9 | 51% | 9 | 7 | 10.3 | 32× views too alike; 20× views disagree on the tallest column |
| spatial.blocks | 3 | 96 | 299/300 (300) | 17 | 52% | 10 | 8 | 9.2 | 12× views disagree on the tallest column |
| spatial.blocks | 4 | 96 | 300/300 (300) | 26 | 31% | 9 | 6 | 9.9 | 13× views disagree on the tallest column |
| spatial.path | 1 | 93 | 276/300 (296) | 2 | 100% | 3 | 2 | 0.1 | 24× ends where it started |
| spatial.path | 2 | 98 | 298/300 (300) | 2 | 100% | 3 | 8 | 0.1 | 7× ends where it started |
| spatial.path | 3 | 96 | 300/300 (300) | 4 | 95% | 3 | 8 | 0.1 | 14× ends where it started |
| spatial.path | 4 | 95 | 300/300 (300) | 8 | 85% | 3 | 8 | 0.1 | 15× ends where it started |
| spatial.assembly | 1 | 100 | 22/300 (300) | 1 | 100% | 3 | 2 | 1.6 | — |
| spatial.assembly | 2 | 100 | 42/300 (300) | 1 | 100% | 3 | 2 | 1.7 | — |
| spatial.assembly | 3 | 100 | 128/300 (300) | 1 | 100% | 3 | 2 | 1.6 | — |
| spatial.assembly | 4 | 100 | 162/300 (300) | 1 | 100% | 3 | 2 | 1.3 | — |
| observation.recall | 1 | 100 | 278/300 (300) | 1 | 100% | 3 | 2 | 0 | — |
| observation.recall | 2 | 100 | 300/300 (300) | 1 | 100% | 3 | 2 | 0 | — |
| observation.recall | 3 | 100 | 300/300 (300) | 2 | 100% | 6 | 4 | 0 | — |
| observation.recall | 4 | 100 | 300/300 (300) | 2 | 100% | 6 | 4 | 0 | — |
| observation.location | 1 | 100 | 300/300 (300) | 2 | 100% | 6 | 68 | 0 | — |
| observation.location | 2 | 100 | 300/300 (300) | 2 | 100% | 6 | 67 | 0.1 | — |
| observation.location | 3 | 100 | 300/300 (300) | 2 | 100% | 6 | 68 | 0 | — |
| observation.location | 4 | 100 | 300/300 (300) | 2 | 100% | 6 | 70 | 0 | — |
| observation.difference | 1 | 100 | 300/300 (300) | 1 | 100% | 3 | 2 | 0.1 | — |
| observation.difference | 2 | 98 | 300/300 (300) | 1 | 100% | 3 | 2 | 0.1 | 7× diff count mismatch |
| observation.difference | 3 | 96 | 300/300 (300) | 1 | 100% | 3 | 2 | 0.1 | 14× diff count mismatch |
| observation.difference | 4 | 100 | 300/300 (300) | 1 | 100% | 3 | 2 | 0.1 | — |
| observation.change | 1 | 100 | 300/300 (300) | 3 | 100% | 3 | 2 | 0.1 | — |
| observation.change | 2 | 100 | 300/300 (300) | 4 | 80% | 3 | 2 | 0.1 | — |
| observation.change | 3 | 100 | 300/300 (300) | 6 | 61% | 3 | 2 | 0.1 | — |
| observation.change | 4 | 100 | 300/300 (300) | 6 | 62% | 3 | 2 | 0.1 | — |
| observation.properties | 1 | 100 | 300/300 (300) | 3 | 100% | 3 | 42 | 0.1 | — |
| observation.properties | 2 | 99 | 300/300 (300) | 4 | 80% | 3 | 45 | 0.1 | 3× nothing worth counting |
| observation.properties | 3 | 97 | 300/300 (300) | 5 | 68% | 3 | 73 | 0.1 | 8× no right neighbour |
| observation.properties | 4 | 95 | 300/300 (300) | 3 | 100% | 3 | 41 | 0.1 | 16× no right neighbour |
| observation.records | 1 | 100 | 300/300 (300) | 2 | 100% | 3 | 2 | 0.1 | — |
| observation.records | 2 | 100 | 300/300 (300) | 2 | 100% | 3 | 2 | 0 | — |
| observation.records | 3 | 98 | 300/300 (300) | 2 | 100% | 3 | 2 | 0 | 5× no discrepancy created |
| observation.records | 4 | 97 | 300/300 (300) | 2 | 100% | 3 | 2 | 0 | 8× no discrepancy created |
| observation.scene | 1 | 97 | 300/300 (300) | 16 | 26% | 12 | 71 | 0.1 | 7× nowhere to move; 2× nothing worth counting |
| observation.scene | 2 | 97 | 300/300 (300) | 16 | 23% | 12 | 81 | 0.1 | 7× nowhere to move; 1× nothing worth counting |
| observation.scene | 3 | 95 | 300/300 (300) | 16 | 25% | 12 | 80 | 0.1 | 14× nowhere to move; 1× a line passes too close to another stop |
| observation.scene | 4 | 94 | 300/300 (300) | 16 | 24% | 12 | 71 | 0.2 | 11× nowhere to move; 9× a line passes too close to another stop |
| riddle.sequence | 1 | 100 | 148/300 (294) | 2 | 100% | 3 | 2 | 0.1 | — |
| riddle.sequence | 2 | 100 | 202/300 (298) | 5 | 64% | 3 | 2 | 0.1 | 1× ambiguous sequence |
| riddle.sequence | 3 | 99 | 230/300 (300) | 6 | 57% | 3 | 2 | 0.1 | 3× ambiguous sequence |
| riddle.sequence | 4 | 93 | 235/300 (299) | 18 | 25% | 6 | 4 | 6 | 19× terms out of range; 2× ambiguous sequence |
| riddle.numeric | 1 | 93 | 225/300 (296) | 5 | 75% | 3 | 225 | 0.1 | 16× a hint states the numeric answer; 6× template parameters failed |
| riddle.numeric | 2 | 98 | 205/300 (297) | 10 | 43% | 3 | 216 | 0 | 5× a hint states the numeric answer; 2× template parameters failed |
| riddle.numeric | 3 | 92 | 252/300 (300) | 16 | 28% | 3 | 264 | 0.1 | 18× template parameters failed; 9× a hint states the numeric answer |
| riddle.numeric | 4 | 92 | 235/300 (299) | 11 | 39% | 3 | 251 | 0.1 | 21× template parameters failed; 5× a hint states the numeric answer |
| riddle.matchsticks | 1 | 86 | 214/300 (300) | 3 | 100% | 3 | 2 | 1.4 | 50× not enough distractors |
| riddle.matchsticks | 2 | 81 | 116/300 (299) | 3 | 100% | 3 | 2 | 4.8 | 72× no single-move equation with strong distractors |
| riddle.matchsticks | 3 | 79 | 134/300 (300) | 3 | 100% | 3 | 2 | 14.3 | 78× no single-move equation with strong distractors |
| riddle.matchsticks | 4 | 89 | 253/300 (299) | 3 | 100% | 3 | 2 | 8.3 | 38× no single-move equation with strong distractors |
| riddle.squares | 1 | 100 | 7/300 (258) | 7 | 54% | 6 | 4 | 0.1 | — |
| riddle.squares | 2 | 95 | 60/300 (290) | 16 | 29% | 6 | 4 | 0.1 | 10× a hint states the numeric answer; 6× a missing cell would be invisible |
| riddle.squares | 3 | 87 | 128/300 (286) | 18 | 22% | 6 | 4 | 0.1 | 36× a missing cell would be invisible; 7× figure falls apart; 3× a hint states the numeric answer |
| riddle.squares | 4 | 73 | 172/300 (300) | 8 | 44% | 6 | 4 | 0.1 | 101× a missing cell would be invisible; 9× figure falls apart |
| riddle.whatami | 1 | 100 | 135/300 (300) | 40 | 20% | 4 | 3 | 1.3 | — |
| riddle.whatami | 2 | 99 | 131/300 (300) | 35 | 20% | 4 | 3 | 1.3 | 4× riddle names its answer |
| riddle.whatami | 3 | 98 | 135/300 (300) | 33 | 21% | 4 | 3 | 2.1 | 7× riddle names its answer |
| riddle.whatami | 4 | 94 | 96/300 (300) | 20 | 39% | 4 | 3 | 4.2 | 13× clue count # outside #–#; 6× riddle names its answer |
| riddle.letters | 1 | 97 | 300/300 (300) | 2 | 100% | 3 | 2 | 1.2 | 10× a hint reveals the answer "clue"; a hint reveals |
| riddle.letters | 2 | 97 | 300/300 (300) | 2 | 100% | 3 | 2 | 0.5 | 10× a hint reveals the answer "clue"; a hint reveals |
| riddle.letters | 3 | 100 | 300/300 (300) | 2 | 100% | 3 | 2 | 0.5 | — |
| riddle.letters | 4 | 100 | 300/300 (300) | 2 | 100% | 3 | 2 | 0.4 | — |
| riddle.anagram | 1 | 97 | 283/300 (300) | 5 | 65% | 3 | 10 | 0.2 | 9× another category word uses the same letters |
| riddle.anagram | 2 | 98 | 296/300 (300) | 10 | 47% | 3 | 10 | 0.2 | 5× another category word uses the same letters |
| riddle.anagram | 3 | 100 | 299/300 (300) | 5 | 68% | 3 | 10 | 0.2 | — |
| riddle.anagram | 4 | 97 | 299/300 (300) | 5 | 63% | 3 | 10 | 0.2 | 10× not enough options |
| riddle.classic | 1 | 100 | 34/300 (295) | 3 | 100% | 5 | 9 | 0.2 | — |
| riddle.classic | 2 | 100 | 72/300 (297) | 5 | 92% | 8 | 9 | 0.1 | — |
| riddle.classic | 3 | 100 | 87/300 (299) | 5 | 79% | 8 | 9 | 0.1 | — |
| riddle.classic | 4 | 100 | 59/300 (297) | 5 | 68% | 8 | 9 | 0 | — |
| lateral.scenario | 1 | 100 | 81/300 (299) | 18 | 32% | 6 | 87 | 0.1 | — |
| lateral.scenario | 2 | 100 | 108/300 (300) | 18 | 29% | 6 | 96 | 0 | — |
| lateral.scenario | 3 | 100 | 108/300 (273) | 18 | 35% | 6 | 87 | 0 | — |
| lateral.scenario | 4 | 100 | 113/300 (234) | 16 | 46% | 6 | 90 | 0 | — |
| wing.sudoku | 1 | 100 | 299/300 (300) | 6 | 77% | 9 | 9 | 0.9 | — |
| wing.sudoku | 2 | 100 | 300/300 (300) | 9 | 69% | 9 | 9 | 10.4 | — |
| wing.sudoku | 3 | 98 | 300/300 (300) | 11 | 56% | 6 | 9 | 79.9 | 5× no grid of exactly this difficulty |
| wing.sudoku | 4 | 100 | 300/300 (300) | 11 | 59% | 6 | 3 | 71.3 | — |
| wing.skyscrapers | 1 | 96 | 180/300 (291) | 11 | 70% | 12 | 12 | 6.1 | 12× no grid of exactly this difficulty |
| wing.skyscrapers | 2 | 100 | 199/300 (296) | 4 | 91% | 12 | 12 | 2.9 | — |
| wing.skyscrapers | 3 | 100 | 300/300 (300) | 6 | 96% | 12 | 12 | 36.5 | — |
| wing.skyscrapers | 4 | 99 | 300/300 (300) | 6 | 82% | 12 | 12 | 54.4 | 3× no grid of exactly this difficulty |
| wing.kenken | 1 | 100 | 299/300 (300) | 10 | 60% | 9 | 9 | 0.8 | — |
| wing.kenken | 2 | 100 | 300/300 (300) | 64 | 17% | 9 | 9 | 2.1 | — |
| wing.kenken | 3 | 100 | 300/300 (300) | 55 | 23% | 9 | 9 | 4.6 | — |
| wing.kenken | 4 | 100 | 300/300 (300) | 60 | 23% | 9 | 9 | 31.8 | — |
| wing.nonogram | 1 | 100 | 50/300 (255) | 11 | 77% | 9 | 7 | 0.3 | — |
| wing.nonogram | 2 | 100 | 63/300 (266) | 10 | 81% | 9 | 7 | 0.4 | — |
| wing.nonogram | 3 | 100 | 84/300 (271) | 7 | 86% | 9 | 7 | 1.1 | — |
| wing.nonogram | 4 | 100 | 104/300 (262) | 22 | 61% | 9 | 10 | 3 | — |
| wing.probability | 1 | 100 | 57/300 (299) | 7 | 61% | 12 | 97 | 0.1 | — |
| wing.probability | 2 | 100 | 64/300 (291) | 13 | 48% | 31 | 109 | 0.8 | — |
| wing.probability | 3 | 100 | 48/300 (297) | 9 | 57% | 25 | 60 | 0.9 | — |
| wing.probability | 4 | 100 | 59/300 (293) | 8 | 63% | 17 | 41 | 10.1 | — |
| wing.wason | 1 | 100 | 200/300 (282) | 4 | 77% | 3 | 3 | 0.1 | — |
| wing.wason | 2 | 100 | 276/300 (299) | 4 | 75% | 3 | 3 | 0 | — |
| wing.wason | 3 | 100 | 278/300 (298) | 16 | 23% | 3 | 3 | 0.1 | — |
| wing.wason | 4 | 100 | 294/300 (299) | 12 | 29% | 3 | 3 | 0.1 | — |
| wing.cipher | 1 | 100 | 272/300 (299) | 4 | 89% | 3 | 3 | 0.3 | — |
| wing.cipher | 2 | 99 | 250/300 (295) | 5 | 95% | 6 | 3 | 0.5 | 2× a number block splits into two words |
| wing.cipher | 3 | 75 | 291/300 (299) | 8 | 53% | 9 | 3 | 23.7 | 98× needs too many given letters; 1× too short for a substitution |
| wing.cipher | 4 | 100 | 283/300 (299) | 6 | 65% | 8 | 3 | 2.8 | — |
| wing.onestroke | 1 | 98 | 276/300 (296) | 6 | 78% | 3 | 3 | 0.9 | 7× no drawing with the wanted odd points |
| wing.onestroke | 2 | 87 | 297/300 (300) | 8 | 72% | 3 | 6 | 2.6 | 30× too few even points for options; 14× no drawing with the wanted odd points |
| wing.onestroke | 3 | 93 | 297/300 (299) | 14 | 44% | 6 | 9 | 5.6 | 19× no drawing with the wanted odd points; 5× no single change fixes it |
| wing.onestroke | 4 | 98 | 299/300 (299) | 7 | 64% | 6 | 9 | 8.8 | 7× no single change fixes it |
| wing.kakuro | 1 | 98 | 300/300 (300) | 9 | 76% | 3 | 3 | 23.5 | 5× no grid of exactly this difficulty |
| wing.kakuro | 2 | 100 | 300/300 (300) | 12 | 84% | 3 | 3 | 12.4 | — |
| wing.kakuro | 3 | 99 | 300/300 (300) | 20 | 72% | 3 | 3 | 110.3 | 4× no grid of exactly this difficulty |
| wing.kakuro | 4 | 100 | 300/300 (300) | 36 | 39% | 3 | 3 | 216.7 | 1× no grid of exactly this difficulty |
| wing.magic | 1 | 100 | 269/300 (299) | 8 | 87% | 3 | 3 | 1.5 | — |
| wing.magic | 2 | 100 | 287/300 (300) | 13 | 47% | 6 | 7 | 92 | — |
| wing.magic | 3 | 100 | 300/300 (300) | 6 | 74% | 3 | 3 | 176.2 | — |
| wing.magic | 4 | 100 | 299/300 (300) | 22 | 57% | 6 | 50 | 8.4 | — |
| wing.suspects | 1 | 100 | 300/300 (300) | 10 | 59% | 3 | 3 | 1.8 | — |
| wing.suspects | 2 | 100 | 300/300 (300) | 36 | 22% | 3 | 3 | 3 | — |
| wing.suspects | 3 | 100 | 300/300 (300) | 18 | 43% | 3 | 3 | 36.9 | — |
| wing.suspects | 4 | 100 | 300/300 (300) | 9 | 65% | 3 | 3 | 75.8 | — |
| wing.cryptarithm | 1 | 100 | 300/300 (300) | 22 | 45% | 3 | 288 | 2.7 | 1× nothing to ask |
| wing.cryptarithm | 2 | 100 | 300/300 (300) | 26 | 43% | 3 | 296 | 6.5 | — |
| wing.cryptarithm | 3 | 87 | 300/300 (300) | 10 | 62% | 3 | 3 | 55.9 | 43× no letter sum of exactly this difficulty |
| wing.cryptarithm | 4 | 99 | 300/300 (300) | 12 | 56% | 3 | 3 | 32 | 2× no letter sum of exactly this difficulty |
| wing.baserate | 1 | 100 | 299/300 (300) | 6 | 90% | 3 | 15 | 0.2 | — |
| wing.baserate | 2 | 100 | 300/300 (300) | 7 | 78% | 3 | 28 | 0.2 | — |
| wing.baserate | 3 | 100 | 245/300 (300) | 7 | 74% | 3 | 30 | 0.3 | — |
| wing.baserate | 4 | 100 | 298/300 (300) | 12 | 55% | 3 | 15 | 2.3 | — |
| wing.simpson | 1 | 100 | 300/300 (300) | 13 | 63% | 3 | 5 | 0.1 | 1× two compared rates would read the same |
| wing.simpson | 2 | 100 | 300/300 (300) | 8 | 85% | 3 | 5 | 0.1 | 1× two compared rates would read the same |
| wing.simpson | 3 | 99 | 300/300 (300) | 9 | 63% | 3 | 3 | 0.1 | 3× two compared rates would read the same |
| wing.simpson | 4 | 99 | 300/300 (300) | 12 | 69% | 3 | 33 | 0.1 | 2× two compared rates would read the same |
| wing.clock | 1 | 96 | 81/300 (294) | 11 | 48% | 3 | 41 | 0.1 | 8× not enough distinct mistakes; 3× a time that is its own mirror image; 2× a straight or closed angle is too easy |
| wing.clock | 2 | 98 | 280/300 (300) | 19 | 35% | 3 | 206 | 0.1 | 5× not enough distinct mistakes |
| wing.clock | 3 | 100 | 163/300 (294) | 13 | 54% | 3 | 163 | 0.1 | — |
| wing.clock | 4 | 93 | 68/300 (286) | 13 | 68% | 3 | 68 | 0.1 | 21× not enough distinct mistakes |
| wing.calendar | 1 | 100 | 193/300 (298) | 8 | 63% | 3 | 193 | 0.1 | — |
| wing.calendar | 2 | 100 | 246/300 (299) | 18 | 56% | 3 | 246 | 0.1 | — |
| wing.calendar | 3 | 100 | 282/300 (300) | 17 | 49% | 3 | 249 | 0.1 | — |
| wing.calendar | 4 | 100 | 222/300 (300) | 15 | 41% | 3 | 222 | 0.2 | — |
| wing.make24 | 1 | 100 | 108/300 (284) | 6 | 94% | 3 | 150 | 19.3 | — |
| wing.make24 | 2 | 100 | 279/300 (299) | 7 | 78% | 3 | 183 | 11.6 | — |
| wing.make24 | 3 | 100 | 289/300 (299) | 16 | 45% | 3 | 296 | 6.7 | — |
| wing.make24 | 4 | 100 | 167/300 (244) | 10 | 62% | 3 | 197 | 75.1 | — |
| wing.ladder | 1 | 99 | 293/300 (300) | 11 | 60% | 3 | 298 | 2.2 | 4× the hints spell out the whole ladder |
| wing.ladder | 2 | 100 | 294/300 (300) | 32 | 33% | 3 | 299 | 17.6 | — |
| wing.ladder | 3 | 100 | 299/300 (300) | 43 | 22% | 3 | 299 | 36.2 | — |
| wing.ladder | 4 | 100 | 296/300 (300) | 62 | 25% | 3 | 298 | 60 | — |
| game.nim | 1 | 86 | 97/300 (296) | 6 | 70% | 6 | 200 | 0.1 | 48× too few losing moves to offer |
| game.nim | 2 | 100 | 211/300 (299) | 9 | 44% | 6 | 271 | 0.1 | — |
| game.nim | 3 | 95 | 287/300 (300) | 24 | 27% | 6 | 296 | 0.3 | 16× too few losing moves to offer |
| game.nim | 4 | 81 | 177/300 (300) | 14 | 46% | 6 | 257 | 0.2 | 72× plays the same as ordinary Nim |
| game.matrix | 1 | 86 | 287/300 (300) | 12 | 42% | 3 | 19 | 0.1 | 48× payoffs do not fit the shape |
| game.matrix | 2 | 91 | 289/300 (297) | 9 | 53% | 3 | 13 | 0.1 | 29× payoffs do not fit the shape |
| game.matrix | 3 | 87 | 300/300 (300) | 12 | 54% | 3 | 12 | 0.1 | 46× too few elimination steps |
| game.matrix | 4 | 73 | 282/300 (300) | 9 | 49% | 3 | 8 | 0.2 | 59× too few elimination steps; 52× too few distinct wrong mixes |
| game.pirates | 1 | 100 | 52/300 (289) | 9 | 62% | 3 | 64 | 0.1 | — |
| game.pirates | 2 | 100 | 233/300 (298) | 10 | 53% | 3 | 125 | 0.1 | — |
| game.pirates | 3 | 94 | 243/300 (299) | 18 | 33% | 3 | 179 | 0.1 | 18× a tie in the tree |
| game.pirates | 4 | 78 | 97/300 (225) | 7 | 59% | 3 | 17 | 0.2 | 49× the senior pirate could buy different votes at t; 21× stops at once — that is tier #; 13× a tie in the tree |
| wing.words | 1 | 100 | 190/300 (300) | 7 | 78% | 6 | 12 | 3.5 | — |
| wing.words | 2 | 99 | 239/300 (300) | 10 | 67% | 6 | 18 | 4.8 | 2× a hint reveals the answer "TRY"; a hint reveals ; 1× a hint reveals the answer "EACH"; a hint reveals; 1× a hint reveals the answer "ONLY"; a hint reveals |
| wing.words | 3 | 85 | 281/300 (300) | 6 | 71% | 6 | 132 | 37.3 | 52× no hidden word found; 3× a hint reveals the answer "ONLY"; a hint reveals |
| wing.words | 4 | 79 | 267/300 (300) | 7 | 80% | 6 | 78 | 34.6 | 77× no hidden word found; 2× no square with a unique completion |
| wing.coins | 1 | 99 | 240/300 (297) | 13 | 45% | 3 | 101 | 0.1 | 3× too few wrong counts |
| wing.coins | 2 | 99 | 247/300 (300) | 29 | 36% | 3 | 91 | 0.2 | 2× too few wrong counts |
| wing.coins | 3 | 90 | 124/300 (294) | 21 | 46% | 3 | 42 | 0.2 | 35× too few wrong counts |
| wing.coins | 4 | 100 | 122/300 (299) | 26 | 26% | 3 | 33 | 0.2 | — |
| wing.river | 1 | 100 | 181/300 (247) | 8 | 49% | 6 | 46 | 2 | — |
| wing.river | 2 | 100 | 181/300 (208) | 12 | 63% | 6 | 80 | 2.3 | — |
| wing.river | 3 | 100 | 146/300 (181) | 25 | 45% | 6 | 108 | 9.6 | — |
| wing.river | 4 | 100 | 103/300 (203) | 7 | 68% | 6 | 40 | 55.3 | — |
| wing.gears | 1 | 100 | 300/300 (300) | 23 | 25% | 3 | 12 | 0.1 | — |
| wing.gears | 2 | 80 | 300/300 (300) | 143 | 9% | 3 | 71 | 0.1 | 75× too few whole-number wrong speeds |
| wing.gears | 3 | 80 | 300/300 (300) | 198 | 6% | 3 | 119 | 0.4 | 42× too few whole-number wrong speeds; 30× a tie for fastest; 5× not a whole number of turns |
| wing.gears | 4 | 87 | 300/300 (300) | 213 | 5% | 3 | 58 | 0.2 | 31× too few whole-number wrong speeds; 9× not a whole number of turns; 5× jams only by speed — not the lesson here |
| wing.dominoes | 1 | 100 | 205/300 (299) | 27 | 32% | 3 | 11 | 0.1 | — |
| wing.dominoes | 2 | 100 | 271/300 (298) | 72 | 25% | 3 | 25 | 53.7 | — |
| wing.dominoes | 3 | 100 | 286/300 (300) | 102 | 13% | 3 | 24 | 54.2 | 1× no board with the wanted verdict |
| wing.dominoes | 4 | 100 | 293/300 (300) | 89 | 15% | 3 | 28 | 5.6 | 1× no board with the wanted verdict |
| wing.illusion | 1 | 100 | 280/300 (300) | 15 | 32% | 3 | 12 | 0 | — |
| wing.illusion | 2 | 100 | 290/300 (299) | 15 | 38% | 3 | 12 | 0 | — |
| wing.illusion | 3 | 97 | 286/300 (300) | 15 | 23% | 3 | 12 | 0 | 8× difference under #% |
| wing.illusion | 4 | 95 | 276/300 (300) | 15 | 42% | 3 | 12 | 0 | 15× difference under #% |
| wing.venn | 1 | 100 | 300/300 (300) | 8 | 54% | 3 | 259 | 0 | 1× too few distinct wrong numbers |
| wing.venn | 2 | 96 | 300/300 (300) | 8 | 45% | 3 | 264 | 0 | 11× too few distinct wrong numbers |
| wing.venn | 3 | 90 | 300/300 (300) | 12 | 31% | 3 | 286 | 0.1 | 35× too few distinct wrong numbers |
| wing.venn | 4 | 90 | 300/300 (300) | 8 | 43% | 3 | 255 | 0 | 32× too few distinct wrong numbers |
| game.truel | 1 | 98 | 70/300 (296) | 6 | 84% | 5 | 18 | 7.4 | 6× two choices tie exactly |
| game.truel | 2 | 100 | 141/300 (298) | 6 | 91% | 5 | 18 | 6.1 | — |
| game.truel | 3 | 100 | 260/300 (300) | 49 | 21% | 5 | 27 | 5.9 | — |
| game.truel | 4 | 100 | 278/300 (299) | 49 | 21% | 7 | 36 | 6.3 | — |
| game.knowledge | 1 | 100 | 300/300 (300) | 29 | 28% | 3 | 9 | 0.2 | — |
| game.knowledge | 2 | 100 | 300/300 (300) | 82 | 12% | 3 | 9 | 0.4 | — |
| game.knowledge | 3 | 96 | 300/300 (300) | 32 | 37% | 3 | 9 | 3.5 | 14× no candidate set fits the dialogue |
| game.knowledge | 4 | 100 | 300/300 (300) | 130 | 16% | 3 | 9 | 0.7 | — |
| game.hats | 1 | 100 | 86/300 (273) | 44 | 26% | 5 | 70 | 0.3 | — |
| game.hats | 2 | 100 | 101/300 (291) | 53 | 15% | 5 | 95 | 0.3 | — |
| game.hats | 3 | 100 | 235/300 (299) | 68 | 9% | 5 | 215 | 0.4 | — |
| game.hats | 4 | 100 | 217/300 (297) | 109 | 8% | 5 | 205 | 0.3 | — |
| game.play | 1 | 100 | 48/300 (217) | 23 | 23% | 3 | 95 | 0.3 | — |
| game.play | 2 | 100 | 161/300 (282) | 46 | 15% | 3 | 225 | 0.3 | — |
| game.play | 3 | 100 | 123/300 (265) | 11 | 48% | 3 | 216 | 0.3 | — |
| game.play | 4 | 100 | 235/300 (292) | 39 | 30% | 3 | 279 | 1.7 | — |
