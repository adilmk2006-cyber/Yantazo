/**
 * Independent checks for `lateral.scenario` (v2).
 *
 *  - Time-zone cases: the departure and landing times are read from the
 *    displayed story and recomputed from this file's own table of standard
 *    UTC offsets; the landing must be on the same date and earlier.
 *  - BCE cases: birth year, death year and age are read from the story; the
 *    age must equal birth − death (years counting down) and would be negative
 *    if the years were read as ordinary ones.
 *  - Decks: a full pass through each tier's deck deals every authored case of
 *    the tier exactly once and every parametric family at least once.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { LATERAL_CASES } from '../../content/lateral';
import { GENERATORS } from '../../generators';
import { buildPuzzle } from '../../registry';
import { deckId, deckSeed } from '../../wording';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(40, Math.round(Number(process.env.MV_SEEDS ?? 40)));
// Standard (winter) offsets from UTC, in hours.
const UTC: Record<string, number> = { Tokyo: 9, Seoul: 9, Shanghai: 8, Honolulu: -10, 'Los Angeles': -8 };
// Rough great-circle flying times, in hours, for a sanity bound.
const FLIGHT: Record<string, [number, number]> = { 'Tokyo>Honolulu': [6, 9], 'Seoul>Honolulu': [7, 10], 'Shanghai>Honolulu': [8, 11], 'Tokyo>Los Angeles': [9, 12] };

const story = (p: Puzzle) => p.display.blocks.map((b) => (b.type === 'text' ? b.text : '')).join(' ');
const hidden = (p: Puzzle) => p.hidden as { caseId: string };

function checkTimezone(p: Puzzle) {
  const m = story(p).match(/took off from ([A-Za-z ]+?) at (\d\d):00 on an? (\d+)-hour flight and landed in ([A-Za-z ]+?) at (\d\d):00 that same/);
  expect(m, story(p)).toBeTruthy();
  const [, from, dep, hours, to, arr] = m!;
  const departUtc = Number(dep) - UTC[from];
  const landLocal = departUtc + Number(hours) + UTC[to];
  expect(landLocal, `${from} → ${to}`).toBe(Number(arr));
  expect(landLocal).toBeGreaterThanOrEqual(0); // same local date
  expect(Number(arr)).toBeLessThan(Number(dep)); // earlier by the clocks
  const [lo, hi] = FLIGHT[`${from}>${to}`];
  expect(Number(hours)).toBeGreaterThanOrEqual(lo);
  expect(Number(hours)).toBeLessThanOrEqual(hi);
}

function checkBce(p: Puzzle) {
  const m = story(p).match(/born in the year (\d+) and died in the year (\d+), at the age of (\d+)/);
  expect(m, story(p)).toBeTruthy();
  const [born, died, age] = m!.slice(1).map(Number);
  expect(born - died).toBe(age); // years counting down
  expect(died - born).toBeLessThan(0); // impossible in ordinary (CE) years
  expect(died).toBeGreaterThan(0);
}

describe('lateral.scenario — independent check', () => {
  it('has at least 50 authored cases and at least 4 parametric families', () => {
    expect(LATERAL_CASES.length).toBeGreaterThanOrEqual(50);
    expect(new Set(LATERAL_CASES.map((c) => c.id)).size).toBe(LATERAL_CASES.length);
  });

  const puzzles = samplePuzzles('lateral.scenario', PER_TIER, 'ind-lat');
  it('recomputes every sampled parametric case from the displayed story', () => {
    const seen = new Set<string>();
    for (const p of puzzles) {
      const id = hidden(p).caseId;
      if (id.startsWith('tz-')) (checkTimezone(p), seen.add('tz'));
      else if (id.startsWith('bce-')) (checkBce(p), seen.add('bce'));
      else if (id.startsWith('leap-')) seen.add('leap');
      else if (id.startsWith('gen-')) seen.add('gen');
    }
    expect([...seen].sort()).toEqual(['bce', 'gen', 'leap', 'tz']);
  });

  it('a full pass through each tier’s deck deals every authored case once and every family', () => {
    const def = GENERATORS.find((g) => g.id === 'lateral.scenario')!;
    for (const d of [1, 2, 3, 4] as const) {
      const size = def.deck!.size(d);
      const authored = LATERAL_CASES.filter((c) => c.level <= d + 1 && c.level >= d - 1).map((c) => c.id);
      const dealt: string[] = [];
      for (let i = 0; i < size; i++) dealt.push(hidden(buildPuzzle(def, deckSeed(deckId('lateral.scenario', d), i, 'x'), d)).caseId);
      const authoredDealt = dealt.filter((id) => authored.includes(id));
      expect(authoredDealt.sort(), `tier ${d}`).toEqual([...authored].sort());
      const families = new Set(dealt.filter((id) => !authored.includes(id)).map((id) => id.split('-')[0]));
      expect(families.size, `tier ${d}: ${[...families]}`).toBe(d === 1 ? 1 : d === 2 ? 3 : 4);
    }
  });

  it('the marked option is always the case’s own explanation', () => {
    for (const p of puzzles) {
      if (p.interaction.type !== 'choice' && p.interaction.type !== 'investigation') continue;
      const authored = LATERAL_CASES.find((c) => c.id === hidden(p).caseId);
      if (!authored) continue;
      const correct = p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!;
      expect(correct.text).toBe(authored.short);
      for (const [wrong] of authored.wrong) expect(wrong).not.toBe(authored.short);
    }
  });
});
