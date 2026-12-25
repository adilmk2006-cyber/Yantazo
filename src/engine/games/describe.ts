/** Screen-reader descriptions of the Games room pictures. */
import type { BallotsVisual, BidsVisual, CodeBoardVisual, DuelVisual, HatsVisual, GameTreeNodeV, GameTreeVisual, HeapsVisual, PayoffVisual, RankingsVisual, RoadsVisual } from '../types';
import { LETTERS, SKINS } from './nim';

export function describeHeaps(v: HeapsVisual): string {
  const s = SKINS.find((x) => x.key === v.skin)!;
  const n = (k: number) => `${k} ${k === 1 ? s.item : s.items}`;
  const parts = v.heaps.map((h, i) => {
    const gone = v.taken?.[i] ? ` (${v.taken[i]} just taken)` : '';
    return v.heaps.length === 1 ? `${n(h)}${gone}` : `${s.heap} ${LETTERS[i]}: ${n(h)}${gone}`;
  });
  return v.heaps.length === 1 ? `One ${s.heap} of ${parts[0]}.` : `${v.heaps.length} ${s.heap}s — ${parts.join('; ')}.`;
}

export function describeBallots(v: BallotsVisual): string {
  const list = (xs: string[]) => xs.join('; ');
  const blocs = v.blocs ? `Rankings, favourite first. ${list(v.blocs.map((b) => `${b.n} ${v.voters}: ${b.rank.map((c) => v.names[c]).join(', then ')}`))}.` : '';
  const rounds = (v.rounds ?? []).map((r) => {
    const votes = v.names.flatMap((n, i) => (r.votes[i] === null ? [] : [`${n} ${r.votes[i]}`]));
    const out = r.out.length ? ` Out: ${r.out.map((c) => v.names[c]).join(', ')}.` : '';
    return `${r.title}: ${votes.join(', ')}.${out}${r.win === undefined ? '' : ` ${v.names[r.win]} wins.`}`;
  });
  return [blocs, ...rounds].filter(Boolean).join(' ');
}

export const bidAmount = (v: BidsVisual, x: number) => (v.unit === 'pounds' ? `£${x}` : `${x} ${x === 1 ? 'way' : 'ways'}`);
export function describeBids(v: BidsVisual): string {
  const rows = v.rows.map((r, i) => `${r.name}: ${r.amount === null ? 'not known' : bidAmount(v, r.amount)}${r.note ? ` (${r.note})` : ''}${v.winners?.includes(i) ? ', wins' : ''}`);
  const marks = (v.marks ?? []).map((m) => ` ${m.label}: ${bidAmount(v, m.at)}.`);
  return `${v.title}. ${rows.join('; ')}.${marks.join('')}`;
}

export function describeRoads(v: RoadsVisual): string {
  const one = v.roads.map((r) => {
    const mark = r.state === 'new' ? 'new road ' : r.state === 'closed' ? 'closed road ' : '';
    return `${mark}${v.nodes[r.a].label} to ${v.nodes[r.b].label}: ${r.label}${r.load ? `, ${r.load}` : ''}`;
  });
  return `One-way roads. ${one.join('; ')}.`;
}

export function describeRankings(v: RankingsVisual): string {
  const side = (a: RankingsVisual['left'], b: RankingsVisual['left']) => `${a.title}. ${a.names.map((n, i) => `${n}: ${a.ranks[i].map((j) => b.names[j]).join(', then ')}`).join('; ')}.`;
  const pairs = v.pairs ? ` Pairs: ${v.pairs.map((j, i) => `${v.left.names[i]} with ${v.right.names[j]}`).join(', ')}.` : '';
  return `Ranked lists, best first. ${side(v.left, v.right)} ${side(v.right, v.left)}${pairs}`;
}

export const markText = (m: { exact: number; near: number }) => `${m.exact} exact, ${m.near} misplaced`;
export const codeText = (symbols: readonly string[], code: readonly number[]) => code.map((s) => symbols[s]).join(', ');
export function describeCodeBoard(v: CodeBoardVisual): string {
  if (v.rows.length === 1 && !v.rows[0].mark) return codeText(v.symbols, v.rows[0].code);
  const legend = v.legend ? `Symbols: ${v.symbols.join(', ')}. ` : '';
  const rows = v.rows.map(
    (r, i) => `Guess ${i + 1}: ${codeText(v.symbols, r.code)}${r.mark ? ` — ${markText(r.mark)}` : ''}${r.left === undefined ? '' : `, ${r.left} ${r.left === 1 ? 'code fits' : 'codes fit'}`}`,
  );
  return `${legend}${rows.join('. ')}${rows.length ? '.' : ''}`;
}

export function describePayoff(v: PayoffVisual): string {
  const ring = new Set((v.ring ?? []).map(([r, c]) => `${r},${c}`));
  const boxes = v.rows.flatMap((rn, r) => v.cols.map((cn, c) => `${rn} with ${cn}: ${v.rowPlayer} ${v.pay[r][c][0]}, ${v.colPlayer} ${v.pay[r][c][1]}${ring.has(`${r},${c}`) ? ' (stable)' : ''}`));
  const struck = v.struck && (v.struck.rows.length || v.struck.cols.length) ? ` Removed: ${[...v.struck.rows.map((r) => v.rows[r]), ...v.struck.cols.map((c) => v.cols[c])].join(', ')}.` : '';
  return `Payoff table in ${v.unit}: ${v.rowPlayer} picks a row (${v.rows.join(' or ')}), ${v.colPlayer} picks a column (${v.cols.join(' or ')}). ${boxes.join('; ')}.${struck}`;
}

export function describeTree(v: GameTreeVisual): string {
  const go = (n: GameTreeNodeV): string => {
    if (n.payoff) return `${v.players[0]} ${n.payoff[0]}, ${v.players[1]} ${n.payoff[1]}`;
    const pick = v.chosen?.[n.id];
    return `${v.players[n.player!]} chooses: ${n.moves!.map((m, i) => `${m.action}${pick === i ? ' (chosen)' : ''} → ${go(m.to)}`).join('; or ')}`;
  };
  return `Game tree. ${go(v.root)}.`;
}

export function describeDuel(v: DuelVisual): string {
  const ord = ['first', 'second', 'third'];
  const parts = v.shooters.map((x, i) => `${x.name} hits ${x.chance} of the time and fires ${ord[v.order.indexOf(i)]}${v.survive ? `; survives with chance ${v.survive[i]}` : ''}`);
  return `Three shooters at the corners of a triangle: ${parts.join('; ')}.`;
}

export function describeHats(v: HatsVisual): string {
  const hat = (h: number | null) => (h === null ? 'a hidden hat' : `a ${v.colours[h].name} hat`);
  const ppl = v.people.map((p) => `${p.name} (${hat(p.hat)})`);
  return v.layout === 'line'
    ? `People in a line, from the back to the front: ${ppl.join(', ')}. Each faces the front and sees everyone ahead.`
    : `People in a circle: ${ppl.join(', ')}. Each sees everyone else.`;
}
