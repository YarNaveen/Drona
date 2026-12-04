/** App mark: a cursor inside two orbit rings. */
export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-label="AI Mentor">
      <defs>
        <linearGradient id="logo-g" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#a78bfa" />
          <stop offset="1" stopColor="#5b21b6" />
        </linearGradient>
      </defs>
      <path d="M20 4a16 16 0 1 1-15.2 11" stroke="url(#logo-g)" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M20 10.5a9.5 9.5 0 1 1-9 6.5" stroke="url(#logo-g)" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M17 15.5l8.5 5.2-3.6 1 2 4-2 1-2-4-2.9 2.4z" fill="#1c1533" />
    </svg>
  );
}
