/** Phase 7: what each case format asks of the player, and how an accusation is judged. */
import type { CaseFormat, MysteryCase } from '../../mysteries/types';
import type { CaseProgress } from '../../state/stores';

export const FORMAT_INFO: Record<CaseFormat, { label: string; ask: string }> = {
  whodunit: { label: 'Whodunit', ask: 'Name the culprit, how it was done, and the evidence that settles it.' },
  howdunit: { label: 'Howdunit', ask: 'You know who did it. Prove how — the method, and the evidence that shows it.' },
  accident: { label: 'Accident or murder?', ask: 'Decide whether anyone killed the victim at all — and if so, who and how.' },
  'two-culprits': { label: 'Two culprits', ask: 'Two people share the guilt. Name both, how it was done, and the evidence that settles it.' },
  columbo: { label: 'Prove it', ask: 'You know who the killer is from the start. Break their alibi with the evidence.' },
};

export const formatOf = (c: MysteryCase): CaseFormat => c.format ?? 'whodunit';

/** The culprit is shown rather than chosen. */
export const culpritGiven = (c: MysteryCase) => formatOf(c) === 'howdunit' || formatOf(c) === 'columbo';

/** A stored accusation's culprit: an id, '' for "nobody" (accident), or "a+b" (two culprits). */
export function culpritCorrect(c: MysteryCase, choice: string): boolean {
  if (formatOf(c) === 'two-culprits') return choice.split('+').sort().join('+') === [...(c.truth.culprits ?? [])].sort().join('+');
  return choice === c.truth.culprit;
}

export function culpritLabel(c: MysteryCase, choice: string): string {
  const name = (id: string) => c.suspects.find((s) => s.id === id)?.name ?? id;
  if (choice === '') return 'nobody — it was not murder';
  return choice.split('+').map(name).join(' and ');
}

/** Statements the player has heard: interviewed suspects' open statements, plus those unlocked by presenting evidence. */
export function heardStatements(c: MysteryCase, prog: CaseProgress): Set<string> {
  const presented = new Set(prog.presented ?? []);
  return new Set(c.suspects.filter((s) => prog.interviewed.includes(s.id)).flatMap((s) => s.statements.filter((x) => !x.unlock || presented.has(`${s.id}:${x.unlock.evidence}`)).map((x) => x.id)));
}

/** Evidence the player can find: open evidence, plus items turned up by a statement already heard. */
export function foundEvidence(c: MysteryCase, prog: CaseProgress): Set<string> {
  const heard = heardStatements(c, prog);
  return new Set(c.evidence.filter((e) => !e.unlock || heard.has(e.unlock.statement)).map((e) => e.id));
}
