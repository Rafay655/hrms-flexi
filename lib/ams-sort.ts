/**
 * Column sorting for the AMS lists. A sort is the same string the server takes: "tag" (ascending), "-tag" (descending),
 * or "" for the list's own default order. Clicking one column steps ascending, then descending, then back to the default.
 */
export type SortState = string;

export function nextSort(current: SortState, key: string): SortState {
  if (current === key) return `-${key}`;
  if (current === `-${key}`) return '';
  return key;
}

export function sortDirection(current: SortState, key: string): 'ascending' | 'descending' | 'none' {
  if (current === key) return 'ascending';
  if (current === `-${key}`) return 'descending';
  return 'none';
}

/** Read ?sort= on first render; only a key the screen actually offers (either direction) is kept, so a stale bookmark falls back to the default. */
export function initialSort(allowedKeys: readonly string[]): SortState {
  if (typeof window === 'undefined') return '';
  const value = new URLSearchParams(window.location.search).get('sort') ?? '';
  return allowedKeys.includes(value.replace(/^-/, '')) && value !== '' ? value : '';
}
