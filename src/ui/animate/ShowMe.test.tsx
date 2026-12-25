// @vitest-environment jsdom
/**
 * The "Show me" player (11.1): opening and closing it from a result, playing
 * by itself, the keys, the speeds, the highlighted explanation step, and the
 * still pictures with Previous and Next when motion is reduced.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { buildPuzzle, getGenerator } from '../../engine/registry';
import type { Puzzle } from '../../engine/types';
import { RejectCandidate } from '../../engine/util';
import { setStorageBackend } from '../../state/storage';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from '../play/PuzzlePlayer';
import { ShortcutsDialog } from '../components/ShortcutsDialog';
import ShowMe, { stepTime } from './ShowMe';
import { buildShow } from './build';

const realMatchMedia = window.matchMedia;
const TIMERS = ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] as const;
beforeEach(() => {
  const map = new Map<string, string>();
  setStorageBackend({
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
    key: (i) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  });
  window.scrollTo = () => {};
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.matchMedia = realMatchMedia;
});
const reduceMotion = () => {
  window.matchMedia = ((q: string) => ({ matches: q.includes('prefers-reduced-motion'), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
};

function puzzle(id: string, d: 1 | 2 | 3 | 4 = 1): Puzzle {
  for (let k = 0; k < 100; k++)
    try {
      return buildPuzzle(getGenerator(id)!, `show-ui-${k}`, d);
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  throw new Error('no puzzle');
}
const p = puzzle('spatial.folding', 2);
const show = buildShow(p)!;
const last = show.frames.length - 1;

function open(onStep = vi.fn(), onClose = vi.fn()) {
  render(
    <GameProvider>
      <ShowMe puzzle={p} onStep={onStep} onClose={onClose} />
    </GameProvider>,
  );
  return { onStep, onClose };
}
const region = () => screen.getByRole('group', { name: /^Show me/ });
const press = (key: string, target: Element = region()) => fireEvent.keyDown(target, { key });
const button = (name: string | RegExp) => within(region()).getByRole('button', { name });
/** The number of the picture on show, from its label. */
const at = () => Number(/^Picture (\d+) of/.exec(screen.getByRole('img', { name: /^Picture/ }).getAttribute('aria-label')!)![1]) - 1;
const caption = () => region().querySelector('[aria-live="polite"]')!.textContent;
/** Moves the clock on in small ticks, so that React can react in between as it does in a browser. */
const wait = (ms: number) => {
  for (let t = 0; t < ms; t += 20) act(() => void vi.advanceTimersByTime(Math.min(20, ms - t)));
};

describe('playing', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: [...TIMERS] }));

  it('starts by itself, goes through every picture and stops at the end', () => {
    const { onStep } = open();
    expect(document.activeElement).toBe(region());
    expect(at()).toBe(0);
    show.frames.forEach((f, i) => {
      expect(at()).toBe(i);
      expect(caption()).toBe(f.caption);
      expect(onStep).toHaveBeenLastCalledWith(f.step);
      if (i === last) return;
      // the next picture comes after the whole step: the movement and time to read the caption
      let ms = 0;
      while (at() === i && ms < 20000) (wait(20), (ms += 20));
      const whole = stepTime(f.caption) - (i ? 0 : 700);
      expect(ms).toBeGreaterThanOrEqual(whole - 20);
      expect(ms).toBeLessThanOrEqual(whole + 80);
    });
    wait(20000);
    expect(at()).toBe(last);
    expect(button('Play')).toBeTruthy();
  });

  it('Space pauses and plays; the arrows go one step and pause', () => {
    open();
    press(' ');
    expect(button('Play')).toBeTruthy();
    wait(20000);
    expect(at()).toBe(0);
    press('ArrowRight');
    expect(at()).toBe(1);
    wait(20000);
    expect(at()).toBe(1);
    press('ArrowRight');
    press('ArrowLeft');
    expect(at()).toBe(1);
    press('ArrowLeft');
    press('ArrowLeft');
    expect(at()).toBe(0);
    press(' ');
    expect(button('Pause')).toBeTruthy();
    wait(stepTime(show.frames[0].caption) + 100);
    expect(at()).toBe(1);
    // an arrow while it plays stops it there
    press('ArrowRight');
    expect(button('Play')).toBeTruthy();
    expect(at()).toBe(2);
  });

  it('Space on a button presses that button only', () => {
    open();
    const forward = button('Step forward');
    expect(press(' ', forward)).toBe(true); // not taken: the browser turns it into a click
    expect(button('Pause')).toBeTruthy();
    // the speed control uses the arrows for itself
    const half = within(region()).getByRole('radio', { name: '0.5×' });
    const before = at();
    press('ArrowRight', half);
    expect(at()).toBe(before);
  });

  it('restart, the step buttons, and playing again from the end', () => {
    open();
    for (let i = 0; i < last + 3; i++) fireEvent.click(button('Step forward'));
    expect(at()).toBe(last);
    expect(button('Step forward').getAttribute('aria-disabled')).toBe('true');
    wait(1000);
    fireEvent.click(button('Play'));
    expect(at()).toBe(0);
    expect(button('Pause')).toBeTruthy();
    fireEvent.click(button('Step forward'));
    fireEvent.click(button('Step back'));
    expect(at()).toBe(0);
    fireEvent.click(button('Step forward'));
    fireEvent.click(button('Step forward'));
    fireEvent.click(button('Restart'));
    expect(at()).toBe(0);
    expect(button('Pause')).toBeTruthy();
  });

  it('the speeds change the pace; one movement always takes 400 to 900 ms', () => {
    open();
    const pace = (name: string) => {
      fireEvent.click(within(region()).getByRole('radio', { name }));
      fireEvent.click(button('Restart'));
      let ms = 0;
      while (at() === 0 && ms < 20000) (wait(20), (ms += 20));
      // how long the drawing keeps changing after that
      const drawing = () => region().querySelector('.sm-stage')!.innerHTML;
      let [move, still, prev] = [0, 0, drawing()];
      while (still < 200) {
        wait(20);
        still = drawing() === prev ? still + 20 : 0;
        prev = drawing();
        move += 20;
      }
      return { step: ms, move: move - still };
    };
    const [slow, normal, fast] = [pace('0.5×'), pace('1×'), pace('2×')];
    expect(slow.step).toBeGreaterThan(normal.step * 1.6);
    expect(normal.step).toBeGreaterThan(fast.step * 1.6);
    for (const x of [slow, normal, fast]) {
      expect(x.move).toBeGreaterThanOrEqual(360);
      expect(x.move).toBeLessThanOrEqual(940);
    }
  });
});

