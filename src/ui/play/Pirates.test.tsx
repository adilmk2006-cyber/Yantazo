// @vitest-environment jsdom
/**
 * UI tests for backward induction (G3): the pirates' worked table in the
 * result (one row per number of pirates), a typed share, the game-tree
 * picture (labelled, moves named) and the chosen moves ticked in the answer.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { gamePirates } from '../../engine/generators/games/pirates';
import { describeTree } from '../../engine/games/describe';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, GameTreeVisual, Puzzle } from '../../engine/types';
import { RejectCandidate } from '../../engine/util';
import { setStorageBackend } from '../../state/storage';
import type { KeyValueStore } from '../../state/storage';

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

function play(p: Puzzle) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled={true} timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
}

const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
function findQ(d: Difficulty, re: RegExp): Puzzle {
  for (let k = 0; k < 400; k++) {
    try {
      const p = buildPuzzle(gamePirates, `ui-pir-${d}-${k}`, d);
      if (re.test(p.prompt)) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error(`no puzzle for ${re}`);
}

describe('backward induction', () => {
  it('a typed share counts, and the result shows the table worked from the smallest case up', () => {
    const p = findQ(2, /end up with\?$/);
    play(p);
    if (p.answer.type !== 'number') throw new Error('not a number');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: String(p.answer.value) } });
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
    const t = screen.getByRole('table');
    const rows = within(t).getAllByRole('row');
    const N = p.explanation.table!.headers.length - 1;
    expect(rows.length).toBe(N + 1);
    expect(within(t).getByRole('rowheader', { name: `${'ABCDEF'[N - 1]} aboard` })).toBeTruthy();
    expect(within(t).getByRole('columnheader', { name: 'A' })).toBeTruthy();
  });

  it('the game tree is labelled and, in the answer, the chosen moves are ticked', () => {
    const p = findQ(3, /Where does the game end\?$/);
    play(p);
    const b = p.display.blocks.find((x) => x.type === 'visual');
    if (!b || b.type !== 'visual') throw new Error('no tree');
    const v = b.visual as GameTreeVisual;
    const svg = screen.getByRole('img', { name: describeTree(v) });
    expect(svg.querySelectorAll('.gt-node').length).toBeGreaterThanOrEqual(4);
    expect(svg.querySelectorAll('.is-chosen').length).toBe(0);
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const correctId = p.answer.correct;
    const right = p.interaction.choices.find((c) => c.id === correctId)!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${right.text}`) }));
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
    const answer = screen.getByRole('img', { name: describeTree(p.explanation.answerVisual as GameTreeVisual) });
    expect(answer.querySelectorAll('.is-chosen').length).toBeGreaterThan(0);
    expect(answer.textContent).toContain('✓');
  });

  it('a wrong entry outcome says why', () => {
    const p = findQ(2, /What happens\?$/);
    play(p);
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const correctId = p.answer.correct;
    const wrong = p.interaction.choices.find((c) => c.id !== correctId)!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${wrong.text}`) }));
    submit();
    const reason = p.explanation.alternatives.find((x) => x.choiceId === wrong.id)!.reason;
    expect(screen.getByText(reason, { exact: false })).toBeTruthy();
  });
});
