/**
 * The vault dial drawn behind the Home hero (Phase 6a): concentric rings,
 * graduations and tumbler notches. Its rings turn very slowly in opposite
 * directions; with reduced motion it is still.
 */
export function VaultDial({ className, still }: { className?: string; still: boolean }) {
  const ticks = Array.from({ length: 72 }, (_, i) => i);
  const notches = Array.from({ length: 12 }, (_, i) => i);
  return (
    <svg className={`vault-dial${still ? '' : ' is-turning'} ${className ?? ''}`} viewBox="-200 -200 400 400" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="vd-light" cx="0" cy="0" r="200" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="var(--amber)" stopOpacity="0.10" />
          <stop offset="0.55" stopColor="var(--cyan)" stopOpacity="0.04" />
          <stop offset="1" stopColor="var(--cyan)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle r="196" fill="url(#vd-light)" />
      <g className="vd-outer">
        <circle r="186" className="vd-ring" />
        <circle r="170" className="vd-ring thin" />
        {ticks.map((i) => (
          <line key={i} x1="0" y1={i % 6 === 0 ? -186 : -180} x2="0" y2="-172" transform={`rotate(${i * 5})`} className={i % 6 === 0 ? 'vd-tick major' : 'vd-tick'} />
        ))}
      </g>
      <g className="vd-inner">
        <circle r="138" className="vd-ring" />
        <circle r="112" className="vd-ring thin dashed" />
        {notches.map((i) => (
          <rect key={i} x="-5" y="-138" width="10" height="16" rx="2" transform={`rotate(${i * 30})`} className="vd-notch" />
        ))}
      </g>
      <g className="vd-core">
        <circle r="70" className="vd-ring thin" />
      </g>
    </svg>
  );
}
