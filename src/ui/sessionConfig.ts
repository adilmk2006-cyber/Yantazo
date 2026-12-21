/**
 * Session configuration chosen on a setup screen (kept for the browser tab).
 * Endless Reasoning and the Curiosity Wing keep separate configurations under
 * separate session-storage keys, so one setup never overwrites the other.
 */
import type { Category, Difficulty } from '../engine/types';
import { CATEGORIES, WING_CATEGORIES } from '../engine/types';
import { generatorsFor } from '../engine/registry';

export type Section = 'endless' | 'wing';

export interface SessionConfig {
  section: Section;
  categories: Category[];
  difficulty: Difficulty | 'adaptive';
  timed: boolean;
  timerSeconds: number;
  hints: boolean;
  /** null = unlimited */
  length: number | null;
}

const KEYS: Record<Section, string> = {
  endless: 'mindvault.session-config',
  wing: 'mindvault.wing-config',
};

/** Wing rooms with at least one finished family; empty rooms stay hidden. */
export function openWingRooms(): Category[] {
  return WING_CATEGORIES.filter((c) => generatorsFor(c).length > 0);
}

/** The categories a section's setup offers. */
export function sectionCategories(section: Section): Category[] {
  return section === 'wing' ? openWingRooms() : [...CATEGORIES];
}

export function defaultConfig(section: Section): SessionConfig {
  return { section, categories: sectionCategories(section), difficulty: 'adaptive', timed: false, timerSeconds: 120, hints: true, length: null };
}

/** Kept for code that predates sections: the Endless default. */
export const DEFAULT_CONFIG: SessionConfig = defaultConfig('endless');

export function loadConfig(section: Section = 'endless'): SessionConfig {
  const fallback = defaultConfig(section);
  try {
    const raw = window.sessionStorage.getItem(KEYS[section]);
    if (!raw) return fallback;
    const allowed = sectionCategories(section);
    const c: SessionConfig = { ...fallback, ...(JSON.parse(raw) as Partial<SessionConfig>), section };
    c.categories = (Array.isArray(c.categories) ? c.categories : []).filter((x) => allowed.includes(x));
    if (!c.categories.length) c.categories = allowed;
    return c;
  } catch {
    return fallback;
  }
}

/** True once this tab has saved a configuration for the section. */
export function hasSavedConfig(section: Section): boolean {
  try {
    return window.sessionStorage.getItem(KEYS[section]) !== null;
  } catch {
    return false;
  }
}

export function saveConfig(c: SessionConfig) {
  try {
    window.sessionStorage.setItem(KEYS[c.section], JSON.stringify(c));
  } catch {
    /* session storage unavailable: the config simply is not remembered */
  }
}
