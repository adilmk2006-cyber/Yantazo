/**
 * Phase 9.2 — every keyboard shortcut, defined once: its keys, what it does
 * and the part of the screen it belongs to. Components test key presses with
 * `hit(e, id)` and the shortcuts dialog is built from the same list, so the
 * two cannot drift apart.
 *
 * Key names are KeyboardEvent.key values; "Ctrl+" also accepts ⌘ on a Mac.
 * A part of the screen is listed only while it is on the page: components
 * call `useShortcutScope(scope)`.
 */
import { useEffect, useSyncExternalStore } from 'react';

export const SCOPES = {
  'grid-entry': 'Number and letter grids',
  'grid-shade': 'Shading grid',
  'suspect-grid': 'Suspect grid',
  'grid-press': 'Board of lights',
  pipes: 'Pipes',
  'grid-edges': 'Drawing a loop',
  'island-links': 'Joining islands',
  grid: 'Moving around a grid',
  'grid-edit': 'Changing a grid',
  cipher: 'Cipher boxes',
  'cipher-wheel': 'Cipher wheel',
  'sum-bench': 'Letter sums',
  'code-guess': 'Code lock',
  mines: 'Minefield',
  show: 'Show me',
  options: 'Tabs and button groups',
  global: 'Everywhere',
} as const;
export type Scope = keyof typeof SCOPES;

interface ShortcutDef {
  id: string;
  scope: Scope;
  keys: readonly string[];
  text: string;
  /** Works whatever modifier keys are held (moving around). */
  loose?: true;
  /** Shown instead of the keys, for "type any letter" entries that no single key describes. */
  typed?: string;
  /** Handled by the browser on native controls; listed for reference. */
  native?: true;
}

