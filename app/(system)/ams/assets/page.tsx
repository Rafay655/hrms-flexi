'use client';

import { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, Search } from 'lucide-react';
import { FilterChips } from '@/components/ams/FilterChips';
import { ListFooter, PER_PAGE_OPTIONS } from '@/components/ams/ListFooter';
import { LoadingSkeleton } from '@/components/ui/loading-skeleton';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BulkAssignDialog, type BulkAssignValues } from '@/components/ams/AssignmentDialogs';
import { parseApiError, type ParsedApiError } from '@/lib/api-error';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SortHeader } from '@/components/ams/SortHeader';
import { initialSort, type SortState } from '@/lib/ams-sort';
import { useAmsCan } from '@/lib/ams-permissions';
import { amsService } from '@/services/ams.service';
import { employeeService } from '@/services/employee.service';
import { useAppSelector } from '@/store/hooks';
import type { AmsAsset, AmsAssetStatus } from '@/types/ams.types';

const STATUS_COLORS: Record<AmsAssetStatus, string> = {
  available: 'bg-green-100 text-green-800',
  assigned: 'bg-blue-100 text-blue-800',
  in_repair: 'bg-amber-100 text-amber-800',
  disposed: 'bg-gray-100 text-gray-600',
  lost: 'bg-red-100 text-red-800',
};

const STATUS_LABELS: Record<string, string> = { available: 'Available', assigned: 'Assigned', in_repair: 'In repair', disposed: 'Disposed', lost: 'Lost' };
const WARRANTY_LABELS: Record<string, string> = { valid: 'In warranty', expiring: 'Warranty expiring in 30 days', expired: 'Warranty expired', none: 'No warranty date' };

// The filters live in the URL (replaceState, not a new history entry), so opening an asset and coming back, or reloading, keeps
// the same search, filters, page and page size.
const urlParams = () => (typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search));

const MAX_QR = 100;
const MAX_BULK_ASSIGN = 50;
const MAX_EXPORT_SELECTED = 500;

type ApiError = { response?: { data?: { message?: string; errors?: Record<string, string[]> } } };
const apiMessage = (e: ApiError, fallback: string) => e?.response?.data?.errors ? Object.values(e.response.data.errors).flat().join(' ') : (e?.response?.data?.message ?? fallback);

function useDebounced<T>(value: T, delay = 400) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

