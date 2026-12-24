import { describe, expect, it } from 'vitest';
import { CASES } from './cases';
import { analyseCase, contradictionHolds, expectedCandidates, methodsLeft, reachable, uncovered, verifyCase } from './verify';
import type { MysteryCase } from './types';

describe('murder mystery campaign', () => {
  it('has at least six cases with distinct settings, methods and culprits', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(6);
    expect(new Set(CASES.map((c) => c.id)).size).toBe(CASES.length);
    expect(new Set(CASES.map((c) => c.truth.method)).size).toBe(CASES.length);
    expect(new Set(CASES.map((c) => c.structure)).size).toBe(CASES.length);
  });

  it('covers every case format, each with at least four suspects and real red herrings', () => {
    const formats = new Set(CASES.map((c) => c.format ?? 'whodunit'));
    for (const f of ['whodunit', 'howdunit', 'accident', 'two-culprits', 'columbo']) expect(formats.has(f as never), `no ${f} case`).toBe(true);
    for (const c of CASES) {
      expect(c.suspects.length, c.id).toBeGreaterThanOrEqual(4);
      expect(c.solution.redHerrings.length, c.id).toBeGreaterThanOrEqual(2);
      expect(
        c.contradictions.some((k) => k.redHerring),
        c.id,
      ).toBe(true);
    }
  });

  for (const c of CASES) {
    describe(c.title, () => {
      it('passes the case verifier', () => {
        expect(verifyCase(c)).toEqual([]);
      });
      it('leaves exactly the suspects its format expects', () => {
        expect([...analyseCase(c).candidates].sort()).toEqual(expectedCandidates(c));
      });
      it('every statement and piece of evidence can be reached', () => {
        const r = reachable(c);
        for (const s of c.suspects) for (const x of s.statements) expect(r.statements.has(x.id), `${c.id}: ${x.id}`).toBe(true);
        for (const e of c.evidence) expect(r.evidence.has(e.id), `${c.id}: ${e.id}`).toBe(true);
      });
      it('any method evidence leaves exactly the true method', () => {
        if (!c.evidence.some((e) => e.facts.some((f) => f.t === 'method'))) return;
        expect(methodsLeft(c)).toEqual([c.truth.method]);
      });
      it('every suspect has a motive (no suspect is trivially innocent)', () => {
        for (const s of c.suspects) expect(s.motive.length).toBeGreaterThan(10);
      });
      it('every contradiction is genuine', () => {
        for (const k of c.contradictions) expect(contradictionHolds(c, k)).toBe(true);
      });
      it('the answer stays unique even if any single red-herring record is removed', () => {
        for (const ev of c.evidence) {
          if (!ev.facts.length || !ev.facts.every((f) => f.t === 'record')) continue;
          const trimmed: MysteryCase = { ...c, evidence: c.evidence.filter((e) => e.id !== ev.id) };
          expect([...analyseCase(trimmed).candidates].sort(), `${c.id} without ${ev.id}`).toEqual(expectedCandidates(c));
        }
      });
    });
  }

  it('rejects an unreachable statement, a bad unlock and a method the evidence rules out', () => {
    const c = CASES.find((x) => x.id === 'chalet')!;
    const orphan: MysteryCase = {
      ...c,
      suspects: c.suspects.map((s) => (s.id === 'theo' ? { ...s, statements: s.statements.map((x) => (x.id === 'theo-2' ? { ...x, unlock: { evidence: 'theo-nonsense' } } : x)) } : s)),
    };
    expect(verifyCase(orphan).some((p) => p.includes('unknown evidence'))).toBe(true);
    // an unlock cycle: the statement needs evidence that only that statement can turn up
    const cycle: MysteryCase = {
      ...c,
      suspects: c.suspects.map((s) => (s.id === 'bastian' ? { ...s, statements: s.statements.map((x) => (x.id === 'bastian-2' ? { ...x, unlock: { evidence: 'snowcat' } } : x)) } : s)),
    };
    expect(verifyCase(cycle).some((p) => p.includes('can never be'))).toBe(true);
    const hosp = CASES.find((x) => x.id === 'hospital')!;
    const wrongMethod: MysteryCase = { ...hosp, truth: { ...hosp.truth, method: 'hosp-air' } };
    expect(verifyCase(wrongMethod).some((p) => p.includes('leaves methods'))).toBe(true);
  });

  it('detects a broken case (a second suspect left without an alibi)', () => {
    const c = CASES[0];
    const broken: MysteryCase = { ...c, evidence: c.evidence.filter((e) => !e.facts.some((f) => f.t === 'elsewhere' && f.who === 'agnes')) };
    expect(analyseCase(broken).candidates.length).toBe(2);
    expect(verifyCase(broken).length).toBeGreaterThan(0);
  });

  it('interval arithmetic', () => {
    expect(
      uncovered(
        [10, 20],
        [
          [0, 12],
          [15, 30],
        ],
      ),
    ).toEqual([[13, 14]]);
    expect(uncovered([10, 20], [[0, 30]])).toEqual([]);
  });
});