describe('reduced motion', () => {
  it('shows the same pictures as stills, with Previous and Next, and never moves by itself', () => {
    reduceMotion();
    vi.useFakeTimers({ toFake: [...TIMERS] });
    open();
    expect(within(region()).queryByRole('button', { name: /Play|Pause/ })).toBeNull();
    expect(within(region()).queryByRole('radio')).toBeNull();
    expect(button('Previous').getAttribute('aria-disabled')).toBe('true');
    wait(30000);
    expect(at()).toBe(0);
    press(' ');
    wait(30000);
    expect(at()).toBe(0);
    for (let i = 1; i <= last; i++) {
      fireEvent.click(button('Next'));
      expect(at()).toBe(i);
      expect(caption()).toBe(show.frames[i].caption);
      const drawing = region().querySelector('.sm-stage')!.innerHTML;
      wait(2000);
      expect(region().querySelector('.sm-stage')!.innerHTML).toBe(drawing);
    }
    fireEvent.click(button('Previous'));
    expect(at()).toBe(last - 1);
    press('ArrowRight');
    expect(at()).toBe(last);
    fireEvent.click(button('Restart'));
    expect(at()).toBe(0);
    wait(30000);
    expect(at()).toBe(0);
  });
});

describe('in a result', () => {
  const answer = async (x: Puzzle) => {
    render(
      <GameProvider>
        <PuzzlePlayer puzzle={x} hintsEnabled={true} timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
      </GameProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Show me' })).toBeNull();
    if (x.interaction.type !== 'choice') throw new Error('no options');
    fireEvent.click(document.querySelector('.choice')!);
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
  };

  it('opens after an answer, lights up the matching step, and gives focus back when closed', async () => {
    reduceMotion();
    await answer(p);
    fireEvent.click(screen.getByRole('button', { name: 'Show me' }));
    await screen.findByRole('group', { name: /^Show me/ });
    const steps = () => within(document.querySelector('.explain .steps') as HTMLElement).getAllByRole('listitem');
    expect(steps()).toHaveLength(p.explanation.steps.length);
    await waitFor(() => expect(document.querySelector('.steps [aria-current]')).toBeTruthy());
    for (let i = 0; i <= last; i++) {
      const lit = steps().filter((li) => li.getAttribute('aria-current') === 'step');
      expect(lit.map((li) => li.textContent)).toEqual([p.explanation.steps[show.frames[i].step!]]);
      expect(lit[0].classList.contains('is-shown')).toBe(true);
      if (i < last) fireEvent.click(button('Next'));
    }
    fireEvent.click(button('Close'));
    expect(screen.queryByRole('group', { name: /^Show me/ })).toBeNull();
    expect(document.querySelector('.steps [aria-current]')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Show me' }));
  });

  it('opens after a reveal too', async () => {
    render(
      <GameProvider>
        <PuzzlePlayer puzzle={p} hintsEnabled={true} timeLimitSec={null} replay={false} mode="wing" onNext={() => {}} />
      </GameProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Reveal/ }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /Reveal/ }));
    expect(screen.getByRole('button', { name: 'Show me' })).toBeTruthy();
  });

  it('is not offered where there is nothing to play', async () => {
    await answer(puzzle('logic.syllogism', 1));
    expect(screen.queryByRole('button', { name: 'Show me' })).toBeNull();
  });

  it('its keys are listed in the shortcuts dialog while it is open', async () => {
    reduceMotion();
    render(
      <GameProvider>
        <ShowMe puzzle={p} onStep={() => {}} onClose={() => {}} />
        <ShortcutsDialog />
      </GameProvider>,
    );
    fireEvent.keyDown(document.body, { key: '?' });
    const dialog = await screen.findByRole('dialog');
    const heading = within(dialog).getByRole('heading', { name: 'Show me' });
    expect(heading.parentElement!.textContent).toMatch(/Play or pause/);
    expect(heading.parentElement!.textContent).toMatch(/One step back/);
  });
});
