// @vitest-environment jsdom
/**
 * Sound and vibration (11.2): off by default, nothing created before sound is
 * on and the player has pressed something, the two kinds of sound and the
 * volume, one sound after another, vibration on its own switch, and — for
 * every sound in the game — a change on the screen that is also read out.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { buildPuzzle, getGenerator } from '../engine/registry';
import type { Puzzle } from '../engine/types';
import { RejectCandidate } from '../engine/util';
import { CASES, caseById } from '../mysteries/cases';
import { heistPlan } from '../state/heist';
import type { HeistRecord } from '../state/heistPlay';
import { startHeist } from '../state/heistPlay';
import { setStorageBackend } from '../state/storage';
import type { Settings } from '../state/stores';
import { DEFAULT_SETTINGS, emptyCaseProgress, sanitizeSettings } from '../state/stores';
import { GameProvider, useGame } from './GameContext';
import { PuzzlePlayer } from './play/PuzzlePlayer';
import { ToastRegion } from './primitives';
import type { SoundName } from './sound';
import { BUZZ, SOUNDS, listenForInteraction, playSound, resetSound, setSoundPrefs, soundLength } from './sound';

/* a pretend audio device that keeps every note */
interface Played {
  hz: number;
  from: number;
  to: number;
}
let devices: FakeContext[] = [];
class Param {
  value = 0;
  setValueAtTime(v: number) {
    this.value = v;
    return this;
  }
  linearRampToValueAtTime() {
    return this;
  }
  exponentialRampToValueAtTime() {
    return this;
  }
}
class FakeContext {
  currentTime = 1;
  state = 'running';
  destination = {};
  notes: Played[] = [];
  gains: { gain: Param; connect(): void; disconnect(): void }[] = [];
  closed = false;
  constructor() {
    devices.push(this);
  }
  createGain() {
    const g = { gain: new Param(), connect() {}, disconnect() {} };
    this.gains.push(g);
    return g;
  }
  createOscillator() {
    const [note, frequency] = [{ hz: 0, from: 0, to: 0 }, new Param()];
    this.notes.push(note);
    return {
      type: 'sine',
      frequency,
      onended: null,
      connect() {},
      start: (t: number) => {
        note.hz = frequency.value;
        note.from = t;
      },
      stop: (t: number) => void (note.to = t),
    };
  }
  resume() {
    this.state = 'running';
    return Promise.resolve();
  }
  close() {
    this.closed = true;
    return Promise.resolve();
  }
}
/** Which sounds were played, in the order in which they start. */
const heard = (): SoundName[] => {
  const notes = devices.flatMap((d) => d.notes);
  const out: { name: SoundName; from: number }[] = [];
  for (let i = 0; i < notes.length; ) {
    const name = (Object.keys(SOUNDS) as SoundName[]).find((k) => SOUNDS[k].notes.every((n, j) => notes[i + j]?.hz === n.hz && Math.abs(notes[i + j].from - notes[i].from - n.at) < 1e-6));
    if (!name) throw new Error(`unknown note ${notes[i].hz}`);
    out.push({ name, from: notes[i].from });
    i += SOUNDS[name].notes.length;
  }
  return out.sort((a, b) => a.from - b.from).map((x) => x.name);
};

let store: Map<string, string>;
let buzzes: unknown[];
let stop: () => void = () => {};
beforeEach(() => {
  devices = [];
  buzzes = [];
  store = new Map();
  setStorageBackend({
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => void store.set(k, v),
    removeItem: (k) => void store.delete(k),
    key: (i) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  });
  window.scrollTo = () => {};
  window.location.hash = '';
  vi.stubGlobal('AudioContext', FakeContext);
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (p: unknown) => (buzzes.push(p), true) });
  resetSound();
});
afterEach(() => {
  cleanup();
  stop();
  vi.unstubAllGlobals();
  delete (navigator as { vibrate?: unknown }).vibrate;
});
const prefs = (p: Partial<Settings> = {}) => setSoundPrefs({ ...DEFAULT_SETTINGS, sound: true, ...p });
const touch = () => {
  stop = listenForInteraction();
  fireEvent.pointerDown(document.body);
};
const withSettings = (s: Partial<Settings>) => store.set('mindvault.v1.settings', JSON.stringify({ ...DEFAULT_SETTINGS, ...s }));

