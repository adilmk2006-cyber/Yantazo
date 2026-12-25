/** The look of the mystery screens (11.3): parchment is a class on their root, and high contrast always wins. */
import { useGame } from '../GameContext';

export function useMysteryLook(): string {
  const { settings } = useGame();
  return settings.mysteryStyle === 'parchment' && !settings.highContrast ? ' is-parchment' : '';
}
