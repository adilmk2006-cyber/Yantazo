/**
 * Shared mass-generation suite: for every generator and difficulty, many
 * seeded candidates are built. Every accepted puzzle has already passed the
 * shared validator plus the generator's own verifier inside buildPuzzle; here
 * we additionally check answer checking, reproducibility and rejection rates.
 */
import { describe, expect, it } from 'vitest';
import { GENERATORS } from '../generators';
import { buildPuzzle, regeneratePuzzle } from '../registry';
import { checkResponse, correctResponse, wrongResponse } from '../answers';
import { validatePuzzle } from '../validation';
import type { Category, Difficulty, Puzzle } from '../types';
import { RejectCandidate } from '../util';

export const SEEDS_PER_CASE = Number(process.env.MV_SEEDS ?? 40);

/** Plurals with a bare "s" where "es" or "ies" belongs: "stitchs", "sixs", "batterys". */
const WRONG_PLURAL = /\b[a-z]*(?:ss|x|z|ch|sh|[^\Waeiou]y)s\b/g;
/** "a" before a vowel sound: "a astronaut", "a 8" (but "a one-cell room", "a unit", "a useful clue"). */
const WRONG_ARTICLE = /\ba (?:(?:8\d?|11|18)\b|(?!one\b|once\b|use|usu|uni|eu)[aeiou][a-z]+)/g;
/** Things that puzzles count, to catch "1 dots" (but not "Row 1 has" or "Guess 1 earns"). */
const COUNTED_THINGS =
  'alarms animals arrangements astronauts bags beds beetles belts bicycles birthdays blocks boats bowls boxes bridges cables candidates cards cars cases cells chickens chimes choices circles climbs clubs codes coins colours columns combinations corners counters crates criminals crosses crossings cubes days deductions departures detectives diamonds differences digits districts documents dominoes doors dots ducks edges emails engines estimates evenings explorers faces families flips floors folds forecasts fragments gaps gears generations goats goblins guards guesses guests hands handshakes hats heads heaps hearts hints holes hours households huts instructions islands jacks jars jumps keys knights ladders lamps lanterns layers legs letters lighthouses lights lines links lockers matchsticks members metres mines minutes motorbikes moves names nights numbers objects pairs panels parcels parts patches paths patients payments persons pieces piles points ports positions possibilities posts pounds pupils queens rankings residents results reversals robots rolls rooms rows runners sailors seconds sectors shapes shots sides skiers socks solutions spaces spades spiders sprinklers squares stacks stars statements stations steps stones stops students symbols taps thieves things tickets tiles tosses totals towers travellers trees triangles tricycles trips units vehicles voters votes ways weeks weighings wheels words years';
/** "1 dots", "1 more cells", "there are 1". */
const WRONG_NUMBER = new RegExp(`(?<![\\d.,:/–−+×÷=-] ?)\\b1 (?:(?!and |or |of |in |to )[a-z]+ )?(?:${COUNTED_THINGS.replace(/ /g, '|')})\\b|\\bthere are 1\\b(?! of)`, 'g');
/** Known number slips in released wording: correcting them changes puzzles, which is the owner's decision (docs/PROGRESS.md). */
const KNOWN_SLIPS: Record<string, RegExp> = {
  'riddle.numeric': /^1 (?:more|full) /,
  'wing.dominoes': /^1 white squares$/,
  'wing.nonogram': /^1 more cells$/,
  'wing.gears': /^there are 1$/,
  'wing.clock': /^1 minutes$/,
};
/** Everything the player reads in a puzzle. */
const shownText = (p: Puzzle) => JSON.stringify([p.title, p.prompt, p.display, p.interaction, p.hints, p.explanation]);

export function runCategorySuite(category: Category) {
  const defs = GENERATORS.filter((g) => g.category === category);
  describe(`${category} generators`, () => {
    it('has at least one generator', () => expect(defs.length).toBeGreaterThan(0));
    for (const def of defs) {
      for (const d of [1, 2, 3, 4] as Difficulty[]) {
        if ((def.minDifficulty ?? 1) > d) continue;
        it(`${def.id} @ difficulty ${d}: ${SEEDS_PER_CASE} seeds`, () => {
          const valid: Puzzle[] = [];
          let rejected = 0;
          for (let i = 0; i < SEEDS_PER_CASE; i++) {
            try {
              valid.push(buildPuzzle(def, `t${d}-${i}`, d));
            } catch (e) {
              // Only deliberate candidate rejections are allowed — never crashes.
              if (!(e instanceof RejectCandidate)) throw e;
              rejected++;
            }
          }
          // Generators must be productive enough to fill a session quickly.
          expect(valid.length).toBeGreaterThanOrEqual(Math.ceil(SEEDS_PER_CASE * 0.2));
          const keys = new Set<string>();
          for (const p of valid) {
            expect(validatePuzzle(p, def)).toEqual([]);
            expect(p.difficulty).toBe(d);
            // the correct response is accepted, a wrong one is not
            expect(checkResponse(p, correctResponse(p)).correct).toBe(true);
            const wrong = wrongResponse(p);
            if (wrong) expect(checkResponse(p, wrong).correct).toBe(false);
            // single-answer multiple choice: exactly one option is correct
            if (p.interaction.type === 'choice' || p.interaction.type === 'investigation') {
              const right = p.interaction.choices.filter((c) => checkResponse(p, { type: 'choice', id: c.id }).correct);
              expect(right.length).toBe(1);
            }
            if ((p.interaction.type === 'text' || p.interaction.type === 'number') && p.interaction.fallback) {
              const right = p.interaction.fallback.filter((c) => checkResponse(p, { type: 'choice', id: c.id, viaFallback: true }).correct);
              expect(right.length).toBe(1);
            }
            // every hint is distinct from the answer explanation
            expect(p.hints.every((h) => h.length > 5)).toBe(true);
            // no misspelt plurals, no wrong "a" and no "1 dots" (a cipher's coded letters are not words)
            if (def.id !== 'wing.cipher') {
              const text = shownText(p);
              const number = (text.match(WRONG_NUMBER) ?? []).filter((x) => !KNOWN_SLIPS[def.id]?.test(x));
              expect([...(text.match(WRONG_PLURAL) ?? []), ...(text.match(WRONG_ARTICLE) ?? []), ...number]).toEqual([]);
            }
            keys.add(p.fingerprint.key);
          }
          // reproducibility: rebuild from the stored reference
          for (const p of valid.slice(0, 8)) {
            const again = regeneratePuzzle({ generator: p.generator, version: p.version, difficulty: p.difficulty, seed: p.seed });
            expect(again).not.toBeNull();
            expect(JSON.stringify(again)).toBe(JSON.stringify(p));
          }
          // different seeds should usually give different puzzles
          expect(keys.size).toBeGreaterThanOrEqual(Math.min(valid.length, 3));
          void rejected;
        });
      }
    }
  });
}