describe('the sounds themselves', () => {
  it('has the ten sounds of the brief, each short and quiet enough', () => {
    expect(Object.keys(SOUNDS).sort()).toEqual(['achievement', 'contradiction', 'correct', 'evidence', 'hint', 'levelUp', 'select', 'vault', 'wrong', 'xp']);
    for (const name of Object.keys(SOUNDS) as SoundName[]) {
      expect(soundLength(name), name).toBeLessThanOrEqual(name === 'vault' ? 1.8 : 0.8);
      for (const n of SOUNDS[name].notes) {
        expect(n.level, name).toBeLessThanOrEqual(0.6);
        expect(n.hz, name).toBeGreaterThanOrEqual(60);
        expect(n.hz, name).toBeLessThanOrEqual(1400);
      }
    }
    // the wrong answer is soft: only low, round notes
    expect(SOUNDS.wrong.notes.every((n) => (n.wave ?? 'sine') === 'sine' && n.hz < 300)).toBe(true);
  });
});

describe('when a sound may be made', () => {
  it('creates no audio device before sound is on and something has been pressed', () => {
    playSound('correct');
    touch();
    playSound('correct');
    expect(devices).toHaveLength(0); // off
    resetSound();
    prefs();
    playSound('correct');
    expect(devices).toHaveLength(0); // on, but nothing pressed yet
    touch();
    expect(devices).toHaveLength(0); // pressing alone makes none either
    playSound('correct');
    playSound('hint');
    expect(devices).toHaveLength(1);
    expect(heard()).toEqual(['correct', 'hint']);
  });

  it('follows the volume and the two switches, and lets go of the device when turned off', () => {
    prefs({ soundInterface: false });
    touch();
    playSound('select');
    playSound('wrong');
    expect(devices).toHaveLength(0);
    playSound('xp');
    expect(heard()).toEqual(['xp']);
    prefs({ soundRewards: false });
    playSound('achievement');
    playSound('evidence');
    expect(heard()).toEqual(['xp', 'evidence']);
    const master = devices[0].gains[0].gain;
    prefs({ soundVolume: 100 });
    const loud = master.value;
    prefs({ soundVolume: 30 });
    expect(master.value).toBeLessThan(loud / 4);
    expect(loud).toBeLessThanOrEqual(0.5);
    prefs({ soundVolume: 0 });
    playSound('correct');
    expect(heard()).toEqual(['xp', 'evidence']);
    prefs({ sound: false });
    expect(devices[0].closed).toBe(true);
    playSound('correct');
    expect(devices).toHaveLength(1);
  });

  it('plays rewards one after another, and does not rattle while cells are painted', () => {
    prefs();
    touch();
    for (const s of ['correct', 'xp', 'levelUp', 'achievement'] as const) playSound(s);
    expect(heard()).toEqual(['correct', 'xp', 'levelUp', 'achievement']);
    const starts = [0, 3, 6, 10].map((i) => devices[0].notes[i].from);
    (['correct', 'xp', 'levelUp'] as const).forEach((s, i) => expect(starts[i + 1]).toBeGreaterThanOrEqual(starts[i] + soundLength(s)));
    devices[0].notes = [];
    for (let i = 0; i < 20; i++) {
      playSound('select');
      devices[0].currentTime += 0.01;
    }
    expect(heard().length).toBeLessThanOrEqual(4);
  });

  it('a device that fails, or none at all, never stops the game', () => {
    prefs();
    touch();
    vi.stubGlobal('AudioContext', function () {
      throw new Error('no device');
    });
    expect(() => playSound('correct')).not.toThrow();
    vi.stubGlobal('AudioContext', undefined);
    expect(() => playSound('correct')).not.toThrow();
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: () => {
        throw new Error('refused');
      },
    });
    prefs({ vibration: true });
    expect(() => playSound('correct')).not.toThrow();
  });
});