export const SHORTCUTS = [
  { id: 'grid-entry.type', scope: 'grid-entry', keys: [], typed: '1–9 or a letter', text: 'Write a symbol in the cell' },
  { id: 'grid-entry.notes', scope: 'grid-entry', keys: ['n'], text: 'Switch between answers and notes' },
  { id: 'grid-shade.fill', scope: 'grid-shade', keys: [' ', 'f'], text: 'Shade the cell or put a star in it, or undo that' },
  { id: 'grid-shade.cross', scope: 'grid-shade', keys: ['x'], text: 'Cross the cell out or put a dot in it, or undo that' },
  { id: 'suspect-grid.criminal', scope: 'suspect-grid', keys: ['c'], text: 'Mark the person as a criminal' },
  { id: 'suspect-grid.innocent', scope: 'suspect-grid', keys: ['i'], text: 'Mark the person as innocent' },
  { id: 'suspect-grid.tool', scope: 'suspect-grid', keys: [' '], text: 'Mark the person with the chosen tool' },
  { id: 'mines.open', scope: 'mines', keys: ['Enter', ' '], text: 'Open the cell, or the neighbours of a number that has all its flags' },
  { id: 'mines.flag', scope: 'mines', keys: ['f'], text: 'Put a flag on the cell, or take it off' },
  { id: 'grid-press.press', scope: 'grid-press', keys: ['Enter', ' '], text: 'Press the cell' },
  { id: 'grid-press.undo', scope: 'grid-press', keys: ['Ctrl+z', 'Backspace'], text: 'Take back the last press' },
  { id: 'pipes.turn', scope: 'pipes', keys: ['Enter', ' '], text: 'Turn the tile clockwise' },
  { id: 'pipes.back', scope: 'pipes', keys: ['b'], text: 'Turn the tile back, anticlockwise' },
  { id: 'grid-edges.top', scope: 'grid-edges', keys: ['w'], text: 'Top side: line, cross, then blank' },
  { id: 'grid-edges.left', scope: 'grid-edges', keys: ['a'], text: 'Left side: line, cross, then blank' },
  { id: 'grid-edges.bottom', scope: 'grid-edges', keys: ['s'], text: 'Bottom side: line, cross, then blank' },
  { id: 'grid-edges.right', scope: 'grid-edges', keys: ['d'], text: 'Right side: line, cross, then blank' },
  { id: 'island-links.up', scope: 'island-links', keys: ['w'], text: 'Join upwards: one, two, then none' },
  { id: 'island-links.left', scope: 'island-links', keys: ['a'], text: 'Join to the left: one, two, then none' },
  { id: 'island-links.down', scope: 'island-links', keys: ['s'], text: 'Join downwards: one, two, then none' },
  { id: 'island-links.right', scope: 'island-links', keys: ['d'], text: 'Join to the right: one, two, then none' },
  { id: 'grid.up', scope: 'grid', keys: ['ArrowUp'], text: 'Move up', loose: true },
  { id: 'grid.down', scope: 'grid', keys: ['ArrowDown'], text: 'Move down', loose: true },
  { id: 'grid.left', scope: 'grid', keys: ['ArrowLeft'], text: 'Move left', loose: true },
  { id: 'grid.right', scope: 'grid', keys: ['ArrowRight'], text: 'Move right', loose: true },
  { id: 'grid.first', scope: 'grid', keys: ['Ctrl+Home'], text: 'Go to the first cell' },
  { id: 'grid.last', scope: 'grid', keys: ['Ctrl+End'], text: 'Go to the last cell' },
  { id: 'grid.row-start', scope: 'grid', keys: ['Home'], text: 'Go to the start of the row', loose: true },
  { id: 'grid.row-end', scope: 'grid', keys: ['End'], text: 'Go to the end of the row', loose: true },
  { id: 'grid-edit.clear', scope: 'grid-edit', keys: ['Backspace', 'Delete'], text: 'Clear the cell' },
  { id: 'grid-edit.redo', scope: 'grid-edit', keys: ['Ctrl+y', 'Ctrl+Shift+z'], text: 'Redo' },
  { id: 'grid-edit.undo', scope: 'grid-edit', keys: ['Ctrl+z'], text: 'Undo' },
  { id: 'cipher.type', scope: 'cipher', keys: [], typed: 'A–Z', text: 'Write a letter; every box with the same code changes' },
  { id: 'cipher.next', scope: 'cipher', keys: ['ArrowRight', 'ArrowDown'], text: 'Next box', loose: true },
  { id: 'cipher.previous', scope: 'cipher', keys: ['ArrowLeft', 'ArrowUp'], text: 'Previous box', loose: true },
  { id: 'cipher.first', scope: 'cipher', keys: ['Home'], text: 'First box', loose: true },
  { id: 'cipher.last', scope: 'cipher', keys: ['End'], text: 'Last box', loose: true },
  { id: 'cipher.back', scope: 'cipher', keys: ['Backspace'], text: 'Clear the box; in an empty box, go back one', loose: true },
  { id: 'cipher.delete', scope: 'cipher', keys: ['Delete'], text: 'Clear the box and stay', loose: true },
  { id: 'cipher-wheel.forward', scope: 'cipher-wheel', keys: ['ArrowRight', 'ArrowUp'], text: 'Turn the wheel one letter on', loose: true },
  { id: 'cipher-wheel.back', scope: 'cipher-wheel', keys: ['ArrowLeft', 'ArrowDown'], text: 'Turn the wheel one letter back', loose: true },
  { id: 'cipher-wheel.reset', scope: 'cipher-wheel', keys: ['Home'], text: 'Set the wheel to no shift', loose: true },
  { id: 'sum-bench.type', scope: 'sum-bench', keys: [], typed: '0–9', text: 'Give the letter a digit and move on' },
  { id: 'sum-bench.next', scope: 'sum-bench', keys: ['ArrowRight'], text: 'Next letter', loose: true },
  { id: 'sum-bench.previous', scope: 'sum-bench', keys: ['ArrowLeft'], text: 'Previous letter', loose: true },
  { id: 'sum-bench.first', scope: 'sum-bench', keys: ['Home'], text: 'First letter', loose: true },
  { id: 'sum-bench.last', scope: 'sum-bench', keys: ['End'], text: 'Last letter', loose: true },
  { id: 'sum-bench.back', scope: 'sum-bench', keys: ['Backspace'], text: 'Clear the letter; if it is empty, go back one', loose: true },
  { id: 'sum-bench.delete', scope: 'sum-bench', keys: ['Delete'], text: 'Clear the letter and stay', loose: true },
  { id: 'code-guess.type', scope: 'code-guess', keys: [], typed: '1–8', text: 'Put that symbol in the chosen position and move on' },
  { id: 'code-guess.back', scope: 'code-guess', keys: ['Backspace', 'Delete'], text: 'Clear the position; if it is empty, clear the one before' },
  { id: 'show.play', scope: 'show', keys: [' '], text: 'Play or pause' },
  { id: 'show.back', scope: 'show', keys: ['ArrowLeft'], text: 'One step back' },
  { id: 'show.forward', scope: 'show', keys: ['ArrowRight'], text: 'One step forward' },
  { id: 'options.next', scope: 'options', keys: ['ArrowRight'], text: 'Next option', loose: true },
  { id: 'options.previous', scope: 'options', keys: ['ArrowLeft'], text: 'Previous option', loose: true },
  { id: 'options.first', scope: 'options', keys: ['Home'], text: 'First option', loose: true },
  { id: 'options.last', scope: 'options', keys: ['End'], text: 'Last option', loose: true },
  { id: 'global.help', scope: 'global', keys: ['?'], text: 'Show or close this list' },
  { id: 'global.next', scope: 'global', keys: ['Tab'], text: 'Go to the next button, link or field', native: true },
  { id: 'global.previous', scope: 'global', keys: ['Shift+Tab'], text: 'Go to the previous one', native: true },
  { id: 'global.press', scope: 'global', keys: ['Enter', ' '], text: 'Press the button or choose the option you are on', loose: true },
  { id: 'global.close', scope: 'global', keys: ['Escape'], text: 'Close a dialog, menu or tip', loose: true },
] as const satisfies readonly ShortcutDef[];

