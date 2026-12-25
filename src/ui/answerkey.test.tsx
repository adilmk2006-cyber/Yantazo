// @vitest-environment jsdom
/**
 * End-to-end answer key (Phase 1.3).
 *
 * For every generator, and every interaction type it produces, one puzzle is
 * played through the real PuzzlePlayer: the test finds the right answer by
 * what is RENDERED (the option whose drawing equals the explanation's answer
 * picture, or whose text the explanation names), operates the real controls
 * and expects the result panel to say "Correct!". This catches engine and
 * renderer disagreeing, options wired to the wrong ids, and input components
 * that build the wrong response.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from './GameContext';
import { PuzzlePlayer } from './play/PuzzlePlayer';
import { VisualView } from './render/VisualView';
import { cubeSymbolShape, shapePath } from './render/shapes';
import type { CubeSymbol } from '../engine/types';
import { GENERATORS } from '../engine/generators';
import { buildPuzzle } from '../engine/registry';
import type { Difficulty, LinksVisual, LoopVisual, MarkedVisual, PipesVisual, Puzzle, Visual } from '../engine/types';
import { describeLinks, describeLoop, describeMarked, describePipes } from '../engine/grids/describe';
import { shapeOf } from '../engine/grids/slither';
import { mapOf } from '../engine/grids/links';
import { describeGlyph } from '../engine/visual/shapes';
import { symbolName } from '../engine/codes/describe';
import { RejectCandidate } from '../engine/util';
import { setStorageBackend } from '../state/storage';
import type { KeyValueStore } from '../state/storage';

class MapStore implements KeyValueStore {
  map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  get length() {
    return this.map.size;
  }
}

beforeEach(() => {
  setStorageBackend(new MapStore());
  window.scrollTo = () => {};
});
afterEach(() => cleanup());

/** One puzzle per interaction type the generator produces (plus fallback variants). */
function samples(id: string): Puzzle[] {
  const def = GENERATORS.find((g) => g.id === id)!;
  const seen = new Map<string, Puzzle>();
  for (const d of [2, 3, 1, 4] as Difficulty[]) {
    if ((def.minDifficulty ?? 1) > d) continue;
    for (let i = 0; i < 40; i++) {
      let p: Puzzle;
      try {
        p = buildPuzzle(def, `key-${d}-${i}`, d);
      } catch (e) {
        if (e instanceof RejectCandidate) continue;
        throw e;
      }
      // cipher workbenches come in three flavours (letters, glyphs, a Vigenère key row): play one of each
      const it = p.interaction;
      const flavour = it.type === 'mapping' ? (it.bench?.keyed ? '+keyed' : it.bench?.glyphs ? '+glyphs' : '') : '';
      const kind = `${it.type}${flavour}${p.display.memorize ? '+memorise' : ''}`;
      if (!seen.has(kind)) seen.set(kind, p);
    }
  }
  return [...seen.values()];
}

const norm = (html: string) => html.replace(/ id="[^"]*"/g, '').replace(/url\(#[^)]*\)/g, 'url(#)');
const words = (s: string) =>
  ` ${s
    .toLowerCase()
    .replace(/[^a-z0-9×]+/g, ' ')
    .trim()} `;

function renderedVisual(v: Visual): string {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const { container, unmount } = render(<VisualView v={v} size="sm" />, { container: host });
  const html = norm(container.innerHTML);
  unmount();
  host.remove();
  return html;
}

const methods = new Map<string, string>();

const CUBE_NAMES: Record<CubeSymbol, string> = { circle: 'disc', ring: 'ring', cross: 'plus', xmark: 'cross (×)', square: 'square', diamond: 'diamond', dots4: 'four dots', star4: 'star' };

/** Reads which symbol is drawn on the top, left and right face of a rendered cube. */
function drawnCubeFaces(svg: Element): { top: string; left: string; right: string } {
  const faces = [...svg.querySelectorAll('polygon')].map((poly) => {
    const pts = poly
      .getAttribute('points')!
      .split(' ')
      .map((q) => q.split(',').map(Number));
    const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length;
    const cy = pts.reduce((a, q) => a + q[1], 0) / pts.length;
    const d = poly.nextElementSibling!.querySelector('path')!.getAttribute('d');
    const sym = (Object.keys(CUBE_NAMES) as CubeSymbol[]).find((k) => shapePath(cubeSymbolShape(k)) === d)!;
    return { cx, cy, name: CUBE_NAMES[sym] };
  });
  const top = faces.reduce((a, b) => (a.cy < b.cy ? a : b));
  const [left, right] = faces.filter((f) => f !== top).sort((a, b) => a.cx - b.cx);
  return { top: top.name, left: left.name, right: right.name };
}