describe('vibration', () => {
  it('has its own switch, and only answers vibrate', () => {
    prefs();
    touch();
    playSound('correct');
    expect(buzzes).toEqual([]);
    prefs({ sound: false, vibration: true });
    const made = devices.length;
    for (const s of Object.keys(SOUNDS) as SoundName[]) playSound(s);
    expect(buzzes).toEqual([BUZZ.correct, BUZZ.wrong]);
    expect(devices).toHaveLength(made);
  });
});

describe('saved settings', () => {
  it('settings from before this version load with sound and vibration off', () => {
    const old = {
      reducedMotion: 'on',
      textSize: 'large',
      highContrast: true,
      exposureMultiplier: 2,
      observationPractice: true,
      confirmReveal: false,
      defaultHints: false,
      defaultTimed: true,
      timerSeconds: 90,
    };
    expect(sanitizeSettings(old)).toMatchObject({ ...old, sound: false, soundVolume: 50, soundInterface: true, soundRewards: true, vibration: false });
    for (const junk of ['yes', 1, {}, null]) expect(sanitizeSettings({ sound: junk, vibration: junk })).toMatchObject({ sound: false, vibration: false });
    for (const [v, want] of [
      [250, 100],
      [-3, 0],
      [33.4, 33],
      ['80', 50],
      [NaN, 50],
    ])
      expect(sanitizeSettings({ soundVolume: v })!.soundVolume).toBe(want);
  });

  it('Settings turns them on, with a sample to hear at once', async () => {
    window.location.hash = '#/settings';
    render(<App />);
    const toggle = await screen.findByRole('switch', { name: 'Sound' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByRole('slider', { name: /Volume/ })).toBeNull();
    expect(screen.getByRole('switch', { name: 'Vibration' }).getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    expect(heard()).toEqual(['correct']);
    fireEvent.change(screen.getByRole('slider', { name: 'Volume: 50%' }), { target: { value: '80' } });
    expect(screen.getByRole('slider', { name: 'Volume: 80%' })).toBeTruthy();
    expect(heard()).toContain('select');
    fireEvent.click(screen.getByRole('switch', { name: 'Reward sounds' }));
    expect(heard()).not.toContain('xp');
    fireEvent.click(screen.getByRole('switch', { name: 'Vibration' }));
    expect(buzzes).toEqual([BUZZ.correct]);
    expect(JSON.parse(store.get('mindvault.v1.settings')!)).toMatchObject({ sound: true, soundVolume: 80, soundInterface: true, soundRewards: false, vibration: true });
  });

  it('says so where the browser has neither', async () => {
    vi.stubGlobal('AudioContext', undefined);
    delete (navigator as { vibrate?: unknown }).vibrate;
    withSettings({ sound: true, vibration: true });
    window.location.hash = '#/settings';
    render(<App />);
    for (const name of ['Sound', 'Vibration']) {
      const t = (await screen.findByRole('switch', { name })) as HTMLButtonElement;
      expect([t.disabled, t.getAttribute('aria-checked')]).toEqual([true, 'false']);
    }
    expect(screen.getByText('This browser cannot play sounds.')).toBeTruthy();
    expect(screen.getByText('This browser cannot vibrate.')).toBeTruthy();
  });
});

/* ---------------- in the game: a sound always goes with something shown and read out ---------------- */

const puzzle = (id: string): Puzzle => {
  for (let k = 0; k < 100; k++)
    try {
      const p = buildPuzzle(getGenerator(id)!, `sound-${k}`, 1);
      if (p.interaction.type === 'choice') return p;
    } catch (e) {
      if (!(e instanceof RejectCandidate)) throw e;
    }
  throw new Error('no puzzle');
};
const p = puzzle('spatial.rotation');
function Toasts() {
  const g = useGame();
  return <ToastRegion toasts={g.toasts} onDismiss={g.dismissToast} />;
}
const play = (extra: Partial<Parameters<typeof PuzzlePlayer>[0]> = {}) =>
  render(
    <GameProvider>
      <PuzzlePlayer puzzle={p} hintsEnabled={true} timeLimitSec={null} replay={false} mode="endless" onNext={() => {}} {...extra} />
      <Toasts />
    </GameProvider>,
  );
const pick = (right: boolean) => {
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('no options');
  const ids = p.interaction.choices.map((c) => c.id);
  const i = ids.findIndex((id) => (id === (p.answer as { correct: string }).correct) === right);
  const radio = screen.getAllByRole('radio')[i];
  fireEvent.pointerDown(radio);
  fireEvent.click(radio);
  return radio as HTMLInputElement;
};
/** The text of every polite live region on the page. */
const spoken = () => [...document.querySelectorAll('[aria-live="polite"], [role="status"]')].map((e) => e.textContent).join(' | ');

describe('in a puzzle', () => {
  it('makes no sound and no device with the settings of a new player', () => {
    play();
    pick(true);
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    expect(devices).toHaveLength(0);
    expect(buzzes).toEqual([]);
  });

  it('select, hint, correct, XP and achievement', () => {
    withSettings({ sound: true, vibration: true });
    play();
    const radio = pick(true);
    expect(radio.checked || radio.getAttribute('aria-checked') === 'true').toBe(true);
    expect(heard()).toEqual(['select']);
    fireEvent.click(screen.getByRole('button', { name: /hint/ }));
    expect(heard()).toEqual(['select', 'hint']);
    expect(screen.getByText(p.hints[0]).closest('[aria-live="polite"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    expect(heard()).toEqual(['select', 'hint', 'correct', 'xp', 'achievement']);
    expect(spoken()).toMatch(/Result: correct, \d+ XP\./);
    expect(spoken()).toMatch(/Achievement unlocked/);
    expect(screen.getByText('Correct!')).toBeTruthy();
    expect(buzzes).toEqual([BUZZ.correct]);
  });

  it('a wrong answer, a level-up, and quiet for a reveal', () => {
    withSettings({ sound: true, vibration: true });
    play();
    pick(false);
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    expect(heard().slice(0, 2)).toEqual(['select', 'wrong']);
    expect(heard()).not.toContain('correct');
    expect(spoken()).toMatch(/Result: not correct, \d+ XP\./);
    expect(buzzes).toEqual([BUZZ.wrong]);
    cleanup();

    // just below the next level
    const profile = JSON.parse(store.get('mindvault.v1.profile')!) as { xp: number };
    store.set('mindvault.v1.profile', JSON.stringify({ ...profile, xp: 99 }));
    let level = 0;
    for (let xp = 99; xp < 400 && !level; xp++) {
      devices = [];
      resetSound();
      store.set('mindvault.v1.profile', JSON.stringify({ ...profile, xp }));
      play();
      pick(true);
      fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
      if (heard().includes('levelUp')) {
        level = xp;
        expect(heard().indexOf('levelUp')).toBeGreaterThan(heard().indexOf('xp'));
        expect(spoken()).toMatch(/Level up!/);
      }
      cleanup();
    }
    expect(level).toBeGreaterThan(0);

    devices = [];
    buzzes = [];
    resetSound();
    play();
    fireEvent.pointerDown(document.body);
    fireEvent.click(screen.getByRole('button', { name: /Reveal answer/ }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Reveal' })[0]);
    expect(devices.length ? heard() : []).toEqual([]);
    expect(buzzes).toEqual([]);
    expect(spoken()).toMatch(/Result: answer revealed/);
  });
});

describe('in a mystery', () => {
  const open = async (id: string, prog: object) => {
    withSettings({ sound: true });
    store.set('mindvault.v1.cases', JSON.stringify({ [id]: { ...emptyCaseProgress(), ...prog } }));
    window.location.hash = `#/mysteries/${id}`;
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: caseById(id)!.title });
    fireEvent.pointerDown(document.body);
  };

  it('evidence found: an item examined for the first time', async () => {
    const c = caseById('lighthouse')!;
    await open('lighthouse', {});
    expect(devices).toHaveLength(0);
    fireEvent.click(screen.getByRole('tab', { name: /Evidence/ }));
    const card = document.querySelector<HTMLButtonElement>('button.evidence-head')!;
    fireEvent.click(card);
    expect(heard()).toEqual(['evidence']);
    expect(spoken()).toContain(`Examined E1, ${c.evidence[0].title}. 1 of`);
    expect(card.textContent).toContain('Examined');
    // closing it and looking again finds nothing new
    fireEvent.click(card);
    fireEvent.click(card);
    expect(heard()).toEqual(['evidence']);
  });

  it('evidence that turns up because of something heard', async () => {
    const c = CASES.find((x) => x.evidence.some((e) => e.unlock))!;
    const e = c.evidence.find((x) => x.unlock)!;
    const speaker = c.suspects.find((s) => s.statements.some((st) => st.id === e.unlock!.statement))!;
    await open(c.id, { inspected: c.evidence.filter((x) => !x.unlock).map((x) => x.id), interviewed: c.suspects.filter((s) => s.id !== speaker.id).map((s) => s.id) });
    expect(spoken()).not.toContain('New evidence');
    fireEvent.click(screen.getByRole('tab', { name: /Suspects/ }));
    const button = [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.includes(speaker.name))!;
    fireEvent.click(button);
    expect(heard()).toEqual(['evidence']);
    expect(spoken()).toContain(`New evidence has turned up: E${c.evidence.indexOf(e) + 1}, ${e.title}.`);
  });

  it('a contradiction confirmed, and silence for a pair that fits', async () => {
    const c = caseById('lighthouse')!;
    await open('lighthouse', { interviewed: c.suspects.map((s) => s.id), inspected: c.evidence.map((e) => e.id) });
    fireEvent.click(screen.getByRole('tab', { name: /Board/ }));
    const k = c.contradictions.find((x) => !x.redHerring)!;
    const st = c.suspects.flatMap((s) => s.statements).find((x) => x.id === k.statementId)!;
    const cards = (cls: string, text: string) => [...document.querySelectorAll<HTMLButtonElement>(`button.${cls}`)].find((b) => b.textContent!.includes(text))!;
    const evidence = (id: string) => cards('card-evidence', c.evidence.find((e) => e.id === id)!.title);
    fireEvent.click(cards('card-statement', st.answer));
    const other = c.evidence.find((e) => !c.contradictions.some((x) => x.statementId === st.id && x.evidenceId === e.id))!;
    fireEvent.click(evidence(other.id));
    fireEvent.click(screen.getByRole('button', { name: /Test pair/ }));
    expect(devices.length ? heard() : []).toEqual([]);
    fireEvent.click(evidence(k.evidenceId));
    fireEvent.click(screen.getByRole('button', { name: /Test pair/ }));
    expect(heard()).toEqual(['contradiction']);
    expect(screen.getByRole('status').textContent).toContain('Contradiction confirmed');
  });

  it('the accusation: right with its XP, or wrong', async () => {
    const c = caseById('hospital')!;
    for (const right of [false, true]) {
      devices = [];
      resetSound();
      await open(c.id, { interviewed: c.suspects.map((x) => x.id), inspected: c.evidence.map((e) => e.id) });
      fireEvent.click(screen.getByRole('tab', { name: /Accuse/ }));
      const method = c.methods.find((m) => (m.id === c.truth.method) === right)!;
      fireEvent.click(screen.getByRole('radio', { name: new RegExp(method.text.slice(0, 24)) }));
      const make = () => screen.getByRole('button', { name: 'Make the accusation' });
      fireEvent.click(make());
      if (!screen.queryByRole('dialog')) fireEvent.click(make());
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Accuse / }));
      expect(heard().slice(0, 2)).toEqual(right ? ['correct', 'xp'] : ['wrong']);
      expect(spoken()).toMatch(right ? /Case solved/ : /The case collapses/);
      expect(/Mystery solved\+150 XP/.test(spoken())).toBe(right);
      cleanup();
    }
  });
});

describe('the vault', () => {
  it('opens with its own sound, then the XP, and a message', () => {
    withSettings({ sound: true });
    let game!: ReturnType<typeof useGame>;
    const Grab = () => {
      game = useGame();
      return null;
    };
    render(
      <GameProvider>
        <Grab />
        <Toasts />
      </GameProvider>,
    );
    fireEvent.pointerDown(document.body);
    const h: HeistRecord = { ...startHeist(heistPlan('2027-W02'), 0), completedAt: 1 };
    let xp = 0;
    act(() => void (xp = game.rewardHeist(h, 1).xp));
    expect(xp).toBeGreaterThan(0);
    expect(heard().slice(0, 2)).toEqual(['vault', 'xp']);
    expect(spoken()).toContain(`Vault opened+${xp} XP`);
  });
});
