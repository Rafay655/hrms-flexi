'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { FilterChips } from '@/components/ams/FilterChips';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { LoadingSkeleton } from '@/components/ui/loading-skeleton';
import { ListFooter } from '@/components/ams/ListFooter';
import { formatDate } from '@/lib/ams-format';
import { initialParam, urlNumber, urlText, useUrlSync } from '@/lib/ams-url';
import { SortHeader } from '@/components/ams/SortHeader';
import { initialSort, type SortState } from '@/lib/ams-sort';
import { amsService } from '@/services/ams.service';
import type { AmsHandoverNote } from '@/types/ams.types';

const STATUS_LABEL = { pending: 'Pending signature', acknowledged: 'Acknowledged' } as const;
const TYPE_LABEL = { issue: 'Issue', return: 'Return' } as const;

/** "LAP-001, MON-004 +2": the first two tags, the rest on hover. */
function AssetsCell({ note }: { note: AmsHandoverNote }) {
  const assets = note.assets ?? [];
  if (assets.length === 0) return <span className="text-gray-400">{note.asset_ids.length === 0 ? 'No assets' : `${note.asset_ids.length} asset(s)`}</span>;
  const shown = assets.slice(0, 2).map((a) => a.asset_tag).join(', ');
  const title = assets.map((a) => `${a.asset_tag} — ${a.name}`).join('\n');
  return <span title={title}>{shown}{assets.length > 2 ? ` +${assets.length - 2}` : ''}</span>;
}

export default function HandoverNotesPage() {
  const router = useRouter();
  const [page, setPage] = useState(() => urlNumber('page', 1));
  const [perPage, setPerPage] = useState(() => urlNumber('per', 15, [10, 15, 25, 50, 100]));
  const [search, setSearch] = useState(() => urlText('q'));
  const [debouncedSearch, setDebouncedSearch] = useState(() => urlText('q'));
  const [status, setStatus] = useState<'' | 'pending' | 'acknowledged'>(() => initialParam('status', ['pending', 'acknowledged'] as const, ''));
  const [type, setType] = useState<'' | 'issue' | 'return'>(() => initialParam('type', ['issue', 'return'] as const, ''));
  const [sort, setSort] = useState<SortState>(() => initialSort(['type', 'date', 'status']));
  useUrlSync({ q: debouncedSearch, status, type, sort, page, per: perPage }, { q: '', status: '', type: '', sort: '', page: 1, per: 15 });

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSearch(search.trim()); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['ams', 'handover-notes', { page, perPage, search: debouncedSearch, status, type, sort }],
    queryFn: () => amsService.getHandoverNotes({
      page, per_page: perPage,
      ...(sort ? { sort } : {}),
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      ...(status ? { status } : {}),
      ...(type ? { type } : {}),
    }),
    placeholderData: (prev) => prev,
  });

  const notes = data?.data ?? [];
  const meta = data?.meta;
  if (meta && meta.total > 0 && page > meta.last_page) setPage(meta.last_page);

  const chips = [
    ...(debouncedSearch ? [{ key: 'q', label: `Search: “${debouncedSearch}”`, clear: () => { setSearch(''); setDebouncedSearch(''); } }] : []),
    ...(status ? [{ key: 'status', label: `Status: ${STATUS_LABEL[status]}`, clear: () => setStatus('') }] : []),
    ...(type ? [{ key: 'type', label: `Type: ${TYPE_LABEL[type]}`, clear: () => setType('') }] : []),
  ];
  const clearAll = () => { setSearch(''); setDebouncedSearch(''); setStatus(''); setType(''); setPage(1); };
  const firstSerial = ((meta?.current_page ?? page) - 1) * perPage;
  const COLS = 7;

  return (
    <div className="p-3">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Handover Notes</CardTitle>
          <p className="text-sm text-gray-500">{meta ? `${meta.total} note${meta.total === 1 ? '' : 's'}` : 'Loading…'}</p>
        </CardHeader>
        <CardContent>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" aria-hidden="true" />
              <Input aria-label="Search notes" placeholder="Search by employee name or code…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
            </div>
            <select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setPage(1); }} className="h-9 rounded-md border border-gray-300 bg-white px-2 text-sm">
              <option value="">All statuses</option>
              <option value="pending">Pending signature</option>
              <option value="acknowledged">Acknowledged</option>
            </select>
            <select aria-label="Type" value={type} onChange={(e) => { setType(e.target.value as typeof type); setPage(1); }} className="h-9 rounded-md border border-gray-300 bg-white px-2 text-sm">
              <option value="">Issue and return</option>
              <option value="issue">Issue</option>
              <option value="return">Return</option>
            </select>
          </div>

          <FilterChips chips={chips} onClearAll={clearAll} onChange={() => setPage(1)} />

          <div className="border border-gray-200 rounded-lg overflow-hidden overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="py-3 px-3 text-left text-xs font-semibold text-gray-700 uppercase w-12">#</th>
                  <th className="py-3 px-6 text-left text-xs font-semibold text-gray-700 uppercase">Employee</th>
                  <SortHeader label="Type" sortKey="type" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} />
                  <SortHeader label="Date" sortKey="date" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} />
                  <th className="py-3 px-6 text-left text-xs font-semibold text-gray-700 uppercase">Assets</th>
                  <SortHeader label="Status" sortKey="status" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} />
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {isLoading || (meta && meta.total > 0 && notes.length === 0) ? (
                  <tr><td colSpan={COLS} className="p-0" data-testid="notes-loading"><LoadingSkeleton rows={8} /></td></tr>
                ) : isError ? (
                  <tr><td colSpan={COLS} className="py-10 text-center text-sm text-red-700">
                    Could not load handover notes. <button type="button" className="underline" onClick={() => refetch()}>Try again</button>
                  </td></tr>
                ) : notes.length === 0 ? (
                  <tr><td colSpan={COLS} className="py-10 text-center text-sm text-gray-600" data-testid="notes-empty">
                    {chips.length > 0
                      ? <>No handover notes match. <button type="button" className="text-blue-700 underline" onClick={clearAll}>Clear all filters</button></>
                      : <>No handover notes yet. One is created automatically each time an asset is assigned or returned.</>}
                  </td></tr>
                ) : (
                  notes.map((n, i) => (
                    <tr key={n.uuid} className="hover:bg-gray-50 cursor-pointer" onClick={() => router.push(`/ams/handover-notes/${n.uuid}`)}>
                      <td className="py-4 px-3 text-sm text-gray-500 tabular-nums" data-testid="serial-no">{firstSerial + i + 1}</td>
                      <td className="py-4 px-6 text-sm">
                        <Link href={`/ams/handover-notes/${n.uuid}`} onClick={(e) => e.stopPropagation()} className="font-medium text-gray-900 inline-block rounded py-1 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E1B4B]">{n.employee?.name ?? n.employee?.employee_code ?? 'Open note'}</Link>
                        {n.employee?.employee_code && <span className="block text-xs text-gray-500">{n.employee.employee_code}</span>}
                      </td>
                      <td className="py-4 px-6 text-sm">{TYPE_LABEL[n.note_type]}</td>
                      <td className="py-4 px-6 text-sm text-gray-600">{formatDate(n.note_date)}</td>
                      <td className="py-4 px-6 text-sm text-gray-600 max-w-[16rem] truncate"><AssetsCell note={n} /></td>
                      <td className="py-4 px-6 text-sm">
                        <Badge className={n.is_acknowledged ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}>
                          {n.is_acknowledged ? STATUS_LABEL.acknowledged : STATUS_LABEL.pending}
                        </Badge>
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
    </div>
  );
}
