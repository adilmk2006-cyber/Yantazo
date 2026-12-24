/**
 * A readable verification report for one case (Phase 7, `npm run verify:case`):
 * the verifier's verdict, how the evidence covers the murder window for each
 * suspect, each elimination and the evidence it cites, and every
 * contradiction with whether it really holds.
 */
import type { MysteryCase } from './types';
import { analyseCase, contradictionHolds, expectedCandidates, methodsLeft, reachable, toMinutes, uncovered, verifyCase } from './verify';

const hhmm = (min: number) => {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export function caseReport(c: MysteryCase): { ok: boolean; text: string } {
  const problems = verifyCase(c);
  const a = analyseCase(c);
  const L: string[] = [];
  const name = (id: string) => c.suspects.find((s) => s.id === id)?.name ?? id;
  L.push(`CASE ${c.id} — ${c.title}`);
  L.push(problems.length ? `VERDICT: FAIL (${problems.length} problem${problems.length === 1 ? '' : 's'})` : 'VERDICT: PASS');
  for (const p of problems) L.push(`  ! ${p}`);
  L.push('');
  L.push(a.window ? `Murder window: ${hhmm(a.window[0])}–${hhmm(a.window[1])} (${a.window[1] - a.window[0]} min)` : 'Murder window: not established');
  L.push('Coverage of the window by verified whereabouts:');
  for (const s of a.suspects) {
    const away = c.evidence.flatMap((e) => e.facts.filter((f) => f.t === 'elsewhere' && f.who === s.id).map((f) => ({ e, f: f as Extract<typeof f, { t: 'elsewhere' }> })));
    const gaps = a.window
      ? uncovered(
          a.window,
          away.map(({ f }) => [toMinutes(f.from, c.crossesMidnight), toMinutes(f.to, c.crossesMidnight)] as [number, number]),
        )
      : [];
    const cover = away.length ? away.map(({ e, f }) => `${f.from}–${f.to} ${f.where} [${e.id}]`).join('; ') : 'none';
    const gapText = !a.window ? 'n/a' : gaps.length ? gaps.map(([x, y]) => `${hhmm(x)}–${hhmm(y)}`).join(', ') : 'none';
    L.push(
      `  ${s.id === c.truth.culprit ? '*' : ' '} ${name(s.id)}: means ${s.means === null ? 'unknown' : s.means ? 'yes' : 'no'}, access ${s.access ? 'yes' : 'no'}, unaccounted ${gapText} → ${s.possible ? 'POSSIBLE' : 'excluded'}`,
    );
    L.push(`      covered by: ${cover}`);
  }
  L.push(`Format: ${c.format ?? 'whodunit'}`);
  L.push(`Candidates left by the evidence: ${a.candidates.map(name).join(', ') || 'nobody'} (expected ${expectedCandidates(c).map(name).join(', ') || 'nobody'})`);
  const methodFacts = c.evidence.some((e) => e.facts.some((f) => f.t === 'method'));
  if (methodFacts) L.push(`Methods the evidence leaves: ${methodsLeft(c).join(', ') || 'none'} (expected ${c.truth.method})`);
  const locks = c.suspects.flatMap((s) => s.statements).filter((x) => x.unlock).length + c.evidence.filter((e) => e.unlock).length;
  if (locks) {
    const r = reachable(c);
    const all = c.suspects.flatMap((s) => s.statements).length + c.evidence.length;
    L.push(`Unlocks: ${locks}; reachable ${r.statements.size + r.evidence.size} of ${all} statements and items`);
  }
  L.push('');
  L.push('Eliminations:');
  for (const e of c.solution.eliminations) {
    const s = a.suspects.find((x) => x.id === e.suspectId);
    const cites = e.evidence.filter((id) => s?.excludedBy.includes(id));
    L.push(
      `  ${cites.length ? 'ok ' : 'BAD'} ${name(e.suspectId)} — cites ${e.evidence.join(', ')}${cites.length ? ` (excluding: ${cites.join(', ')})` : ` (none of these excludes them; excluded by ${s?.excludedBy.join(', ') || 'nothing'})`}`,
    );
  }
  L.push('');
  L.push('Contradictions:');
  for (const k of c.contradictions)
    L.push(`  ${contradictionHolds(c, k) ? 'holds' : 'FAILS'} ${k.id}: ${k.statementId} × ${k.evidenceId} → exposes ${name(k.exposes)}${k.redHerring ? ' (red herring)' : ''}`);
  return { ok: problems.length === 0, text: L.join('\n') };
}
