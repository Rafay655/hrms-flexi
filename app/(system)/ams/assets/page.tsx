'use client';
import {AssetForm} from '@/components/ams/AssetForm';

import { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, RefreshCw, SlidersHorizontal, ChevronDown, ArrowUpDown, Eye, Pencil, CheckCircle2 } from 'lucide-react';
import { FilterChips } from '@/components/ams/FilterChips';
import { PER_PAGE_OPTIONS } from '@/components/ams/ListFooter';
import { ListingPage, ListingToolbar, ListingTable, ListingPagination, ListingActions, listingButton } from '@/components/shared/listing-ui';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Modal } from '../../connect-central/access/permissions/permission-dialog';
import { AppLoader } from '@/components/ui/app-loader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { BulkAssignDialog, type BulkAssignValues } from '@/components/ams/AssignmentDialogs';
import { parseApiError, type ParsedApiError } from '@/lib/api-error';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { initialSort, nextSort, type SortState } from '@/lib/ams-sort';
import { useAmsCan } from '@/lib/ams-permissions';
import { amsService } from '@/services/ams.service';
import { employeeService } from '@/services/employee.service';
import { useAppSelector } from '@/store/hooks';
import type { AmsAsset, AmsAssetStatus } from '@/types/ams.types';

const STATUS_COLORS: Record<AmsAssetStatus, string> = {
  available: 'border-primary/15 bg-primary/5 text-primary',
  assigned: 'border-primary/20 bg-primary/10 text-primary',
  in_repair: 'border-accent bg-accent/40 text-accent-foreground',
  disposed: 'bg-gray-100 text-muted-foreground',
  lost: 'border-destructive/20 bg-destructive/5 text-destructive',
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
 const user = useAppSelector(s=>s.auth.user?.id); const company = useAppSelector(s=>s.auth.company?.id);
 return <AssetRegister key={`${user}:${company}`} scope={`${user}:${company}`}/>;
}
function AssetRegister({scope}:{scope:string}) {
  const router = useRouter();
  const [createOpen,setCreateOpen]=useState(()=>typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('create')==='1');
  function closeCreate(){setCreateOpen(false);const url=new URL(window.location.href);url.searchParams.delete('create');url.searchParams.delete('asset');window.history.replaceState(null,'',url.pathname+url.search);}
  const [filterOpen,setFilterOpen]=useState(false);
  const [feedback,setFeedback]=useState<{error:boolean;message:string}|null>(null);
  const [exportBusy,setExportBusy]=useState(false);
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
    queryKey: ['ams', 'assets', scope, { ...filters, sort, page, perPage }],
    queryFn: ({signal}) => amsService.getAssets({ ...filters, ...(sort ? { sort } : {}), page, per_page: perPage },signal),
    placeholderData: (prev) => prev,
  });
  const { data: categories } = useQuery({ queryKey: ['ams', 'categories', 'filter', scope], queryFn: () => amsService.getCategories({ active_only: true, all: true }) });
  const { data: placement } = useQuery({ queryKey: ['ams', 'placement-options', scope], queryFn: () => amsService.getPlacementOptions() });
  const { data: vendors } = useQuery({ queryKey: ['ams', 'vendors', 'filter', scope], queryFn: () => amsService.getVendors({ all: true }) });
  const { data: employees } = useQuery({
    queryKey: ['people-hub', 'employees', 'all', scope],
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

  const setFeedbackError=(message:string)=>setFeedback({error:true,message});
  const setFeedbackSuccess=(message:string)=>setFeedback({error:false,message});
  // "Export all" follows the filters on screen (not the current page); "export selected" sends exactly the ticked assets.
  const exportRegister = async (format: 'csv' | 'xlsx') => {
    if(exportBusy)return;setExportBusy(true);try { await amsService.downloadAssetRegister(format, filters); } catch (e) { setFeedbackError(parseApiError(e).message); } finally {setExportBusy(false);}
  };
  const exportSelected = async (format: 'csv' | 'xlsx') => {
    if(exportBusy)return;setExportBusy(true);try { await amsService.downloadAssetRegister(format, { asset_ids: selectedAssets.map((a) => a.uuid) }); } catch (e) { setFeedbackError(apiMessage(e as ApiError, 'Could not export the selected assets.')); } finally {setExportBusy(false);}
  };
  const printQr = useMutation({
    mutationFn: () => amsService.downloadQrLabels(selectedAssets.map((a) => a.uuid)),
    onError: (e: ApiError) => setFeedbackError(apiMessage(e, 'Could not build the QR sheet.')),
  });

  const notAvailable = selectedAssets.filter((a) => a.status !== 'available');
  const bulkAssign = useMutation({
    mutationFn: (v: BulkAssignValues) => amsService.bulkAssign({ ...v, asset_uuids: selectedAssets.map((a) => a.uuid) }),
    onSuccess: (rows) => {
      setFeedbackSuccess(`${rows.length} asset${rows.length === 1 ? '' : 's'} assigned. One handover note was created for signature.`);
      setSelected({});
      setBulkOpen(false); setBulkError(null);
      queryClient.invalidateQueries({ queryKey: ['ams', 'assets'] });
    },
    onError: (e: unknown) => setBulkError(parseApiError(e)),   // nothing was assigned; stays in the open dialog with the choices kept
  });

  function heading(label:string,key:string){return <button aria-label={`Sort by ${label}${sort===key?', currently ascending':sort===`-${key}`?', currently descending':''}`} className="inline-flex items-center gap-2 font-semibold" onClick={()=>{setSort(nextSort(sort,key));setPage(1);}}>{label}<ArrowUpDown className="size-3"/></button>;}
  return (
    <ListingPage title="Asset Register" search={search} onSearch={value=>{setSearch(value);resetPage();}} searchPlaceholder="Search by tag, name, or serial number...">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[13px] text-muted-foreground">Manage registered assets, placement and assignments.</p>{departmentOnly&&<p data-testid="department-banner" className="mt-1 text-xs text-muted-foreground">Showing the assets of the department(s) you head. This view is read-only.</p>}</div>
            {!departmentOnly && <div className="flex gap-2 flex-wrap">
              <Button disabled={exportBusy} className={listingButton} variant="outline" onClick={() => exportRegister('csv')}>Export CSV</Button>
              <Button disabled={exportBusy} className={listingButton} variant="outline" onClick={() => exportRegister('xlsx')}>Export Excel</Button>
              {can.manageAssets && <Button variant="outline" onClick={() => router.push('/flexi-import/new?type=ams_assets')}>Bulk import</Button>}
              {can.manageAssets && (
                <Button className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-4 w-4" /> Register Asset
                </Button>
              )}
            </div>}
</div>
      <FilterChips chips={activeFilters} onClearAll={clearAllFilters} onChange={()=>setPage(1)}/>
      <div className="overflow-hidden border border-border bg-background">
      <ListingToolbar filters={<><Popover open={filterOpen} onOpenChange={setFilterOpen}><PopoverTrigger asChild><Button variant="outline" className={`${listingButton} bg-accent text-accent-foreground border-accent`}><SlidersHorizontal className="size-3.5"/>Filter<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="max-h-[70vh] w-[min(680px,calc(100vw-2rem))] overflow-y-auto rounded-none p-4 font-sidebar [&_button]:rounded-none [&_input]:rounded-none"><h2 className="mb-4 text-sm font-semibold">Filter assets</h2><div className="grid grid-cols-1 gap-4 sm:grid-cols-2 [&_[data-slot=select-trigger]]:w-full [&_input]:w-full"><div className="grid gap-1"><Label className="text-xs">Status</Label>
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
          <div className="contents" data-testid="register-filters">
            <details className="relative" data-testid="category-filter">
              <summary className="flex h-9 w-full cursor-pointer list-none items-center justify-between rounded-md border border-border bg-background px-3 text-sm" aria-label="Categories">
                {categoryIds.length === 0 ? 'All categories' : `${categoryIds.length} categor${categoryIds.length === 1 ? 'y' : 'ies'}`}
              </summary>
              <div className="absolute z-20 mt-1 max-h-64 w-60 overflow-auto rounded-md border border-border bg-background p-2 shadow-lg">
                {(categories?.data ?? []).map((c) => (
                  <label key={c.uuid} className="flex cursor-pointer items-center gap-2 px-1 py-1 text-sm">
                    <input type="checkbox" checked={categoryIds.includes(c.uuid)} onChange={() => { setCategoryIds((cur) => cur.includes(c.uuid) ? cur.filter((x) => x !== c.uuid) : [...cur, c.uuid]); resetPage(); }} />
                    {c.name}
                  </label>
                ))}
                {categoryIds.length > 0 && <button type="button" className="mt-1 text-xs text-primary underline" onClick={() => { setCategoryIds([]); resetPage(); }}>Clear</button>}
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
            <div className="grid gap-1"><Label htmlFor="f-from" className="text-xs text-muted-foreground">Purchased from</Label><Input id="f-from" type="date" value={from} onChange={(e) => { setFrom(e.target.value); resetPage(); }} className="w-40" /></div>
            <div className="grid gap-1"><Label htmlFor="f-to" className="text-xs text-muted-foreground">Purchased to</Label><Input id="f-to" type="date" value={to} onChange={(e) => { setTo(e.target.value); resetPage(); }} className="w-40" /></div>
          </div>

          </div><Button variant="outline" className={`${listingButton} mt-4`} onClick={clearAllFilters}>Clear filters</Button></PopoverContent></Popover><Button variant="ghost" size="icon" aria-label="Refresh assets" disabled={isFetching} onClick={()=>refetch()} className="size-8"><RefreshCw className="size-3.5"/></Button>{isFetching&&!isLoading&&<AppLoader variant="inline" label="Updating…"/>}</>} actions={<span className="text-xs text-muted-foreground">{meta?.total??'—'} assets</span>}/>
          {!departmentOnly && selectedAssets.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 mb-4 rounded-none border border-primary/15 bg-primary/5 p-3" role="region" aria-label="Selection actions" data-testid="selection-bar">
              <span className="text-sm font-medium text-foreground">{selectedAssets.length} selected</span>
              <Button size="sm" variant="outline" disabled={exportBusy || selectedAssets.length > MAX_EXPORT_SELECTED} onClick={() => exportSelected('csv')}>Export selected (CSV)</Button>
              <Button size="sm" variant="outline" disabled={exportBusy || selectedAssets.length > MAX_EXPORT_SELECTED} onClick={() => exportSelected('xlsx')}>Export selected (Excel)</Button>
              <Button size="sm" variant="outline" disabled={printQr.isPending || selectedAssets.length > MAX_QR} onClick={() => printQr.mutate()}>{printQr.isPending ? 'Building…' : 'Print QR codes'}</Button>
              {can.manageAssignments && <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90" disabled={selectedAssets.length > MAX_BULK_ASSIGN} onClick={() => { setBulkError(null); setBulkOpen(true); }}>Bulk assign</Button>}
              <Button size="sm" variant="ghost" onClick={() => setSelected({})}>Clear</Button>
              {selectedAssets.length > MAX_QR && <span className="text-xs text-amber-800">QR sheets are limited to {MAX_QR} assets{selectedAssets.length > MAX_BULK_ASSIGN ? `; bulk assign to ${MAX_BULK_ASSIGN}` : ''}.</span>}
              {selectedAssets.length > MAX_BULK_ASSIGN && selectedAssets.length <= MAX_QR && <span className="text-xs text-amber-800">Bulk assign is limited to {MAX_BULK_ASSIGN} assets.</span>}
            </div>
          )}

          {isError?<div role="alert" className="p-6 text-sm text-destructive">Could not load assets. <button className="underline" onClick={()=>refetch()}>Try again</button></div>:<ListingTable rows={assets} rowKey={row=>row.uuid} isSelected={row=>!!selected[row.uuid]} loading={isLoading||(meta&&meta.total>0&&assets.length===0)?<div data-testid="register-loading"><AppLoader label="Loading assets…"/></div>:undefined} empty={<div data-testid="register-empty">{activeFilters.length>0?<>No assets match these filters. <button onClick={clearAllFilters} className="underline">Clear all filters</button></>:departmentOnly?<>None of the departments you head has assets registered yet. Ask IT to tag assets to your department.</>:<>No assets registered yet. {can.manageAssets&&<><button className="underline" onClick={()=>setCreateOpen(true)}>Register the first asset</button> or <button className="underline" onClick={()=>router.push('/flexi-import/new?type=ams_assets')}>import a list</button>.</>}</>}</div>} columns={[
          ...(!departmentOnly?[{key:'select',label:<input type="checkbox" aria-label="Select all on this page" checked={allOnPageSelected} onChange={togglePage}/>,className:'w-12',render:(asset:AmsAsset)=><input type="checkbox" aria-label={`Select ${asset.asset_tag}`} checked={!!selected[asset.uuid]} onChange={()=>toggle(asset)}/>}]:[]),
          {key:'sr',label:'Sr.',className:'w-14',render:(_,i)=><span data-testid="serial-no">{firstSerial+i+1}</span>},
          {key:'tag',label:heading('Asset Tag','tag'),render:asset=>departmentOnly?asset.asset_tag:<Link className="font-medium text-primary hover:underline" href={`/ams/assets/${asset.uuid}`}>{asset.asset_tag}</Link>},
          {key:'name',label:heading('Name','name'),render:asset=>departmentOnly?<span className="font-medium">{asset.name}</span>:<button className="font-medium text-left hover:text-primary" onClick={()=>router.push(`/ams/assets/${asset.uuid}`)}>{asset.name}</button>},
          {key:'category',label:heading('Category','category'),render:asset=>asset.category?.name??'—'},
          {key:'location',label:heading('Location','location'),render:asset=>asset.location?.name??'—'},
          {key:'serial',label:heading('Serial #','serial'),render:asset=>asset.serial_number??'—'},
          {key:'status',label:heading('Status','status'),render:asset=><Badge className={`whitespace-nowrap rounded-none border shadow-none ${STATUS_COLORS[asset.status]}`}>{STATUS_LABELS[asset.status]??asset.status}</Badge>},
          {key:'assigned',label:'Assigned to',render:asset=>asset.current_assignment?.employee_name??'—'},
          ...(!departmentOnly?[{key:'actions',label:'Actions',className:'w-20',render:(asset:AmsAsset)=><ListingActions label={asset.asset_tag} actions={[{label:'View details',icon:<Eye className="size-3.5"/>,onSelect:()=>router.push(`/ams/assets/${asset.uuid}`)},...(can.manageAssets?[{label:'Edit',icon:<Pencil className="size-3.5"/>,onSelect:()=>router.push(`/ams/assets/${asset.uuid}/edit`)}]:[])]}/>}]:[])
          ]}/>}
          <ListingPagination page={meta?.current_page??page} pages={Math.max(1,meta?.last_page??1)} total={meta?.total} count={assets.length} size={meta?.per_page??perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}} disabled={isFetching||isError}/>
      </div>
      {feedback&&<Modal title={feedback.error?'Action could not be completed':'Changes saved'} description={feedback.error?'Please review the message and try again.':'The asset register has been updated.'} onClose={()=>setFeedback(null)} footer={<Button onClick={()=>setFeedback(null)}>Done</Button>}><div role={feedback.error?'alert':undefined} className={`flex items-center gap-3 rounded-sm border p-4 text-sm ${feedback.error?'border-destructive/20 bg-destructive/5 text-destructive':'border-primary/10 bg-primary/5 text-primary'}`}>{!feedback.error&&<CheckCircle2 className="size-5 shrink-0"/>}{feedback.message}</div></Modal>}
      {bulkOpen && (
        <BulkAssignDialog count={selectedAssets.length} unavailableTags={notAvailable.map((a) => a.asset_tag)}
          employees={(employees ?? []).map((e) => ({ value: e.uuid, label: e.name && e.employee_code && e.name !== e.employee_code ? `${e.name} · ${e.employee_code}` : (e.name ?? e.employee_code ?? '') }))}
          employeesLoading={!employees} saving={bulkAssign.isPending} error={bulkError}
          onClose={() => { if(!bulkAssign.isPending){setBulkOpen(false); setBulkError(null);} }} onSubmit={(v) => {if(!bulkAssign.isPending)bulkAssign.mutate(v);}} />
      )}
    {createOpen&&can.manageAssets&&<AssetForm mode="create" onCancel={closeCreate} onComplete={asset=>{closeCreate();setFeedback({error:false,message:`Asset ${asset.asset_tag} registered.`});}}/>}</ListingPage>
  );
}
