'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus,RefreshCw,SlidersHorizontal,ChevronDown,ArrowUpDown,Eye,CheckCircle2 } from 'lucide-react';
import SearchableSelect from '@/components/ui/searchable-select';
import { Popover,PopoverTrigger,PopoverContent } from '@/components/ui/popover';
import { ListingPage,ListingToolbar,ListingTable,ListingPagination,ListingActions,listingButton } from '@/components/shared/listing-ui';
import { Modal } from '../../connect-central/access/permissions/permission-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AppLoader } from '@/components/ui/app-loader';
import { FilterChips, type FilterChip } from '@/components/ams/FilterChips';
import { LicenseDialog, type LicenseValues } from '@/components/ams/LicenseDialog';
import { formatDate } from '@/lib/ams-format';
import { parseApiError, type ParsedApiError } from '@/lib/api-error';
import { initialSort, nextSort, type SortState } from '@/lib/ams-sort';
import { urlNumber, urlText, useUrlSync } from '@/lib/ams-url';
import { amsService } from '@/services/ams.service';
import { useAppSelector } from '@/store/hooks';

const EXPIRY_COLORS: Record<string, string> = {
  active: 'border-primary/15 bg-primary/5 text-primary',
  expired: 'border-destructive/20 bg-destructive/5 text-destructive',
};

