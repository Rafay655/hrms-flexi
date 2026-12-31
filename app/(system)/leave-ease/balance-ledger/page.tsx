"use client";
import {useEffect,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {useAppSelector} from '@/store/hooks';
import {leaveBalanceLedgerService as service} from '@/services/leave-balance-ledger.service';
import type {LeaveLedgerDetail,LeaveLedgerFilters} from '@/types/leave-balance-ledger';
import {AppLoader} from '@/components/ui/app-loader';
import {ApiErrorState} from '@/components/ui/api-error-state';
import Link from 'next/link';
import {SlidersHorizontal,ChevronDown,CalendarDays,ListFilter,ArrowUpRight} from 'lucide-react';
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,ListingActions,listingButton} from '@/components/shared/listing-ui';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import SearchableSelect from '@/components/ui/searchable-select';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from '@/components/ui/dialog';
export function ledgerQuantity(value:string|null|undefined){if(value==null||!value.trim())return '—';const number=Number(value);return Number.isFinite(number)?number.toLocaleString('en-PK',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';}
function dateLabel(value:string){const [year,month,day]=value.split('-').map(Number);return new Date(year,month-1,day).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});}
export default function BalanceLedger(){
 const company=useAppSelector(state=>state.auth.company?.id),user=useAppSelector(state=>state.auth.user?.id);
 return <LedgerView key={`${company}-${user}`} company={company} user={user}/>;
}
function LedgerView({company,user}:{company?:string;user?:string}){
 const [search,setSearch]=useState(''),[term,setTerm]=useState(''),[type,setType]=useState(''),[movement,setMovement]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState(''),[page,setPage]=useState(1),[size,setSize]=useState(20),[selected,setSelected]=useState<string|null>(null);
 useEffect(()=>{const timer=setTimeout(()=>{setTerm(search.trim());setPage(1);},350);return()=>clearTimeout(timer);},[search]);
 const dateError=!!from&&!!to&&to<from?'To date must be on or after From date.':'';
 const params:LeaveLedgerFilters={page,per_page:size,...(term?{search:term}:{}),...(type?{leave_type_uuid:type}:{}),...(movement?{movement:movement as 'credit'|'debit'}:{}),...(from?{date_from:from}:{}),...(to?{date_to:to}:{})};
 const query=useQuery({queryKey:['leave-balances','ledger','list',company,user,params],queryFn:({signal})=>service.list(params,signal),enabled:!!company&&!!user&&!dateError,retry:false,gcTime:0});
 const meta=query.data?.meta,rows=dateError?[]:query.data?.data??[],pages=Math.max(1,meta?.last_page??1),current=meta?.current_page??page,active=[type,movement,from,to].filter(Boolean).length;
 function clear(){setType('');setMovement('');setFrom('');setTo('');setPage(1);}
 return <ListingPage title="Balance Ledger" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search leave type or balance movement…">
 <p className="text-sm text-muted-foreground">Review how leave allocations and deductions affect your balance.</p>
 {query.data&&!query.data.coverage.complete_history&&<p role="note" className="border-l-2 border-brand-500 bg-brand-500/10 px-3 py-2 text-xs text-muted-foreground"><span className="font-medium text-foreground">History coverage</span> · {query.data.coverage.note||'Earlier balance movements may not be available.'}{query.data.coverage.available_from&&` Available from ${dateLabel(query.data.coverage.available_from)}.`}</p>}
 <section aria-label="Leave balance ledger" className="min-w-0 border border-border bg-background">
 <ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton+' bg-brand-500/30'}><SlidersHorizontal className="size-3.5"/>Filter{active?` (${active})`:''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="max-h-[75vh] w-80 space-y-4 overflow-y-auto rounded-none font-sidebar"><h2 className="text-sm font-semibold">Filter balance movements</h2><div className="space-y-2"><Label>Leave type</Label><SearchableSelect icon={CalendarDays} aria-label="Ledger leave type" allLabel="All leave types" widthClass="w-full" value={type} options={query.data?.filters.leave_types??[]} isLoading={query.isFetching} onChange={value=>{setType(value);setPage(1);}}/></div><div className="space-y-2"><Label>Movement</Label><SearchableSelect icon={ListFilter} aria-label="Ledger movement" allLabel="All movements" widthClass="w-full" value={movement} options={query.data?.filters.movements??[]} onChange={value=>{setMovement(value);setPage(1);}}/></div><div className="space-y-2"><Label htmlFor="ledger-from">From date</Label><Input id="ledger-from" type="date" className="rounded-none" value={from} onChange={event=>{setFrom(event.target.value);setPage(1);}}/></div><div className="space-y-2"><Label htmlFor="ledger-to">To date</Label><Input id="ledger-to" type="date" className="rounded-none" value={to} onChange={event=>{setTo(event.target.value);setPage(1);}}/></div>{dateError&&<p role="alert" className="text-xs text-destructive">{dateError}</p>}<Button variant="outline" className={listingButton} onClick={clear}>Clear filters</Button></PopoverContent></Popover><span className="text-xs text-muted-foreground">Newest movements first</span></>} actions={<Button variant="outline" asChild className={listingButton}><Link href="/leave-ease/my-balance">My balances<ArrowUpRight className="size-3.5"/></Link></Button>}/>
 {dateError&&<p role="alert" className="border-b border-border px-4 py-3 text-sm text-destructive">{dateError}</p>}
 {query.isError?<div className="p-5"><ApiErrorState error={query.error} onRetry={()=>void query.refetch()}/></div>:<ListingTable rows={rows} rowKey={row=>row.uuid} loading={query.isPending&&!dateError?<AppLoader label="Loading balance movements…"/>:undefined} empty={dateError||'No balance movements match your search or filters.'} columns={[
 {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>(current-1)*(meta?.per_page??size)+index+1},
 {key:'date',label:'Date',className:'whitespace-nowrap',render:row=>dateLabel(row.effective_date)},
 {key:'type',label:'Leave type',render:row=><button className="font-medium text-primary hover:underline" disabled={!row.can_view_details||query.isFetching} onClick={()=>setSelected(row.uuid)}>{row.leave_type.name}</button>},
 {key:'event',label:'Movement',render:row=><div><p className="font-medium">{row.event_label}</p><p className="text-xs text-muted-foreground">{row.movement==='credit'?'Credit':'Deduction'}</p></div>},
 {key:'change',label:'Change',className:'text-right tabular-nums',render:row=><span className={row.change===null?'text-muted-foreground':Number(row.change)>0?'font-medium text-primary':'font-medium text-destructive'}>{Number(row.change)>0?'+':''}{ledgerQuantity(row.change)} <span className="text-xs text-muted-foreground">{row.unit??'Unknown unit'}</span></span>},
 {key:'balance',label:'Balance after',className:'bg-primary/[.025] text-right font-semibold tabular-nums',render:row=><span>{ledgerQuantity(row.balance_after)} <span className="text-xs font-normal text-muted-foreground">{row.unit??'Unknown unit'}</span></span>},
 {key:'actions',label:'Actions',className:'w-20 text-right',render:row=><ListingActions label={`${row.event_label} on ${row.effective_date}`} actions={[{label:'View details',disabled:!row.can_view_details||query.isFetching,onSelect:()=>setSelected(row.uuid)}]}/>}
 ]}/>}
 <ListingPagination page={current} pages={pages} total={dateError?0:meta?.total??0} count={rows.length} size={meta?.per_page??size} onPage={setPage} onSize={value=>{setSize(value);setPage(1);}} disabled={!!dateError||query.isFetching||!meta||search.trim()!==term}/>
 </section>
 {selected&&<MovementDetails key={selected} uuid={selected} scope={[company,user]} timezone={meta?.timezone} onClose={()=>setSelected(null)}/>}
 </ListingPage>;
}
function MovementDetails({uuid,scope,timezone,onClose}:{uuid:string;scope:(string|undefined)[];timezone?:string;onClose:()=>void}){
 const query=useQuery({queryKey:['leave-balances','ledger','detail',...scope,uuid],queryFn:({signal})=>service.detail(uuid,signal),retry:false,gcTime:0});
 const row=query.data;
 function recorded(value:string){const date=new Date(value);return Number.isNaN(date.getTime())?'—':date.toLocaleString('en-GB',{timeZone:timezone||'Asia/Karachi',dateStyle:'medium',timeStyle:'short'});}
 return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-none p-0 font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none sm:max-w-xl [&_button]:rounded-none"><DialogHeader className="border-b border-border bg-muted/20 px-6 py-4"><DialogTitle>Balance movement</DialogTitle><DialogDescription>Recorded balance change and audit details.</DialogDescription></DialogHeader><div className="min-h-0 overflow-y-auto px-6 py-5">{query.isPending?<AppLoader label="Loading movement details…"/>:query.isError?<ApiErrorState error={query.error} onRetry={()=>void query.refetch()}/>:row&&<><div className="grid grid-cols-3 gap-3">{([{label:'Before',value:row.balance_before},{label:'Change',value:row.change},{label:'After',value:row.balance_after}]).map(item=><div key={item.label} className="border border-border bg-primary/[.025] p-3"><p className="text-xs text-muted-foreground">{item.label}</p><p className="mt-1 text-lg font-semibold text-primary">{item.label==='Change'&&Number(item.value)>0?'+':''}{ledgerQuantity(item.value)}</p><p className="text-xs text-muted-foreground">{row.unit??'Unknown unit'}</p></div>)}</div><dl className="mt-5 divide-y divide-border">{detailFields(row,recorded).map(item=><div key={item.label} className="flex justify-between gap-4 py-3 text-sm"><dt className="text-muted-foreground">{item.label}</dt><dd className="max-w-[65%] break-words text-right font-medium">{item.value??'—'}</dd></div>)}</dl><div className="mt-4 border-l-2 border-brand-500 bg-brand-500/10 p-3"><p className="mb-1 text-xs font-medium">Reason</p><p className="whitespace-pre-wrap text-sm text-muted-foreground">{row.reason??'No employee-visible reason recorded.'}</p></div></>}</div><DialogFooter className="border-t border-border bg-muted/20 px-6 py-3"><Button variant="outline" className={listingButton} onClick={onClose}>Close</Button></DialogFooter></DialogContent></Dialog>;
}
function detailFields(row:LeaveLedgerDetail,recorded:(value:string)=>string){return [{label:'Posting date',value:dateLabel(row.effective_date)},{label:'Recorded at',value:recorded(row.recorded_at)},{label:'Leave type',value:row.leave_type.name},{label:'Balance year',value:String(row.balance_year)},{label:'Movement',value:row.event_label},{label:'Reference',value:row.reference}];}
