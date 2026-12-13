'use client';

import { Pagination } from '@/components/expense-hub/ListControls';
import type { PageMeta } from '@/types/expense-hub';

export const PER_PAGE_OPTIONS = [15, 25, 50, 100];

/**
 * Footer shared by the AMS list screens: "Showing 16–30 of 51", previous/next, and a rows-per-page selector.
 * Built on the existing ExpenseHub Pagination so every list reads and behaves the same.
 */
export function ListFooter({ meta, onPage, perPage, onPerPage, isFetching }: {
  meta?: PageMeta;
  onPage: (page: number) => void;
  perPage: number;
  onPerPage: (n: number) => void;
  isFetching?: boolean;
}) {
  if (!meta) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
      <Pagination meta={meta} onPage={onPage} isFetching={isFetching} />
      <label className="flex items-center gap-2 text-sm text-gray-600">
        Rows per page
        <select aria-label="Rows per page" value={perPage} onChange={(e) => onPerPage(Number(e.target.value))} className="h-8 rounded-md border border-gray-300 bg-white px-2 text-sm">
          {PER_PAGE_OPTIONS.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
    </div>
  );
}
