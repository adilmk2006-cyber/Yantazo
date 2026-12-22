/** Screen-reader descriptions of Chance-room scenes (kept in the engine so they are tested). */
import type { ChanceVisual, IconArrayVisual } from '../types';
import { num } from './baserate';

const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export function describeChance(v: ChanceVisual): string {
  switch (v.scene) {
    case 'doors':
      return `${v.n} doors in a row, numbered 1 to ${v.n}. Your pick: door ${v.picked + 1}. Open and empty: ${list(v.open.map((d) => `door ${d + 1}`))}. The others are closed.`;
    case 'dice':
      return `${v.dice.length} dice: ${list(v.dice.map((d, k) => `${d.label ?? `die ${k + 1}`} ${d.face === null ? 'not shown' : `showing ${d.face}`}`))}.`;
    case 'special-dice':
      return `Three dice with unusual faces: ${v.dice.map((d) => `${d.name}: ${d.faces.join(', ')}`).join('; ')}.`;
    case 'cards':
      return `${v.cards.length ? `Face up: ${list(v.cards.map((c) => `${c.rank} of ${c.suit}`))}. ` : ''}${v.hidden} card${v.hidden === 1 ? '' : 's'} face down.`;
    case 'coins':
      return v.rows.map((r) => `${r.label}: ${r.coins.map((c) => (c === 'H' ? 'heads' : c === 'T' ? 'tails' : 'not shown')).join(', ')}`).join('. ') + '.';
    case 'children':
      return `Two children: ${list(v.kids.map((k) => `the ${k.label}, ${k.known ?? 'unknown'}`))}.`;
    case 'colours':
      return `${v.people} people and ${v.colours} colours to choose from.`;
  }
}

/** "100 bags, one icon each: 13 forbidden item, beeped (true alarm); 2 …; 24 …; and 61 harmless, no beep." */
export function describeIconArray(v: IconArrayVisual): string {
  const n = (ch: string) => [...v.icons].filter((x) => x === ch).length;
  const what = v.caption ? v.caption.charAt(0).toUpperCase() + v.caption.slice(1) : `${num(v.icons.length)} ${v.noun}`;
  return `${what}, one icon each: ${n('H')} ${v.labels.hit}; ${n('M')} ${v.labels.miss}; ${n('F')} ${v.labels.false}; and ${num(n('Q'))} ${v.labels.quiet}.`;
}
