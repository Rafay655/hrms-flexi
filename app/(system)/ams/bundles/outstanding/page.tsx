'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RefreshCw,SlidersHorizontal,ChevronDown,Eye } from 'lucide-react';
import { ListingPage,ListingToolbar,ListingTable,ListingPagination,ListingActions,listingButton } from '@/components/shared/listing-ui';
import { Popover,PopoverTrigger,PopoverContent } from '@/components/ui/popover';
import SearchableSelect from '@/components/ui/searchable-select';
import { useAppSelector } from '@/store/hooks';
import { useRouter } from 'next/navigation';
import { AppLoader } from '@/components/ui/app-loader';
import { amsService } from '@/services/ams.service';
import type { BundleApplicationStatus } from '@/types/ams.types';

// Status color/label maps — duplicated from
// app/(system)/ams/bundle-applications/[uuid]/page.tsx rather than extracted
// to a shared constant; matches this codebase's general style of not
// over-abstracting small per-page constants.
const STATUS_COLORS: Record<BundleApplicationStatus, string> = {
  open: 'border-primary/15 bg-primary/5 text-primary',
  partially_fulfilled: 'border-accent bg-accent/30 text-accent-foreground',
  fulfilled: 'border-primary/15 bg-primary/5 text-primary',
  cancelled: 'border-border bg-muted text-muted-foreground',
};

const STATUS_LABELS: Record<BundleApplicationStatus, string> = {
  open: 'Open',
  partially_fulfilled: 'Partially Fulfilled',
  fulfilled: 'Fulfilled',
  cancelled: 'Cancelled',
};

// Outstanding bundle fulfillments queue (Phase 3B, design spec §3) — every
// bundle application still awaiting one or more lines to be fulfilled.
// "Continue Fulfillment" links to the same detail page built in Task 10;
// this is the same operation as initial confirmation, not a retry of a
// failure, so the wording must not say "Retry".
export default function OutstandingBundlesPage(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <Outstanding key={`${user}:${company}`} scope={`${user}:${company}`}/>;}
function Outstanding({scope}:{scope:string}) {
  const router=useRouter();const [search,setSearch]=useState('');const [filter,setFilter]=useState(false);const [status,setStatus]=useState('open,partially_fulfilled');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['ams', 'bundle-applications', 'outstanding',scope,status, page, perPage],
    queryFn: ({signal}) => amsService.getBundleApplications({
      status,
      page,
      per_page: perPage,
    },signal),
    placeholderData: (prev) => prev,
  });
  const applications = data?.data ?? [];
  const meta = data?.meta;
  if (meta && meta.total > 0 && page > meta.last_page) setPage(meta.last_page);
  const firstSerial = ((meta?.current_page ?? page) - 1) * perPage;

  const visible=applications.filter(app=>[app.employee?.name,app.bundle_name_snapshot].some(value=>value?.toLowerCase().includes(search.trim().toLowerCase())));
  return <ListingPage title="Outstanding Bundles" search={search} onSearch={setSearch} searchPlaceholder="Search this page by employee or bundle…"><p className="text-[13px] text-muted-foreground">Onboarding applications still awaiting equipment fulfillment.</p><div className="overflow-hidden border border-border bg-background"><ListingToolbar filters={<><Popover open={filter} onOpenChange={setFilter}><PopoverTrigger asChild><Button variant="outline" className={`${listingButton} border-accent bg-accent text-accent-foreground`}><SlidersHorizontal className="size-3.5"/>Filter<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-sm font-semibold">Filter outstanding bundles</h2><SearchableSelect widthClass="w-full" value={status} allValue="open,partially_fulfilled" allLabel="All outstanding" options={[{value:'open',label:'Open'},{value:'partially_fulfilled',label:'Partially Fulfilled'}]} onChange={value=>{setStatus(value);setPage(1);}}/><Button variant="outline" className={listingButton} onClick={()=>{setStatus('open,partially_fulfilled');setSearch('');setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button variant="ghost" size="icon" className="size-8" aria-label="Refresh outstanding bundles" disabled={isFetching} onClick={()=>refetch()}><RefreshCw className="size-3.5"/></Button>{isFetching&&!isLoading&&<AppLoader variant="inline" label="Updating…"/>}</>} actions={<span className="text-xs text-muted-foreground">{meta?.total??'—'} outstanding</span>}/>{search&&<p className="border-b border-border px-4 py-2 text-xs text-muted-foreground">Search applies to the current page.</p>}{isError?<div role="alert" className="p-6 text-sm text-destructive">Could not load outstanding fulfillments. <button className="underline" onClick={()=>refetch()}>Try again</button></div>:<ListingTable rows={visible} rowKey={row=>row.uuid} loading={isLoading||(meta&&meta.total>0&&!applications.length)?<div data-testid="outstanding-loading"><AppLoader label="Loading outstanding bundles…"/></div>:undefined} empty={<div data-testid="outstanding-empty">{search?'No applications match on this page.':'Nothing is waiting to be fulfilled. Applications appear here when HR completes onboarding for a designation that has a bundle, or when IT applies a bundle from the Assignments page.'}</div>} columns={[
 {key:'sr',label:'Sr.',className:'w-14',render:row=><span data-testid="serial-no">{firstSerial+applications.indexOf(row)+1}</span>},
 {key:'employee',label:'Employee',render:row=><span className="font-medium">{row.employee?.name??`Employee ${row.employee?.uuid.slice(0,8)??'—'}`}</span>},
 {key:'bundle',label:'Bundle',render:row=>row.bundle_name_snapshot},
 {key:'status',label:'Status',render:row=><Badge className={`whitespace-nowrap rounded-none border shadow-none ${STATUS_COLORS[row.status]}`}>{STATUS_LABELS[row.status]}</Badge>},
 {key:'outstanding',label:'Outstanding',className:'text-right tabular-nums',render:row=>(row.items??[]).reduce((sum,item)=>sum+item.outstanding,0)},
 {key:'continue',label:'Fulfillment',render:row=><Button asChild variant="outline" className={listingButton}><Link href={`/ams/bundle-applications/${row.uuid}`}>Continue Fulfillment</Link></Button>},
 {key:'actions',label:'Actions',className:'w-20',render:row=><ListingActions label={row.bundle_name_snapshot} actions={[{label:'View details',icon:<Eye className="size-3.5"/>,onSelect:()=>router.push(`/ams/bundle-applications/${row.uuid}`)}]}/>}
 ]}/>}<ListingPagination page={meta?.current_page??page} pages={Math.max(1,meta?.last_page??1)} total={meta?.total} count={applications.length} size={meta?.per_page??perPage} onPage={value=>{setPage(value);setSearch('');}} onSize={value=>{setPerPage(value);setPage(1);setSearch('');}} disabled={isFetching||isError}/></div></ListingPage>;
}
