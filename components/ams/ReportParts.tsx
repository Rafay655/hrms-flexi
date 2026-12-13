'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { LoadingSkeleton } from '@/components/ui/loading-skeleton';
import { amsService } from '@/services/ams.service';

/**
 * The one table row a report shows instead of data: skeleton while loading, an error with Try again when the load fails
 * (a failed load must not look like an empty report), or the empty message. Returns null when there are rows to show.
 */
export function ReportBodyState({ colSpan, isLoading, isError, isEmpty, emptyText, onRetry }: {
  colSpan: number; isLoading: boolean; isError: boolean; isEmpty: boolean; emptyText: string; onRetry: () => void;
}) {
  if (isLoading) return <tr><td colSpan={colSpan} className="p-0" data-testid="report-loading"><LoadingSkeleton rows={6} /></td></tr>;
  if (isError) {
    return (
      <tr><td colSpan={colSpan} className="py-10 text-center text-sm text-red-700" role="alert" data-testid="report-error">
        Could not load this report. <button type="button" className="underline" onClick={onRetry}>Try again</button>
      </td></tr>
    );
  }
  if (isEmpty) return <tr><td colSpan={colSpan} className="py-10 text-center text-sm text-gray-600" data-testid="report-empty">{emptyText}</td></tr>;
  return null;
}

/** "Download CSV" that says it is working and tells the user when the export fails. */
export function CsvDownloadButton({ slug, categoryId, daysAhead }: {
  slug: 'utilization' | 'aging' | 'warranty-expiry' | 'depreciation-by-category'; categoryId?: string; daysAhead?: number;
}) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (busy) return;
    setBusy(true);
    try { await amsService.downloadReportCsv(slug, categoryId, daysAhead); } catch { toast.error('Could not download the CSV. Please try again.'); } finally { setBusy(false); }
  };
  return (
    <Button variant="outline" className="gap-2" disabled={busy} onClick={run}>
      <Download className="h-4 w-4" aria-hidden="true" /> {busy ? 'Preparing…' : 'Download CSV'}
    </Button>
  );
}
