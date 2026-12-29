"use client";
import {useRef,useState} from 'react';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {RefreshCw,Users,CalendarDays} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {AppLoader} from '@/components/ui/app-loader';
import {ApiErrorState} from '@/components/ui/api-error-state';
import SearchableSelect from '@/components/ui/searchable-select';
import {ListingTable,listingButton} from '@/components/shared/listing-ui';
import {Modal} from '../../connect-central/access/permissions/permission-dialog';
import {useAppSelector} from '@/store/hooks';
import {employeeService} from '@/services/employee.service';
import {attendanceReprocessService,type ReprocessInput} from '@/services/attendance-reprocess.service';
import {companyDate} from '@/lib/web-punch';
import {attendanceDate,attendanceLabel} from '@/lib/attendance-timeline';
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export default function AttendanceReprocessingPage(){
 const company=useAppSelector(state=>state.auth.company),user=useAppSelector(state=>state.auth.user?.id);
 return <Reprocessing key={`${company?.id}-${user}`} company={company?.id} user={user} timeZone={company?.timezone||'Asia/Karachi'}/>;
}
function Reprocessing({company,user,timeZone}:{company?:string;user?:string;timeZone:string}){
 const today=companyDate(timeZone),client=useQueryClient(),lock=useRef(false);
 const [from,setFrom]=useState(`${today.slice(0,7)}-01`),[to,setTo]=useState(today);
 const [scope,setScope]=useState<'all'|'selected'>('all'),[selected,setSelected]=useState<string[]>([]);
 const [error,setError]=useState(''),[review,setReview]=useState<ReprocessInput|null>(null);
 const employees=useQuery({queryKey:['time-sync','reprocessing-employees',company,user],queryFn:({signal})=>employeeService.getAllForBatches(signal),enabled:scope==='selected',retry:false,gcTime:0});
 const options=[...new Map((employees.data??[]).map(employee=>{const value=String(employee.uuid||employee.id);return [value,{value,label:`${employee.name} · ${employee.employee_code}`}] as const;})).values()].filter(employee=>uuidPattern.test(employee.value));
 const mutation=useMutation({mutationFn:attendanceReprocessService.run,retry:false,gcTime:0,onSuccess:()=>{setReview(null);void client.invalidateQueries({queryKey:['time-sync']});void client.invalidateQueries({queryKey:['regularizations']});},onSettled:()=>{lock.current=false;}});
 const result=mutation.data?.data;
 function submit(event:React.FormEvent){
  event.preventDefault();if(mutation.isPending)return;
  if(!from||!to){setError('Select both dates.');return;}
  if(from>to){setError('From date must be on or before to date.');return;}
  if(scope==='selected'&&!selected.length){setError('Select at least one employee or choose All employees.');return;}
  if(selected.some(id=>!uuidPattern.test(id))){setError('Select valid employees.');return;}
  setError('');mutation.reset();setReview({from_date:from,to_date:to,employee_id:scope==='selected'?[...selected]:[]});
 }
 return <div className="min-w-0 space-y-5 py-2 font-sidebar [&_button]:rounded-none [&_input]:rounded-none">
  <header><h1 className="text-2xl font-semibold tracking-tight text-primary">Attendance Reprocessing</h1><p className="mt-1 text-sm text-muted-foreground">Recalculate attendance for a date range and employee scope.</p></header>
  <form onSubmit={submit} className="border border-border bg-background" noValidate>
   <div className="border-b border-border px-4 py-3"><h2 className="text-sm font-semibold text-primary">Reprocessing scope</h2><p className="mt-1 text-xs text-muted-foreground">Review the dates and employees before starting.</p></div>
   <fieldset disabled={mutation.isPending} className="grid gap-5 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
    <section className="space-y-4"><h3 className="flex items-center gap-2 text-sm font-medium text-primary"><CalendarDays className="size-3.5"/>Date range</h3><div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="reprocess-from">From date *</Label><Input id="reprocess-from" type="date" required max={to||undefined} value={from} onChange={event=>{setFrom(event.target.value);setError('');}}/></div><div className="space-y-2"><Label htmlFor="reprocess-to">To date *</Label><Input id="reprocess-to" type="date" required min={from||undefined} value={to} onChange={event=>{setTo(event.target.value);setError('');}}/></div></div><p className="text-xs text-muted-foreground">Both dates are included. Dates use {timeZone}.</p></section>
    <section className="space-y-4 lg:border-l lg:border-border lg:pl-5"><h3 className="flex items-center gap-2 text-sm font-medium text-primary"><Users className="size-3.5"/>Employees</h3><div className="flex flex-wrap border-b border-border" role="group" aria-label="Employee scope">{([{value:'all',label:'All employees'},{value:'selected',label:'Selected employees'}] as const).map(item=><Button key={item.value} type="button" variant="ghost" aria-pressed={scope===item.value} className={listingButton+` border-b-2 ${scope===item.value?'border-primary bg-primary/5 text-primary':'border-transparent text-muted-foreground'}`} onClick={()=>{setScope(item.value);setSelected([]);setError('');}}>{item.label}</Button>)}</div>
     {scope==='all'?<p className="text-sm text-muted-foreground">Attendance will be reprocessed for all employees in the current company.</p>:<div className="space-y-2"><div className="flex justify-between gap-2"><Label htmlFor="reprocess-employees">Select employees *</Label>{selected.length>0&&<button type="button" className="text-xs text-primary hover:underline" onClick={()=>setSelected([])}>Clear selection</button>}</div><SearchableSelect id="reprocess-employees" icon={Users} multiple value={selected} options={options} onChange={value=>{setSelected(value);setError('');}} widthClass="w-full" placeholder="Search and select employees" searchPlaceholder="Search name or employee code…" disabled={mutation.isPending||employees.isPending||employees.isError} isLoading={employees.isPending}/>{employees.isError&&<ApiErrorState error={employees.error} onRetry={()=>void employees.refetch()}/>}<p className="text-xs text-muted-foreground">{selected.length} employees selected. Only these employees will be included.</p></div>}
    </section>
   </fieldset>
   {error&&<p role="alert" className="mx-4 mb-4 border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
   {mutation.error&&!review&&<div className="px-4 pb-4"><ApiErrorState error={mutation.error}/></div>}
   <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/20 px-4 py-3"><span className="text-xs text-muted-foreground">{scope==='all'?'All company employees':`${selected.length} selected employees`} · {from&&to?`${attendanceDate(from,'short')} – ${attendanceDate(to,'short')}`:'Choose dates'}</span><Button type="submit" className={listingButton} disabled={mutation.isPending}>{mutation.isPending?<AppLoader variant="inline" label="Reprocessing…"/>:<><RefreshCw className="size-3.5"/>Review & reprocess</>}</Button></footer>
  </form>
  {review&&<Modal title="Confirm attendance reprocessing" description="Verify the employee scope and date range before continuing." busy={mutation.isPending} onClose={()=>setReview(null)} footer={<><Button variant="outline" disabled={mutation.isPending} onClick={()=>setReview(null)}>Cancel</Button><Button disabled={mutation.isPending} onClick={()=>{if(lock.current)return;lock.current=true;mutation.mutate(review);}}>{mutation.isPending?<AppLoader variant="inline" label="Reprocessing attendance…"/>:'Start reprocessing'}</Button></>}><dl className="grid grid-cols-2 gap-4 text-sm"><div><dt className="text-xs text-muted-foreground">Employee scope</dt><dd className="mt-1 font-medium">{review.employee_id.length?`${review.employee_id.length} selected ${review.employee_id.length===1?'employee':'employees'}`:'All employees in this company'}</dd></div><div><dt className="text-xs text-muted-foreground">Date range</dt><dd className="mt-1 font-medium">{review.from_date} – {review.to_date}</dd></div></dl><p className="text-sm text-muted-foreground">The server applies its attendance and locking rules. Results are shown after it responds.</p>{mutation.isPending&&<p role="status" className="text-xs text-muted-foreground">Reprocessing is in progress. Please wait for the server response.</p>}{mutation.error&&<ApiErrorState error={mutation.error}/>}</Modal>}
  {result&&<section className="space-y-4 border border-border bg-background"><header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3"><div><h2 className="text-base font-semibold text-primary">Reprocessing results</h2><p className="mt-1 text-xs text-muted-foreground">{result.from_date} – {result.to_date}</p></div><span className="border border-primary/15 bg-primary/5 px-2 py-1 text-xs capitalize text-primary">{result.status.replaceAll('_',' ')}</span></header><dl className="grid grid-cols-2 gap-3 px-4 lg:grid-cols-4">{[{label:'Employees',value:result.employees},{label:'Processed',value:result.processed},{label:'Locked',value:result.locked},{label:'Skipped',value:result.skipped}].map(item=><div key={item.label} className="border border-border bg-muted/20 p-4"><dt className="text-xs text-muted-foreground">{item.label}</dt><dd className="mt-2 text-2xl font-semibold tabular-nums text-primary">{item.value.toLocaleString()}</dd></div>)}</dl><ListingTable rows={Object.entries(result.by_status??{}).map(([status,count])=>({status,count}))} rowKey={row=>row.status} empty="No attendance statuses returned." columns={[{key:'status',label:'Attendance status',render:row=>attendanceLabel(row.status)},{key:'records',label:'Records',className:'text-right tabular-nums',render:row=>row.count.toLocaleString()}]}/></section>}
 </div>;
}
