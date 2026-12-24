/**
 * One original badge per achievement (Phase 6d): a frame whose shape says
 * which group the achievement belongs to (milestones round, streaks a shield,
 * categories a hexagon, daily a rounded square, mysteries a seal, the Wing
 * an octagon, heists a diamond) and a glyph of its own. Locked badges are
 * drawn as a dashed outline with a padlock — not only dimmer.
 */
const FRAMES: Record<string, string> = {
  round: 'M32 4 a28 28 0 1 1 -0.01 0 z',
  shield: 'M32 4 L56 12 V30 C56 46 46 56 32 60 C18 56 8 46 8 30 V12 Z',
  hex: 'M32 4 L56 18 V46 L32 60 L8 46 V18 Z',
  square: 'M14 6 H50 A8 8 0 0 1 58 14 V50 A8 8 0 0 1 50 58 H14 A8 8 0 0 1 6 50 V14 A8 8 0 0 1 14 6 Z',
  seal: 'M32 4 l6 5 l8 -1 l2 8 l7 4 l-3 7 l3 7 l-7 4 l-2 8 l-8 -1 l-6 5 l-6 -5 l-8 1 l-2 -8 l-7 -4 l3 -7 l-3 -7 l7 -4 l2 -8 l8 1 z',
  oct: 'M22 4 H42 L60 22 V42 L42 60 H22 L4 42 V22 Z',
  diamond: 'M32 2 L62 32 L32 62 L2 32 Z',
};

