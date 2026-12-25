/**
 * Sound and vibration (11.2). Every sound is a short list of notes played by
 * Web Audio oscillators; there are no audio files. Both are off until the
 * player turns them on, and no AudioContext exists before sound is on and the
 * player has pressed something. A sound never carries news of its own: each
 * one goes with a change on the screen that is also announced.
 */
import type { Settings } from '../state/stores';

export type SoundName = 'select' | 'correct' | 'wrong' | 'hint' | 'evidence' | 'contradiction' | 'xp' | 'levelUp' | 'achievement' | 'vault';
export type SoundPrefs = Pick<Settings, 'sound' | 'soundVolume' | 'soundInterface' | 'soundRewards' | 'vibration'>;

interface Note {
  /** Seconds after the start of the sound. */
  at: number;
  for: number;
  hz: number;
  /** Slides to this pitch. */
  to?: number;
  wave?: OscillatorType;
  /** 0 to 1, before the volume setting. */
  level: number;
}

export const SOUNDS: Record<SoundName, { group: 'interface' | 'reward'; notes: readonly Note[] }> = {
  select: { group: 'interface', notes: [{ at: 0, for: 0.05, hz: 660, level: 0.3 }] },
  correct: {
    group: 'interface',
    notes: [
      { at: 0, for: 0.14, hz: 523, wave: 'triangle', level: 0.55 },
      { at: 0.09, for: 0.14, hz: 659, wave: 'triangle', level: 0.55 },
      { at: 0.18, for: 0.28, hz: 784, wave: 'triangle', level: 0.6 },
    ],
  },
  // soft: two low, rounded notes, no buzzer
  wrong: {
    group: 'interface',
    notes: [
      { at: 0, for: 0.2, hz: 294, level: 0.45 },
      { at: 0.15, for: 0.32, hz: 247, level: 0.4 },
    ],
  },
  hint: {
    group: 'interface',
    notes: [
      { at: 0, for: 0.1, hz: 880, level: 0.3 },
      { at: 0.08, for: 0.2, hz: 1175, level: 0.28 },
    ],
  },
  evidence: {
    group: 'interface',
    notes: [
      { at: 0, for: 0.09, hz: 440, wave: 'triangle', level: 0.45 },
      { at: 0.1, for: 0.22, hz: 587, wave: 'triangle', level: 0.45 },
    ],
  },
  contradiction: {
    group: 'interface',
    notes: [
      { at: 0, for: 0.16, hz: 392, wave: 'triangle', level: 0.5 },
      { at: 0, for: 0.16, hz: 466, wave: 'triangle', level: 0.4 },
      { at: 0.18, for: 0.36, hz: 392, wave: 'triangle', level: 0.45 },
      { at: 0.18, for: 0.36, hz: 587, wave: 'triangle', level: 0.45 },
    ],
  },
  xp: {
    group: 'reward',
    notes: [
      { at: 0, for: 0.07, hz: 784, level: 0.3 },
      { at: 0.06, for: 0.07, hz: 988, level: 0.3 },
      { at: 0.12, for: 0.12, hz: 1175, level: 0.3 },
    ],
  },
  levelUp: {
    group: 'reward',
    notes: [
      { at: 0, for: 0.13, hz: 523, wave: 'triangle', level: 0.5 },
      { at: 0.1, for: 0.13, hz: 659, wave: 'triangle', level: 0.5 },
      { at: 0.2, for: 0.13, hz: 784, wave: 'triangle', level: 0.5 },
      { at: 0.3, for: 0.4, hz: 1047, wave: 'triangle', level: 0.55 },
    ],
  },
  achievement: {
    group: 'reward',
    notes: [
      { at: 0, for: 0.14, hz: 784, wave: 'triangle', level: 0.45 },
      { at: 0.13, for: 0.5, hz: 1047, wave: 'triangle', level: 0.4 },
      { at: 0.13, for: 0.5, hz: 1319, wave: 'triangle', level: 0.35 },
    ],
  },
  // the bolts draw back, the door swings, and light comes out
  vault: {
    group: 'reward',
    notes: [
      { at: 0, for: 0.09, hz: 150, to: 90, wave: 'square', level: 0.2 },
      { at: 0.16, for: 0.09, hz: 150, to: 90, wave: 'square', level: 0.2 },
      { at: 0.3, for: 0.7, hz: 70, to: 110, wave: 'triangle', level: 0.6 },
      { at: 0.85, for: 0.75, hz: 262, wave: 'triangle', level: 0.35 },
      { at: 0.95, for: 0.65, hz: 392, wave: 'triangle', level: 0.35 },
      { at: 1.05, for: 0.6, hz: 523, wave: 'triangle', level: 0.35 },
    ],
  },
};
/** Vibration patterns in ms; only answers vibrate. */
export const BUZZ: Partial<Record<SoundName, number[]>> = { correct: [40], wrong: [60, 60, 60] };

