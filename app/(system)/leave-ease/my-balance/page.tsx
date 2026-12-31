"use client";
import { useEffect,useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {RefreshCw,SlidersHorizontal,Eye,MoreVertical,ChevronDown,CalendarDays,ListFilter} from 'lucide-react';
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,listingButton} from '@/components/shared/listing-ui';
import {Popover,PopoverTrigger,PopoverContent} from '@/components/ui/popover';
import {Label} from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import SearchableSelect from '@/components/ui/searchable-select';
import { Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter } from '@/components/ui/dialog';
import { DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { AppLoader } from '@/components/ui/app-loader';
import { ApiErrorState } from '@/components/ui/api-error-state';
import { useAppSelector } from '@/store/hooks';
import { employeeService } from '@/services/employee.service';
import { leaveTypeService } from '@/services/leave-type.service';
import { leaveBalanceService as service } from '@/services/leave-balance.service';
import { companyDate } from '@/lib/web-punch';
import {GroupedBalances} from '@/components/leave-ease/grouped-balances';
import { BalanceOperation } from './components/balance-operation';
import type { BalanceRow,BalanceFilters } from '@/types/leave-balance';
import type { LeaveType } from '@/types/leave-type';
const display=(value:number|null|undefined)=>value==null?'—':Number(value).toLocaleString(undefined,{maximumFractionDigits:2});
export default function Page(){const company=useAppSelector(s=>s.auth.company?.id);const user=useAppSelector(s=>s.auth.user?.id);return <Directory key={`${company}-${user}`} />;}
function Directory(){
 const company=useAppSelector(s=>s.auth.company);const user=useAppSelector(s=>s.auth.user);const can=(name:string)=>user?.permissions.some(p=>p===name||p===name.replace('leave_balance','leave-balance')||p==='*')||false;const canViewAll=can('leave_balance.view');const canAdjust=can('leave_balance.adjust');
 const [scope,setScope]=useState<'my'|'all'>('my');const [page,setPage]=useState(1);const [size,setSize]=useState(15);const [year,setYear]=useState(Number(companyDate(company?.timezone||'Asia/Karachi').slice(0,4)));const [leaveType,setLeaveType]=useState('');const [locked,setLocked]=useState('');const [search,setSearch]=useState('');const [debounced,setDebounced]=useState('');const [detail,setDetail]=useState<BalanceRow|null>(null);const [operation,setOperation]=useState<'adjust'|'opening'|null>(null);
 useEffect(()=>{if(search.trim()===debounced)return;const timer=setTimeout(()=>{setDebounced(search.trim());setPage(1);},350);return()=>clearTimeout(timer);},[search,debounced]);
 const employees=useQuery({queryKey:['leave-balances','employees',company?.id,user?.id],queryFn:()=>employeeService.getAll({per_page:1000,detailed:0}),enabled:!!company?.id&&!!operation,retry:false});
 const types=useQuery({queryKey:['leave-balances','types',company?.id,user?.id],queryFn:async()=>{const rows:LeaveType[]=[];let current=1;while(true){const result=await leaveTypeService.getAll({page:current,per_page:100});rows.push(...result.data.data);if(current>=result.data.meta.last_page)break;current++;}return rows;},enabled:!!company?.id&&!!operation,retry:false});
 const params:BalanceFilters={year,page,per_page:size,search:debounced||undefined,leave_type_id:leaveType||undefined,locked:locked===''?undefined:Number(locked) as 0|1};
 const list=useQuery({queryKey:['leave-balances','list',company?.id,user?.id,scope,params],queryFn:({signal})=>service.my(params,signal),enabled:!!company?.id&&scope==='my',retry:false});
 const rows=list.data?.rows||[];const meta=list.data?.meta;const pages=Math.max(1,meta?.last_page||1);const current=meta?.current_page||page;const total=meta?.total||0;if(meta&&!list.isFetching&&page>pages)setPage(pages);
 function tab(value:'my'|'all'){setScope(value);setPage(1);setLeaveType('');setLocked('');setSearch('');setDebounced('');}

 const typeOptions=types.data?.length?types.data:rows.flatMap(row=>row.leave_type?[row.leave_type]:[]).filter((type,index,all)=>all.findIndex(t=>(t.uuid||t.id)===(type.uuid||type.id))===index);
 const count=Number(!!leaveType)+Number(locked!=='');
 return <ListingPage title={scope==='my'?'My Leave Balance':'Leave Balances'} search={search} onSearch={setSearch} searchPlaceholder={scope==='all'?'Search employee name, code or department…':'Search leave name or code…'}>
  <p className="text-sm text-muted-foreground">{scope==='all'?`One row per employee with combined balances for ${year}.`:`Review entitlement, usage and available leave for ${year}. Balances are calculated by the server.`}</p>
  {canViewAll&&<div role="tablist" aria-label="Balance scope" className="flex overflow-x-auto border-b border-border">{([{value:'my',label:'My Balances'},{value:'all',label:'All Balances'}] as const).map(item=><button key={item.value} type="button" role="tab" aria-selected={scope===item.value} onClick={()=>tab(item.value)} className={`shrink-0 border-b-2 px-4 py-3 text-sm font-medium ${scope===item.value?'border-primary bg-primary/5 text-primary':'border-transparent text-muted-foreground'}`}>{item.label}</button>)}</div>}
  {scope==='all'?<GroupedBalances key={`${company?.id}-${user?.id}-${year}`} search={search} year={year} onYear={setYear}/>:<section aria-label="Leave balances" className="min-w-0 overflow-hidden border border-border bg-background">
   <ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton+' bg-brand-500/30'}><SlidersHorizontal className="size-3.5"/>Filter{count?` (${count})`:''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 space-y-4 rounded-none font-sidebar"><h2 className="text-sm font-semibold text-primary">Filter balances</h2>
    <div className="space-y-2"><Label>Leave type</Label><SearchableSelect icon={ListFilter} aria-label="Leave type filter" widthClass="w-full" value={leaveType} allLabel="All leave types" options={typeOptions.map(type=>({value:type.uuid||type.id,label:type.name}))} onChange={value=>{setLeaveType(value);setPage(1);}}/></div>
    <div className="space-y-2"><Label>Lock status</Label><SearchableSelect icon={ListFilter} aria-label="Balance lock filter" widthClass="w-full" value={locked} allLabel="All balances" options={[{value:'0',label:'Unlocked'},{value:'1',label:'Locked'}]} onChange={value=>{setLocked(value);setPage(1);}}/></div>
    {types.error&&<ApiErrorState error={types.error} onRetry={()=>void types.refetch()}/>}
    <Button variant="outline" className={listingButton} onClick={()=>{setSearch('');setDebounced('');setLeaveType('');setLocked('');setPage(1);}}>Clear filters</Button>
   </PopoverContent></Popover><SearchableSelect icon={CalendarDays} aria-label="Balance year" widthClass="w-32" className="h-8 rounded-none" allowAll={false} value={String(year)} onChange={value=>{setYear(Number(value));setPage(1);}} options={Array.from({length:101},(_,index)=>({value:String(2000+index),label:String(2000+index)}))}/><Button variant="outline" size="icon" className={listingButton} aria-label="Refresh balances" disabled={list.isFetching} onClick={()=>void list.refetch()}><RefreshCw className="size-3.5"/></Button></>} actions={canAdjust&&<><Button variant="outline" className={listingButton} onClick={()=>setOperation('opening')}>Opening balances</Button><Button className={listingButton} onClick={()=>setOperation('adjust')}>Adjust balance</Button></>}/>
   {list.error?<div className="p-5"><ApiErrorState error={list.error} onRetry={()=>void list.refetch()}/></div>:<ListingTable rows={rows} rowKey={row=>row.uuid} loading={list.isPending?<AppLoader label="Loading leave balances…"/>:undefined} empty="No leave balances found for this year and selected filters." columns={[
    {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>(current-1)*(meta?.per_page??size)+index+1},
    {key:'type',label:'Leave type',render:row=><button type="button" className="text-left" onClick={()=>setDetail(row)}><p className="whitespace-nowrap font-medium text-primary hover:underline">{row.leave_type?.name||'—'}</p><p className="text-xs text-muted-foreground">{row.leave_type?.code}</p></button>},
    {key:'entitlement',label:'Entitlement',className:'text-right tabular-nums',render:row=>display(row.total_entitlement)},
    {key:'used',label:'Used',className:'text-right tabular-nums',render:row=>display(row.used_balance)},
    {key:'encashed',label:'Encashed',className:'text-right tabular-nums',render:row=>display(row.encashed_balance)},
    {key:'available',label:'Available',className:'bg-primary/[0.025] text-right font-semibold tabular-nums text-primary',render:row=>display(row.available_balance)},
    {key:'pending',label:'Pending',className:'text-right tabular-nums',render:row=>display(row.pending_deduction)},
    {key:'projected',label:'Projected',className:'text-right tabular-nums',render:row=>display(row.projected_balance)},
    {key:'status',label:'Status',className:'w-28',render:row=><span className={'inline-block whitespace-nowrap border px-2 py-1 text-xs '+(row.locked?'border-brand-500/40 bg-brand-500/15 text-primary':'border-primary/15 bg-primary/5 text-primary')}>{row.locked?'Locked':'Unlocked'}</span>},
    {key:'actions',label:'Actions',className:'w-20 text-right',render:row=><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${row.leave_type?.name||'balance'}`}><MoreVertical className="size-4"/></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="rounded-none font-sidebar [&_[role=menuitem]]:rounded-none"><DropdownMenuItem onSelect={()=>setDetail(row)}><Eye className="size-3.5"/>View breakdown</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
   ]}/>}
   <ListingPagination page={current} pages={pages} total={total} count={rows.length} size={meta?.per_page??size} onPage={setPage} onSize={value=>{setSize(value);setPage(1);}} disabled={!meta||list.isFetching||search.trim()!==debounced}/>
  </section>}
 {operation&&<BalanceOperation kind={operation} initialYear={year} employees={employees.data||[]} types={types.data||[]} loading={employees.isPending||types.isPending} error={employees.error||types.error} retry={()=>{void employees.refetch();void types.refetch();}} onClose={()=>setOperation(null)} />}
 <Dialog open={!!detail} onOpenChange={open=>{if(!open)setDetail(null);}}><DialogContent className="rounded-none border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none max-h-[90vh] overflow-y-auto p-0 sm:max-w-xl"><DialogHeader className="border-b bg-muted/30 px-6 py-5"><DialogTitle>{detail?.leave_type?.name||'Balance'} Breakdown</DialogTitle><DialogDescription>{detail?.year} · Server-calculated balances in days</DialogDescription></DialogHeader>{detail&&<dl className="space-y-2 px-6 py-5">{[['Opening',detail.opening_balance],['Earned',detail.earned_balance],['Carried forward',detail.carried_forward],['Total entitlement',detail.total_entitlement],['Used',detail.used_balance],['Encashed',detail.encashed_balance],['Available',detail.available_balance],['Pending deduction',detail.pending_deduction],['Projected',detail.projected_balance]].map(([name,value])=><div key={String(name)} className="flex justify-between rounded-none bg-muted/30 px-3 py-2 text-sm"><dt className="text-muted-foreground">{name}</dt><dd className="font-semibold text-primary">{display(value as number|null)}</dd></div>)}<p className="pt-2 text-xs text-muted-foreground">Available and projected values are supplied by the backend. Pending requests are shown separately.</p></dl>}<DialogFooter className="border-t bg-muted/30 px-6 py-4"><Button variant="outline" onClick={()=>setDetail(null)}>Close</Button></DialogFooter></DialogContent></Dialog></ListingPage>;
}
