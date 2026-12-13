import { useEffect } from 'react';

/**
 * Read one query-string value on first render, so a link from elsewhere (the dashboard, an alert) lands on an already-filtered list.
 * Returns the value only when it is one of `allowed`; anything else (a typo, an old bookmark) falls back to `fallback`.
 */
export function initialParam<T extends string>(name: string, allowed: readonly T[], fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  const value = new URLSearchParams(window.location.search).get(name);
  return value !== null && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

/** A text value from the address (a search, a filter), or the fallback. */
export function urlText(name: string, fallback = ''): string {
  if (typeof window === 'undefined') return fallback;
  return new URLSearchParams(window.location.search).get(name) ?? fallback;
}

/** A whole number from the address, kept only when it is one of `allowed` (or any positive whole number when none is given). */
export function urlNumber(name: string, fallback: number, allowed?: readonly number[]): number {
  if (typeof window === 'undefined') return fallback;
  const n = Number(new URLSearchParams(window.location.search).get(name));
  if (!Number.isInteger(n) || n < 1) return fallback;
  return allowed && !allowed.includes(n) ? fallback : n;
}

/**
 * Keep a list's state in the address, so a refresh, a bookmark or a shared link comes back to the same view. Only values that
 * differ from their default are written (a plain list stays `/ams/x`), and the history is replaced, not added to, so Back still
 * leaves the page. `values` and `defaults` use the same keys.
 */
export function useUrlSync(values: Record<string, string | number | undefined | null>, defaults: Record<string, string | number>) {
  const key = JSON.stringify([values, defaults]);
  useEffect(() => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(values)) {
      if (v === undefined || v === null || v === '') continue;
      if (String(v) === String(defaults[k] ?? '')) continue;
      p.set(k, String(v));
    }
    const qs = p.toString();
    const next = window.location.pathname + (qs ? '?' + qs : '');
    if (next !== window.location.pathname + window.location.search) window.history.replaceState(window.history.state, '', next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
