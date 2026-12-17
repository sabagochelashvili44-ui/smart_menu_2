"use client";

import { useEffect, useState } from "react";

/**
 * A localStorage string as React state, shared by every reader in the tab.
 *
 * The first render (server and hydration) always sees `null`, and the stored
 * value applies right after hydration. That order is deliberate: switching
 * during hydration (as useSyncExternalStore does) re-renders Suspense
 * boundaries that are still hydrating with the new value, which no longer
 * matches the server HTML and throws hydration errors (e.g. admin pages in
 * English while the server rendered Georgian).
 *
 * Writes made through `writeStoredValue` update every reader in this tab; the
 * `storage` event covers other tabs.
 */
const listeners = new Set<() => void>();
// Fallback when localStorage is unavailable (private mode, blocked storage).
const memory = new Map<string, string>();

function readStoredValue(key: string): string | null {
  try {
    const stored = window.localStorage.getItem(key);
    if (stored !== null) return stored;
  } catch {
    /* fall through to memory */
  }
  return memory.get(key) ?? null;
}

export function writeStoredValue(key: string, value: string) {
  memory.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* private mode or storage full: the in-memory copy still applies */
  }
  for (const notify of listeners) notify();
}

export function useStoredValue(key: string): string | null {
  const [value, setValue] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setValue(readStoredValue(key));
    // Intentional post-hydration read (see the note above): this is the one
    // place the browser-only value enters React state.
    sync();
    listeners.add(sync);
    window.addEventListener("storage", sync);
    return () => {
      listeners.delete(sync);
      window.removeEventListener("storage", sync);
    };
  }, [key]);

  return value;
}

/** False for the server render and hydration, true right after. */
export function useHydrated() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    // Same post-hydration switch as useStoredValue.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHydrated(true);
  }, []);
  return hydrated;
}
