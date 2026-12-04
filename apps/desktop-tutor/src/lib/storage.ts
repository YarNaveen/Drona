import { useCallback, useSyncExternalStore } from 'react';

/**
 * Tiny persisted store on top of localStorage. Every component that reads
 * through it re-renders when any key changes, so the sidebar, dashboard and
 * planner always agree.
 */

const cache = new Map<string, unknown>();
const listeners = new Set<() => void>();
let version = 0;

export function readStored<T>(key: string, fallback: T): T {
  if (!cache.has(key)) {
    let value: unknown = fallback;
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) value = JSON.parse(raw);
    } catch {
      // Unavailable or corrupt storage: use the fallback.
    }
    cache.set(key, value);
  }
  return cache.get(key) as T;
}

export function writeStored<T>(key: string, value: T | undefined): void {
  if (value === undefined) cache.delete(key);
  else cache.set(key, value);
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Keep the in-memory value even if it can't be persisted.
  }
  version++;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Re-render whenever anything in the store changes. */
export function useStoreVersion(): number {
  return useSyncExternalStore(subscribe, () => version);
}

export function useStoredState<T>(key: string, fallback: T): [T, (next: T | ((prev: T) => T)) => void] {
  useStoreVersion();
  const value = readStored(key, fallback);
  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      const prev = readStored(key, fallback);
      writeStored(key, typeof next === 'function' ? (next as (p: T) => T)(prev) : next);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return [value, set];
}
