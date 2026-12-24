// @vitest-environment jsdom
/**
 * UI tests for observation scenes (E11): each of the four scenes draws every
 * item with its non-colour cues and describes the whole scene in its
 * accessible label; a scene puzzle can be memorised, answered and marked.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PuzzlePlayer } from './PuzzlePlayer';
import { obsScene } from '../../engine/generators/observation/scenes2';
import { buildPuzzle } from '../../engine/registry';
import type { Difficulty, ObsSceneVisual, Puzzle } from '../../engine/types';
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
function find(pred: (p: Puzzle) => boolean): Puzzle {
  for (const d of [1, 2, 3, 4] as Difficulty[])
    for (let k = 0; k < 300; k++) {
      try {
        const p = buildPuzzle(obsScene, `ui-obs-${d}-${k}`, d);
        if (pred(p)) return p;
      } catch (e) {
        if (!(e instanceof RejectCandidate)) throw e;
      }
    }
  throw new Error('no puzzle');
}
const sceneOf = (p: Puzzle) => (p.display.memorize!.blocks[0] as { visual: ObsSceneVisual }).visual;

describe('observation scenes in the player', () => {
  for (const scene of ['shelf', 'board', 'desk', 'map'] as const) {
    it(`draws and describes a ${scene}`, () => {
      const p = find((x) => sceneOf(x).scene === scene);
      const v = sceneOf(p);
      play(p);
      const svg = document.querySelector(`svg.viz-obs-${scene}`)!;
      expect(svg).toBeTruthy();
      const label = svg.getAttribute('aria-label')!;
      if (v.scene === 'shelf') {
        const jars = v.slots.filter((j) => j);
        expect(svg.querySelectorAll('[data-jar]').length).toBe(jars.length);
        for (const j of jars) {
          expect(label).toContain(`${j!.label} jar (${j!.lid} lid`);
          const g = svg.querySelector(`[data-jar="${j!.label}"]`)!;
          expect(g.querySelector(`[data-lid="${j!.lid}"]`)).toBeTruthy();
          expect(g.querySelector(`[data-band="${j!.band}"]`)).toBeTruthy();
        }
      }
      if (v.scene === 'desk') {
        const docs = v.slots.filter((d) => d);
        expect(svg.querySelectorAll('[data-doc]').length).toBe(docs.length);
        for (const d of docs) {
          const g = svg.querySelector(`[data-doc="${d!.kind}"]`)!;
          expect(g.getAttribute('data-stamp')).toBe(d!.stamp ? '1' : '0');
          expect(!!g.querySelector('.ob-stamp')).toBe(d!.stamp);
          expect(!!g.querySelector('.ob-clip')).toBe(d!.clip);
        }
      }
      if (v.scene === 'board') {
        expect(svg.querySelectorAll('[data-row]').length).toBe(v.rows.length);
        for (const r of v.rows) expect(label).toContain(`${r.time} to ${r.to}, platform ${r.platform}`);
      }
      if (v.scene === 'map') {
        expect(svg.querySelectorAll('[data-stop]').length).toBe(v.stops.length);
        for (const l of v.lines) {
          expect(svg.querySelector(`[data-line="${l.name}"]`)).toBeTruthy();
          expect(label).toContain(`the ${l.dash} ${l.name} line`);
        }
      }
    });
  }

  it('memorise, then answer: the marked option is accepted', () => {
    const p = find((x) => x.interaction.type === 'choice' && !!x.display.blocks.find((b) => b.type === 'visual'));
    play(p);
    fireEvent.click(screen.getByRole('button', { name: /I’m ready/ }));
    // the scene now is shown for comparison
    expect(document.querySelector('svg.viz-obs')).toBeTruthy();
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('choice expected');
    const correct = p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!;
    const group = document.querySelector('fieldset.choices') as HTMLElement;
    fireEvent.click(within(group).getByRole('radio', { name: new RegExp(correct.text!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }));
    submit();
    expect(screen.getAllByText(/Correct/).length).toBeGreaterThan(0);
  });
});
