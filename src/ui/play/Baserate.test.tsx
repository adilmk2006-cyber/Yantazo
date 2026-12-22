// @vitest-environment jsdom
/**
 * UI tests for base-rate puzzles (W13): the icon array (one shape per kind,
 * labelled for screen readers, a legend with counts), the picture in the
 * question at tier 1 only, a right and a wrong answer with the reason shown,
 * and the two-check picture's caption.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingBaserate } from '../../engine/generators/wing/baserate';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, IconArrayVisual, Puzzle } from '../../engine/types';
import { describeIconArray } from '../../engine/chance/describe';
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

function puzzle(d: Difficulty): Puzzle {
  for (let k = 0; k < 40; k++) {
    try {
      return buildPuzzle(wingBaserate, `ui-br-${d}-${k}`, d);
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error('no base-rate puzzle');
}

function play(p: Puzzle) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled={true} timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
}

const pick = (p: Puzzle, right: boolean) => {
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice puzzle');
  const correctId = p.answer.correct;
  const c = p.interaction.choices.find((x) => (x.id === correctId) === right)!;
  fireEvent.click(screen.getByRole('radio', { name: new RegExp(c.text!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }));
  fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
  return c;
};

describe('base-rate puzzles', () => {
  it('tier 1 shows everyone as an icon array: one shape per kind, labelled, with a legend', () => {
    const p = puzzle(1);
    play(p);
    const v = p.explanation.answerVisual as IconArrayVisual;
    const fig = screen.getByRole('img', { name: describeIconArray(v) });
    const count = (ch: string) => [...v.icons].filter((x) => x === ch).length;
    // triangles for alarms (filled real, hollow not), circles for quiet ones (filled real, hollow not)
    expect(fig.querySelectorAll('svg[aria-hidden] path.ia-hit')).toHaveLength(count('H'));
    expect(fig.querySelectorAll('svg[aria-hidden] path.ia-false')).toHaveLength(count('F'));
    expect(fig.querySelectorAll('svg[aria-hidden] circle.ia-miss')).toHaveLength(count('M'));
    expect(fig.querySelectorAll('svg[aria-hidden] circle.ia-quiet')).toHaveLength(count('Q'));
    const legend = [...fig.querySelectorAll('.ia-legend li')].map((li) => li.textContent);
    expect(legend).toEqual([`${count('H')} ${v.labels.hit}`, `${count('M')} ${v.labels.miss}`, `${count('F')} ${v.labels.false}`, `${count('Q')} ${v.labels.quiet}`]);
    pick(p, true);
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('above tier 1 the picture waits for the explanation; a wrong pick says why', () => {
    const p = puzzle(3);
    play(p);
    expect(screen.queryByRole('img', { name: /one icon each/ })).toBeNull();
    const wrong = pick(p, false);
    expect(screen.getByText('Not this time')).toBeTruthy();
    const reason = p.explanation.alternatives.find((a) => a.choiceId === wrong.id)!.reason;
    expect(screen.getByText(reason, { exact: false })).toBeTruthy();
    expect(screen.getByRole('img', { name: /one icon each/ })).toBeTruthy();
  });

  it('two checks in a row: the picture is what the first check flagged, and says so', () => {
    const p = puzzle(4);
    play(p);
    pick(p, true);
    const v = p.explanation.answerVisual as IconArrayVisual;
    expect(v.caption).toMatch(/the first check flagged/);
    const fig = screen.getByRole('img', { name: /^The \d+ .* the first check flagged, after the second check, one icon each:/ });
    expect(within(fig as HTMLElement).getByText(/the first check flagged/)).toBeTruthy();
  });
});