export default function AssetRegisterPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  // D-5: a department head (ams.department.view without asset.view/manage) gets a read-only list of their own department's
  // assets: no export, import, registration, selection or detail pages (the server refuses all of those anyway).
  const can = useAmsCan();
  const permissions = useAppSelector((st) => st.auth.permissions);
  const departmentOnly = permissions.includes('ams.department.view') && !permissions.includes('ams.asset.view') && !permissions.includes('ams.asset.manage');
  const [search, setSearch] = useState(() => urlParams().get('q') ?? '');
  const debouncedSearch = useDebounced(search);
  const [status, setStatus] = useState<string>(() => urlParams().get('status') ?? 'all');
  const [categoryIds, setCategoryIds] = useState<string[]>(() => (urlParams().get('cat') ?? '').split(',').filter(Boolean));
  const [location, setLocation] = useState<string>(() => urlParams().get('loc') ?? 'all');
  const [department, setDepartment] = useState<string>(() => urlParams().get('dept') ?? 'all');
  const [vendor, setVendor] = useState<string>(() => urlParams().get('vendor') ?? 'all');
  const [warranty, setWarranty] = useState<string>(() => urlParams().get('warranty') ?? 'all');
  // "On the register" = not disposed or lost. The dashboard's category links use it so the list shows the number that was clicked.
  const [onRegister, setOnRegister] = useState(() => urlParams().get('onreg') === '1');
  const [from, setFrom] = useState(() => urlParams().get('from') ?? '');
  const [to, setTo] = useState(() => urlParams().get('to') ?? '');
  const [page, setPage] = useState(() => Math.max(1, Number(urlParams().get('page')) || 1));
  const [sort, setSort] = useState<SortState>(() => initialSort(['tag', 'name', 'serial', 'status', 'category', 'location']));
  const [perPage, setPerPage] = useState(() => { const n = Number(urlParams().get('per')); return PER_PAGE_OPTIONS.includes(n) ? n : 15; });

  useEffect(() => {
    const p = new URLSearchParams();
    if (search) p.set('q', search);
    if (status !== 'all') p.set('status', status);
    if (categoryIds.length) p.set('cat', categoryIds.join(','));
    if (location !== 'all') p.set('loc', location);
    if (department !== 'all') p.set('dept', department);
    if (vendor !== 'all') p.set('vendor', vendor);
    if (warranty !== 'all') p.set('warranty', warranty);
    if (onRegister) p.set('onreg', '1');
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    if (sort) p.set('sort', sort);
    if (page > 1) p.set('page', String(page));
    if (perPage !== 15) p.set('per', String(perPage));
    const qs = p.toString();
    window.history.replaceState(null, '',`${window.location.pathname}${qs ? `?${qs}` : ''}`);
  }, [search, status, categoryIds, location, department, vendor, warranty, onRegister, from, to, sort, page, perPage]);

  // Selection survives paging and filtering: it is a map of everything the user ticked, not just what is on screen.
  const [selected, setSelected] = useState<Record<string, AmsAsset>>({});
  const selectedAssets = Object.values(selected);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkError, setBulkError] = useState<ParsedApiError | null>(null);

  const filters = {
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(status !== 'all' ? { status } : {}),
    ...(categoryIds.length > 0 ? { category_ids: categoryIds } : {}),
    ...(location !== 'all' ? { location_uuid: location } : {}),
    ...(department !== 'all' ? { department_id: department } : {}),
    ...(vendor !== 'all' ? { vendor_id: vendor } : {}),
    ...(warranty !== 'all' ? { warranty } : {}),
    ...(onRegister ? { on_register: '1' as const } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['ams', 'assets', { ...filters, sort, page, perPage }],
    queryFn: () => amsService.getAssets({ ...filters, ...(sort ? { sort } : {}), page, per_page: perPage }),
    placeholderData: (prev) => prev,
  });
  const { data: categories } = useQuery({ queryKey: ['ams', 'categories', 'filter'], queryFn: () => amsService.getCategories({ active_only: true, all: true }) });
  const { data: placement } = useQuery({ queryKey: ['ams', 'placement-options'], queryFn: () => amsService.getPlacementOptions() });
  const { data: vendors } = useQuery({ queryKey: ['ams', 'vendors', 'filter'], queryFn: () => amsService.getVendors({ all: true }) });
  const { data: employees } = useQuery({
    queryKey: ['people-hub', 'employees', 'all'],
    queryFn: () => employeeService.getAll({ per_page: 500, detailed: 0 }),
    enabled: bulkOpen,
  });

  const assets = data?.data ?? [];
  const meta = data?.meta;
  // A stale page number (bookmark, or the list shrank) lands past the end: go to the last real page instead of showing "no results".
  // (adjusting state during render is React's documented pattern for this; an effect would paint the wrong page first)
  if (meta && meta.total > 0 && page > meta.last_page) setPage(meta.last_page);
  const firstSerial = ((meta?.current_page ?? page) - 1) * perPage;

  // One chip per active filter; each can be removed on its own, and Clear all drops everything (and goes back to page 1).
  const activeFilters: { key: string; label: string; clear: () => void }[] = [
    ...(search ? [{ key: 'q', label: `Search: “${search}”`, clear: () => setSearch('') }] : []),
    ...(status !== 'all' ? [{ key: 'status', label: `Status: ${STATUS_LABELS[status] ?? status}`, clear: () => setStatus('all') }] : []),
    ...categoryIds.map((id) => ({ key: `cat-${id}`, label: `Category: ${categories?.data.find((c) => c.uuid === id)?.name ?? '…'}`, clear: () => setCategoryIds((cur) => cur.filter((x) => x !== id)) })),
    ...(location !== 'all' ? [{ key: 'loc', label: `Location: ${placement?.branches.find((b) => b.uuid === location)?.name ?? '…'}`, clear: () => setLocation('all') }] : []),
    ...(department !== 'all' ? [{ key: 'dept', label: `Department: ${placement?.departments.find((d) => String(d.id) === department)?.name ?? '…'}`, clear: () => setDepartment('all') }] : []),
    ...(vendor !== 'all' ? [{ key: 'vendor', label: `Vendor: ${vendors?.data.find((v) => v.uuid === vendor)?.name ?? '…'}`, clear: () => setVendor('all') }] : []),
    ...(warranty !== 'all' ? [{ key: 'warranty', label: WARRANTY_LABELS[warranty] ?? warranty, clear: () => setWarranty('all') }] : []),
    ...(onRegister ? [{ key: 'onreg', label: 'On the register (not disposed or lost)', clear: () => setOnRegister(false) }] : []),
    ...(from ? [{ key: 'from', label: `Purchased from ${from}`, clear: () => setFrom('') }] : []),
    ...(to ? [{ key: 'to', label: `Purchased to ${to}`, clear: () => setTo('') }] : []),
  ];
  const clearAllFilters = () => { setSearch(''); setStatus('all'); setCategoryIds([]); setLocation('all'); setDepartment('all'); setVendor('all'); setWarranty('all'); setOnRegister(false); setFrom(''); setTo(''); setPage(1); };
  const allOnPageSelected = assets.length > 0 && assets.every((a) => selected[a.uuid]);

  const toggle = (a: AmsAsset) => setSelected((cur) => {
    const next = { ...cur };
    if (next[a.uuid]) delete next[a.uuid]; else next[a.uuid] = a;
    return next;
  });
  const togglePage = () => setSelected((cur) => {
    const next = { ...cur };
    if (allOnPageSelected) assets.forEach((a) => delete next[a.uuid]); else assets.forEach((a) => { next[a.uuid] = a; });
    return next;
  });
  const resetPage = () => setPage(1);

  // "Export all" follows the filters on screen (not the current page); "export selected" sends exactly the ticked assets.
  const exportRegister = async (format: 'csv' | 'xlsx') => {
    try { await amsService.downloadAssetRegister(format, filters); } catch { toast.error('Could not export the register.'); }
  };
  const exportSelected = async (format: 'csv' | 'xlsx') => {
    try { await amsService.downloadAssetRegister(format, { asset_ids: selectedAssets.map((a) => a.uuid) }); } catch (e) { toast.error(apiMessage(e as ApiError, 'Could not export the selected assets.')); }
  };
  const printQr = useMutation({
    mutationFn: () => amsService.downloadQrLabels(selectedAssets.map((a) => a.uuid)),
    onError: (e: ApiError) => toast.error(apiMessage(e, 'Could not build the QR sheet.')),
  });

  const notAvailable = selectedAssets.filter((a) => a.status !== 'available');
  const bulkAssign = useMutation({
    mutationFn: (v: BulkAssignValues) => amsService.bulkAssign({ ...v, asset_uuids: selectedAssets.map((a) => a.uuid) }),
    onSuccess: (rows) => {
      toast.success(`${rows.length} asset${rows.length === 1 ? '' : 's'} assigned. One handover note was created for signature.`);
      setSelected({});
      setBulkOpen(false); setBulkError(null);
      queryClient.invalidateQueries({ queryKey: ['ams', 'assets'] });
    },
    onError: (e: unknown) => setBulkError(parseApiError(e)),   // nothing was assigned; stays in the open dialog with the choices kept
  });

  return (
    <div className="p-3">
      <Card className="border border-gray-100 shadow-sm">
        <CardHeader className="border-b">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-2xl font-bold text-gray-900">Asset Register</CardTitle>
              <p className="text-sm text-gray-500 mt-1">{meta ? `${meta.total} asset${meta.total === 1 ? '' : 's'} tracked` : 'Loading…'}</p>
              {departmentOnly && <p className="mt-1 text-sm text-indigo-800" data-testid="department-banner">Showing the assets of the department(s) you head. This view is read-only.</p>}
            </div>
            {!departmentOnly && <div className="flex gap-2 flex-wrap">
              <Button variant="outline" onClick={() => exportRegister('csv')}>Export CSV</Button>
              <Button variant="outline" onClick={() => exportRegister('xlsx')}>Export Excel</Button>
              {can.manageAssets && <Button variant="outline" onClick={() => router.push('/flexi-import/new?type=ams_assets')}>Bulk import</Button>}
              {can.manageAssets && (
                <Button className="bg-[#1E1B4B] hover:bg-[#2A2675] gap-2" onClick={() => router.push('/ams/assets/new')}>
                  <Plus className="h-4 w-4" /> Register Asset
                </Button>
              )}
            </div>}
          </div>
        </CardHeader>
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row gap-4 mb-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
              <Input placeholder="Search by tag, name, or serial number..." value={search} onChange={(e) => { setSearch(e.target.value); resetPage(); }} className="pl-10" />
            </div>
            <Select value={status} onValueChange={(v) => { setStatus(v); resetPage(); }}>
              <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="available">Available</SelectItem>
                <SelectItem value="assigned">Assigned</SelectItem>
                <SelectItem value="in_repair">In Repair</SelectItem>
                <SelectItem value="disposed">Disposed</SelectItem>
                <SelectItem value="lost">Lost</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-wrap items-end gap-3 mb-6" data-testid="register-filters">
            <details className="relative" data-testid="category-filter">
              <summary className="flex h-9 w-52 cursor-pointer list-none items-center justify-between rounded-md border border-gray-300 bg-white px-3 text-sm" aria-label="Categories">
                {categoryIds.length === 0 ? 'All categories' : `${categoryIds.length} categor${categoryIds.length === 1 ? 'y' : 'ies'}`}
              </summary>
              <div className="absolute z-20 mt-1 max-h-64 w-60 overflow-auto rounded-md border border-gray-200 bg-white p-2 shadow-lg">
                {(categories?.data ?? []).map((c) => (
                  <label key={c.uuid} className="flex cursor-pointer items-center gap-2 px-1 py-1 text-sm">
                    <input type="checkbox" checked={categoryIds.includes(c.uuid)} onChange={() => { setCategoryIds((cur) => cur.includes(c.uuid) ? cur.filter((x) => x !== c.uuid) : [...cur, c.uuid]); resetPage(); }} />
                    {c.name}
                  </label>
                ))}
                {categoryIds.length > 0 && <button type="button" className="mt-1 text-xs text-blue-700 underline" onClick={() => { setCategoryIds([]); resetPage(); }}>Clear</button>}
              </div>
            </details>
            <Select value={location} onValueChange={(v) => { setLocation(v); resetPage(); }}>
              <SelectTrigger className="w-44" aria-label="Location"><SelectValue placeholder="Location" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All locations</SelectItem>
                {(placement?.branches ?? []).map((b) => <SelectItem key={b.uuid} value={b.uuid}>{b.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={department} onValueChange={(v) => { setDepartment(v); resetPage(); }}>
              <SelectTrigger className="w-44" aria-label="Department"><SelectValue placeholder="Department" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All departments</SelectItem>
                {(placement?.departments ?? []).map((d) => <SelectItem key={d.id} value={String(d.id)}>{d.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={vendor} onValueChange={(v) => { setVendor(v); resetPage(); }}>
              <SelectTrigger className="w-44" aria-label="Vendor"><SelectValue placeholder="Vendor" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All vendors</SelectItem>
                {(vendors?.data ?? []).map((v) => <SelectItem key={v.uuid} value={v.uuid}>{v.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={warranty} onValueChange={(v) => { setWarranty(v); resetPage(); }}>
              <SelectTrigger className="w-48" aria-label="Warranty"><SelectValue placeholder="Warranty" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any warranty</SelectItem>
                <SelectItem value="valid">In warranty</SelectItem>
                <SelectItem value="expiring">Expiring in 30 days</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
                <SelectItem value="none">No warranty date</SelectItem>
              </SelectContent>
            </Select>
            <div className="grid gap-1"><Label htmlFor="f-from" className="text-xs text-gray-600">Purchased from</Label><Input id="f-from" type="date" value={from} onChange={(e) => { setFrom(e.target.value); resetPage(); }} className="w-40" /></div>
            <div className="grid gap-1"><Label htmlFor="f-to" className="text-xs text-gray-600">Purchased to</Label><Input id="f-to" type="date" value={to} onChange={(e) => { setTo(e.target.value); resetPage(); }} className="w-40" /></div>
          </div>

          <FilterChips chips={activeFilters} onClearAll={clearAllFilters} onChange={() => setPage(1)} />

          {!departmentOnly && selectedAssets.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 mb-4 rounded-lg border border-[#1E1B4B]/30 bg-indigo-50 p-3" role="region" aria-label="Selection actions" data-testid="selection-bar">
              <span className="text-sm font-medium text-gray-800">{selectedAssets.length} selected</span>
              <Button size="sm" variant="outline" disabled={selectedAssets.length > MAX_EXPORT_SELECTED} onClick={() => exportSelected('csv')}>Export selected (CSV)</Button>
              <Button size="sm" variant="outline" disabled={selectedAssets.length > MAX_EXPORT_SELECTED} onClick={() => exportSelected('xlsx')}>Export selected (Excel)</Button>
              <Button size="sm" variant="outline" disabled={printQr.isPending || selectedAssets.length > MAX_QR} onClick={() => printQr.mutate()}>{printQr.isPending ? 'Building…' : 'Print QR codes'}</Button>
              {can.manageAssignments && <Button size="sm" className="bg-[#1E1B4B] hover:bg-[#2A2675]" disabled={selectedAssets.length > MAX_BULK_ASSIGN} onClick={() => { setBulkError(null); setBulkOpen(true); }}>Bulk assign</Button>}
              <Button size="sm" variant="ghost" onClick={() => setSelected({})}>Clear</Button>
              {selectedAssets.length > MAX_QR && <span className="text-xs text-amber-800">QR sheets are limited to {MAX_QR} assets{selectedAssets.length > MAX_BULK_ASSIGN ? `; bulk assign to ${MAX_BULK_ASSIGN}` : ''}.</span>}
              {selectedAssets.length > MAX_BULK_ASSIGN && selectedAssets.length <= MAX_QR && <span className="text-xs text-amber-800">Bulk assign is limited to {MAX_BULK_ASSIGN} assets.</span>}
            </div>
          )}

          <div className="border border-gray-200 rounded-lg overflow-hidden overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  {!departmentOnly && <th className="py-3 px-4 w-10"><label className="flex h-9 w-9 cursor-pointer items-center justify-center"><input type="checkbox" aria-label="Select all on this page" checked={allOnPageSelected} onChange={togglePage} /></label></th>}
                  <th className="py-3 px-3 text-left text-xs font-semibold text-gray-700 uppercase w-12">#</th>
                  <SortHeader label="Asset Tag" sortKey="tag" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} />
                  <SortHeader label="Name" sortKey="name" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} />
                  <SortHeader label="Category" sortKey="category" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} />
                  <SortHeader label="Location" sortKey="location" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} />
                  <SortHeader label="Serial #" sortKey="serial" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} />
                  <SortHeader label="Status" sortKey="status" sort={sort} onSort={(v) => { setSort(v); setPage(1); }} />
                  <th className="py-3 px-6 text-left text-xs font-semibold text-gray-700 uppercase">Assigned To</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {isLoading || (meta && meta.total > 0 && assets.length === 0) ? (
                  <tr><td colSpan={9} className="p-0" data-testid="register-loading"><LoadingSkeleton rows={8} /></td></tr>
                ) : isError ? (
                  <tr><td colSpan={9} className="py-10 text-center text-sm text-red-700">
                    Could not load assets. <button type="button" className="underline" onClick={() => refetch()}>Try again</button>
                  </td></tr>
                ) : assets.length === 0 ? (
                  <tr><td colSpan={9} className="py-10 text-center text-sm text-gray-600" data-testid="register-empty">
                    {activeFilters.length > 0 ? (
                      <>No assets match these filters. <button type="button" className="text-blue-700 underline" onClick={clearAllFilters}>Clear all filters</button></>
                    ) : departmentOnly ? (
                      <>None of the departments you head has assets registered yet. Ask IT to tag assets to your department.</>
                    ) : (
                      <>No assets registered yet. <button type="button" className="text-blue-700 underline" onClick={() => router.push('/ams/assets/new')}>Register the first asset</button> or <button type="button" className="text-blue-700 underline" onClick={() => router.push('/flexi-import/new?type=ams_assets')}>import a list</button>.</>
                    )}
                  </td></tr>
                ) : (
                  assets.map((asset, i) => (
                    <tr key={asset.uuid} className={departmentOnly ? 'hover:bg-gray-50' : 'hover:bg-gray-50 cursor-pointer'} onClick={departmentOnly ? undefined : () => router.push(`/ams/assets/${asset.uuid}`)}>
                      {!departmentOnly && <td className="py-4 px-4" onClick={(e) => e.stopPropagation()}>
                        <label className="flex h-9 w-9 cursor-pointer items-center justify-center"><input type="checkbox" aria-label={`Select ${asset.asset_tag}`} checked={!!selected[asset.uuid]} onChange={() => toggle(asset)} /></label>
                      </td>}
                      <td className="py-4 px-3 text-sm text-gray-500 tabular-nums" data-testid="serial-no">{firstSerial + i + 1}</td>
                      <td className="py-4 px-6 text-sm font-mono font-medium text-[#1E1B4B]">
                        {departmentOnly ? asset.asset_tag : <Link href={`/ams/assets/${asset.uuid}`} onClick={(e) => e.stopPropagation()} className="inline-block rounded py-1 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E1B4B]">{asset.asset_tag}</Link>}
                      </td>
                      <td className="py-4 px-6 text-sm font-medium text-gray-900">{asset.name}</td>
                      <td className="py-4 px-6 text-sm text-gray-600">{asset.category?.name ?? '—'}</td>
                      <td className="py-4 px-6 text-sm text-gray-600">{asset.location?.name ?? '—'}</td>
                      <td className="py-4 px-6 text-sm text-gray-600">{asset.serial_number ?? '—'}</td>
                      <td className="py-4 px-6 text-sm"><Badge className={STATUS_COLORS[asset.status]}>{asset.status.replace('_', ' ')}</Badge></td>
                      <td className="py-4 px-6 text-sm text-gray-600">{asset.current_assignment?.employee_name ?? '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <ListFooter meta={meta} onPage={setPage} perPage={perPage} onPerPage={(n) => { setPerPage(n); setPage(1); }} isFetching={isFetching} />
        </CardContent>
      </Card>

      {bulkOpen && (
        <BulkAssignDialog count={selectedAssets.length} unavailableTags={notAvailable.map((a) => a.asset_tag)}
          employees={(employees ?? []).map((e) => ({ value: e.uuid, label: e.name && e.employee_code && e.name !== e.employee_code ? `${e.name} · ${e.employee_code}` : (e.name ?? e.employee_code ?? '') }))}
          employeesLoading={!employees} saving={bulkAssign.isPending} error={bulkError}
          onClose={() => { setBulkOpen(false); setBulkError(null); }} onSubmit={(v) => bulkAssign.mutate(v)} />
      )}
    </div>
  );
}
