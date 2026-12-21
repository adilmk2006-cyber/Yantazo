/**
 * Narrated solutions for logic-grid families (sudoku, skyscrapers, …).
 *
 * The narration shows at least the first six steps and every step up to the
 * last one that is not a single — so the closing "the remaining cells follow
 * by singles" is always true. When that runs long, routine steps below the
 * puzzle's key technique are summarised between the key steps; a chain that
 * is still too long keeps its first nine lines and names (and counts) the
 * deductions that follow.
 */
export interface NarratedStep {
  tech: string;
  text: string;
  /** Cells that received a value in this step. */
  placed: number[];
}

export interface NarrateOptions {
  /** The puzzle's key technique ('singles' when it needs nothing more). */
  top: string;
  /** Technique difficulty ranks. */
  rank: Record<string, number>;
  /** Steps that place one cell by elimination alone (naked / hidden singles). */
  isSingle(tech: string): boolean;
  /** Plural names for the long-chain summary ("pointing pairs"). */
  names: Record<string, string>;
  /** May this step be folded into a summary line? Default: a single ranked below the key technique. */
  routine?(step: NarratedStep): boolean;
  /** Text for a folded run. Default: "Then N more cells follow by singles." */
  summarise?(run: NarratedStep[]): string;
  /** Closing line for the steps not shown. Default: "The remaining N cells follow by singles." */
  rest?(cells: number): string;
  /** What fills the gaps between the deductions named in a long-chain summary. Default 'singles'. */
  between?: string;
}

export const listing = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const MAX_LINES = 11;

export function placedCount(list: NarratedStep[]): number {
  return list.reduce((k, s) => k + s.placed.length, 0);
}

export function followBySingles(k: number): string {
  return `cell${k === 1 ? '' : 's'} follow${k === 1 ? 's' : ''} by singles.`;
}

export function narrateSteps(steps: NarratedStep[], o: NarrateOptions): string[] {
  const lastHard = steps.reduce((k, s, i) => (o.isSingle(s.tech) ? k : i), -1);
  const firstTop = o.top === 'singles' ? -1 : steps.findIndex((s) => s.tech === o.top);
  const need = Math.min(steps.length, Math.max(6, lastHard + 1, firstTop + 1));
  const topRank = o.top === 'singles' ? 0 : o.rank[o.top];
  const routine = o.routine ?? ((s: NarratedStep) => o.isSingle(s.tech) && o.rank[s.tech] < Math.max(1, topRank));
  const summarise = o.summarise ?? ((run: NarratedStep[]) => `Then ${placedCount(run)} more ${followBySingles(placedCount(run))}`);
  // entries cover steps up to index `to` (exclusive)
  const entries: { text: string; to: number }[] = [];
  let runFrom = -1;
  const flush = (to: number) => {
    if (runFrom >= 0) entries.push({ text: summarise(steps.slice(runFrom, to)), to });
    runFrom = -1;
  };
  steps.slice(0, need).forEach((s, i) => {
    if (need > 10 && i >= 3 && routine(s)) {
      if (runFrom < 0) runFrom = i;
      return;
    }
    flush(i);
    entries.push({ text: s.text, to: i + 1 });
  });
  flush(need);
  if (entries.length > MAX_LINES) {
    const kept = entries.slice(0, 9);
    const after = steps.slice(kept[kept.length - 1].to);
    const hard = after.filter((s) => !o.isSingle(s.tech));
    const kinds = [...new Set(hard.map((s) => o.names[s.tech] ?? s.tech))];
    const closing = o.rest ?? ((k: number) => `The remaining ${k} ${followBySingles(k)}`);
    const tail = hard.length
      ? `After that, ${hard.length} more deduction${hard.length === 1 ? '' : 's'} (${listing(kinds)}), with ${o.between ?? 'singles'} in between, fill the remaining ${placedCount(after)} cells.`
      : closing(placedCount(after));
    return [...kept.map((e) => e.text), tail];
  }
  const rest = placedCount(steps.slice(need));
  const closing = o.rest ?? ((k: number) => `The remaining ${k} ${followBySingles(k)}`);
  return [...entries.map((e) => e.text), ...(rest ? [closing(rest)] : [])];
}