export type ShortcutId = (typeof SHORTCUTS)[number]['id'];
export type Shortcut = ShortcutDef & { id: ShortcutId };

const byId = new Map<string, ShortcutDef>(SHORTCUTS.map((s) => [s.id, s]));

export interface KeyLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}

function split(spec: string) {
  const parts = spec.split('+');
  const key = parts.pop()!;
  return { key, ctrl: parts.includes('Ctrl'), shift: parts.includes('Shift') };
}

/** Does this key press trigger the shortcut? */
export function hit(e: KeyLike, id: ShortcutId): boolean {
  const s = byId.get(id)!;
  const ctrl = !!(e.ctrlKey || e.metaKey);
  return s.keys.some((spec) => {
    const k = split(spec);
    if (e.key.toLowerCase() !== k.key.toLowerCase()) return false;
    if (s.loose) return true;
    if (k.ctrl !== ctrl || (!ctrl && e.altKey)) return false;
    return !ctrl || k.shift === !!e.shiftKey;
  });
}

/** The cell an arrow, Home or End key moves to in a grid (the same cell at an edge), or null for any other key. */
export function gridMove(e: KeyLike, cur: number, rows: number, cols: number): number | null {
  const r = Math.floor(cur / cols);
  const c = cur % cols;
  if (hit(e, 'grid.up')) return r > 0 ? cur - cols : cur;
  if (hit(e, 'grid.down')) return r < rows - 1 ? cur + cols : cur;
  if (hit(e, 'grid.left')) return c > 0 ? cur - 1 : cur;
  if (hit(e, 'grid.right')) return c < cols - 1 ? cur + 1 : cur;
  if (hit(e, 'grid.first')) return 0;
  if (hit(e, 'grid.last')) return rows * cols - 1;
  if (hit(e, 'grid.row-start')) return r * cols;
  if (hit(e, 'grid.row-end')) return r * cols + cols - 1;
  return null;
}

/* ---------------- how keys are shown ---------------- */

const SYMBOL: Record<string, { show: string; say: string }> = {
  ArrowUp: { show: '↑', say: 'Up arrow' },
  ArrowDown: { show: '↓', say: 'Down arrow' },
  ArrowLeft: { show: '←', say: 'Left arrow' },
  ArrowRight: { show: '→', say: 'Right arrow' },
  ' ': { show: 'Space', say: 'Space' },
  Escape: { show: 'Esc', say: 'Escape' },
  '?': { show: '?', say: 'Question mark' },
};
/** The parts of a key combination as shown on key caps and as read aloud. */
export function keyParts(spec: string): { show: string; say: string }[] {
  const { key, ctrl, shift } = split(spec);
  const cap = SYMBOL[key] ?? { show: key.length === 1 ? key.toUpperCase() : key, say: key.length === 1 ? key.toUpperCase() : key };
  return [...(ctrl ? [{ show: 'Ctrl', say: 'Control' }] : []), ...(shift ? [{ show: 'Shift', say: 'Shift' }] : []), cap];
}
/** The first key of a shortcut as words for instructions, e.g. "Ctrl+Z". */
export const keyLabel = (id: ShortcutId) =>
  keyParts(byId.get(id)!.keys[0])
    .map((p) => p.show)
    .join('+');

/* ---------------- what is on screen, and the dialog ---------------- */

const active = new Map<Scope, number>();
let open = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

/** Lists a group of shortcuts in the dialog while the component is on the page. */
export function useShortcutScope(...scopes: Scope[]) {
  const key = scopes.join(' ');
  useEffect(() => {
    const list = key.split(' ').filter(Boolean) as Scope[];
    for (const s of list) active.set(s, (active.get(s) ?? 0) + 1);
    return () => {
      for (const s of list) active.set(s, (active.get(s) ?? 1) - 1);
    };
  }, [key]);
}

export function setShortcutsOpen(next: boolean) {
  if (open === next) return;
  open = next;
  changed();
}
export function useShortcutsOpen(): boolean {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => open,
  );
}

/** The shortcuts that work right now, grouped by the part of the screen they belong to; the global ones come last. */
export function currentShortcuts(): { scope: Scope; title: string; items: Shortcut[] }[] {
  return (Object.keys(SCOPES) as Scope[])
    .filter((s) => s === 'global' || (active.get(s) ?? 0) > 0)
    .map((scope) => ({ scope, title: SCOPES[scope], items: SHORTCUTS.filter((x) => x.scope === scope) as Shortcut[] }));
}

const TEXT_INPUTS = ['text', 'search', 'number', 'email', 'url', 'tel', 'password', 'date', 'time'];
/** True while the player is typing: in a text field, a letter or digit box, a list, or editable text. */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) return TEXT_INPUTS.includes(target.type);
  return target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target.isContentEditable;
}
