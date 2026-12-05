"use client";
import {useState} from 'react';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {usePermissions} from '@/hooks/use-permissions';
import {useAppSelector} from '@/store/hooks';
import {essProfileService as service} from '@/services/ess-profile.service';
import {Modal,Status} from '@/components/shared/directory-ui';
import {Button} from '@/components/ui/button';
import {Textarea} from '@/components/ui/textarea';
import {Label} from '@/components/ui/label';
import {AppLoader} from '@/components/ui/app-loader';
import {ApiErrorState} from '@/components/ui/api-error-state';
import {parseApiError} from '@/lib/api-error';
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,ListingActions,listingButton,type ListingColumn} from '@/components/shared/listing-ui';
import {Popover,PopoverTrigger,PopoverContent} from '@/components/ui/popover';
import SearchableSelect from '@/components/ui/searchable-select';
import {SlidersHorizontal,ChevronDown,RefreshCw,Check,X} from 'lucide-react';
import type {EssRequest} from '@/types/ess-profile';
export default function ReviewPage(){const {can}=usePermissions();const company=useAppSelector(state=>state.auth.company?.id);const user=useAppSelector(state=>state.auth.user?.id);return can('employees.edit')?<Queue key={`${company}-${user}`} company={company} user={user}/>:<p role="alert">You do not have permission to review profile changes.</p>;}
function Queue({company,user}:{company?:string;user?:string}){
 const client=useQueryClient();const [search,setSearch]=useState('');const [size,setSize]=useState(20);const [page,setPage]=useState(1);const [status,setStatus]=useState('pending');const [selected,setSelected]=useState<{row:EssRequest;decision:'approved'|'rejected'}|null>(null);
 const list=useQuery({queryKey:['profile-change-review',company,user,page,size,status],queryFn:({signal})=>service.review({page,per_page:size,status:status||undefined},signal),retry:false,gcTime:0});const meta=list.data?.meta;
 async function refresh(){await client.invalidateQueries({queryKey:['profile-change-review',company,user]});await client.invalidateQueries({queryKey:['ess-profile',company,user]});}
 const rows=list.data?.rows??[];
 const term=search.trim().toLowerCase();
 const visible=rows.filter(row=>[row.employee?.name,row.employee?.employee_code,row.field_label,row.previous_display_value,row.requested_display_value].join(' ').toLowerCase().includes(term));
 const columns:ListingColumn<EssRequest>[]=[
 {key:'sr',label:'SR',render:(_,index)=>(page-1)*size+rows.indexOf(visible[index])+1},
 {key:'employee',label:'Employee',render:row=><div className="min-w-40"><p className="font-medium text-brand-900">{row.employee?.name||'Employee'}</p><p className="mt-1 text-xs text-gray-500">{row.employee?.employee_code||'—'}</p></div>},
 {key:'field',label:'Field',render:row=>row.field_label},
 {key:'previous',label:'Previous value',render:row=><span className="block max-w-64 truncate" title={row.previous_display_value??undefined}>{row.previous_display_value??'Not provided'}</span>},
 {key:'requested',label:'Requested value',render:row=><span className="block max-w-64 truncate" title={row.requested_display_value??undefined}>{row.requested_display_value??'Not provided'}</span>},
 {key:'status',label:'Status',render:row=><Status value={row.status}/>},
 {key:'actions',label:'Actions',className:'w-20 text-center',render:row=>row.status==='pending'?<ListingActions label={row.field_label} actions={[{label:'Approve',icon:<Check className="size-4"/>,onSelect:()=>setSelected({row,decision:'approved'})},{label:'Reject',icon:<X className="size-4"/>,onSelect:()=>setSelected({row,decision:'rejected'})}]}/>:<span className="text-gray-400">—</span>},
 ];
 return <ListingPage title="Profile Change Requests" search={search} onSearch={setSearch} searchPlaceholder="Search this page…"><div className="border border-gray-200 bg-white"><ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton}><SlidersHorizontal className="size-3.5"/>Filter<ChevronDown className="size-3"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-[13px] font-semibold">Filter requests</h2><div className="space-y-1.5"><label className="block text-xs">Status</label><SearchableSelect aria-label="Review status" widthClass="w-full" value={status} onChange={value=>{setStatus(value);setPage(1);}} allowAll={false} options={['pending','approved','rejected','cancelled'].map(value=>({value,label:value.charAt(0).toUpperCase()+value.slice(1)}))}/></div><Button variant="outline" className={listingButton} onClick={()=>{setStatus('pending');setPage(1);}}>Reset filters</Button></PopoverContent></Popover><Button aria-label="Refresh requests" variant="ghost" size="icon" className="size-8 rounded-none" disabled={list.isFetching} onClick={()=>void list.refetch()}><RefreshCw className={`size-3.5 ${list.isFetching?'animate-spin':''}`}/></Button></>} actions={<span className="text-xs text-gray-500">Search applies to this page</span>}/>
 {list.error&&<ApiErrorState error={list.error} onRetry={()=>void list.refetch()}/>}
 <ListingTable columns={columns} rows={list.error?[]:visible} rowKey={row=>row.uuid} empty="No profile change requests match your filters." loading={list.isPending||list.isFetching?<AppLoader label="Loading profile change requests…"/>:undefined}/>
 <ListingPagination page={meta?.current_page??page} pages={meta?.last_page??1} total={meta?.total} count={rows.length} size={size} onPage={value=>{setPage(value);setSearch('');}} onSize={value=>{setSize(value);setPage(1);setSearch('');}} disabled={list.isFetching||Boolean(list.error)}/></div>
 {selected&&<Decision row={selected.row} decision={selected.decision} onClose={()=>setSelected(null)} onRefresh={refresh}/>}</ListingPage>;

}
function Decision({row,decision,onClose,onRefresh}:{row:EssRequest;decision:'approved'|'rejected';onClose:()=>void;onRefresh:()=>Promise<void>}){const [note,setNote]=useState('');const [conflict,setConflict]=useState(false);const mutation=useMutation({mutationFn:()=>service.decide(row.uuid,{decision,decision_note:note.trim()}),retry:false,onSuccess:async()=>{await onRefresh();toast.success('Decision saved');onClose();},onError:async(error)=>{if(parseApiError(error).status===409){setConflict(true);await onRefresh();}}});const parsed=mutation.error?parseApiError(mutation.error):null;return <Modal title={decision==='approved'?'Approve profile change?':'Reject profile change?'} description={row.field_label} onClose={onClose} busy={mutation.isPending} footer={<><Button variant="outline" onClick={onClose} disabled={mutation.isPending}>Cancel</Button><Button disabled={mutation.isPending||conflict} onClick={()=>{if(!mutation.isPending)mutation.mutate();}}>Confirm decision</Button></>}><div className="space-y-4 font-sidebar"><p className="text-sm font-medium text-brand-900">{row.employee?.name||'Employee'} <span className="text-xs font-normal text-gray-500">{row.employee?.employee_code}</span></p><div className="grid gap-3 sm:grid-cols-2"><div className="border border-gray-200 bg-gray-50 p-3"><p className="mb-1 text-xs text-gray-500">Previous value</p><p className="break-words text-sm">{row.previous_display_value??'Not provided'}</p></div><div className="border border-brand-200 bg-brand-100/30 p-3"><p className="mb-1 text-xs text-gray-500">Requested value</p><p className="break-words text-sm">{row.requested_display_value??'Not provided'}</p></div></div><div><p className="mb-1 text-xs text-gray-500">Employee reason</p><p className="break-words text-sm leading-6 text-brand-900">{row.reason}</p></div></div><Label htmlFor="profile-decision-note">Decision note</Label><Textarea className="rounded-none font-sidebar text-sm" id="profile-decision-note" value={note} onChange={event=>setNote(event.target.value)} disabled={mutation.isPending} aria-invalid={!!parsed?.fieldErrors.decision_note}/>{parsed&&<p role="alert" className="text-xs text-rose-600">{parsed.fieldErrors.decision_note?.join(' ')||parsed.message}</p>}{conflict&&<p className="text-xs text-amber-700">The queue was refreshed. Reconcile the changed record before making another decision.</p>}</Modal>;}