export const soundLength = (name: SoundName) => Math.max(...SOUNDS[name].notes.map((n) => n.at + n.for));
export const canVibrate = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
type Ctor = typeof AudioContext;
const audioCtor = (): Ctor | undefined => (typeof window === 'undefined' ? undefined : (window.AudioContext ?? (window as { webkitAudioContext?: Ctor }).webkitAudioContext));
export const canPlaySound = () => !!audioCtor();

const OFF: SoundPrefs = { sound: false, soundVolume: 50, soundInterface: true, soundRewards: true, vibration: false };
let prefs: SoundPrefs = OFF;
let interacted = false;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
/** When the sounds already queued will have finished, so that a reward follows the answer's sound instead of covering it. */
let busyUntil = 0;
let lastSelect = -1;

const volume = () => 0.5 * (prefs.soundVolume / 100) ** 1.5;

export function setSoundPrefs(p: SoundPrefs): void {
  prefs = p;
  if (!p.sound) {
    void ctx?.close().catch(() => undefined);
    ctx = master = null;
    busyUntil = 0;
    lastSelect = -1;
  } else if (master && ctx) master.gain.setValueAtTime(volume(), ctx.currentTime);
}

/** Browsers only allow sound after the player has pressed something; so do we. Returns the clean-up. */
export function listenForInteraction(): () => void {
  const kinds = ['pointerdown', 'keydown', 'click'] as const;
  const note = () => {
    interacted = true;
    stop();
  };
  const stop = () => kinds.forEach((k) => window.removeEventListener(k, note, true));
  kinds.forEach((k) => window.addEventListener(k, note, true));
  return stop;
}

function context(): AudioContext | null {
  if (ctx) return ctx;
  const Audio = audioCtor();
  if (!Audio) return null;
  ctx = new Audio();
  master = ctx.createGain();
  master.gain.value = volume();
  master.connect(ctx.destination);
  return ctx;
}

export function playSound(name: SoundName): void {
  if (!interacted) return;
  try {
    if (prefs.vibration && BUZZ[name] && canVibrate()) navigator.vibrate(BUZZ[name]);
  } catch {
    // some browsers refuse; the answer is on the screen anyway
  }
  const sound = SOUNDS[name];
  if (!prefs.sound || prefs.soundVolume <= 0 || !(sound.group === 'interface' ? prefs.soundInterface : prefs.soundRewards)) return;
  try {
    const c = context();
    if (!c || !master) return;
    if (c.state === 'suspended') void c.resume().catch(() => undefined);
    const now = c.currentTime + 0.01;
    let start = now;
    if (name === 'select') {
      // painting across a grid would otherwise rattle
      if (lastSelect >= 0 && now - lastSelect < 0.06) return;
      lastSelect = now;
    } else {
      start = Math.max(now, busyUntil);
      if (start - now > 4) return;
      busyUntil = start + soundLength(name) + 0.05;
    }
    for (const n of sound.notes) {
      const osc = c.createOscillator();
      const gain = c.createGain();
      const [from, to] = [start + n.at, start + n.at + n.for];
      osc.type = n.wave ?? 'sine';
      osc.frequency.setValueAtTime(n.hz, from);
      if (n.to) osc.frequency.linearRampToValueAtTime(n.to, to);
      // a short attack and a smooth fall, so nothing clicks
      gain.gain.setValueAtTime(0.0001, from);
      gain.gain.linearRampToValueAtTime(n.level, from + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, to);
      osc.connect(gain);
      gain.connect(master);
      osc.start(from);
      osc.stop(to + 0.02);
      osc.onended = () => gain.disconnect();
    }
  } catch {
    // no sound is never a reason to stop the game
  }
}

/** For tests: as if the page had just been loaded. */
export function resetSound(): void {
  setSoundPrefs(OFF);
  interacted = false;
}