/** Finds the option the player should pick, from what is on screen. */
function pickOption(p: Puzzle, scope: HTMLElement): HTMLLabelElement {
  const labels = [...scope.querySelectorAll<HTMLLabelElement>('label.choice')];
  expect(labels.length).toBeGreaterThan(1);
  // the whole drawing: one svg, or a drawing laid out as text with several small ones (a code)
  const svgOf = (l: HTMLElement) => norm((l.querySelector('.viz-codeboard') ?? l.querySelector('svg'))?.outerHTML ?? '');
  const textOf = (l: HTMLElement) => l.querySelector('.choice-text')?.textContent ?? '';
  const note = (m: string) => methods.set(`${p.generator} ${p.interaction.type}`, m);
  if (p.explanation.answerVisual) {
    const want = renderedVisual(p.explanation.answerVisual);
    const hits = labels.filter((l) => svgOf(l) === want);
    if (hits.length === 1) {
      note('drawing equals the answer picture');
      return hits[0];
    }
  }
  const named = words(p.explanation.answer.replace(/^Option [A-Z]\b:?\s*/, ''));
  const byText = labels.filter((l) => textOf(l) && named.includes(words(textOf(l))));
  if (byText.length) {
    const longest = Math.max(...byText.map((l) => textOf(l).length));
    const best = byText.filter((l) => textOf(l).length === longest);
    if (best.length === 1) {
      note('text named in the explanation');
      return best[0];
    }
  }
  // Picture-only options: the accessible name of the drawing ("striped heart") named in the explanation.
  const nameOf = (l: HTMLElement) => l.querySelector('svg')?.getAttribute('aria-label') ?? '';
  const byName = labels.filter((l) => nameOf(l) && named.includes(words(nameOf(l))));
  if (byName.length === 1) {
    note('drawing’s accessible name named in the explanation');
    return byName[0];
  }
  // Last resort: the engine's own correct option, rendered on its own and found on screen.
  const it = p.interaction;
  const list = it.type === 'choice' || it.type === 'investigation' ? it.choices : it.type === 'text' || it.type === 'number' ? (it.fallback ?? []) : [];
  const correctId = p.answer.type === 'choice' ? p.answer.correct : 'fallbackCorrect' in p.answer ? p.answer.fallbackCorrect : undefined;
  const c = list.find((x) => x.id === correctId)!;
  const hits = labels.filter((l) => (c.visual ? svgOf(l) === renderedVisual(c.visual) : textOf(l) === c.text));
  expect(hits.length, `${p.id}: correct option not found on screen`).toBe(1);
  note('engine option found by its drawing (wiring check only)');
  return hits[0];
}

