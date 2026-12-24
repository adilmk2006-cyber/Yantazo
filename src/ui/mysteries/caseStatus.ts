/** A case's status as the archive shows it (Phase 6c). */
import type { CaseProgress } from '../../state/stores';

export type CaseStatusKey = 'unopened' | 'progress' | 'solved' | 'first' | 'revealed';

export function caseStatus(prog: CaseProgress | undefined): { key: CaseStatusKey; label: string; icon: string } {
  if (!prog) return { key: 'unopened', label: 'Unopened', icon: 'lock' };
  if (prog.solved && prog.firstResult === 'correct') return { key: 'first', label: 'Solved first try', icon: 'trophy' };
  if (prog.solved) return { key: 'solved', label: 'Solved', icon: 'check' };
  if (prog.revealed) return { key: 'revealed', label: 'Solution revealed', icon: 'unlock' };
  if (prog.inspected.length || prog.interviewed.length || prog.contradictions.length || prog.accusations.length) return { key: 'progress', label: 'In progress', icon: 'mystery' };
  return { key: 'unopened', label: 'Unopened', icon: 'lock' };
}
