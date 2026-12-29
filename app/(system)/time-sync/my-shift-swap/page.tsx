'use client';
import {usePermissions} from '@/hooks/use-permissions';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, RefreshCw, SlidersHorizontal, ChevronDown, ListFilter } from 'lucide-react';
import {ListingToolbar,ListingTable,ListingPagination,ListingActions,listingButton} from '@/components/shared/listing-ui';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
import {Label} from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { AppLoader } from '@/components/ui/app-loader';
import { ApiErrorState } from '@/components/ui/api-error-state';
import SearchableSelect from '@/components/ui/searchable-select';
import { useAppSelector } from '@/store/hooks';
import { attendanceDate } from '@/lib/attendance-timeline';
import { attendanceTimelineService } from '@/services/attendance-timeline.service';
import { shiftSwapService as service, swapActions, type SwapAction } from '@/services/shift-swap.service';
import { CreateSwapModal, SwapActionModal, swapLabels, swapTone } from './components/swap-modals';

export default function ShiftSwapPage() {
  const company = useAppSelector(state => state.auth.company);
  const user = useAppSelector(state => state.auth.user?.id);
  return <Directory key={`${company?.id}-${user}`} company={company?.id} user={user} timeZone={company?.timezone || 'Asia/Karachi'} />;
}
function Directory({ company, user, timeZone }: { company?: string; user?: string; timeZone: string }) {
  const {can}=usePermissions();
  const approvalRole = can('shift_swap.approve') || can('shift_swap.reject');
  const [inbox, setInbox] = useState<'my' | 'approvals'>('my');
  const [page, setPage] = useState(1), [perPage, setPerPage] = useState(10), [status, setStatus] = useState('');
  const [create, setCreate] = useState(false);
  const [modal, setModal] = useState<{ id: string; action: SwapAction | 'view' } | null>(null);
  const profile = useQuery({ queryKey: ['time-sync', 'my-timeline', company, user, 'today'], queryFn: ({ signal }) => attendanceTimelineService.today(signal), retry: false });
  const employeeId = profile.data?.data?.employee.uuid;
  const list = useQuery({ queryKey: ['time-sync', 'shift-swaps', company, user, inbox, page, perPage, status], queryFn: ({ signal }) => service.list(inbox, { page, per_page: perPage, status: status || undefined }, signal), retry: false });
  const rows = list.data?.data ?? [], meta = list.data?.meta;
  const pages = Math.max(1,meta?.last_page??1);
  return <div className="min-w-0 space-y-4 py-2 font-sidebar [&_button:not([role=switch])]:rounded-none">
    <header><h1 className="text-2xl font-semibold tracking-tight text-primary">My Shift Swap</h1><p className="mt-1 text-sm text-muted-foreground">Request a shift swap, respond to invitations and track approvals.</p></header>
    <div className="flex overflow-x-auto border-b border-border" role="group" aria-label="Shift swap views">{[{value:'my' as const,label:'My Requests'},{value:'approvals' as const,label:'Team Requests'}].map(tab=><Button key={tab.value} variant="ghost" aria-pressed={inbox===tab.value} className={listingButton+` h-10 shrink-0 border-b-2 px-4 ${inbox===tab.value?'border-primary bg-primary/5 text-primary':'border-transparent text-muted-foreground'}`} onClick={()=>{setInbox(tab.value);setPage(1);setStatus(tab.value==='approvals'?'pending_manager':'');}}>{tab.label}</Button>)}</div>
    {profile.isError&&<ApiErrorState error={profile.error} onRetry={()=>void profile.refetch()}/>}
    <section aria-label="Shift swap requests" className="min-w-0 overflow-hidden border border-border bg-background">
      <ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton+' bg-brand-500/30'}><SlidersHorizontal className="size-3.5"/>Filter{status?' (1)':''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-72 space-y-4 rounded-none font-sidebar"><h2 className="text-sm font-semibold text-primary">Filter requests</h2><div className="space-y-2"><Label htmlFor="swap-status">Status</Label><SearchableSelect id="swap-status" icon={ListFilter} aria-label="Filter swap status" value={status} allLabel="All statuses" widthClass="w-full" options={Object.entries(swapLabels).map(([value,label])=>({value,label}))} onChange={value=>{setStatus(value);setPage(1);}}/></div><Button variant="outline" className={listingButton} onClick={()=>{setStatus('');setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button variant="outline" size="icon" className={listingButton} aria-label="Refresh shift swaps" disabled={list.isFetching} onClick={()=>{void list.refetch();if(!employeeId)void profile.refetch();}}><RefreshCw className="size-3.5"/></Button></>} actions={<Button permission="shift_swap.create" className={listingButton} onClick={()=>setCreate(true)}><Plus className="size-3.5"/>Create request</Button>}/>
      {list.isError?<div className="p-5"><ApiErrorState error={list.error} onRetry={()=>void list.refetch()}/></div>:<ListingTable rows={rows} rowKey={row=>row.id} loading={list.isPending?<AppLoader label="Loading shift swap requests…"/>:undefined} empty={status?'No requests match the selected status.':'No shift swap requests or invitations yet.'} columns={[
        {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>(page-1)*perPage+index+1},
        {key:'date',label:'Swap date',className:'whitespace-nowrap',render:row=><button type="button" className="font-medium text-primary hover:underline" onClick={()=>setModal({id:row.id,action:'view'})}>{attendanceDate(row.swap_date)}</button>},
        {key:'requester',label:'Requester',render:row=><div><p className="font-medium">{row.requester?.name||'Employee unavailable'}</p><p className="text-xs text-muted-foreground">{row.requester?.employee_code??'—'}{employeeId&&row.requester?.id===employeeId?' · You':''}</p></div>},
        {key:'colleague',label:'Colleague',render:row=><div><p className="font-medium">{row.target?.name||'Employee unavailable'}</p><p className="text-xs text-muted-foreground">{row.target?.employee_code??'—'}{employeeId&&row.target?.id===employeeId?' · You':''}</p></div>},
        {key:'shift',label:'Shift exchange',render:row=><div><p>{row.requester_roster?.shift_name||'Shift unavailable'}</p><p className="mt-1 text-xs text-muted-foreground">With: {row.target_roster?.shift_name||'Shift unavailable'}</p></div>},
        {key:'status',label:'Status',className:'w-40',render:row=><span title={swapLabels[row.status]||row.status} className={'inline-block max-w-36 truncate whitespace-nowrap border px-2 py-1 text-xs '+swapTone(row.status)}>{swapLabels[row.status]||row.status}</span>},
        {key:'actions',label:'Actions',className:'w-20 text-right',render:row=><ListingActions label={`swap on ${row.swap_date}`} actions={[{label:'View details',onSelect:()=>setModal({id:row.id,action:'view'})},...swapActions(row,employeeId,inbox==='approvals',approvalRole).map(item=>({label:item.label,onSelect:()=>setModal({id:row.id,action:item.action})}))]}/>}
      ]}/>}
      <ListingPagination page={meta?.current_page??page} pages={pages} total={meta?.total??0} count={rows.length} size={meta?.per_page??perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}} disabled={!meta||list.isFetching}/>
    </section>
    {create&&<CreateSwapModal company={company} user={user} timeZone={timeZone} onClose={()=>setCreate(false)}/>}
    {modal&&<SwapActionModal key={`${modal.id}-${modal.action}`} {...modal} employeeId={employeeId} approvalRole={approvalRole} approvalInbox={inbox==='approvals'} company={company} user={user} onClose={()=>setModal(null)}/>}
  </div>;
}
