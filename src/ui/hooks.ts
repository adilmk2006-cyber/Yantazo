/** Small shared UI hooks. */
import { useEffect, useState } from 'react';
import { useGame } from './GameContext';

/** True while the media query matches. Without matchMedia (tests, old browsers) it is false. */
export function useMediaQuery(query: string): boolean {
  const read = () => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches;
  const [matches, setMatches] = useState(read);
  useEffect(() => {
    const mq = typeof window !== 'undefined' ? window.matchMedia?.(query) : undefined;
    if (!mq) return;
    const on = () => setMatches(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, [query]);
  return matches;
}

/** The player's motion setting: 'on' always reduces, 'system' follows the operating system. */
export function useReducedMotion(): boolean {
  const { settings } = useGame();
  const system = useMediaQuery('(prefers-reduced-motion: reduce)');
  return settings.reducedMotion === 'on' || (settings.reducedMotion === 'system' && system);
}

/** The narrow layout: bottom tab bar instead of the top navigation. */
export const NARROW = '(max-width: 767px)';
