'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadingSkeleton } from '@/components/ui/loading-skeleton';
import { FilterChips, type FilterChip } from '@/components/ams/FilterChips';
import { ListFooter } from '@/components/ams/ListFooter';
import { MAINTENANCE_TYPE_LABEL, MaintenanceStatusBadge, MaintenanceTypeLabel } from '@/components/ams/MaintenanceBadges';
import { urlNumber, urlText, useUrlSync } from '@/lib/ams-url';
import { SortHeader } from '@/components/ams/SortHeader';
import { initialSort, type SortState } from '@/lib/ams-sort';
import { amsService } from '@/services/ams.service';
import { formatAmount, formatDate } from '@/lib/ams-format';
import { useAppSelector } from '@/store/hooks';
import type { MaintenanceType } from '@/types/ams.types';

const DEFAULT_STATUS = 'active';
const STATUS_FILTERS = [
  { value: 'active', label: 'Active (open + in progress)' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: '', label: 'All' },
];
const COLS = 8;

/** Bible /ams/maintenance: every service, repair, inspection and AMC record in the company, open work first. */
export default function MaintenanceTrackerPage() {
  const router = useRouter();
  const canManage = useAppSelector((s) => s.auth.permissions).includes('ams.maintenance.manage');
  const [status, setStatus] = useState(() => { const s = urlText('status', DEFAULT_STATUS); return s === 'all' ? '' : STATUS_FILTERS.some((f) => f.value === s) ? s : DEFAULT_STATUS; });
  const [type, setType] = useState(() => { const t = urlText('type'); return t in MAINTENANCE_TYPE_LABEL ? t : ''; });
  const [search, setSearch] = useState(() => urlText('q'));
  const [debouncedSearch, setDebouncedSearch] = useState(() => urlText('q'));
  const [page, setPage] = useState(() => urlNumber('page', 1));
  const [perPage, setPerPage] = useState(() => urlNumber('per', 15, [10, 15, 25, 50, 100]));
  const [sort, setSort] = useState<SortState>(() => initialSort(['asset', 'type', 'status', 'started', 'cost']));
  useUrlSync({ status: status === '' ? 'all' : status, type, q: debouncedSearch, sort, page, per: perPage }, { status: DEFAULT_STATUS, type: '', q: '', sort: '', page: 1, per: 15 });

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSearch(search.trim()); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const filters = { ...(status ? { status } : {}), ...(type ? { type } : {}), ...(debouncedSearch ? { search: debouncedSearch } : {}), ...(sort ? { sort } : {}) };
  const list = useQuery({
    queryKey: ['ams', 'maintenance', filters, page, perPage],
    queryFn: () => amsService.getMaintenanceList({ ...filters, page, per_page: perPage }),
    retry: false,
    placeholderData: (prev) => prev,
  });
  const rows = list.data?.data ?? [];
  const meta = list.data?.meta;
  if (meta && meta.total > 0 && page > meta.last_page) setPage(meta.last_page);
  const firstSerial = ((meta?.current_page ?? page) - 1) * perPage;

  // The default view ("Active") is not a filter the user chose, so it gets no chip; any other status does.
  const chips: FilterChip[] = [
    ...(debouncedSearch ? [{ key: 'q', label: `Search: “${debouncedSearch}”`, clear: () => { setSearch(''); setDebouncedSearch(''); } }] : []),
    ...(status !== DEFAULT_STATUS ? [{ key: 'status', label: `Status: ${STATUS_FILTERS.find((s) => s.value === status)?.label ?? status}`, clear: () => setStatus(DEFAULT_STATUS) }] : []),
    ...(type ? [{ key: 'type', label: `Type: ${MAINTENANCE_TYPE_LABEL[type as MaintenanceType] ?? type}`, clear: () => setType('') }] : []),
  ];
  const clearAll = () => { setSearch(''); setDebouncedSearch(''); setStatus(DEFAULT_STATUS); setType(''); setPage(1); };

  return (
    <div className="p-3">
      <Card className="border border-gray-100 shadow-sm">
        <CardHeader className="border-b">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-2xl font-bold text-gray-900">Maintenance Tracker</CardTitle>
              <p className="text-sm text-gray-500 mt-1">{meta ? `${meta.total} record${meta.total === 1 ? '' : 's'}` : 'Loading…'}</p>
            </div>
            {canManage && (
              <Button className="bg-[#1E1B4B] hover:bg-[#2A2675] gap-2" onClick={() => router.push('/ams/maintenance/new')}>
                <Plus className="h-4 w-4" /> Log maintenance
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row gap-3 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
              <Input aria-label="Search maintenance" placeholder="Search by asset tag, asset name or description…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
            </div>
            <select aria-label="Status" className="h-10 rounded-md border border-gray-300 bg-white px-2 text-sm" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              {STATUS_FILTERS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
            <select aria-label="Type" className="h-10 rounded-md border border-gray-300 bg-white px-2 text-sm" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
              <option value="">All types</option>
              {(Object.keys(MAINTENANCE_TYPE_LABEL) as MaintenanceType[]).map((t) => <option key={t} value={t}>{MAINTENANCE_TYPE_LABEL[t]}</option>)}
            </select>
          </div>

          <FilterChips chips={chips} onClearAll={clearAll} onChange={() => setPage(1)} />

          <div className="border border-gray-200 rounded-lg overflow-hidden overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="py-3 px-3 text-left text-xs font-semibold text-gray-700 uppercase w-12">#</th>
                  <SortHeader label="Asset" sortKey="asset" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} className="py-3 px-4 text-left" />
                  <SortHeader label="Type" sortKey="type" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} className="py-3 px-4 text-left" />
                  <th className="py-3 px-4 text-left text-xs font-semibold text-gray-700 uppercase">Description</th>
                  <SortHeader label="Status" sortKey="status" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} className="py-3 px-4 text-left" />
                  <SortHeader label="Started" sortKey="started" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} className="py-3 px-4 text-left" />
                  <th className="py-3 px-4 text-left text-xs font-semibold text-gray-700 uppercase">Vendor</th>
                  <SortHeader label="Cost (PKR)" sortKey="cost" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} className="py-3 px-4 text-right" />
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {list.isLoading || (meta && meta.total > 0 && rows.length === 0) ? (
                  <tr><td colSpan={COLS} className="p-0" data-testid="maintenance-loading"><LoadingSkeleton rows={8} /></td></tr>
                ) : list.isError ? (
                  <tr><td colSpan={COLS} className="py-10 text-center text-sm text-red-700" role="alert">
                    Could not load maintenance records. <button type="button" className="underline" onClick={() => list.refetch()}>Try again</button>
                  </td></tr>
                ) : rows.length === 0 ? (
                  <tr><td colSpan={COLS} className="py-10 text-center text-sm text-gray-600" data-testid="maintenance-empty">
                    {chips.length > 0
                      ? <>No maintenance records match. <button type="button" className="text-blue-700 underline" onClick={clearAll}>Clear all filters</button></>
                      : <>No maintenance work is open right now.{canManage && <> <button type="button" className="text-blue-700 underline" onClick={() => router.push('/ams/maintenance/new')}>Log maintenance</button>.</>}</>}
                  </td></tr>
                ) : rows.map((m, i) => (
                  <tr key={m.uuid} className="hover:bg-gray-50 cursor-pointer" onClick={() => router.push(`/ams/maintenance/${m.uuid}`)} data-testid="maintenance-row">
                    <td className="py-3 px-3 text-gray-500 tabular-nums" data-testid="serial-no">{firstSerial + i + 1}</td>
                    <td className="py-3 px-4"><Link href={`/ams/maintenance/${m.uuid}`} onClick={(e) => e.stopPropagation()} className="font-mono text-[#1E1B4B] inline-block rounded py-1 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E1B4B]">{m.asset?.asset_tag ?? 'Open record'}</Link><span className="block text-gray-500">{m.asset?.name}</span></td>
                    <td className="py-3 px-4"><MaintenanceTypeLabel type={m.maintenance_type} /></td>
                    <td className="py-3 px-4 max-w-xs truncate" title={m.description}>{m.description}</td>
                    <td className="py-3 px-4"><MaintenanceStatusBadge status={m.status} /></td>
                    <td className="py-3 px-4">{formatDate(m.started_date)}</td>
                    <td className="py-3 px-4">{m.vendor?.name ?? '—'}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{formatAmount(m.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ListFooter meta={meta} onPage={setPage} perPage={perPage} onPerPage={(n) => { setPerPage(n); setPage(1); }} isFetching={list.isFetching} />
        </CardContent>
      </Card>
    </div>
  );
}
