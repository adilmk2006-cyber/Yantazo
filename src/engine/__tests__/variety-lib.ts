/** Helpers for the variety report and the long-session simulation (see variety.test.ts). */
import { GENERATORS } from '../generators';
import { buildPuzzle, generatePuzzle } from '../registry';
import { historyEntryFor, pushHistory } from '../diversity';
import type { HistoryEntry } from '../diversity';
import { createRng, hashString } from '../rng';
import type { Difficulty, Puzzle } from '../types';
import { CATEGORIES } from '../types';
import { RejectCandidate } from '../util';

/** Content identity: what the player sees and must answer, ignoring ids and seeds. */
export function contentKey(p: Puzzle): string {
  return hashString(JSON.stringify([p.title, p.prompt, p.display, p.interaction, p.answer])).toString(36);
}

export interface VarietyRow {
  generator: string;
  tier: Difficulty;
  yieldPct: number;
  valid: number;
  /** Distinct fingerprints (structure + features + detail): different puzzles, not reshuffled options. */
  distinct: number;
  /** Distinct visible content (counts reshuffled options as different). */
  distinctContent: number;
  structures: number;
  top3Share: number;
  titles: number;
  prompts: number;
  p95ms: number;
  reasons: string;
}

export function varietyRow(id: string, tier: Difficulty, n: number): VarietyRow {
  const def = GENERATORS.find((g) => g.id === id)!;
  const puzzles: Puzzle[] = [];
  const times: number[] = [];
  const reasons = new Map<string, number>();
  let attempts = 0;
  let since = performance.now();
  while (puzzles.length < n && attempts < n * 5) {
    try {
      puzzles.push(buildPuzzle(def, `variety-${tier}-${attempts++}`, tier));
      times.push(performance.now() - since);
      since = performance.now();
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
      const why = e.message.replace(/^[a-z]+\.[a-z0-9]+: /, '').replace(/\d+/g, '#').slice(0, 48);
      reasons.set(why, (reasons.get(why) ?? 0) + 1);
    }
  }
  const count = (xs: string[]) => {
    const m = new Map<string, number>();
    for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
    return m;
  };
  const structures = count(puzzles.map((p) => p.fingerprint.structure));
  const top3 = [...structures.values()].sort((a, b) => b - a).slice(0, 3).reduce((a, b) => a + b, 0);
  times.sort((a, b) => a - b);
  return {
    generator: id,
    tier,
    yieldPct: Math.round((100 * puzzles.length) / Math.max(1, attempts)),
    valid: puzzles.length,
    distinct: new Set(puzzles.map((p) => p.fingerprint.key)).size,
    distinctContent: new Set(puzzles.map(contentKey)).size,
    structures: structures.size,
    top3Share: puzzles.length ? Math.round((100 * top3) / puzzles.length) : 0,
    titles: new Set(puzzles.map((p) => p.title)).size,
    prompts: new Set(puzzles.map((p) => p.prompt)).size,
    p95ms: times.length ? Math.round(times[Math.min(times.length - 1, Math.floor(times.length * 0.95))] * 10) / 10 : 0,
    reasons: [...reasons.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([r, c]) => `${c}× ${r}`)
      .join('; '),
  };
}

export interface SessionStats {
  longestStructureRun: number;
  exactRepeats: number;
  repeatsWithin100: number;
  topFamilyShare: number;
}

export function simulateSession(length: number, seed: string): SessionStats {
  const rng = createRng(seed);
  let history: HistoryEntry[] = [];
  const shown: Puzzle[] = [];
  for (let i = 0; i < length; i++) {
    const difficulty = (1 + (i % 4)) as Difficulty;
    const { puzzle } = generatePuzzle({ difficulty, categories: CATEGORIES, recent: history, rng, timeBudgetMs: 1e9 });
    shown.push(puzzle);
    history = pushHistory(history, historyEntryFor(puzzle, i));
  }
  let longest = 1;
  let run = 1;
  for (let i = 1; i < shown.length; i++) {
    run = shown[i].fingerprint.structure === shown[i - 1].fingerprint.structure ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  const keys = shown.map(contentKey);
  let exact = 0;
  let within = 0;
  keys.forEach((k, i) => {
    const prev = keys.slice(0, i).lastIndexOf(k); // (lastIndexOf(k, -1) would search from the end)
    if (prev >= 0) {
      exact++;
      if (i - prev <= 100) within++;
    }
  });
  const families = new Map<string, number>();
  for (const p of shown) families.set(p.family, (families.get(p.family) ?? 0) + 1);
  return {
    longestStructureRun: longest,
    exactRepeats: exact,
    repeatsWithin100: within,
    topFamilyShare: Math.max(...families.values()) / shown.length,
  };
}