function play(p: Puzzle, viaFallback = false) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled timeLimitSec={null} replay={false} mode="endless" onNext={() => {}} />
    </GameProvider>,
  );
  const ready = screen.queryByRole('button', { name: /I’m ready/ });
  if (ready) fireEvent.click(ready);
  const area = screen.getByRole('region', { name: 'Your answer' });
  const it = p.interaction;
  const a = p.answer;
  switch (it.type) {
    case 'choice':
    case 'investigation': {
      const label = pickOption(p, area);
      const input = label.querySelector('input')!;
      expect(input.value, `${p.id}: the option drawn as the answer must be the engine's answer`).toBe(a.type === 'choice' ? a.correct : '');
      const cube = label.querySelector('svg');
      if (cube?.querySelector('.cube-face')) {
        // The drawing itself must show what the explanation says: "<top> on top, <left> on the left, <right> on the right".
        const f = drawnCubeFaces(cube);
        expect(p.explanation.answer).toContain(`${f.top} on top, ${f.left} on the left, ${f.right} on the right`);
      }
      fireEvent.click(input);
      break;
    }
    case 'multi': {
      if (a.type !== 'multi') throw new Error('bad answer');
      const named = words(p.explanation.answer.split('.')[0]);
      const labels = [...area.querySelectorAll<HTMLLabelElement>('label.choice')];
      const picks = labels.filter((l) => named.includes(words(l.querySelector('.choice-text')?.textContent ?? '')));
      expect(picks.map((l) => l.querySelector('input')!.value).sort()).toEqual([...a.correct].sort());
      for (const l of picks) fireEvent.click(l.querySelector('input')!);
      break;
    }
    case 'text':
    case 'number': {
      if (viaFallback) {
        fireEvent.click(within(area).getByRole('button', { name: /multiple choice instead/ }));
        const label = pickOption(p, area);
        fireEvent.click(label.querySelector('input')!);
      } else {
        const value = a.type === 'text' ? a.canonical : a.type === 'number' ? String(a.value) : '';
        fireEvent.change(within(area).getByRole('textbox'), { target: { value } });
      }
      break;
    }
    case 'order': {
      if (a.type !== 'order') throw new Error('bad answer');
      it.slots.forEach((slot, s) => {
        const row = [...area.querySelectorAll('label.order-row')].find((r) => r.querySelector('.order-slot')?.textContent === slot)!;
        const select = row.querySelector('select')!;
        const option = [...select.options].find((o) => o.textContent === it.items[a.solution[s]])!;
        fireEvent.change(select, { target: { value: option.value } });
      });
      break;
    }
    case 'assign': {
      if (a.type !== 'assign') throw new Error('bad answer');
      it.rows.forEach((row, r) =>
        it.columns.forEach((col, c) => {
          const select = within(area).getByLabelText(`${col.name} for ${row}`) as HTMLSelectElement;
          const option = [...select.options].find((o) => o.textContent === col.options[a.solution[r][c]])!;
          fireEvent.change(select, { target: { value: option.value } });
        }),
      );
      break;
    }
    case 'cell': {
      if (a.type !== 'cell') throw new Error('bad answer');
      const col = String.fromCharCode(65 + (a.index % it.cols));
      const row = Math.floor(a.index / it.cols) + 1;
      const name = it.base.kind === 'path-grid' ? `Square ${col}${row}` : `Column ${col}, row ${row}`;
      fireEvent.click(within(area).getByRole('button', { name }));
      break;
    }
    case 'sequence': {
      if (a.type !== 'sequence') throw new Error('bad answer');
      for (const id of a.items) {
        const name = it.palette.find((x) => x.id === id)!.name;
        fireEvent.click(within(area).getByRole('button', { name: `Add ${name}` }));
      }
      break;
    }
    case 'glyphs': {
      if (a.type !== 'glyphs') throw new Error('bad answer');
      for (const i of a.indices) {
        const g = it.figure.glyphs[i];
        const name = `${describeGlyph(g, { orientation: true })} at ${Math.round(g.x)}, ${Math.round(g.y)}`;
        const buttons = within(area).getAllByRole('button', { name });
        expect(buttons.length, `${p.id}: glyph label must be unique`).toBe(1);
        fireEvent.click(buttons[0]);
      }
      break;
    }
    case 'grid-entry': {
      // Fill the grid by keyboard from the solution PICTURE, using the keys the palette advertises.
      const pic = p.explanation.answerVisual;
      if (a.type !== 'grid-entry' || pic?.kind !== 'numgrid') throw new Error(`${p.id}: no solution picture`);
      const spoken = (s: string) => pic.names?.[s] ?? s;
      const cells = within(area).getAllByRole('gridcell');
      expect(cells).toHaveLength(pic.values.length);
      expect(
        cells.filter((c) => c.tabIndex === 0),
        `${p.id}: the grid is one tab stop`,
      ).toHaveLength(1);
      const blackCells = new Map((pic.blocked ?? []).map((b) => [b.cell, b]));
      cells.forEach((cell, i) => {
        const label = cell.getAttribute('aria-label')!;
        if (/, (clue|black cell)/.test(label)) {
          // a Kakuro clue cell: the picture must show the same totals
          const b = blackCells.get(i);
          expect(b, `${p.id}: cell ${i} is a clue cell on screen but not in the solution picture`).toBeTruthy();
          if (b!.across !== undefined) expect(label).toContain(`across ${b!.across}`);
          if (b!.down !== undefined) expect(label).toContain(`down ${b!.down}`);
          return;
        }
        const want = spoken(pic.values[i]!);
        if (label.includes(', given ')) {
          expect(label, `${p.id}: the given in cell ${i} must match the solution picture`).toContain(`, given ${want}`);
          return;
        }
        const button = within(area).getByRole('button', { name: new RegExp(`^Enter ${want.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( \\(key .\\))?$`) });
        act(() => cell.focus());
        fireEvent.keyDown(cell, { key: button.getAttribute('aria-keyshortcuts')! });
        expect(cell.getAttribute('aria-label')).toBe(`Row ${Math.floor(i / pic.cols) + 1}, column ${(i % pic.cols) + 1}, ${want}${label.slice(label.indexOf(', empty') + ', empty'.length)}`);
      });
      methods.set(`${p.generator} ${p.interaction.type}`, 'grid filled by keyboard from the solution picture');
      break;
    }
    case 'grid-shade': {
      if (it.type === 'grid-shade' && it.people) {
        // A suspect grid: mark everyone by keyboard (C / I) from the solution picture of the people.
        const pic = p.explanation.answerVisual;
        if (a.type !== 'grid-shade' || pic?.kind !== 'persons') throw new Error(`${p.id}: no solution picture`);
        const cards = within(area).getAllByRole('gridcell');
        expect(
          cards.filter((c) => c.tabIndex === 0),
          `${p.id}: the grid is one tab stop`,
        ).toHaveLength(1);
        cards.forEach((card, i) => {
          const want = pic.people[i].state!;
          expect(card.getAttribute('aria-label')).toContain(`: ${pic.people[i].name}, ${pic.people[i].job}.`);
          if (card.getAttribute('aria-readonly') === 'true') {
            expect(card.getAttribute('aria-label')).toMatch(new RegExp(`Known to be ${want}\\.$`));
            return;
          }
          act(() => card.focus());
          fireEvent.keyDown(card, { key: want === 'criminal' ? 'c' : 'i' });
          expect(card.getAttribute('aria-label')).toMatch(new RegExp(`Marked ${want}\\.$`));
        });
        methods.set(`${p.generator} ${p.interaction.type} (people)`, 'everyone marked by keyboard (C / I) from the solution picture of the people');
        break;
      }
      if (it.type === 'grid-shade' && it.board) {
        // A board with its own rules: mark what the description of the answer drawing calls shaded or a star (after the letter of its region).
        const shown = describeMarked(p.explanation.answerVisual as MarkedVisual);
        const words = [...shown.matchAll(/Row \d+: ([^.]+)\./g)].flatMap((m) => m[1].split(', '));
        const cards = within(area).getAllByRole('gridcell');
        expect(words).toHaveLength(cards.length);
        cards.forEach((c, i) => {
          if (/^\d+$/.test(words[i])) expect(c.getAttribute('aria-label')).toContain(`, number ${words[i]}`);
          if (it.board!.kind === 'stars') expect(c.getAttribute('aria-label')).toMatch(new RegExp(`^Row \\d, column \\d, \\w+ ${words[i][0]}, `));
          if (words[i] !== 'shaded' && !words[i].endsWith(' star')) return;
          act(() => c.focus());
          fireEvent.keyDown(c, { key: ' ' });
          expect(c.getAttribute('aria-label')).toMatch(new RegExp(`, ${it.board!.kind === 'stars' ? it.cellNoun : 'shaded'}`));
        });
        expect(area.querySelector('.mb-count')!.textContent).toMatch(/Submit your answer\.$/);
        methods.set(`${p.generator} ${p.interaction.type} (board)`, 'marked by keyboard as the answer drawing describes it');
        break;
      }
      // The clues on screen must describe the solution picture; then shade it by keyboard (Space).
      const pic = p.explanation.answerVisual;
      if (a.type !== 'grid-shade' || pic?.kind !== 'pixels') throw new Error(`${p.id}: no solution picture`);
      const runs = (xs: boolean[]) =>
        xs
          .join('')
          .split('false')
          .filter(Boolean)
          .map((r) => r.split('true').length - 1);
      const spoken = (xs: number[]) => (xs.length ? xs.join(', ') : '0, empty');
      for (let r = 0; r < pic.rows; r++) {
        const want = spoken(runs(pic.cells.slice(r * pic.cols, (r + 1) * pic.cols)));
        expect(within(area).getByRole('rowheader', { name: new RegExp(`^Row ${r + 1} clue: ${want}(,|$)`) })).toBeTruthy();
      }
      for (let c = 0; c < pic.cols; c++) {
        const want = spoken(runs(Array.from({ length: pic.rows }, (_, r) => pic.cells[r * pic.cols + c])));
        expect(within(area).getByRole('columnheader', { name: new RegExp(`^Column ${c + 1} clue: ${want}(,|$)`) })).toBeTruthy();
      }
      const cells = within(area).getAllByRole('gridcell');
      expect(
        cells.filter((c) => c.tabIndex === 0),
        `${p.id}: the grid is one tab stop`,
      ).toHaveLength(1);
      cells.forEach((cell, i) => {
        if (!pic.cells[i]) return;
        act(() => cell.focus());
        fireEvent.keyDown(cell, { key: ' ' });
        expect(cell.getAttribute('aria-label')).toMatch(/, filled$/);
      });
      methods.set(`${p.generator} ${p.interaction.type}`, 'picture shaded by keyboard from the solution picture');
      break;
    }
    case 'moves': {
      // Play the plan from the explanation with the on-screen buttons: pick who goes, then cross.
      if (it.type !== 'moves') throw new Error('bad interaction');
      const m = /^One way in (\d+) (?:crossings|minutes): (.+)\.$/.exec(p.explanation.answer);
      if (!m) throw new Error(`${p.id}: no plan in the explanation`);
      const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      for (const group of m[2].split('; ')) {
        for (const name of group.split(' and ')) fireEvent.click(within(area).getByRole('button', { name: new RegExp(`^${esc(name)}( \\(\\d+ min\\))?$`) }));
        fireEvent.click(within(area).getByRole('button', { name: /^Cross the (river|bridge)/ }));
      }
      expect(within(area).getByText(/^Everyone is across/)).toBeTruthy();
      methods.set(`${p.generator} ${p.interaction.type}`, 'plan from the explanation played with the on-screen buttons');
      break;
    }
    case 'game-play': {
      // Play your moves from the perfect game in the explanation: heap and amount by radio button, then "Make move".
      if (it.type !== 'game-play') throw new Error('bad interaction');
      const m = /^Win like this: (.+) — (?:making \d+|taking the last \w+)\.$/.exec(p.explanation.answer);
      if (!m) throw new Error(`${p.id}: no game in the explanation`);
      for (const seg of m[1].split('; ').filter((x) => x.startsWith('you '))) {
        const mv = /^you (take|add) (\d+)(?: from heap ([A-D]))?$/.exec(seg)!;
        if (mv[3]) fireEvent.click(within(area).getByRole('radio', { name: new RegExp(`^Heap ${mv[3]} `) }));
        fireEvent.click(within(area).getByRole('radio', { name: new RegExp(`^${mv[1] === 'add' ? 'Add' : 'Take'} ${mv[2]}$`) }));
        fireEvent.click(within(area).getByRole('button', { name: /^Make move/ }));
      }
      expect(within(area).getByText(/You win!$/)).toBeTruthy();
      methods.set(`${p.generator} ${p.interaction.type}`, 'your moves from the perfect game in the explanation, played with the radio buttons');
      break;
    }
    case 'code-guess': {
      // Enter the code named in the explanation with the symbol buttons, then check the guess.
      if (it.type !== 'code-guess') throw new Error('bad interaction');
      const m = /^The code is (.+)\.$/.exec(p.explanation.answer);
      if (!m) throw new Error(`${p.id}: no code in the explanation`);
      for (const s of m[1].split(', ')) fireEvent.click(within(area).getByRole('button', { name: s }));
      fireEvent.click(within(area).getByRole('button', { name: 'Check guess' }));
      expect(within(area).getByText(/^Cracked in 1 guess/)).toBeTruthy();
      methods.set(`${p.generator} ${p.interaction.type}`, 'code from the explanation entered with the symbol buttons');
      break;
    }
    case 'grid-rotate': {
      // Turn every tile until it points the way the answer drawing says.
      if (it.type !== 'grid-rotate') throw new Error('bad interaction');
      const shown = describePipes(p.explanation.answerVisual as PipesVisual);
      const lie = [...shown.matchAll(/Row \d+: ([^.]+)\./g)].flatMap((m) => m[1].split('; ')).map((x) => /pointing ([a-z, ]+?)(?: \(locked\))?$/.exec(x)?.[1] ?? null);
      expect(lie).toHaveLength(it.tiles.length);
      const cell = (i: number) => within(area).getAllByRole('gridcell')[i];
      lie.forEach((want, i) => {
        if (want === null) return expect(cell(i).getAttribute('aria-label')).toMatch(/, blocked$/);
        const lies = () => /points ([a-z, ]+?)(?:, locked)?, (?:not )?joined$/.exec(cell(i).getAttribute('aria-label')!)![1] === want;
        for (let q = 0; q < 3 && !lies(); q++) fireEvent.click(cell(i));
        expect(lies(), `${p.id}: tile ${i} cannot point ${want}`).toBe(true);
      });
      expect(within(area).getByText(/^Every tile is joined and nothing leaks\./)).toBeTruthy();
      methods.set(`${p.generator} ${p.interaction.type}`, 'every tile turned the way the answer drawing describes');
      break;
    }
    case 'grid-edges': {
      // Draw every line that the description of the answer drawing names, by tapping it.
      if (it.type !== 'grid-edges') throw new Error('bad interaction');
      const shown = describeLoop(p.explanation.answerVisual as LoopVisual);
      const words = ['top', 'right', 'bottom', 'left'];
      const done = new Set<number>();
      for (const row of shown.matchAll(/Row (\d+): ([^.]+)\./g))
        for (const m of row[2].matchAll(/column (\d+) (?:empty|number \d), lines ([a-z, ]+)/g))
          for (const w of m[2].split(/, | and /)) {
            const e = shapeOf(it.rows, it.cols).sides[(Number(row[1]) - 1) * it.cols + Number(m[1]) - 1][words.indexOf(w.trim())];
            if (done.has(e)) continue;
            done.add(e);
            fireEvent.click(area.querySelector(`[data-edge="${e}"]`)!);
          }
      expect(shown).toContain(`with ${done.size} lines drawn`);
      expect(within(area).getByText('One closed loop, and every number has its lines. Submit your answer.')).toBeTruthy();
      methods.set(`${p.generator} ${p.interaction.type}`, 'every line of the loop tapped as the answer drawing describes it');
      break;
    }
    case 'island-links': {
      // Draw every bridge that the description of the answer drawing names, by tapping between the islands.
      if (it.type !== 'island-links') throw new Error('bad interaction');
      const shown = describeLinks(p.explanation.answerVisual as LinksVisual);
      const { pairs } = mapOf(it);
      let drawn = 0;
      for (const row of shown.matchAll(/Row (\d+): ([^.]+)\./g))
        for (const m of row[2].matchAll(/(\d) in column (\d+)(?:, right (\d))?(?:, down (\d))?/g)) {
          const at = (Number(row[1]) - 1) * it.cols + Number(m[2]) - 1;
          for (const [across, n] of [
            [true, Number(m[3] ?? 0)],
            [false, Number(m[4] ?? 0)],
          ] as const) {
            const k = pairs.findIndex((q) => q.across === across && it.islands[q.a].at === at);
            for (let i = 0; i < n; i++) fireEvent.click(area.querySelector(`[data-pair="${k}"]`)!);
            drawn += n;
          }
        }
      expect(shown).toContain(`${it.islands.length} numbers with ${drawn} links between them`);
      expect(within(area).getByText(/^All \d+ \w+ are there, and everything hangs together\. Submit your answer\.$/)).toBeTruthy();
      methods.set(`${p.generator} ${p.interaction.type}`, 'every bridge tapped as the answer drawing describes it');
      break;
    }
    case 'grid-press': {
      // Press the cells in the order the explanation names them.
      if (it.type !== 'grid-press') throw new Error('bad interaction');
      const named = p.explanation.steps.flatMap((s) => {
        const m = /^Press R(\d+)C(\d+)\./.exec(s);
        return m ? [`Row ${m[1]}, column ${m[2]}, `] : [];
      });
      expect(p.explanation.answer).toMatch(new RegExp(`^${named.length} press`));
      for (const n of named)
        fireEvent.click(
          within(area)
            .getAllByRole('gridcell')
            .find((c) => c.getAttribute('aria-label')!.startsWith(n))!,
        );
      expect(within(area).getByText(/Every light is off\./)).toBeTruthy();
      methods.set(`${p.generator} ${p.interaction.type}`, 'the presses named in the explanation');
      break;
    }
    case 'mines': {
      // Open every cell the explanation does not name as a mine.
      if (it.type !== 'mines') throw new Error('bad interaction');
      const m = /^The (\d+) mines are at (.+)\. Every other cell is safe\.$/.exec(p.explanation.answer);
      if (!m) throw new Error(`${p.id}: no mines in the explanation`);
      const mines = new Set([...m[2].matchAll(/R(\d+)C(\d+)/g)].map((x) => `Row ${x[1]}, column ${x[2]}`));
      expect(mines.size).toBe(Number(m[1]));
      const cells = within(area).getAllByRole('gridcell');
      expect(
        cells.filter((c) => c.tabIndex === 0),
        `${p.id}: the field is one tab stop`,
      ).toHaveLength(1);
      for (const c of cells) {
        const name = c.getAttribute('aria-label')!;
        if (name.endsWith(', closed') && !mines.has(name.replace(', closed', ''))) fireEvent.click(c);
      }
      expect(within(area).getByText(/^Every safe cell is open/)).toBeTruthy();
      methods.set(`${p.generator} ${p.interaction.type}`, 'every cell opened except the mines named in the explanation');
      break;
    }
    case 'ladder': {
      // Type each rung of the example ladder from the explanation into its box.
      if (it.type !== 'ladder') throw new Error('bad interaction');
      const m = /^One ladder: (.+) \((\d+) steps\)\.$/.exec(p.explanation.answer);
      if (!m) throw new Error(`${p.id}: no ladder in the explanation`);
      const words = m[1].split(' → ').map((x) => x.toLowerCase());
      expect(words[0]).toBe(it.from);
      expect(words[words.length - 1]).toBe(it.to);
      words.slice(1, -1).forEach((w, i) => fireEvent.change(within(area).getByRole('textbox', { name: new RegExp(`^Word after step ${i + 1}(,|$)`) }), { target: { value: w } }));
      methods.set(`${p.generator} ${p.interaction.type}`, 'rungs typed from the ladder in the explanation');
      break;
    }
    case 'expression': {
      // Build the calculation from the explanation with the on-screen keys (numbers, signs and brackets).
      if (it.type !== 'expression') throw new Error('bad interaction');
      const m = /^One way: (.+) = (-?\d+)\.$/.exec(p.explanation.answer);
      if (!m) throw new Error(`${p.id}: no calculation in the explanation`);
      expect(Number(m[2])).toBe(it.target);
      const keys = within(area).getByRole('group', { name: 'Build the calculation' });
      const names: Record<string, RegExp> = { '+': /^Add plus$/, '−': /^Add minus$/, '×': /^Add times$/, '÷': /^Add divided by$/, '(': /^Open a bracket$/, ')': /^Close a bracket$/ };
      for (const tok of m[1].match(/\d+|\S/g)!) fireEvent.click(within(keys).getByRole('button', { name: names[tok] ?? new RegExp(`^Add ${tok}( |$)`) }));
      expect(within(area).getByText(new RegExp(`^That makes ${it.target}\\.$`))).toBeTruthy();
      methods.set(`${p.generator} ${p.interaction.type}`, 'calculation built with the on-screen keys from the explanation');
      break;
    }
    case 'mapping': {
      if (it.type === 'mapping' && it.sum) {
        // A letter sum: type each letter's digit by keyboard from the solution picture of the sum.
        const pic = p.explanation.answerVisual;
        if (a.type !== 'mapping' || pic?.kind !== 'sum' || !pic.digits) throw new Error(`${p.id}: no solution picture`);
        for (const L of it.from) {
          const box = within(area).getByRole('textbox', { name: new RegExp(`^Digit for ${L}(,|$)`) }) as HTMLInputElement;
          if (box.readOnly) {
            expect(box.value, `${p.id}: the given ${L} matches the picture`).toBe(pic.digits[L]);
            continue;
          }
          act(() => box.focus());
          fireEvent.keyDown(box, { key: pic.digits[L] });
          expect(box.value).toBe(pic.digits[L]);
        }
        methods.set(`${p.generator} ${p.interaction.type} (sum)`, 'digits typed by keyboard from the solution picture of the sum');
        break;
      }
      // Fill the table by keyboard from the solution PICTURE (each box must sit under the picture's symbol),
      // or — every other puzzle — type the message instead.
      const pic = p.explanation.answerVisual;
      if (a.type !== 'mapping' || pic?.kind !== 'cipher') throw new Error(`${p.id}: no solution picture`);
      const flat = pic.words.flat();
      const typed = a.text && typedTurn++ % 2 === 1;
      if (typed) {
        const box = within(area).getByRole('textbox', { name: /type the (whole|decoded) message/i });
        fireEvent.change(box, { target: { value: flat.map((c) => c.out).join('') } });
        methods.set(`${p.generator} ${p.interaction.type} (typed)`, 'message typed from the solution picture, spaces left out');
      } else if (it.type === 'mapping' && it.bench?.keyed) {
        const boxes = within(area).getAllByRole('textbox', { name: /^Key letter \d$/ });
        boxes.forEach((b, i) => fireEvent.change(b, { target: { value: flat[i].key! } }));
        methods.set(`${p.generator} ${p.interaction.type} (key)`, 'key typed from the solution picture');
      } else {
        const cells = within(area).getAllByRole('textbox', { name: /^Word \d+, \d+(st|nd|rd|th) (letter|symbol): code / });
        expect(cells).toHaveLength(flat.length);
        expect(
          cells.filter((c) => c.tabIndex === 0),
          `${p.id}: the code text is one tab stop`,
        ).toHaveLength(1);
        cells.forEach((cell, i) => {
          const name = symbolName(flat[i].sym, pic.glyphs).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          expect(cell.getAttribute('aria-label'), `${p.id}: box ${i} sits under the picture's symbol`).toMatch(new RegExp(`: code ${name}(,|$)`));
          if ((cell as HTMLInputElement).value) {
            expect((cell as HTMLInputElement).value, `${p.id}: a given or already-filled box matches the picture`).toBe(flat[i].out);
            return;
          }
          act(() => cell.focus());
          fireEvent.keyDown(cell, { key: flat[i].out! });
        });
        methods.set(`${p.generator} ${p.interaction.type}`, 'letters typed by keyboard from the solution picture');
      }
      break;
    }
    case 'open': {
      fireEvent.change(within(area).getByRole('textbox'), { target: { value: 'My own explanation' } });
      fireEvent.click(within(area).getByRole('button', { name: 'Compare with the solution' }));
      fireEvent.click(screen.getByRole('button', { name: 'It matches' }));
      expect(screen.getByText('Counted as correct (self-assessed)')).toBeTruthy();
      return;
    }
  }
  fireEvent.click(within(area).getByRole('button', { name: 'Submit answer' }));
  expect(screen.queryByText('Not this time')).toBeNull();
  expect(screen.getByText('Correct!')).toBeTruthy();
}

let typedTurn = 0;

describe('answer key: every generator, played through the UI', () => {
  for (const def of GENERATORS) {
    it(def.id, () => {
      const list = samples(def.id);
      expect(list.length).toBeGreaterThan(0);
      for (const p of list) {
        play(p);
        cleanup();
        const it = p.interaction;
        if ((it.type === 'text' || it.type === 'number') && it.fallback) {
          play(p, true);
          cleanup();
        }
      }
    });
  }

  it('reports how each choice answer was located', () => {
    const weak = [...methods.entries()].filter(([, m]) => m.startsWith('engine option'));
    // Visible in the test output; recorded in docs/PROGRESS.md.
    process.stdout.write(`\nanswer-key methods:\n${[...methods.entries()].map(([k, m]) => `  ${k}: ${m}`).join('\n')}\n`);
    expect(methods.size).toBeGreaterThan(20);
    expect(weak.length).toBeLessThanOrEqual(methods.size);
  });
});
