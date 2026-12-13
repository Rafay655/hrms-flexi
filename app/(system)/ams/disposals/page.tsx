'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ListFooter } from '@/components/ams/ListFooter';
import { RejectDisposalDialog } from '@/components/ams/AssetActionDialogs';
import { parseApiError, type ParsedApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/ams-format';
import { urlNumber, urlText, useUrlSync } from '@/lib/ams-url';
import { LoadingSkeleton } from '@/components/ui/loading-skeleton';
import { SortHeader } from '@/components/ams/SortHeader';
import { initialSort, type SortState } from '@/lib/ams-sort';
import { useAmsCan } from '@/lib/ams-permissions';
import { amsService } from '@/services/ams.service';
import type { AmsDisposal } from '@/types/ams.types';

const STATUS_COLORS: Record<string, string> = {
  pending_approval: 'bg-amber-100 text-amber-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
};

// The cross-asset approval work queue (design spec §7) — genuinely necessary,
// not a nice-to-have: an approver needs to discover pending disposal requests
// without hunting asset-by-asset. Gated ams.disposal.approve on the backend.
export default function DisposalsPage() {
  const queryClient = useQueryClient();
  const can = useAmsCan();
  const [statusFilter, setStatusFilter] = useState(() => { const s = urlText('status', 'pending_approval'); return ['pending_approval', 'approved', 'rejected'].includes(s) ? s : 'pending_approval'; });
  const [rejectTarget, setRejectTarget] = useState<AmsDisposal | null>(null);

  const [page, setPage] = useState(() => urlNumber('page', 1));
  const [perPage, setPerPage] = useState(() => urlNumber('per', 15, [10, 15, 25, 50, 100]));
  const [sort, setSort] = useState<SortState>(() => initialSort(['asset', 'method', 'effective', 'status']));
  useUrlSync({ status: statusFilter, sort, page, per: perPage }, { status: 'pending_approval', sort: '', page: 1, per: 15 });
  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['ams', 'disposals', 'queue', statusFilter, sort, page, perPage],
    retry: false,
    queryFn: () => amsService.getDisposalQueue({ status: statusFilter || undefined, sort: sort || undefined, page, per_page: perPage }),
    placeholderData: (prev) => prev,
  });
  const disposals = data?.data ?? [];
  const meta = data?.meta;
  // Approving/rejecting shrinks the queue: if that empties the current page, step back to the last real page.
  if (meta && meta.total > 0 && page > meta.last_page) setPage(meta.last_page);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['ams', 'disposals'] });

  const approve = useMutation({
    mutationFn: (uuid: string) => amsService.approveDisposal(uuid),
    onSuccess: () => { toast.success('Disposal approved.'); invalidate(); },
    onError: (e: unknown) => toast.error(parseApiError(e).message),
  });

  const [rejectError, setRejectError] = useState<ParsedApiError | null>(null);
  const reject = useMutation({
    mutationFn: (reason: string) => amsService.rejectDisposal(rejectTarget!.uuid, reason),
    onSuccess: () => { toast.success('Disposal rejected.'); setRejectTarget(null); setRejectError(null); invalidate(); },
    onError: (e: unknown) => setRejectError(parseApiError(e)),   // stays in the open dialog, with the reason kept
  });

  return (
    <div className="p-3">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-2xl">Disposal Approvals</CardTitle>
          <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="pending_approval">Pending Approval</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent>
          <div className="border border-gray-200 rounded-lg overflow-hidden overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="py-3 px-3 text-left text-xs font-semibold text-gray-700 uppercase w-12">#</th>
                  <SortHeader label="Asset" sortKey="asset" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} />
                  <SortHeader label="Method" sortKey="method" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} />
                  <SortHeader label="Effective Date" sortKey="effective" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} />
                  <SortHeader label="Status" sortKey="status" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} />
                  <th className="py-3 px-6 text-left text-xs font-semibold text-gray-700 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {isLoading || (meta && meta.total > 0 && disposals.length === 0) ? (
                  <tr><td colSpan={6} className="p-0" data-testid="queue-loading"><LoadingSkeleton rows={6} /></td></tr>
                ) : isError ? (
                  <tr><td colSpan={6} className="py-10 text-center text-sm text-gray-600" data-testid="queue-error">
                    {(error as { response?: { status?: number } } | null)?.response?.status === 403
                      ? 'The approval queue is for HR approvers. You can raise a disposal request from the asset page.'
                      : <>Could not load the disposal queue. <button type="button" className="text-blue-700 underline" onClick={() => refetch()}>Try again</button></>}
                  </td></tr>
                ) : disposals.length === 0 ? (
                  <tr><td colSpan={6} className="py-10 text-center text-sm text-gray-600" data-testid="queue-empty">
                    {statusFilter === 'pending_approval' ? 'No disposal requests are waiting for approval.' : `No ${statusFilter.replace('_', ' ')} disposals.`}
                  </td></tr>
                ) : (
                  disposals.map((d, i) => (
                    <tr key={d.uuid} className="hover:bg-gray-50">
                      <td className="py-4 px-3 text-sm text-gray-500 tabular-nums" data-testid="serial-no">{((meta?.current_page ?? page) - 1) * perPage + i + 1}</td>
                      <td className="py-4 px-6 text-sm">{d.asset?.asset_tag} — {d.asset?.name}</td>
                      <td className="py-4 px-6 text-sm capitalize">
                        {d.disposal_method}
                        {d.fir_number && <span className="block text-xs normal-case text-gray-500" data-testid="disposal-fir">FIR: {d.fir_number}</span>}
                        {(d.supporting_docs ?? []).length > 0 && <span className="block text-xs normal-case text-gray-500">{(d.supporting_docs ?? []).length} supporting document(s)</span>}
                        {d.remarks && <span className="block text-xs normal-case text-gray-500">{d.remarks}</span>}
                      </td>
                      <td className="py-4 px-6 text-sm text-gray-600">{formatDate(d.disposed_at)}</td>
                      <td className="py-4 px-6 text-sm"><Badge className={STATUS_COLORS[d.status]}>{d.status.replace('_', ' ')}</Badge></td>
                      <td className="py-4 px-6 text-sm">
                        {d.status === 'pending_approval' && can.approveDisposal && (
                          <div className="flex gap-2">
                            <Button size="sm" onClick={() => approve.mutate(d.uuid)} disabled={approve.isPending}>Approve</Button>
                            <Button size="sm" variant="outline" onClick={() => setRejectTarget(d)}>Reject</Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <ListFooter meta={meta} onPage={setPage} perPage={perPage} onPerPage={(n) => { setPerPage(n); setPage(1); }} isFetching={isFetching} />
        </CardContent>
      </Card>

      {rejectTarget && (
        <RejectDisposalDialog
          assetLabel={`${rejectTarget.asset?.asset_tag ?? ""} — ${rejectTarget.asset?.name ?? ""}`}
          saving={reject.isPending}
          error={rejectError}
          onClose={() => { setRejectTarget(null); setRejectError(null); }}
          onSubmit={(reason) => reject.mutate(reason)}
        />
      )}
    </div>
  );
}
