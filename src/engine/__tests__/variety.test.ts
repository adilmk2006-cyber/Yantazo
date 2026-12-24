/**
 * Variety reporting (Phase 2, F5).
 *
 *   VARIETY=1 npx vitest run src/engine/__tests__/variety.test.ts
 *
 * prints, for every generator and tier, how varied N generated puzzles are
 * (default 300 valid puzzles; VARIETY_N overrides; VARIETY_ONLY=<prefix>
 * limits generators). With VARIETY_OUT=<file> the table is also written as
 * Markdown.
 *
 * The long-session simulation always runs: 200 puzzles of mixed play through
 * the real generatePuzzle + history must never repeat a puzzle within 100
 * puzzles and never show one structure three times in a row.
 */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GENERATORS } from '../generators';
import type { Difficulty } from '../types';
import type { VarietyRow } from './variety-lib';
import { simulateSession, varietyRow } from './variety-lib';

const ON = !!process.env.VARIETY;
const N = Number(process.env.VARIETY_N ?? 300);
const ONLY = process.env.VARIETY_ONLY;

const HEADER = '| generator | tier | yield % | distinct puzzles (content) | distinct structures | top-3 structures share | distinct titles | distinct prompts | p95 ms | rejection reasons (top 3) |';

function markdown(rows: VarietyRow[]): string {
  const line = (r: VarietyRow) =>
    `| ${r.generator} | ${r.tier} | ${r.yieldPct} | ${r.distinct}/${r.valid} (${r.distinctContent}) | ${r.structures} | ${r.top3Share}% | ${r.titles} | ${r.prompts} | ${r.p95ms} | ${r.reasons || '—'} |`;
  return [HEADER, '|---|---|---|---|---|---|---|---|---|---|', ...rows.map(line)].join('\n');
}

describe.skipIf(!ON)('variety report', () => {
  it(`every generator and tier, ${N} puzzles each`, () => {
    const rows: VarietyRow[] = [];
    for (const def of GENERATORS) {
      if (ONLY && !def.id.startsWith(ONLY)) continue;
      for (const tier of [1, 2, 3, 4] as Difficulty[]) {
        if ((def.minDifficulty ?? 1) > tier) continue;
        rows.push(varietyRow(def.id, tier, N));
      }
    }
    const table = markdown(rows);
    process.stdout.write(`\n${table}\n`);
    if (process.env.VARIETY_OUT) writeFileSync(process.env.VARIETY_OUT, `${table}\n`);
    expect(rows.length).toBeGreaterThan(0);
    // opt-in report over every generator and tier: far longer than the default per-test limit
  }, 3_600_000);
});

/* ------------------------------------------------------------------ */
/* Long-session simulation                                              */
/* ------------------------------------------------------------------ */

describe('long-session simulation', () => {
  it('200 puzzles of mixed play: no repeat within 100, no structure three times in a row', () => {
    for (const seed of ['session-a', 'session-b']) {
      const s = simulateSession(200, seed);
      if (ON) process.stdout.write(`\nsession ${seed}: ${JSON.stringify(s)}\n`);
      expect(s.repeatsWithin100, seed).toBe(0);
      expect(s.longestStructureRun, seed).toBeLessThan(3);
    }
  });
});
