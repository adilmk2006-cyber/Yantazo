// @vitest-environment jsdom
/**
 * UI tests for payoff matrices (G2): the table (row and column headers, each
 * box read out in words), "which outcomes are stable?" with the answer
 * table ringing the stable boxes in words, "None of them", and a wrong mix
 * with its reason.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { gameMatrix } from '../../engine/generators/games/matrix';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, PayoffVisual, Puzzle } from '../../engine/types';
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
function findQ(d: Difficulty, re: RegExp, extra: (p: Puzzle) => boolean = () => true): Puzzle {
  for (let k = 0; k < 400; k++) {
    try {
      const p = buildPuzzle(gameMatrix, `ui-mat-${d}-${k}`, d);
      if (re.test(p.prompt) && extra(p)) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error(`no puzzle for ${re}`);
}
const table = (p: Puzzle) => {
  const b = p.display.blocks.find((x) => x.type === 'visual');
  if (!b || b.type !== 'visual' || b.visual.kind !== 'payoff') throw new Error('no table');
  return b.visual as PayoffVisual;
};

describe('payoff matrices', () => {
  it('the table has row and column headers and reads every box out in words', () => {
    const p = findQ(3, /What remains/);
    play(p);
    const v = table(p);
    const t = screen.getByRole('table');
    for (const c of v.cols) expect(within(t).getByRole('columnheader', { name: c })).toBeTruthy();
    for (const r of v.rows) expect(within(t).getByRole('rowheader', { name: r })).toBeTruthy();
    expect(within(t).getByText(`${v.rows[1]} with ${v.cols[2]}: ${v.rowPlayer} ${v.pay[1][2][0]}, ${v.colPlayer} ${v.pay[1][2][1]}`)).toBeTruthy();
    expect(t.querySelectorAll('td.pf-cell').length).toBe(9);
  });

  it('stable outcomes: the right boxes are accepted and the answer table rings them with the word "stable"', () => {
    const p = findQ(2, /stable —/, (q) => q.answer.type === 'multi' && !q.answer.correct.includes('none'));
    play(p);
    if (p.interaction.type !== 'multi' || p.answer.type !== 'multi') throw new Error('not multi');
    const ids = p.answer.correct;
    for (const c of p.interaction.choices.filter((x) => ids.includes(x.id))) fireEvent.click(screen.getByRole('checkbox', { name: new RegExp(c.text!.replace(/[()]/g, '\\$&')) }));
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
    expect(screen.getAllByText('stable').length).toBe(ids.length);
  });

  it('"None of them" is right when no box is stable', () => {
    const p = findQ(2, /stable —/, (q) => q.answer.type === 'multi' && q.answer.correct.includes('none'));
    play(p);
    fireEvent.click(screen.getByRole('checkbox', { name: /None of them/ }));
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('a wrong mixing probability says why', () => {
    const p = findQ(4, /How often/);
    play(p);
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const correctId = p.answer.correct;
    const wrong = p.interaction.choices.find((c) => c.id !== correctId)!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${wrong.text!.replace('/', '\\/')}`) }));
    submit();
    const reason = p.explanation.alternatives.find((x) => x.choiceId === wrong.id)!.reason;
    expect(screen.getByText(reason, { exact: false })).toBeTruthy();
  });
});
