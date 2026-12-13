'use client';

import { useQuery } from '@tanstack/react-query';
import { formatDateTime } from '@/lib/ams-format';
import type { AmsHistoryEvent } from '@/types/ams.types';

/** "Created 3 Dec 2026 · Last updated 5 Dec 2026". Renders nothing when neither date is known. */
export function RecordDates({ createdAt, updatedAt }: { createdAt?: string | null; updatedAt?: string | null }) {
  if (!createdAt && !updatedAt) return null;
  return (
    <p className="text-xs text-gray-500" data-testid="record-dates">
      {createdAt && <>Created {formatDateTime(createdAt)}</>}
      {createdAt && updatedAt && ' · '}
      {updatedAt && <>Last updated {formatDateTime(updatedAt)}</>}
    </p>
  );
}

/** What has happened to one record, newest first: the label, who did it, and when. */
export function RecordHistory({ queryKey, load }: { queryKey: readonly unknown[]; load: () => Promise<AmsHistoryEvent[]> }) {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey, queryFn: load, retry: false });

  if (isLoading) return <p className="text-sm text-gray-500" data-testid="history-loading">Loading history…</p>;
  if (isError) {
    return (
      <p className="text-sm text-red-700" role="alert" data-testid="history-error">
        Could not load the history. <button type="button" className="underline" onClick={() => refetch()}>Try again</button>
      </p>
    );
  }
  const events = data ?? [];
  if (events.length === 0) return <p className="text-sm text-gray-600" data-testid="history-empty">Nothing has been recorded for this yet.</p>;

  return (
    <ol className="relative ml-2 space-y-4 border-l border-gray-200 pl-5" data-testid="history-list" aria-label="History">
      {events.map((e) => (
        <li key={e.id} className="relative">
          <span className="absolute -left-[26px] top-1.5 h-2 w-2 rounded-full bg-[#1E1B4B]" aria-hidden="true" />
          <p className="text-sm font-medium text-gray-900">{e.label}</p>
          <p className="text-xs text-gray-500">{e.by ? `${e.by} · ` : ''}{formatDateTime(e.at)}</p>
        </li>
      ))}
    </ol>
  );
}
