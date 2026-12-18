"use client";
import {useRef,useState} from 'react';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {usePermissions} from '@/hooks/use-permissions';
import {useModuleScope} from '@/hooks/use-module-visibility';
import {essProfileService as service} from '@/services/ess-profile.service';
import {Status} from '@/components/shared/directory-ui';
import {Modal} from '../../connect-central/access/permissions/permission-dialog';
import {Checkbox} from '@/components/ui/checkbox';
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
import type {ProfileReviewRequest as EssRequest,ProfileDecision} from '@/types/ess-profile';
export default function ReviewPage(){const {can}=usePermissions();const {company,user,scope}=useModuleScope();return can('employees.edit')?<Queue key={scope} company={company} user={user?.id}/>:<p role="alert">You do not have permission to review profile changes.</p>;}
function Queue({company,user}:{company?:string;user?:string}){
 const client=useQueryClient();const [search,setSearch]=useState('');const [size,setSize]=useState(20);const [page,setPage]=useState(1);const [status,setStatus]=useState('pending');const [selected,setSelected]=useState<{row:EssRequest;decision:'approved'|'rejected'}|null>(null);
 const list=useQuery({queryKey:['profile-change-review',company,user,page,size,status],queryFn:({signal})=>service.review({page,per_page:size,status:status||undefined},signal),retry:false,gcTime:0});const meta=list.data?.meta;
 async function refresh(){await client.invalidateQueries({queryKey:['profile-change-review',company,user]});await client.invalidateQueries({queryKey:['ess-profile',company,user]});}
 const [history,setHistory]=useState<EssRequest|null>(null);
 async function reloadRequest(uuid:string) {
   const result=await list.refetch({throwOnError:true});
   return result.data?.rows.find(row=>row.uuid===uuid) ?? null;
 }
 const rows=list.data?.rows??[];
 const term=search.trim().toLowerCase();
 const visible=rows.filter(row=>[row.employee?.name,row.employee?.employee_code,row.field_label,row.previous_display_value,row.current_display_value,row.requested_display_value].join(' ').toLowerCase().includes(term));
 const columns:ListingColumn<EssRequest>[]=[
 {key:'sr',label:'SR',render:(_,index)=>(page-1)*size+rows.indexOf(visible[index])+1},
 {key:'employee',label:'Employee',render:row=><div className="min-w-40"><p className="font-medium text-brand-900">{row.employee?.name||'Employee'}</p><p className="mt-1 text-xs text-gray-500">{row.employee?.employee_code||'—'}</p></div>},
 {key:'field',label:'Field',render:row=>row.field_label},
 {key:'previous',label:'Previous value',render:row=><span className="block max-w-64 truncate" title={row.previous_display_value??undefined}>{row.previous_display_value??'Not provided'}</span>},
 {key:'requested',label:'Requested value',render:row=><span className="block max-w-64 truncate" title={row.requested_display_value??undefined}>{row.requested_display_value??'Not provided'}</span>},
 {key:'status',label:'Status',render:row=><div className="space-y-1"><Status value={row.status}/>{row.status==='pending'&&row.requires_reconciliation&&<p className="text-xs text-muted-foreground">Needs reconciliation</p>}</div>},
 {key:'actions',label:'Actions',className:'w-20 text-center',render:row=>row.status==='pending'?<ListingActions label={row.field_label} actions={[{label:row.requires_reconciliation?'Reconcile & Approve':'Approve',icon:<Check className="size-4"/>,onSelect:()=>setSelected({row,decision:'approved'})},{label:'Reject',icon:<X className="size-4"/>,onSelect:()=>setSelected({row,decision:'rejected'})}]}/>:row.status==='approved'?<ListingActions label={row.field_label} actions={[{label:'View approval history',onSelect:()=>setHistory(row)}]}/>:<span className="text-gray-400">—</span>},
 ];
 return <ListingPage title="Profile Change Requests" search={search} onSearch={setSearch} searchPlaceholder="Search this page…"><div className="border border-gray-200 bg-white"><ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton}><SlidersHorizontal className="size-3.5"/>Filter<ChevronDown className="size-3"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-[13px] font-semibold">Filter requests</h2><div className="space-y-1.5"><label className="block text-xs">Status</label><SearchableSelect aria-label="Review status" widthClass="w-full" value={status} onChange={value=>{setStatus(value);setPage(1);}} allowAll={false} options={['pending','approved','rejected','cancelled'].map(value=>({value,label:value.charAt(0).toUpperCase()+value.slice(1)}))}/></div><Button variant="outline" className={listingButton} onClick={()=>{setStatus('pending');setPage(1);}}>Reset filters</Button></PopoverContent></Popover><Button aria-label="Refresh requests" variant="ghost" size="icon" className="size-8 rounded-none" disabled={list.isFetching} onClick={()=>void list.refetch()}><RefreshCw className={`size-3.5 ${list.isFetching?'animate-spin':''}`}/></Button></>} actions={<span className="text-xs text-gray-500">Search applies to this page</span>}/>
 {list.error&&<ApiErrorState error={list.error} onRetry={()=>void list.refetch()}/>}
 <ListingTable columns={columns} rows={list.error?[]:visible} rowKey={row=>row.uuid} empty="No profile change requests match your filters." loading={list.isPending||list.isFetching?<AppLoader label="Loading profile change requests…"/>:undefined}/>
 <ListingPagination page={meta?.current_page??page} pages={meta?.last_page??1} total={meta?.total} count={rows.length} size={size} onPage={value=>{setPage(value);setSearch('');}} onSize={value=>{setSize(value);setPage(1);setSearch('');}} disabled={list.isFetching||Boolean(list.error)}/></div>
 {selected&&<Decision row={selected.row} decision={selected.decision} onClose={()=>setSelected(null)} onRefresh={refresh} reloadRequest={reloadRequest}/>}
 {history&&<ApprovalHistory row={history} onClose={()=>setHistory(null)}/>}
 </ListingPage>;

}
function Decision({row,decision,onClose,onRefresh,reloadRequest}:{
  row:EssRequest;
  decision:'approved'|'rejected';
  onClose:()=>void;
  onRefresh:()=>Promise<void>;
  reloadRequest:(uuid:string)=>Promise<EssRequest|null>;
}) {
  const [reviewed,setReviewed]=useState(row);
  const [note,setNote]=useState('');
  const [confirmed,setConfirmed]=useState(false);
  const [refreshing,setRefreshing]=useState(false);
  const [conflict,setConflict]=useState<'review'|'retry'|'unavailable'|null>(null);
  const lock=useRef(false);
  const reconcile=decision==='approved'&&reviewed.requires_reconciliation===true;
  const action=reconcile?'Reconcile & Approve':decision==='approved'?'Approve':'Reject';

  async function refreshConflict() {
    setConfirmed(false);
    setRefreshing(true);
    try {
      const latest=await reloadRequest(row.uuid);
      if (!latest || latest.status!=='pending') {
        setConflict('unavailable');
        return;
      }
      setReviewed(latest);
      setConflict('review');
    } catch {
      setConflict('retry');
    } finally {
      setRefreshing(false);
    }
  }

  const mutation=useMutation({
    mutationFn:(payload:ProfileDecision)=>service.decide(row.uuid,payload),
    retry:false,
    onSuccess:async()=>{
      await onRefresh();
      toast.success('Decision saved');
      onClose();
    },
    onError:async(error)=>{
      if (parseApiError(error).status===409) await refreshConflict();
    },
    onSettled:()=>{lock.current=false;},
  });
  const parsed=mutation.error?parseApiError(mutation.error):null;
  const busy=mutation.isPending||refreshing;
  const missingCurrent=reconcile&&reviewed.current_display_value===undefined;
  const blocked=busy||missingCurrent||conflict==='retry'||conflict==='unavailable'||parsed?.status===403
    || ((reconcile||conflict==='review')&&!confirmed)||(reconcile&&!note.trim());

  function submit() {
    if (blocked||lock.current) return;
    let payload:ProfileDecision={decision,decision_note:note.trim()};
    if (reconcile) {
      if (reviewed.current_display_value===undefined) return;
      payload={
        decision:'approved',
        reconcile:true,
        expected_current_value:reviewed.current_display_value,
        decision_note:note.trim(),
      };
    }
    lock.current=true;
    mutation.mutate(payload);
  }

  return <Modal title={action+' profile change?'} description={reviewed.field_label} busy={busy} onClose={onClose}
    footer={<>
      <Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
      <Button disabled={blocked} variant={decision==='rejected'?'destructive':'default'} onClick={submit}>{busy?'Please wait…':action}</Button>
    </>}>
    <p className="text-sm font-medium text-primary">{reviewed.employee?.name||'Employee'} <span className="text-xs font-normal text-muted-foreground">{reviewed.employee?.employee_code}</span></p>
    <div className={reconcile||conflict==='review'?'grid gap-3 sm:grid-cols-3':'grid gap-3 sm:grid-cols-2'}>
      <ReviewValue label="Original value" value={reviewed.previous_display_value}/>
      {(reconcile||conflict==='review')&&<ReviewValue label="Current profile value" value={reviewed.current_display_value}/>}
      <ReviewValue label="Requested value" value={reviewed.requested_display_value}/>
    </div>
    <ReviewValue label="Employee reason" value={reviewed.reason}/>
    <div className="space-y-2">
      <Label htmlFor="profile-decision-note">Decision note {reconcile?'(required)':'(optional)'}</Label>
      <Textarea id="profile-decision-note" className="rounded-none" value={note} disabled={busy}
        aria-invalid={!!parsed?.fieldErrors.decision_note}
        onChange={event=>setNote(event.target.value)}/>
    </div>
    {(reconcile||conflict==='review')&&<label className="flex items-start gap-3 border border-border bg-muted/25 p-3 text-sm">
      <Checkbox checked={confirmed} disabled={busy||missingCurrent||conflict==='unavailable'||conflict==='retry'} onCheckedChange={value=>setConfirmed(value===true)}/>
      <span>I reviewed the displayed values and confirm this decision.</span>
    </label>}
    {refreshing&&<p role="status" className="text-sm text-muted-foreground">Loading the latest request…</p>}
    {missingCurrent&&<p role="alert" className="text-sm text-destructive">The current value is missing from the response. Refresh the request before approving.</p>}
    {conflict==='review'&&<p role="status" className="border border-brand-500/40 bg-brand-500/10 p-3 text-sm">The request changed. Review the refreshed values and confirm again.</p>}
    {conflict==='unavailable'&&<p role="alert" className="text-sm text-destructive">This request is no longer on the current pending page. Close this dialog and check the refreshed queue.</p>}
    {(conflict==='retry'||missingCurrent)&&<Button variant="outline" disabled={busy} onClick={()=>void refreshConflict()}>Refresh request</Button>}
    {conflict==='retry'&&<p role="alert" className="text-sm text-destructive">Could not refresh the request. Try refreshing again.</p>}
    {parsed&&parsed.status!==409&&<div role="alert" className="text-sm text-destructive">
      <p>{parsed.status===403?'You cannot decide this request. Check your review permissions and whether this is your own request.':parsed.message}</p>
      {Object.entries(parsed.fieldErrors).map(([field,messages])=><p key={field}>{messages.join(' ')}</p>)}
    </div>}
  </Modal>;
}