// License register (design spec §8) — one flat, filterable list; no dashboard
// cards or utilization analytics in Phase 2C (deferred to Phase 2D per §11).
export default function LicensesPage(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <Licenses key={`${user}:${company}`} scope={`${user}:${company}`}/>;}
function Licenses({scope}:{scope:string}) {
  const queryClient = useQueryClient();
  const router=useRouter();const [filterOpen,setFilterOpen]=useState(false);const [success,setSuccess]=useState('');

  // Permission-driven UI (design spec §8, final-review fix #5) — mirrors the
  // established pattern in app/(system)/ams/handover-notes/[uuid]/page.tsx:
  // ams.license.view alone is read-only, ams.license.manage unlocks mutation UI.
  // This is a soft client-side gate only — the backend policy remains authoritative.
  const permissions = useAppSelector((s) => s.auth.permissions);
  const canManage = permissions.includes('ams.license.manage');

  const [search, setSearch] = useState(() => urlText('q'));
  const [expiryState, setExpiryState] = useState<string>(() => urlText('expiry', 'all'));
  const [hasAvailableSeats, setHasAvailableSeats] = useState<string>(() => urlText('seats', 'all'));
  const [debouncedSearch, setDebouncedSearch] = useState(() => urlText('q'));
  const [page, setPage] = useState(() => urlNumber('page', 1));
  const [sort, setSort] = useState<SortState>(() => initialSort(['name', 'publisher', 'seats', 'expiry']));
  const [perPage, setPerPage] = useState(() => urlNumber('per', 15, [10, 15, 20, 25, 30, 50, 100]));
  useUrlSync({ q: debouncedSearch, expiry: expiryState, seats: hasAvailableSeats, sort, page, per: perPage }, { q: '', expiry: 'all', seats: 'all', sort: '', page: 1, per: 15 });
  const [createOpen, setCreateOpen] = useState(false);

  // Wait for a pause in typing, then search (and go back to page 1) once, instead of one request per keystroke.
  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSearch(search.trim()); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['ams', 'licenses', scope, { search: debouncedSearch, expiryState, hasAvailableSeats, sort, page, perPage }],
    queryFn: ({signal}) => amsService.getLicenses({
      search: debouncedSearch || undefined,
      expiry_state: expiryState === 'all' ? undefined : (expiryState as 'active' | 'expired'),
      has_available_seats: hasAvailableSeats === 'all' ? undefined : hasAvailableSeats === 'yes',
      sort: sort || undefined,
      page,
      per_page: perPage,
    },signal),
    placeholderData: (prev) => prev,
  });
  const licenses = data?.data ?? [];
  const meta = data?.meta;
  if (meta && meta.total > 0 && page > meta.last_page) setPage(meta.last_page);
  const firstSerial = ((meta?.current_page ?? page) - 1) * perPage;

  const chips: FilterChip[] = [
    ...(debouncedSearch ? [{ key: 'q', label: `Search: “${debouncedSearch}”`, clear: () => { setSearch(''); setDebouncedSearch(''); } }] : []),
    ...(expiryState !== 'all' ? [{ key: 'expiry', label: `Expiry: ${expiryState === 'active' ? 'Active' : 'Expired'}`, clear: () => setExpiryState('all') }] : []),
    ...(hasAvailableSeats !== 'all' ? [{ key: 'seats', label: hasAvailableSeats === 'yes' ? 'Has available seats' : 'Fully allocated', clear: () => setHasAvailableSeats('all') }] : []),
  ];
  const clearAll = () => { setSearch(''); setDebouncedSearch(''); setExpiryState('all'); setHasAvailableSeats('all'); setPage(1); };

  // The dialog hands back clean values; a create leaves out anything left blank rather than sending nulls.
  const [dialogError, setDialogError] = useState<ParsedApiError | null>(null);
  const create = useMutation({
    mutationFn: (values: LicenseValues) => amsService.createLicense(Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null && v !== undefined))),
    onSuccess: () => {
      setSuccess('License created.');
      setCreateOpen(false);
      setDialogError(null);
      queryClient.invalidateQueries({ queryKey: ['ams', 'licenses'] });
    },
    onError: (e: unknown) => setDialogError(parseApiError(e)),   // stays in the open dialog, under the field, with everything typed kept
  });

  function heading(label:string,key:string){return <button aria-label={`Sort by ${label}${sort===key?', currently ascending':sort===`-${key}`?', currently descending':''}`} className="inline-flex items-center gap-2 font-semibold" onClick={()=>{setSort(nextSort(sort,key));setPage(1);}}>{label}<ArrowUpDown className="size-3"/></button>;}
  return <ListingPage title="Software Licenses" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search by name or publisher…">
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-[13px] text-muted-foreground">Manage software subscriptions, seat availability and renewal dates.</p>{canManage&&<Button className={listingButton} onClick={()=>{setDialogError(null);setCreateOpen(true);}}><Plus className="size-3.5"/>Add License</Button>}</div>
    <FilterChips chips={chips} onClearAll={clearAll} onChange={()=>setPage(1)}/>
    <div className="overflow-hidden border border-border bg-background"><ListingToolbar filters={<><Popover open={filterOpen} onOpenChange={setFilterOpen}><PopoverTrigger asChild><Button variant="outline" className={`${listingButton} border-accent bg-accent text-accent-foreground`}><SlidersHorizontal className="size-3.5"/>Filter<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-sm font-semibold">Filter licenses</h2><div className="space-y-2"><label className="text-xs font-medium">Expiry</label><SearchableSelect aria-label="Expiry" widthClass="w-full" value={expiryState} allValue="all" allLabel="All expiry" options={[{value:'active',label:'Active'},{value:'expired',label:'Expired'}]} onChange={value=>{setExpiryState(value);setPage(1);}}/></div><div className="space-y-2"><label className="text-xs font-medium">Seats</label><SearchableSelect aria-label="Seats" widthClass="w-full" value={hasAvailableSeats} allValue="all" allLabel="All seats" options={[{value:'yes',label:'Has available'},{value:'no',label:'Fully allocated'}]} onChange={value=>{setHasAvailableSeats(value);setPage(1);}}/></div><Button variant="outline" className={listingButton} onClick={clearAll}>Clear filters</Button></PopoverContent></Popover><Button aria-label="Refresh licenses" size="icon" variant="ghost" className="size-8" disabled={isFetching} onClick={()=>refetch()}><RefreshCw className="size-3.5"/></Button>{isFetching&&!isLoading&&<AppLoader variant="inline" label="Updating…"/>}</>} actions={<span className="text-xs text-muted-foreground">{meta?`${meta.total} license${meta.total===1?'':'s'}`:'— licenses'}</span>}/>
    {isError?<div role="alert" className="p-6 text-sm text-destructive">Could not load licenses. <button className="underline" onClick={()=>refetch()}>Try again</button></div>:<ListingTable rows={licenses} rowKey={row=>row.uuid} loading={isLoading||(meta&&meta.total>0&&!licenses.length)?<div data-testid="licenses-loading"><AppLoader label="Loading software licenses…"/></div>:undefined} empty={<div data-testid="licenses-empty">{chips.length?<>No licenses match. <button className="text-primary underline" onClick={clearAll}>Clear all filters</button></>:<>No software licenses yet.{canManage&&<> <button className="text-primary underline" onClick={()=>setCreateOpen(true)}>Add the first license</button> to track seats and expiry.</>}</>}</div>} columns={[
    {key:'sr',label:'Sr.',className:'w-14',render:(_,i)=><span data-testid="serial-no">{firstSerial+i+1}</span>},
    {key:'name',label:heading('Name','name'),render:row=><Link className="font-medium text-primary hover:underline" href={`/ams/licenses/${row.uuid}`}>{row.name}</Link>},
    {key:'publisher',label:heading('Publisher','publisher'),render:row=>row.publisher_name??'—'},
    {key:'billing',label:'Billing',render:row=><span className="capitalize">{row.billing_term}</span>},
    {key:'seats',label:heading('Seats','seats'),className:'text-right tabular-nums',render:row=>row.seats_purchased},
    {key:'available',label:'Available',className:'text-right tabular-nums',render:row=>row.available_seats},
    {key:'expiry',label:heading('Expiry','expiry'),render:row=><Badge className={`whitespace-nowrap rounded-none border shadow-none ${EXPIRY_COLORS[row.expiry_state]??''}`}>{row.expiry_date?formatDate(row.expiry_date):'Perpetual'}</Badge>},
    {key:'actions',label:'Actions',className:'w-20',render:row=><ListingActions label={row.name} actions={[{label:'View details',icon:<Eye className="size-3.5"/>,onSelect:()=>router.push(`/ams/licenses/${row.uuid}`)}]}/>}
    ]}/>}
    <ListingPagination page={meta?.current_page??page} pages={Math.max(1,meta?.last_page??1)} total={meta?.total} count={licenses.length} size={meta?.per_page??perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}} disabled={isFetching||isError}/></div>
    {createOpen&&<LicenseDialog saving={create.isPending} error={dialogError} onClose={()=>{if(!create.isPending){setCreateOpen(false);setDialogError(null);}}} onSubmit={values=>{if(!create.isPending&&canManage)create.mutate(values);}}/>}
    {success&&<Modal title="License created" description="The license register has been updated." onClose={()=>setSuccess('')} footer={<Button onClick={()=>setSuccess('')}>Done</Button>}><div className="flex items-center gap-3 bg-primary/5 p-4 text-sm"><CheckCircle2 className="size-5 text-primary"/>{success}</div></Modal>}
  </ListingPage>;
}
