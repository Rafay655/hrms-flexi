'use client';
import {MaintenanceCreateForm} from '@/components/ams/MaintenanceCreateForm';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, RefreshCw, SlidersHorizontal, ChevronDown, ArrowUpDown, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Modal } from '../../connect-central/access/permissions/permission-dialog';
import { AppLoader } from '@/components/ui/app-loader';
import { ListingPage,ListingToolbar,ListingTable,ListingPagination,ListingActions,listingButton } from '@/components/shared/listing-ui';
import { Popover,PopoverTrigger,PopoverContent } from '@/components/ui/popover';
import SearchableSelect from '@/components/ui/searchable-select';
import { parseApiError } from '@/lib/api-error';
import { FilterChips, type FilterChip } from '@/components/ams/FilterChips';
import { MAINTENANCE_TYPE_LABEL, MaintenanceStatusBadge, MaintenanceTypeLabel } from '@/components/ams/MaintenanceBadges';
import { urlNumber, urlText, useUrlSync } from '@/lib/ams-url';
import { initialSort, nextSort, type SortState } from '@/lib/ams-sort';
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


/** Bible /ams/maintenance: every service, repair, inspection and AMC record in the company, open work first. */
export default function MaintenanceTrackerPage(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <MaintenanceTracker key={`${user}:${company}`} scope={`${user}:${company}`}/>;}
function MaintenanceTracker({scope}:{scope:string}) {
  const [presetAsset]=useState(()=>typeof window!=='undefined'?new URLSearchParams(window.location.search).get('asset')??'':'');
  const [created,setCreated]=useState(false);
  const router = useRouter();
  const [createOpen,setCreateOpen]=useState(()=>typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('create')==='1');
  function closeCreate(){setCreateOpen(false);const url=new URL(window.location.href);url.searchParams.delete('create');url.searchParams.delete('asset');window.history.replaceState(null,'',url.pathname+url.search);}
  const [filterOpen,setFilterOpen]=useState(false);
  const canManage = useAppSelector((s) => s.auth.permissions).includes('ams.maintenance.manage');
  const [status, setStatus] = useState(() => { const s = urlText('status', DEFAULT_STATUS); return s === 'all' ? '' : STATUS_FILTERS.some((f) => f.value === s) ? s : DEFAULT_STATUS; });
  const [type, setType] = useState(() => { const t = urlText('type'); return t in MAINTENANCE_TYPE_LABEL ? t : ''; });
  const [search, setSearch] = useState(() => urlText('q'));
  const [debouncedSearch, setDebouncedSearch] = useState(() => urlText('q'));
  const [page, setPage] = useState(() => urlNumber('page', 1));
  const [perPage, setPerPage] = useState(() => urlNumber('per', 15, [10, 15, 20, 25, 30, 50, 100]));
  const [sort, setSort] = useState<SortState>(() => initialSort(['asset', 'type', 'status', 'started', 'cost']));
  useUrlSync({ status: status === '' ? 'all' : status, type, q: debouncedSearch, sort, page, per: perPage }, { status: DEFAULT_STATUS, type: '', q: '', sort: '', page: 1, per: 15 });

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSearch(search.trim()); }, 350);
    return ()=>clearTimeout(t);
  },[search]);
  const filters={...(status?{status}:{}),...(type?{type}:{}),...(debouncedSearch?{search:debouncedSearch}:{}),...(sort?{sort}:{})};
  const list=useQuery({queryKey:['ams','maintenance',scope,filters,page,perPage],queryFn:({signal})=>amsService.getMaintenanceList({...filters,page,per_page:perPage},signal),retry:false,placeholderData:previous=>previous});
  const rows=list.data?.data??[];const meta=list.data?.meta;
  if(meta&&meta.total>0&&page>meta.last_page)setPage(meta.last_page);
  const firstSerial=((meta?.current_page??page)-1)*(meta?.per_page??perPage);
  const chips:FilterChip[]=[...(debouncedSearch?[{key:'q',label:`Search: “${debouncedSearch}”`,clear:()=>{setSearch('');setDebouncedSearch('');}}]:[]),...(status!==DEFAULT_STATUS?[{key:'status',label:`Status: ${STATUS_FILTERS.find(item=>item.value===status)?.label??status}`,clear:()=>setStatus(DEFAULT_STATUS)}]:[]),...(type?[{key:'type',label:`Type: ${MAINTENANCE_TYPE_LABEL[type as MaintenanceType]??type}`,clear:()=>setType('')}]:[])];
  const clearAll=()=>{setSearch('');setDebouncedSearch('');setStatus(DEFAULT_STATUS);setType('');setPage(1);};
  const error=list.isError?parseApiError(list.error):null;
  function heading(label:string,key:string){return <button aria-label={`Sort by ${label}${sort===key?', currently ascending':sort===`-${key}`?', currently descending':''}`} className="inline-flex items-center gap-2 font-semibold" onClick={()=>{setSort(nextSort(sort,key));setPage(1);}}>{label}<ArrowUpDown className="size-3"/></button>;}
  return <ListingPage title="Maintenance Tracker" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search by asset tag, asset name or description…">
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-[13px] text-muted-foreground">Track repairs, scheduled services, inspections and AMC visits.</p>{canManage&&<Button className={listingButton} onClick={()=>setCreateOpen(true)}><Plus className="size-3.5"/>Log maintenance</Button>}</div>
    <FilterChips chips={chips} onClearAll={clearAll} onChange={()=>setPage(1)}/>
    <div className="overflow-hidden border border-border bg-background"><ListingToolbar filters={<><Popover open={filterOpen} onOpenChange={setFilterOpen}><PopoverTrigger asChild><Button variant="outline" className={`${listingButton} border-accent bg-accent text-accent-foreground`}><SlidersHorizontal className="size-3.5"/>Filter<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-sm font-semibold">Filter maintenance</h2><div className="space-y-2"><label className="text-xs font-medium">Status</label><SearchableSelect aria-label="Status" value={status} allValue="" allLabel="All" widthClass="w-full" options={STATUS_FILTERS.filter(item=>item.value)} onChange={value=>{setStatus(value);setPage(1);}}/></div><div className="space-y-2"><label className="text-xs font-medium">Type</label><SearchableSelect aria-label="Type" value={type} allValue="" allLabel="All types" widthClass="w-full" options={Object.entries(MAINTENANCE_TYPE_LABEL).map(([value,label])=>({value,label}))} onChange={value=>{setType(value);setPage(1);}}/></div><Button variant="outline" className={listingButton} onClick={clearAll}>Clear filters</Button></PopoverContent></Popover><Button aria-label="Refresh maintenance" size="icon" variant="ghost" className="size-8" disabled={list.isFetching} onClick={()=>list.refetch()}><RefreshCw className="size-3.5"/></Button>{list.isFetching&&!list.isLoading&&<AppLoader variant="inline" label="Updating…"/>}</>} actions={<span className="text-xs text-muted-foreground">{meta?`${meta.total} record${meta.total===1?'':'s'}`:'— records'}</span>}/>
    {error?<div role="alert" className="space-y-3 p-6"><p className="text-sm font-medium text-destructive">Could not load maintenance records.</p><p className="text-sm text-muted-foreground">{error.status===404?'The maintenance listing endpoint was not found. Verify that GET /ams/maintenance is deployed.':error.status===403?'Access was denied. Check maintenance permissions and the selected company.':error.message}</p>{Object.entries(error.fieldErrors).map(([field,messages])=><p key={field} className="text-xs text-destructive">{field}: {messages.join(' ')}</p>)}<p className="text-xs text-muted-foreground">GET /ams/maintenance{error.status?` · HTTP ${error.status}`:''}{error.requestId?` · Request ${error.requestId}`:''}</p><Button variant="outline" className={listingButton} onClick={()=>list.refetch()}>Try again</Button>{chips.length>0&&<Button variant="ghost" className={listingButton} onClick={clearAll}>Clear filters</Button>}</div>:<ListingTable rows={rows} rowKey={row=>row.uuid} loading={list.isLoading||(meta&&meta.total>0&&!rows.length)?<div data-testid="maintenance-loading"><AppLoader label="Loading maintenance records…"/></div>:undefined} empty={<div data-testid="maintenance-empty">{chips.length?<>No maintenance records match. <button className="text-primary underline" onClick={clearAll}>Clear all filters</button></>:<>No maintenance work is open right now.{canManage&&<> <button className="text-primary underline" onClick={()=>setCreateOpen(true)}>Log maintenance</button>.</>}</>}</div>} columns={[
    {key:'sr',label:'Sr.',className:'w-14',render:(_,i)=><span data-testid="serial-no">{firstSerial+i+1}</span>},
    {key:'asset',label:heading('Asset','asset'),render:row=><div><Link href={`/ams/maintenance/${row.uuid}`} className="font-medium text-primary hover:underline">{row.asset?.asset_tag??'Open record'}</Link><span className="block text-xs text-muted-foreground">{row.asset?.name}</span></div>},
    {key:'type',label:heading('Type','type'),render:row=><MaintenanceTypeLabel type={row.maintenance_type}/>},
    {key:'description',label:'Description',className:'max-w-64 truncate',render:row=><button title={row.description} className="block max-w-64 truncate text-left" onClick={()=>router.push(`/ams/maintenance/${row.uuid}`)}>{row.description}</button>},
    {key:'status',label:heading('Status','status'),render:row=><MaintenanceStatusBadge status={row.status}/>},
    {key:'started',label:heading('Started','started'),render:row=>formatDate(row.started_date)},
    {key:'vendor',label:'Vendor',render:row=>row.vendor?.name??'—'},
    {key:'cost',label:heading('Cost (PKR)','cost'),className:'text-right tabular-nums',render:row=>formatAmount(row.cost)},
    {key:'actions',label:'Actions',className:'w-20',render:row=><ListingActions label={row.asset?.asset_tag??'maintenance record'} actions={[{label:'View details',icon:<Eye className="size-3.5"/>,onSelect:()=>router.push(`/ams/maintenance/${row.uuid}`)}]}/>}
    ]}/>}
    <ListingPagination page={meta?.current_page??page} pages={Math.max(1,meta?.last_page??1)} total={meta?.total} count={rows.length} size={meta?.per_page??perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}} disabled={list.isFetching||list.isError}/></div>
  {created&&<Modal title="Maintenance logged" description="The maintenance tracker has been updated." onClose={()=>setCreated(false)} footer={<Button onClick={()=>setCreated(false)}>Done</Button>}><p className="bg-primary/5 p-4 text-sm text-primary">Maintenance record created successfully.</p></Modal>}
  {createOpen&&canManage&&<MaintenanceCreateForm preset={presetAsset} onCancel={closeCreate} onComplete={()=>{closeCreate();setCreated(true);}}/>}</ListingPage>;
}