function ReviewValue({label,value}:{label:string;value?:string|null}) {
  return <div className="min-w-0 border border-border bg-muted/20 p-3">
    <p className="mb-1 text-xs text-muted-foreground">{label}</p>
    <p className="whitespace-pre-wrap break-words text-sm">{value === null || value === undefined || value === '' ? 'Not provided' : value}</p>
  </div>;
}

function ApprovalHistory({row,onClose}:{row:EssRequest;onClose:()=>void}) {
  const history=row.approval_history;
  return <Modal title="Approval history" description={row.field_label} onClose={onClose}
    footer={<Button variant="outline" onClick={onClose}>Close</Button>}>
    {history ? <>
      <p className="text-sm font-medium text-primary">{history.reconciled?'Reconciled approval':'Approval'}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <ReviewValue label="Original submitted value" value={history.previous_value}/>
        <ReviewValue label="Actual value before approval" value={history.applied_previous_value}/>
        <ReviewValue label="Applied value" value={history.applied_value}/>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <ReviewValue label="Reviewer ID" value={String(history.decided_by)}/>
        <ReviewValue label="Decision time" value={history.decided_at}/>
      </div>
      <ReviewValue label="Decision note" value={history.decision_note}/>
    </> : <>
      <p className="text-sm text-muted-foreground">Saved approval history is unavailable for this older request.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <ReviewValue label="Original submitted value" value={row.previous_display_value}/>
        <ReviewValue label="Requested value" value={row.requested_display_value}/>
      </div>
      <ReviewValue label="Decision time" value={row.decided_at}/>
      <ReviewValue label="Decision note" value={row.decision_note}/>
    </>}
  </Modal>;
}
