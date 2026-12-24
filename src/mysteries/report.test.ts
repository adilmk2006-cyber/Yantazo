import { describe, expect, it } from 'vitest';
import { CASES } from './cases';
import { caseReport } from './report';
import type { MysteryCase } from './types';

describe('verify:case report', () => {
  it('passes every case and prints the window, each suspect, the eliminations and the contradictions', () => {
    for (const c of CASES) {
      const r = caseReport(c);
      expect(r.ok, r.text).toBe(true);
      expect(r.text).toContain('VERDICT: PASS');
      expect(r.text).toMatch(/Murder window: \d\d:\d\d–\d\d:\d\d/);
      for (const s of c.suspects) expect(r.text).toContain(s.name);
      expect((r.text.match(/^ {2}ok /gm) ?? []).length).toBe(c.solution.eliminations.length);
      expect((r.text.match(/^ {2}holds /gm) ?? []).length).toBe(c.contradictions.length);
    }
  });
  it('fails a broken case and says why', () => {
    const c = CASES[0];
    const broken: MysteryCase = { ...c, evidence: c.evidence.filter((e) => !e.facts.some((f) => f.t === 'elsewhere' && f.who === 'agnes')) };
    const r = caseReport(broken);
    expect(r.ok).toBe(false);
    expect(r.text).toContain('VERDICT: FAIL');
    expect(r.text).toMatch(/Agnes Morrow: .* POSSIBLE/);
    expect(r.text).toMatch(/BAD Agnes Morrow/);
  });
});
