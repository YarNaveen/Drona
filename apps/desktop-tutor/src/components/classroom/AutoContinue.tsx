import { useEffect, useState } from 'react';

/**
 * Fewer clicks: when the class ends, the Code Lab opens by itself after a short
 * countdown. The student can stay (replay, own VS Code) with one click.
 */
export function AutoContinue({ seconds = 10, label, onGo }: { seconds?: number; label: string; onGo: () => void }) {
  const [left, setLeft] = useState(seconds);
  const [stopped, setStopped] = useState(false);
  useEffect(() => {
    if (stopped) return;
    if (left <= 0) {
      onGo();
      return;
    }
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left, stopped, onGo]);
  if (stopped) return null;
  return (
    <p className="auto-continue">
      <span className="auto-ring" style={{ ['--p' as string]: `${(left / seconds) * 100}%` }} aria-hidden>
        {left}
      </span>
      {label} in {left}s ·{' '}
      <button className="link-btn inline" onClick={() => setStopped(true)}>
        Stay here
      </button>
    </p>
  );
}
