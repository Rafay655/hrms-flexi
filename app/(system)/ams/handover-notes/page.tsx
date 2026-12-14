'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { RefreshCw,SlidersHorizontal,ChevronDown,ArrowUpDown,Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import SearchableSelect from '@/components/ui/searchable-select';
import { Popover,PopoverTrigger,PopoverContent } from '@/components/ui/popover';
import { ListingPage,ListingToolbar,ListingTable,ListingPagination,ListingActions,listingButton } from '@/components/shared/listing-ui';
import { useAppSelector } from '@/store/hooks';
import { FilterChips } from '@/components/ams/FilterChips';
import { Badge } from '@/components/ui/badge';
import { AppLoader } from '@/components/ui/app-loader';
import { formatDate } from '@/lib/ams-format';
import { initialParam, urlNumber, urlText, useUrlSync } from '@/lib/ams-url';
import { initialSort, nextSort, type SortState } from '@/lib/ams-sort';
import { amsService } from '@/services/ams.service';
import type { AmsHandoverNote } from '@/types/ams.types';

const STATUS_LABEL = { pending: 'Pending signature', acknowledged: 'Acknowledged' } as const;
const TYPE_LABEL = { issue: 'Issue', return: 'Return' } as const;

/** "LAP-001, MON-004 +2": the first two tags, the rest on hover. */
function AssetsCell({ note }: { note: AmsHandoverNote }) {
  const assets = note.assets ?? [];
  if (assets.length === 0) return <span className="text-muted-foreground">{note.asset_ids.length === 0 ? 'No assets' : `${note.asset_ids.length} asset(s)`}</span>;
  const shown = assets.slice(0, 2).map((a) => a.asset_tag).join(', ');
  const title = assets.map((a) => `${a.asset_tag} — ${a.name}`).join('\n');
  return <span title={title}>{shown}{assets.length > 2 ? ` +${assets.length - 2}` : ''}</span>;
}

