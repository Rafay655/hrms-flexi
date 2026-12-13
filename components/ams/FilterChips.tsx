'use client';

import { X } from 'lucide-react';

export type FilterChip = { key: string; label: string; clear: () => void };

/**
 * One chip per active filter, each removable on its own, plus "Clear all". Renders nothing when no filter is active.
 * `onChange` runs after any removal so the list can go back to page 1.
 */
export function FilterChips({ chips, onClearAll, onChange }: { chips: FilterChip[]; onClearAll: () => void; onChange?: () => void }) {
  if (chips.length === 0) return null;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2" data-testid="active-filters" aria-label="Active filters">
      {chips.map((c) => (
        <span key={c.key} className="inline-flex items-center gap-1 rounded border border-gray-300 bg-gray-50 py-0.5 pl-2 pr-1 text-xs text-gray-800">
          {c.label}
          <button type="button" className="rounded p-0.5 hover:bg-gray-200" aria-label={`Remove filter ${c.label}`} onClick={() => { c.clear(); onChange?.(); }}>
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </span>
      ))}
      <button type="button" className="text-xs text-blue-700 underline" onClick={onClearAll}>Clear all</button>
    </div>
  );
}
