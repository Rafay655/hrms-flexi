"use client";
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import SearchableSelect from '@/components/ui/searchable-select';
import { AppLoader } from '@/components/ui/app-loader';
import { ApiErrorState } from '@/components/ui/api-error-state';
import { carryForwardService } from '@/services/carry-forward.service';
import type { ClosePlan } from '@/types/year-end-close';
import {usePagination} from './shared';
import {Input} from '@/components/ui/input';
import {ListingTable,ListingToolbar,ListingPagination} from '@/components/shared/listing-ui';
import {CarryModal as Modal} from './carry-forward-ui';
import { closeDays } from './year-end-results';
export function CarryForwardPreview({initialYear,company,user,onClose}:{initialYear:number;company?:string;user?:string;onClose:()=>void}){const [year,setYear]=useState(initialYear);const preview=useQuery({queryKey:['carry-forward','preview',company,user,year],queryFn:({signal})=>carryForwardService.preview(year,signal),retry:false,enabled:!!company});return <Modal wide title="Carry-Forward Impact Preview" description="Current server-computed outcomes. Previewing does not apply credits or lock balances." onClose={onClose} footer={<Button variant="outline" onClick={onClose}>Close</Button>}><div className="flex flex-wrap items-center gap-3"><Label htmlFor="carry-preview-year">Closing year</Label><select id="carry-preview-year" className="h-8 rounded-none border border-border bg-background px-3 text-sm" value={year} onChange={e=>setYear(Number(e.target.value))}>{Array.from({length:101},(_,i)=>2000+i).map(y=><option key={y} value={y}>{y} → {y+1}</option>)}</select><Button className="ml-auto" variant="outline" size="sm" disabled={preview.isFetching} onClick={()=>void preview.refetch()}><RefreshCw className={`mr-2 h-4 w-4 ${preview.isFetching?'animate-spin':''}`} />Refresh preview</Button></div>{preview.error?<ApiErrorState error={preview.error} onRetry={()=>void preview.refetch()} />:preview.isPending?<AppLoader label="Computing carry-forward preview…" />:preview.data?<><p className="text-xs text-muted-foreground">{preview.data.closing_year} → {preview.data.opening_year}{preview.isFetching?' · Refreshing…':''}</p><Plan key={year} plan={preview.data} /></>:null}</Modal>;}
function Plan({plan}:{plan:ClosePlan}){const [search,setSearch]=useState('');const [type,setType]=useState('');const entries=plan.types.flatMap(t=>t.entries.map((entry,i)=>({...entry,key:`${t.leave_type.id}-${entry.employee_id}-${i}`,typeId:t.leave_type.id,typeName:t.leave_type.name,typeCode:t.leave_type.code,expiry:t.carry_expires_on})));const filtered=entries.filter(e=>(!type||e.typeId===type)&&[e.employee_code,e.employee_id,e.typeName,e.typeCode].join(' ').toLowerCase().includes(search.toLowerCase()));const pagination=usePagination(filtered);return <div className="space-y-4">
 <div className="grid gap-3 sm:grid-cols-3">{[{label:'Employees reviewed',value:plan.totals.employees},{label:'Days to carry',value:plan.totals.carry_total},{label:'Days to lapse',value:plan.totals.lapsed_total}].map(item=><div key={item.label} className="border border-border bg-primary/[.025] p-4"><p className="text-xs text-muted-foreground">{item.label}</p><p className="mt-2 text-2xl font-semibold text-primary">{closeDays(item.value)}</p></div>)}</div>
 {plan.note&&<p className="border-l-2 border-brand-500 bg-brand-500/10 p-3 text-xs text-muted-foreground">{plan.note}</p>}
 <h3 className="text-sm font-semibold">Outcomes by leave type</h3>
 <div className="border border-border [&>div]:h-auto [&>div]:max-h-60"><ListingTable rows={plan.types} rowKey={row=>row.leave_type.id} empty="No leave type outcomes returned." columns={[
 {key:'type',label:'Leave type',render:row=><div><p className="font-medium">{row.leave_type.name||'—'}</p><p className="text-xs text-muted-foreground">{row.leave_type.code}</p></div>},
 {key:'max',label:'Maximum days',render:row=>!row.rule?'No rule':row.rule.max_days===null?'No cap':`${row.rule.max_days} days`},
 {key:'employees',label:'Employees',className:'text-right tabular-nums',render:row=>closeDays(row.employees)},
 {key:'carried',label:'Carried',className:'text-right font-medium tabular-nums text-primary',render:row=>closeDays(row.carry_total)},
 {key:'lapsed',label:'Lapsed',className:'text-right tabular-nums',render:row=>closeDays(row.lapsed_total)},
 {key:'expiry',label:'Carry expiry',render:row=>row.carry_expires_on||'—'}
 ]}/></div>
 <h3 className="text-sm font-semibold">Employee-level preview</h3>
 <section className="min-w-0 border border-border"><ListingToolbar filters={<><Input aria-label="Search employee or leave type…" placeholder="Search employee or leave type…" className="h-8 w-full rounded-none shadow-none sm:w-64" value={search} onChange={event=>{setSearch(event.target.value);pagination.setPage(1);}}/><SearchableSelect aria-label="Preview leave type" value={type} allLabel="All leave types" onChange={value=>{setType(value);pagination.setPage(1);}} options={plan.types.map(item=>({value:item.leave_type.id,label:item.leave_type.name||item.leave_type.code}))}/></>} actions={<span className="text-xs text-muted-foreground">Read-only impact</span>}/>
 <ListingTable rows={pagination.rows} rowKey={row=>row.key} empty="No employee outcomes match your filters." columns={[
 {key:'employee',label:'Employee code',render:row=><span className="font-medium">{row.employee_code||`Employee #${row.employee_id}`}</span>},
 {key:'type',label:'Leave type',render:row=>row.typeName},
 {key:'unused',label:'Unused',className:'text-right tabular-nums',render:row=>closeDays(row.unused_days)},
 {key:'carried',label:'Carried',className:'text-right font-medium tabular-nums text-primary',render:row=>closeDays(row.carry_days)},
 {key:'lapsed',label:'Lapsed',className:'text-right tabular-nums',render:row=>closeDays(row.lapsed_days)},
 {key:'expiry',label:'Expiry',render:row=>row.expiry||'—'},
 {key:'locked',label:'Balance lock',render:row=><span className="border border-border bg-muted/20 px-2 py-1 text-xs">{row.locked?'Locked':'Unlocked'}</span>}
 ]}/><ListingPagination page={pagination.page} pages={pagination.pages} total={pagination.total} count={pagination.rows.length} size={pagination.size} onPage={pagination.setPage} onSize={pagination.setSize}/></section>
 </div>;}
