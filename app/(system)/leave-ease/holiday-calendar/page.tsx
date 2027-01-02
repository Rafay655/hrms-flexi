'use client';
import { useEffect, useMemo, useState } from 'react';
import {useAppSelector} from '@/store/hooks';
import {parseApiError} from '@/lib/api-error';
import { CalendarDays, RefreshCw, Plus, MoreVertical, Eye, Pencil, Trash2 } from 'lucide-react';
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,listingButton} from '@/components/shared/listing-ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {Switch} from '@/components/ui/switch';
import SearchableSelect from '@/components/ui/searchable-select';
import { AppLoader } from '@/components/ui/app-loader';
import { ApiErrorState } from '@/components/ui/api-error-state';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useHolidays, useCreateHoliday, useUpdateHoliday, useDeleteHoliday } from '@/hooks/useHolidays';
import { useBranches } from '@/hooks/useBranches';
import type { Holiday, HolidayFormData, HolidayType } from '@/types/holiday';
import { HolidayYearModal } from './components/year-calendar-modal';
const holidayTypes=[{value:'national',label:'National'},{value:'religious',label:'Religious'},{value:'regional',label:'Regional'},{value:'company',label:'Company'}];
function emptyForm():HolidayFormData{return {name:'',date:'',is_optional:false,applies_to_all_branches:true,branch_id:'',holiday_type:'',year:''};}
export default function HolidaysPage(){const company=useAppSelector(state=>state.auth.company?.id),user=useAppSelector(state=>state.auth.user?.id);return <HolidayDirectory key={`${company}-${user}`}/>;}
function HolidayDirectory(){
 const [search,setSearch]=useState('');const [filters,setFilters]=useState({page:1,per_page:10,search:''});
 useEffect(()=>{const timer=setTimeout(()=>{setFilters(p=>p.search===search.trim()?p:{...p,search:search.trim(),page:1});},350);return()=>clearTimeout(timer);},[search]);
 const query=useHolidays({page:filters.page,per_page:filters.per_page,search:filters.search||undefined});
 const holidays=query.data?.data.data||[];const meta=query.data?.data.meta;
 const page=meta?.current_page||filters.page;const totalPages=Math.max(1,meta?.last_page||1);
 if(meta&&!query.isFetching&&filters.page>totalPages)setFilters(p=>({...p,page:totalPages}));
 const create=useCreateHoliday();const update=useUpdateHoliday();const remove=useDeleteHoliday();const saving=create.isPending||update.isPending;
 const [yearOpen,setYearOpen]=useState(false);const [mode,setMode]=useState<'create'|'edit'|'view'>('create');const [modalOpen,setModalOpen]=useState(false);
 const [selected,setSelected]=useState<Holiday|null>(null);const [form,setForm]=useState<HolidayFormData>(emptyForm);
 const [deleteHoliday,setDeleteHoliday]=useState<Holiday|null>(null);
 const [localErrors,setLocalErrors]=useState<Record<string,string>>({});
 const branchesQuery=useBranches({per_page:1000});
 const branchOptions=useMemo(()=>{const options=(branchesQuery.data?.data.data||[]).map(b=>({value:b.id,label:b.name}));if(selected?.branch&&!options.some(o=>o.value===form.branch_id)&&form.branch_id)options.push({value:form.branch_id,label:selected.branch.name});return options;},[branchesQuery.data,selected,form.branch_id]);
 function openHoliday(item:Holiday,nextMode:'view'|'edit'){
  setLocalErrors({});create.reset();update.reset();
  setSelected(item);setMode(nextMode);setForm({name:item.name,date:item.date.slice(0,10),is_optional:item.is_optional,applies_to_all_branches:item.applies_to_all_branches,branch_id:item.branch_id||item.branch?.uuid||item.branch?.id||'',holiday_type:item.holiday_type||'',year:String(item.year||Number(item.date.slice(0,4)))});setModalOpen(true);
 }
 function save(){
  if(saving||mode==='view')return;
  const name=form.name.trim(),invalid:Record<string,string>={};
  if(!name||name.length>100)invalid.name='Enter a holiday name of up to 100 characters.';
  const parsed=new Date(`${form.date}T12:00:00`);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(form.date)||Number.isNaN(parsed.getTime())||parsed.getFullYear()!==Number(form.date.slice(0,4))||parsed.getMonth()+1!==Number(form.date.slice(5,7))||parsed.getDate()!==Number(form.date.slice(8)))invalid.date='Select a valid holiday date.';
  else if(mode==='create'&&(parsed.getFullYear()<2000||parsed.getFullYear()>2100))invalid.date='Holiday year must be between 2000 and 2100.';
  if(!form.applies_to_all_branches&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(form.branch_id))invalid.branch_id='Select a branch when this holiday does not apply to all branches.';
  setLocalErrors(invalid);if(Object.keys(invalid).length)return;
  const payload={...form,name,year:form.date.slice(0,4)};
  if(mode==='create')create.mutate(payload,{onSuccess:()=>setModalOpen(false)});
  else if(selected)update.mutate({uuid:selected.uuid||selected.id,data:payload},{onSuccess:()=>setModalOpen(false)});
 }
 function setPage(value:number){setFilters(p=>({...p,page:value}));}
 const mutationError=create.error||update.error,serverErrors=parseApiError(mutationError).fieldErrors;
 const fieldError=(name:string)=>{const message=localErrors[name]||serverErrors[name]?.join(' ');return message?<p role="alert" className="text-xs text-destructive">{message}</p>:null;};
 return <ListingPage title="Holiday Calendar" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search holidays…">
 <p className="text-sm text-muted-foreground">Manage holiday dates, optional observances and company or branch coverage.</p>
 <section aria-label="Holiday directory" className="min-w-0 border border-border bg-background">
 <ListingToolbar filters={<Button variant="outline" size="icon" className={listingButton} aria-label="Refresh holidays" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className="size-3.5"/></Button>} actions={<><Button variant="outline" className={listingButton} onClick={()=>setYearOpen(true)}><CalendarDays className="size-3.5"/>Year calendar</Button><Button permission="holidays.manage" className={listingButton} onClick={()=>{setSelected(null);setLocalErrors({});create.reset();update.reset();setMode('create');setForm(emptyForm());setModalOpen(true);}}><Plus className="size-3.5"/>Create holiday</Button></>}/>
 {query.isError?<div className="p-5"><ApiErrorState error={query.error} onRetry={()=>void query.refetch()}/></div>:<ListingTable rows={holidays} rowKey={row=>row.uuid||row.id} loading={query.isPending?<AppLoader label="Loading holidays…"/>:undefined} empty="No holidays match your search." columns={[
 {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>(page-1)*(meta?.per_page??filters.per_page)+index+1},
 {key:'holiday',label:'Holiday',render:row=><button className="font-medium text-primary hover:underline" onClick={()=>openHoliday(row,'view')}>{row.name}</button>},
 {key:'date',label:'Date',className:'whitespace-nowrap',render:row=>new Date(`${row.date.slice(0,10)}T12:00:00`).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})},
 {key:'type',label:'Type',render:row=><Badge variant="outline" className="rounded-none border-border font-normal capitalize">{row.holiday_type||'Not specified'}</Badge>},
 {key:'observance',label:'Observance',render:row=><span className={`inline-block border px-2 py-1 text-xs ${row.is_optional?'border-brand-500/40 bg-brand-500/15 text-foreground':'border-primary/15 bg-primary/5 text-primary'}`}>{row.is_optional?'Optional':'Non-optional'}</span>},
 {key:'branch',label:'Branch coverage',render:row=>row.applies_to_all_branches?'All branches':row.branch?.name||'—'},
 {key:'actions',label:'Actions',className:'w-20 text-right',render:row=><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${row.name}`}><MoreVertical className="size-4"/></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="rounded-none font-sidebar [&_[role=menuitem]]:rounded-none"><DropdownMenuItem onClick={()=>openHoliday(row,'view')}><Eye className="size-3.5"/>View details</DropdownMenuItem><DropdownMenuItem permission="holidays.manage" onClick={()=>openHoliday(row,'edit')}><Pencil className="size-3.5"/>Edit</DropdownMenuItem><DropdownMenuItem permission="holidays.manage" className="text-destructive" onClick={()=>{remove.reset();setDeleteHoliday(row);}}><Trash2 className="size-3.5"/>Delete</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
 ]}/>}
 <ListingPagination page={page} pages={totalPages} total={meta?.total??0} count={holidays.length} size={meta?.per_page??filters.per_page} onPage={setPage} onSize={value=>setFilters(previous=>({...previous,per_page:value,page:1}))} disabled={query.isFetching||!!query.error||!meta}/>
 </section>
 <Dialog open={modalOpen} onOpenChange={value=>{if(!saving)setModalOpen(value);}}><DialogContent className="rounded-none font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[680px]"><DialogHeader className="shrink-0 border-b bg-muted/20 px-6 py-4"><DialogTitle>{mode==='create'?'Create holiday':mode==='edit'?'Edit holiday':'Holiday details'}</DialogTitle><DialogDescription>Define the date, observance and branches for this holiday.</DialogDescription></DialogHeader><form noValidate onSubmit={e=>{e.preventDefault();save();}} className="flex min-h-0 flex-col"><fieldset disabled={saving||mode==='view'} className="min-h-0 space-y-5 overflow-y-auto p-6"><section className="space-y-4"><h3 className="text-sm font-semibold text-primary">Holiday details</h3><div className="space-y-1.5"><Label htmlFor="holiday-name">Holiday name *</Label><Input id="holiday-name" aria-invalid={!!localErrors.name||!!serverErrors.name} required maxLength={100} placeholder="e.g. Independence Day" value={form.name} onChange={e=>setForm(p=>({...p,name:e.target.value}))} />{fieldError('name')}</div><div className="grid gap-4 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="holiday-date">Date *</Label><Input id="holiday-date" aria-invalid={!!localErrors.date||!!serverErrors.date} required type="date" min={mode==='create'?'2000-01-01':undefined} max={mode==='create'?'2100-12-31':undefined} value={form.date} onChange={e=>setForm(p=>({...p,date:e.target.value,year:e.target.value.slice(0,4)}))} />{fieldError('date')}</div><div className="space-y-1.5"><Label htmlFor="holiday-type">Holiday type</Label><SearchableSelect id="holiday-type" allowAll={mode==='create'} allLabel="Not specified" widthClass="w-full" value={form.holiday_type} options={holidayTypes} disabled={saving||mode==='view'} onChange={v=>setForm(p=>({...p,holiday_type:v as HolidayType|''}))} /></div></div><label htmlFor="holiday-optional" className="flex cursor-pointer items-center justify-between gap-3 rounded-none border border-border px-3 py-2.5"><span><span className="block text-sm font-medium text-foreground">Optional holiday</span><span className="text-xs text-muted-foreground">Mark this date as an optional observance.</span></span><Switch id="holiday-optional" checked={form.is_optional} onCheckedChange={v=>setForm(p=>({...p,is_optional:v===true}))} /></label></section><section className="space-y-4 border-t border-border pt-5"><h3 className="text-sm font-semibold text-primary">Branch coverage</h3><label htmlFor="holiday-all-branches" className="flex cursor-pointer items-center justify-between gap-3 rounded-none border border-border px-3 py-2.5"><span><span className="block text-sm font-medium text-foreground">All branches</span><span className="text-xs text-muted-foreground">Apply this holiday across the company.</span></span><Switch id="holiday-all-branches" checked={form.applies_to_all_branches} onCheckedChange={v=>setForm(p=>({...p,applies_to_all_branches:v===true}))} /></label>{!form.applies_to_all_branches&&<div className="space-y-1.5"><Label htmlFor="holiday-branch">Branch *</Label><SearchableSelect id="holiday-branch" allowAll={false} widthClass="w-full" value={form.branch_id} options={branchOptions} disabled={saving||mode==='view'||branchesQuery.isLoading} isLoading={branchesQuery.isLoading} placeholder="Select branch" onChange={v=>setForm(p=>({...p,branch_id:v}))} />{fieldError('branch_id')}{branchesQuery.error&&<ApiErrorState error={branchesQuery.error} onRetry={()=>void branchesQuery.refetch()} />}</div>}</section>{!!mutationError&&<ApiErrorState error={mutationError}/>}</fieldset><DialogFooter className="shrink-0 border-t bg-muted/20 px-6 py-4"><Button type="button" variant="outline" disabled={saving} onClick={()=>setModalOpen(false)}>{mode==='view'?'Close':'Cancel'}</Button>{mode!=='view'&&<Button type="submit" className="bg-primary text-primary-foreground hover:bg-primary/90" disabled={saving}>{saving?<AppLoader variant="inline" label="Saving…" className="text-white" />:mode==='create'?'Create holiday':'Save changes'}</Button>}</DialogFooter></form></DialogContent></Dialog>
 <AlertDialog open={!!deleteHoliday} onOpenChange={value=>{if(!value&&!remove.isPending)setDeleteHoliday(null);}}><AlertDialogContent className="rounded-none font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none"><AlertDialogHeader><AlertDialogTitle>Delete holiday?</AlertDialogTitle><AlertDialogDescription>Delete “{deleteHoliday?.name}” from your holiday calendar? This cannot be undone.</AlertDialogDescription></AlertDialogHeader>{!!remove.error&&<ApiErrorState error={remove.error}/>}<AlertDialogFooter><AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={remove.isPending} onClick={e=>{e.preventDefault();if(deleteHoliday)remove.mutate(deleteHoliday.uuid||deleteHoliday.id,{onSuccess:()=>{setDeleteHoliday(null);if(holidays.length===1&&page>1)setPage(page-1);}});}}>{remove.isPending?'Deleting…':'Delete holiday'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
 <HolidayYearModal open={yearOpen} onClose={()=>setYearOpen(false)} />
 </ListingPage>;
}
