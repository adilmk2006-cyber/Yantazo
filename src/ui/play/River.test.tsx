// @vitest-environment jsdom
/**
 * UI tests for river crossings (W20): pick who goes with toggle buttons and
 * cross; a crossing that breaks a rule is named at once; undo; a different
 * plan within the limit is accepted; a plan over the limit is not.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingRiver } from '../../engine/generators/wing/river';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, Puzzle } from '../../engine/types';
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
function findKind(d: Difficulty, kind: string): Puzzle {
  for (let k = 0; k < 400; k++) {
    try {
      const p = buildPuzzle(wingRiver, `ui-riv-${d}-${k}`, d);
      if (p.interaction.type === 'moves' && p.interaction.spec.kind === kind) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error(`no ${kind} puzzle`);
}
const name = (p: Puzzle, id: string) => (p.interaction.type === 'moves' ? p.interaction.spec.items.find((x) => x.id === id)!.name : id);
const pick = (n: string) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${n}( \\(\\d+ min\\))?( ✓)?$`) }));
const cross = () => fireEvent.click(screen.getByRole('button', { name: /^Cross the (river|bridge)/ }));

describe('river crossings', () => {
  it('toggle buttons pick who goes; a crossing that breaks a rule is named, and undo takes it back', () => {
    const p = findKind(1, 'escort');
    play(p);
    if (p.interaction.type !== 'moves') throw new Error('not moves');
    const spec = p.interaction.spec;
    const escort = spec.items[0];
    // send the escort with the item that is not in danger from being left, if any; otherwise just the escort — find a move that breaks a rule
    const bad = spec.items.slice(1).find((x) => {
      const left = spec.items
        .slice(1)
        .filter((y) => y.id !== x.id)
        .map((y) => y.id);
      return spec.harms!.some(([a, b]) => left.includes(a) && left.includes(b));
    })!;
    pick(escort.name);
    pick(bad.name);
    expect(screen.getByRole('button', { name: new RegExp(`^${bad.name} ✓$`) }).getAttribute('aria-pressed')).toBe('true');
    cross();
    expect(screen.getByText(/That breaks a rule/)).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Crossings so far' }).textContent).toContain(`${escort.name} and ${bad.name}`);
    fireEvent.click(screen.getByRole('button', { name: 'Undo last crossing' }));
    expect(screen.queryByRole('list', { name: 'Crossings so far' })).toBeNull();
  });

  it('the best plan, played with the buttons, is accepted', () => {
    const p = findKind(4, 'couples');
    play(p);
    if (p.answer.type !== 'moves') throw new Error('not moves');
    for (const g of p.answer.example) {
      for (const id of g) pick(name(p, id));
      cross();
    }
    expect(screen.getByText(/^Everyone is across: 11 crossings/)).toBeTruthy();
    submit();
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('a bridge plan over the time limit is marked wrong with the reason', () => {
    const p = findKind(4, 'torch');
    play(p);
    if (p.interaction.type !== 'moves') throw new Error('not moves');
    const people = [...p.interaction.spec.items].sort((a, b) => a.time! - b.time!);
    const fast = people[0];
    // the fastest walks everyone over, one at a time
    people.slice(1).forEach((x, i) => {
      pick(fast.name);
      pick(x.name);
      cross();
      if (i < people.length - 2) {
        pick(fast.name);
        cross();
      }
    });
    submit();
    expect(screen.getByText('Not this time')).toBeTruthy();
    expect(screen.getAllByText(/the limit is/).length).toBeGreaterThan(0);
  });
});