export default function HandoverNotesPage(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <HandoverNotes key={`${user}:${company}`} scope={`${user}:${company}`}/>;}
function HandoverNotes({scope}:{scope:string}) {
  const router = useRouter();
  const [filterOpen,setFilterOpen]=useState(false);
  const [page, setPage] = useState(() => urlNumber('page', 1));
  const [perPage, setPerPage] = useState(() => urlNumber('per', 15, [10, 15, 20, 25, 30, 50, 100]));
  const [search, setSearch] = useState(() => urlText('q'));
  const [debouncedSearch, setDebouncedSearch] = useState(() => urlText('q'));
  const [status, setStatus] = useState<'' | 'pending' | 'acknowledged'>(() => initialParam('status', ['pending', 'acknowledged'] as const, ''));
  const [type, setType] = useState<'' | 'issue' | 'return'>(() => initialParam('type', ['issue', 'return'] as const, ''));
  const [sort, setSort] = useState<SortState>(() => initialSort(['type', 'date', 'status']));
  useUrlSync({ q: debouncedSearch, status, type, sort, page, per: perPage }, { q: '', status: '', type: '', sort: '', page: 1, per: 15 });

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSearch(search.trim()); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['ams', 'handover-notes', scope, { page, perPage, search: debouncedSearch, status, type, sort }],
    queryFn: ({signal}) => amsService.getHandoverNotes({
      page, per_page: perPage,
      ...(sort ? { sort } : {}),
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      ...(status ? { status } : {}),
      ...(type ? { type } : {}),
    },signal),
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
  function heading(label:string,key:string){return <button aria-label={`Sort by ${label}`} className="inline-flex items-center gap-2 font-semibold" onClick={()=>{setSort(nextSort(sort,key));setPage(1);}}>{label}<ArrowUpDown className="size-3"/></button>;}
  return <ListingPage title="Handover Notes" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search by employee name or code…">
    <p className="text-[13px] text-muted-foreground">Review asset handovers, employee signatures and acknowledgements.</p>
    <FilterChips chips={chips} onClearAll={clearAll} onChange={()=>setPage(1)}/>
    <div className="overflow-hidden border border-border bg-background"><ListingToolbar filters={<><Popover open={filterOpen} onOpenChange={setFilterOpen}><PopoverTrigger asChild><Button variant="outline" className={`${listingButton} border-accent bg-accent text-accent-foreground`}><SlidersHorizontal className="size-3.5"/>Filter<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-sm font-semibold">Filter handover notes</h2><div className="space-y-2"><label className="text-xs font-medium">Status</label><SearchableSelect aria-label="Status" widthClass="w-full" value={status} allValue="" allLabel="All statuses" options={[{value:'pending',label:STATUS_LABEL.pending},{value:'acknowledged',label:STATUS_LABEL.acknowledged}]} onChange={value=>{setStatus(value as typeof status);setPage(1);}}/></div><div className="space-y-2"><label className="text-xs font-medium">Type</label><SearchableSelect aria-label="Type" widthClass="w-full" value={type} allValue="" allLabel="Issue and return" options={[{value:'issue',label:'Issue'},{value:'return',label:'Return'}]} onChange={value=>{setType(value as typeof type);setPage(1);}}/></div><Button variant="outline" className={listingButton} onClick={clearAll}>Clear filters</Button></PopoverContent></Popover><Button aria-label="Refresh notes" variant="ghost" size="icon" className="size-8" disabled={isFetching} onClick={()=>refetch()}><RefreshCw className="size-3.5"/></Button>{isFetching&&!isLoading&&<AppLoader variant="inline" label="Updating…"/>}</>} actions={<span className="text-xs text-muted-foreground">{meta?.total??'—'} notes</span>}/>
    {isError?<div role="alert" className="p-6 text-sm text-destructive">Could not load handover notes. <button className="underline" onClick={()=>refetch()}>Try again</button></div>:<ListingTable rows={notes} rowKey={row=>row.uuid} loading={isLoading||(meta&&meta.total>0&&!notes.length)?<div data-testid="notes-loading"><AppLoader label="Loading handover notes…"/></div>:undefined} empty={<div data-testid="notes-empty">{chips.length?<>No handover notes match. <button className="text-primary underline" onClick={clearAll}>Clear all filters</button></>:<>No handover notes yet. One is created automatically each time an asset is assigned or returned.</>}</div>} columns={[
    {key:'sr',label:'Sr.',className:'w-14',render:(_,i)=><span data-testid="serial-no">{firstSerial+i+1}</span>},
    {key:'employee',label:'Employee',render:note=><div><Link className="font-medium text-primary hover:underline" href={`/ams/handover-notes/${note.uuid}`}>{note.employee?.name??note.employee?.employee_code??'Open note'}</Link>{note.employee?.employee_code&&<button className="block text-xs text-muted-foreground" onClick={()=>router.push(`/ams/handover-notes/${note.uuid}`)}>{note.employee.employee_code}</button>}</div>},
    {key:'type',label:heading('Type','type'),render:note=>TYPE_LABEL[note.note_type]},
    {key:'date',label:heading('Date','date'),render:note=>formatDate(note.note_date)},
    {key:'assets',label:'Assets',className:'max-w-64 truncate',render:note=><AssetsCell note={note}/>},
    {key:'status',label:heading('Status','status'),render:note=><Badge className={`whitespace-nowrap rounded-none border shadow-none ${note.is_acknowledged?'border-primary/15 bg-primary/5 text-primary':'border-accent bg-accent/30 text-accent-foreground'}`}>{note.is_acknowledged?STATUS_LABEL.acknowledged:STATUS_LABEL.pending}</Badge>},
    {key:'actions',label:'Actions',className:'w-20',render:note=><ListingActions label={note.employee?.name??'note'} actions={[{label:'View details',icon:<Eye className="size-3.5"/>,onSelect:()=>router.push(`/ams/handover-notes/${note.uuid}`)}]}/>}
    ]}/>}
    <ListingPagination page={meta?.current_page??page} pages={Math.max(1,meta?.last_page??1)} total={meta?.total} count={notes.length} size={meta?.per_page??perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}} disabled={isFetching||isError}/></div>
  </ListingPage>;
}
