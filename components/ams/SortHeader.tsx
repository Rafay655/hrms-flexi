'use client';

import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { nextSort, sortDirection, type SortState } from '@/lib/ams-sort';

/** A table header cell that sorts its column. Announces the direction to screen readers (aria-sort) and works from the keyboard. */
export function SortHeader({ label, sortKey, sort, onSort, className = 'py-3 px-6 text-left' }: {
  label: string; sortKey: string; sort: SortState; onSort: (next: SortState) => void; className?: string;
}) {
  const dir = sortDirection(sort, sortKey);
  const Icon = dir === 'ascending' ? ArrowUp : dir === 'descending' ? ArrowDown : ChevronsUpDown;
  return (
    <th scope="col" aria-sort={dir} className={`${className} text-xs font-semibold text-gray-700 uppercase`}>
      <button type="button" onClick={() => onSort(nextSort(sort, sortKey))}
        className="inline-flex min-h-6 items-center gap-1 py-1 uppercase hover:text-[#1E1B4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E1B4B] rounded"
        aria-label={`Sort by ${label}${dir === 'ascending' ? ', currently ascending' : dir === 'descending' ? ', currently descending' : ''}`}>
        {label}
        <Icon className={`h-3.5 w-3.5 ${dir === 'none' ? 'text-gray-400' : 'text-[#1E1B4B]'}`} aria-hidden="true" />
      </button>
    </th>
  );
}
