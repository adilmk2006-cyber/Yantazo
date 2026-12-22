// @vitest-environment jsdom
/**
 * UI tests for clocks and calendars (W15): the clock face (labelled, hands
 * at the right angles, a mirrored face really reflected), a typed answer,
 * the month grid (the 1st in the right column, ringed days listed in the
 * label) and a wrong pick with its reason.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { wingClock } from '../../engine/generators/wing/clock';
import { wingCalendar } from '../../engine/generators/wing/calendar';
import { buildPuzzle } from '../../engine/registry';
import type { CalendarVisual, ClockVisual, Difficulty, Puzzle } from '../../engine/types';
import type { GeneratorDef } from '../../engine/generator';
import { describeCalendar, describeClock } from '../../engine/curios/describe';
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

function find(def: GeneratorDef, d: Difficulty, mode: string): Puzzle {
  for (let k = 0; k < 200; k++) {
    try {
      const p = buildPuzzle(def, `ui-cc-${d}-${k}`, d);
      if ((p.hidden as { mode: string }).mode === mode) return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  }
  throw new Error(`no ${mode} puzzle`);
}

function play(p: Puzzle) {
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled={true} timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
    </GameProvider>,
  );
}

describe('clocks', () => {
  it('the face is labelled with its time, the hands sit at the right angles, and a typed answer counts', () => {
    const p = find(wingClock, 2, 'angle');
    play(p);
    const v = p.display.blocks.find((b) => b.type === 'visual')!;
    if (v.type !== 'visual') throw new Error('no clock');
    const clock = v.visual as ClockVisual;
    const svg = screen.getByRole('img', { name: describeClock(clock) });
    expect(Number(svg.querySelector('.ck-minute-hand')!.getAttribute('data-deg'))).toBe(6 * (clock.minutes % 60));
    expect(Number(svg.querySelector('.ck-hour-hand')!.getAttribute('data-deg'))).toBe(0.5 * (clock.minutes % 720));
    if (p.answer.type !== 'number') throw new Error('not a number');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: String(p.answer.value) } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    expect(screen.getByText('Correct!')).toBeTruthy();
  });

  it('a mirrored clock is reflected as a whole and says so', () => {
    const p = find(wingClock, 1, 'mirror');
    play(p);
    const svg = screen.getByRole('img', { name: /seen in a mirror/ });
    expect(svg.querySelector('g')!.getAttribute('transform')).toBe('scale(-1,1)');
  });
});

describe('calendars', () => {
  it('the month grid puts the 1st under the right weekday and rings the marked days', () => {
    const p = find(wingCalendar, 3, 'five');
    play(p);
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const correctId = p.answer.correct;
    const right = p.interaction.choices.find((c) => c.id === correctId)!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(right.text!) }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    const v = p.explanation.answerVisual as CalendarVisual;
    const fig = screen.getByRole('img', { name: describeCalendar(v) });
    const cells = [...fig.querySelectorAll('.cal-day')];
    expect(cells[v.first].textContent).toBe('1');
    expect(cells.slice(0, v.first).every((c) => c.textContent === '')).toBe(true);
    expect(cells.filter((c) => c.classList.contains('is-marked')).map((c) => Number(c.textContent))).toEqual(v.marks.map((m) => m.day));
  });

  it('a wrong pick in a day riddle says why', () => {
    const p = find(wingCalendar, 1, 'riddle');
    play(p);
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
    const correctId = p.answer.correct;
    const wrong = p.interaction.choices.find((c) => c.id !== correctId)!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(wrong.text!) }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    expect(screen.getByText('Not this time')).toBeTruthy();
    const reason = p.explanation.alternatives.find((a) => a.choiceId === wrong.id)!.reason;
    expect(screen.getByText(reason, { exact: false })).toBeTruthy();
  });
});
