"use client";
import { Suspense,useEffect,useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Plus,RefreshCw,MoreVertical,Eye,CheckCircle2,XCircle,SlidersHorizontal,ChevronDown,ListFilter } from 'lucide-react';
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,listingButton} from '@/components/shared/listing-ui';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
import {Label} from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import SearchableSelect from '@/components/ui/searchable-select';
import { DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { AppLoader } from '@/components/ui/app-loader';
import { ApiErrorState } from '@/components/ui/api-error-state';
import { useAppSelector } from '@/store/hooks';
import { useCompOffs,useMyCompOffs } from '@/hooks/useCompOffs';
import { attendanceDate } from '@/lib/attendance-timeline';
import type { CompOff } from '@/types/comp-off';
import { CreateCompOffModal,CompOffDetailsModal,CompOffDecisionModal,statusLabel,statusTone,creditLabel } from './components/comp-off-modals';
export default function CompOffPage(){return <Suspense fallback={<AppLoader label="Loading comp-off…" />}><CompOffRoute /></Suspense>;}
function CompOffRoute(){const params=useSearchParams();const company=useAppSelector(s=>s.auth.company?.id);const user=useAppSelector(s=>s.auth.user);const view=params.get('view')==='all'?'all':'my';const canCreate=!!user&&(user.permissions.includes('comp_off.create')||user.permissions.includes('*'));const canApprove=!!user&&(user.permissions.includes('comp_off.approve')||user.permissions.includes('*'));return <Directory key={`${company}-${user?.id}-${view}`} initialView={view} canCreate={canCreate} canApprove={canApprove} />;}
function Directory({initialView,canCreate,canApprove}:{initialView:'my'|'all';canCreate:boolean;canApprove:boolean}){
 const [view,setView]=useState(initialView);const [search,setSearch]=useState('');const [debounced,setDebounced]=useState('');const [status,setStatus]=useState('');const [page,setPage]=useState(1);const [perPage,setPerPage]=useState(10);
 const [create,setCreate]=useState(false);const [detail,setDetail]=useState<CompOff|null>(null);const [action,setAction]=useState<{row:CompOff;decision:'approve'|'reject'}|null>(null);
 useEffect(()=>{if(search.trim()===debounced)return;const timer=setTimeout(()=>{setDebounced(search.trim());setPage(1);},350);return()=>clearTimeout(timer);},[search,debounced]);
 const mine=useMyCompOffs({status:status||undefined},view==='my');const all=useCompOffs({page,per_page:perPage,status:status||undefined,search:debounced||undefined},view==='all');const query=view==='my'?mine:all;
 const filtered=(mine.data?.data||[]).filter(row=>!debounced||`${row.employee?.name||''} ${row.employee?.employee_code||''} ${row.holiday_date} ${creditLabel(row.credit_type)} ${statusLabel(row.status)}`.toLowerCase().includes(debounced.toLowerCase()));
 const meta=all.data?.data.meta;const total=view==='my'?filtered.length:meta?.total||0;const pages=view==='my'?Math.max(1,Math.ceil(total/perPage)):Math.max(1,meta?.last_page||1);const current=view==='my'?Math.min(page,pages):meta?.current_page||page;
 if(!query.isFetching&&((view==='my'&&page>pages)||(view==='all'&&meta&&page>pages)))setPage(pages);
 const rows=view==='my'?filtered.slice((current-1)*perPage,current*perPage):all.data?.data.data||[];
 function tab(value:'my'|'all'){setView(value);setPage(1);setSearch('');setDebounced('');setStatus('');}
 return <ListingPage title="Comp Off" search={search} onSearch={setSearch} searchPlaceholder="Search comp-off records…">
 <p className="text-sm text-muted-foreground">Review holiday work, earned compensatory leave and credit approvals.</p>
 <div role="tablist" aria-label="Comp-off scope" className="flex overflow-x-auto border-b border-border">{([{value:'my',label:'My Comp-Off'},{value:'all',label:'All Comp-Off'}] as const).map(item=><button key={item.value} role="tab" id={`comp-off-${item.value}`} aria-controls="comp-off-panel" aria-selected={view===item.value} className={`shrink-0 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${view===item.value?'border-primary bg-primary/5 text-primary':'border-transparent text-muted-foreground hover:text-foreground'}`} onClick={()=>tab(item.value)}>{item.label}</button>)}</div>
 <section id="comp-off-panel" role="tabpanel" aria-labelledby={`comp-off-${view}`} className="min-w-0 border border-border bg-background">
 <ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton+' bg-brand-500/30'}><SlidersHorizontal className="size-3.5"/>Filter{status?' (1)':''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-72 space-y-4 rounded-none font-sidebar"><h2 className="text-sm font-semibold">Filter comp-off records</h2><div className="space-y-2"><Label>Status</Label><SearchableSelect icon={ListFilter} aria-label="Comp-off status" widthClass="w-full" value={status} allLabel="All statuses" onChange={value=>{setStatus(value);setPage(1);}} options={['pending_approval','approved','rejected','expired'].map(value=>({value,label:statusLabel(value)}))}/></div><Button variant="outline" className={listingButton} onClick={()=>{setSearch('');setDebounced('');setStatus('');setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button variant="outline" size="icon" className={listingButton} aria-label="Refresh comp-off" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className="size-3.5"/></Button></>} actions={canCreate&&<Button permission="comp_off.create" className={listingButton} onClick={()=>setCreate(true)}><Plus className="size-3.5"/>Add comp-off</Button>}/>
 {query.error?<div className="p-5"><ApiErrorState error={query.error} onRetry={()=>void query.refetch()}/></div>:<ListingTable rows={rows} rowKey={row=>row.uuid} loading={query.isPending?<AppLoader label="Loading comp-off records…"/>:undefined} empty="No comp-off records match your search or filters." columns={[
 {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>(current-1)*(view==='all'?meta?.per_page||perPage:perPage)+index+1},
 {key:'employee',label:'Employee',render:row=><div><button className="whitespace-nowrap font-medium text-primary hover:underline" onClick={()=>setDetail(row)}>{row.employee?.name||row.employee?.full_name||row.employee?.employee_code||'—'}</button>{(row.employee?.name||row.employee?.full_name)&&<p className="text-xs text-muted-foreground">{row.employee.employee_code}</p>}</div>},
 {key:'date',label:'Holiday date',className:'whitespace-nowrap',render:row=>attendanceDate(row.holiday_date,'short')},
 {key:'hours',label:'Hours worked / shift',className:'whitespace-nowrap tabular-nums',render:row=><span>{row.hours_worked??'—'} h <span className="text-muted-foreground">/ {row.shift_duration??'—'} h</span></span>},
 {key:'credit',label:'Credit',className:'tabular-nums',render:row=><div><p className="font-medium text-primary">{row.credit_days==null?'—':`${row.credit_days} days`}</p><p className="text-xs text-muted-foreground">{creditLabel(row.credit_type)}</p></div>},
 {key:'status',label:'Status',render:row=><span title={statusLabel(row.status)} className={`inline-block max-w-36 truncate border px-2 py-1 align-middle text-xs font-medium ${statusTone(row.status)}`}>{statusLabel(row.status)}</span>},
 {key:'expiry',label:'Expires',className:'whitespace-nowrap',render:row=>row.expires_at?attendanceDate(row.expires_at,'short'):'—'},
 {key:'actions',label:'Actions',className:'w-20 text-right',render:row=><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for comp-off on ${row.holiday_date}`}><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="rounded-none font-sidebar [&_[role=menuitem]]:rounded-none"><DropdownMenuItem onClick={()=>setDetail(row)}><Eye className="mr-2 h-4 w-4" />View details</DropdownMenuItem>{canApprove&&view==='all'&&row.status==='pending_approval'&&<><DropdownMenuItem permission="comp_off.approve" onClick={()=>setAction({row,decision:'approve'})}><CheckCircle2 className="mr-2 h-4 w-4" />Approve</DropdownMenuItem><DropdownMenuItem permission="comp_off.reject" className="text-destructive" onClick={()=>setAction({row,decision:'reject'})}><XCircle className="mr-2 h-4 w-4" />Reject</DropdownMenuItem></>}</DropdownMenuContent></DropdownMenu>}
 ]}/>}
 <ListingPagination page={current} pages={pages} total={total} count={rows.length} size={view==='all'?meta?.per_page||perPage:perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}} disabled={query.isFetching||!!query.error}/>
 </section>{create&&<CreateCompOffModal onClose={()=>setCreate(false)} />}{detail&&<CompOffDetailsModal row={detail} onClose={()=>setDetail(null)} />}{action&&<CompOffDecisionModal row={action.row} decision={action.decision} onClose={()=>setAction(null)} />}</ListingPage>;
}