/** Glyphs drawn in a 24 × 24 box, centred in the badge. */
const GLYPHS: Record<string, { frame: keyof typeof FRAMES; d: string }> = {
  'first-solve': { frame: 'round', d: 'M7 12 a3 3 0 1 1 0.01 0 M10 12 h9 M16 12 v3 M19 12 v2' },
  ten: { frame: 'round', d: 'M6 6 v12 M9 6 v12 M12 6 v12 M15 6 v12 M4 15 l14 -6 M19 6 v12' },
  fifty: { frame: 'round', d: 'M12 4 a8 8 0 1 0 0.01 0 M12 8 a4 4 0 1 0 0.01 0 M12 4 v4 M12 16 v4 M4 12 h4 M16 12 h4' },
  'two-hundred': { frame: 'round', d: 'M12 5 a4 4 0 1 0 0.01 0 M12 9 v10 M12 15 h3 M12 18 h2 M8 8 l-3 9 M16 8 l3 9 M5 17 h2 M19 17 h-2' },
  'streak-5': { frame: 'shield', d: 'M12 3 C14 8 18 9 18 14 a6 6 0 0 1 -12 0 C6 11 8 9 9 7 C10 10 11 10 12 3 Z' },
  'streak-15': { frame: 'shield', d: 'M5 12 a3 3 0 0 1 3 -3 h3 a3 3 0 0 1 0 6 h-1 M19 12 a3 3 0 0 1 -3 3 h-3 a3 3 0 0 1 0 -6 h1' },
  'clean-mastermind': { frame: 'hex', d: 'M12 3 L14 10 L21 12 L14 14 L12 21 L10 14 L3 12 L10 10 Z' },
  explorer: { frame: 'hex', d: 'M12 3 a9 9 0 1 0 0.01 0 M15 9 L13 13 L9 15 L11 11 Z' },
  polymath: { frame: 'hex', d: 'M6 6 h2 v2 h-2 z M11 6 h2 v2 h-2 z M16 6 h2 v2 h-2 z M6 11 h2 v2 h-2 z M11 11 h2 v2 h-2 z M16 11 h2 v2 h-2 z M6 16 h2 v2 h-2 z M11 16 h2 v2 h-2 z M16 16 h2 v2 h-2 z' },
  logician: { frame: 'hex', d: 'M4 4 h16 v16 h-16 z M4 9.3 h16 M4 14.6 h16 M9.3 4 v16 M14.6 4 v16 M5.5 6.5 l1.5 1.5 l2 -2.5 M11 12 l1.5 1.5 l2 -2.5 M16.2 17.2 l1.5 1.5 l2 -2.5' },
  'memory-ace': { frame: 'hex', d: 'M2 12 C6 5 18 5 22 12 C18 19 6 19 2 12 Z M12 9 a3 3 0 1 0 0.01 0 M12 2 v2 M5 4 l1 2 M19 4 l-1 2' },
  'daily-1': { frame: 'square', d: 'M4 6 h16 v14 h-16 z M4 10 h16 M8 3 v5 M16 3 v5 M8 14 h2 v2 h-2 z' },
  'daily-3': { frame: 'square', d: 'M4 6 h16 v14 h-16 z M4 10 h16 M8 3 v5 M16 3 v5 M7 14 h2 v2 h-2 z M11 14 h2 v2 h-2 z M15 14 h2 v2 h-2 z' },
  'daily-7': { frame: 'square', d: 'M4 6 h16 v14 h-16 z M4 10 h16 M8 3 v5 M16 3 v5 M6 13 h12 M6 16 h12 M6 13 v3 M18 13 v3 M9 13 v3 M12 13 v3 M15 13 v3' },
  detective: { frame: 'seal', d: 'M10 4 a6 6 0 1 0 0.01 0 M14.5 14.5 L20 20' },
  'chief-inspector': { frame: 'seal', d: 'M10 4 a6 6 0 1 0 0.01 0 M14.5 14.5 L20 20 M10 7 l1 2 h2 l-1.6 1.3 l.6 2 l-2 -1.2 l-2 1.2 l.6 -2 l-1.6 -1.3 h2 z' },
  'sharp-eye': { frame: 'seal', d: 'M12 4 a8 8 0 1 0 0.01 0 M12 2 v5 M12 17 v5 M2 12 h5 M17 12 h5 M12 10 a2 2 0 1 0 0.01 0' },
  curator: { frame: 'round', d: 'M7 3 h10 v18 l-5 -4 l-5 4 z M10 8 h4' },
  'curious-mind': { frame: 'oct', d: 'M9 17 a6 6 0 1 1 6 0 v2 h-6 z M10 21 h4 M12 10 l-1.5 3 h3 l-1.5 3' },
  'grand-tour': { frame: 'oct', d: 'M4 18 C8 18 6 10 11 10 S14 6 20 6 M4 18 a1.5 1.5 0 1 0 0.01 0 M20 6 l-3 -2 M20 6 l-2 3 M11 10 a1 1 0 1 0 0.01 0' },
  'first-heist': { frame: 'diamond', d: 'M4 5 h16 v14 h-16 z M12 8 a4 4 0 1 0 0.01 0 M12 10 v4 M10 12 h4 M18 9 v6' },
  'clean-job': { frame: 'diamond', d: 'M4 5 h16 v14 h-16 z M12 8 a4 4 0 1 0 0.01 0 M18 9 v6 M20 2 l1 2 l2 1 l-2 1 l-1 2 l-1 -2 l-2 -1 l2 -1 z' },
  'crew-regular': { frame: 'diamond', d: 'M7 9 a2.5 2.5 0 1 0 0.01 0 M17 9 a2.5 2.5 0 1 0 0.01 0 M12 6 a2.5 2.5 0 1 0 0.01 0 M3 19 a4 4 0 0 1 8 0 M13 19 a4 4 0 0 1 8 0 M8 16 a4 4 0 0 1 8 0' },
  'master-thief': { frame: 'diamond', d: 'M2 10 C6 7 9 8 12 10 C15 8 18 7 22 10 C21 15 17 16 12 13 C7 16 3 15 2 10 Z M7 11 a1.5 1 0 1 0 0.01 0 M17 11 a1.5 1 0 1 0 0.01 0' },
};

export function AchievementBadge({ id, earned }: { id: string; earned: boolean }) {
  const g = GLYPHS[id] ?? { frame: 'round' as const, d: 'M12 4 l2.5 5 l5.5 .8 l-4 3.9 l1 5.5 l-5 -2.7 l-5 2.7 l1 -5.5 l-4 -3.9 l5.5 -.8 z' };
  return (
    <svg className={`badge-art frame-${g.frame}${earned ? ' is-earned' : ' is-locked'}`} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path d={FRAMES[g.frame]} className="badge-frame" />
      <g transform="translate(20 20)">
        <path d={g.d} className="badge-glyph" />
      </g>
      {!earned && (
        <g transform="translate(44 44)" className="badge-lock">
          <circle r="9" />
          <path d="M-4 -1 h8 v6 h-8 z M-2.5 -1 v-2 a2.5 2.5 0 0 1 5 0 v2" />
        </g>
      )}
    </svg>
  );
}

/** Every achievement id has its own glyph (checked by a test). */
export const BADGE_IDS = Object.keys(GLYPHS);
