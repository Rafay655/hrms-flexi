'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAppSelector } from '@/store/hooks';
import { Eye,Check, X,RefreshCw,SlidersHorizontal,ChevronDown,ArrowUpDown,CheckCircle2 } from 'lucide-react';
import { ListingPage,ListingToolbar,ListingTable,ListingPagination,ListingActions,listingButton } from '@/components/shared/listing-ui';
import { Popover,PopoverTrigger,PopoverContent } from '@/components/ui/popover';
import SearchableSelect from '@/components/ui/searchable-select';
import { Modal } from '../../connect-central/access/permissions/permission-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RejectDisposalDialog } from '@/components/ams/AssetActionDialogs';
import { parseApiError, type ParsedApiError } from '@/lib/api-error';
import { formatDate,formatAmount } from '@/lib/ams-format';
import { urlNumber, urlText, useUrlSync } from '@/lib/ams-url';
import { AppLoader } from '@/components/ui/app-loader';
import { initialSort, nextSort, type SortState } from '@/lib/ams-sort';
import { useAmsCan } from '@/lib/ams-permissions';
import { amsService } from '@/services/ams.service';
import type { AmsDisposal } from '@/types/ams.types';

const STATUS_COLORS: Record<string, string> = {
  pending_approval: 'border-accent bg-accent/30 text-accent-foreground',
  approved: 'border-primary/15 bg-primary/5 text-primary',
  rejected: 'border-destructive/20 bg-destructive/5 text-destructive',
};

// The cross-asset approval work queue (design spec §7) — genuinely necessary,
// not a nice-to-have: an approver needs to discover pending disposal requests
// without hunting asset-by-asset. Gated ams.disposal.approve on the backend.
export default function DisposalsPage(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <Disposals key={`${user}:${company}`} scope={`${user}:${company}`}/>;}
function Disposals({scope}:{scope:string}) {
  const queryClient = useQueryClient();
  const [search,setSearch]=useState('');const [filterOpen,setFilterOpen]=useState(false);const [view,setView]=useState<AmsDisposal|null>(null);const [approveTarget,setApproveTarget]=useState<AmsDisposal|null>(null);const [approveError,setApproveError]=useState('');const [success,setSuccess]=useState('');
  const can = useAmsCan();
  const [statusFilter, setStatusFilter] = useState(() => { const s = urlText('status', 'pending_approval'); return ['pending_approval', 'approved', 'rejected'].includes(s) ? s : 'pending_approval'; });
  const [rejectTarget, setRejectTarget] = useState<AmsDisposal | null>(null);

  const [page, setPage] = useState(() => urlNumber('page', 1));
  const [perPage, setPerPage] = useState(() => urlNumber('per', 15, [10, 15, 20, 25, 30, 50, 100]));
  const [sort, setSort] = useState<SortState>(() => initialSort(['asset', 'method', 'effective', 'status']));
  useUrlSync({ status: statusFilter, sort, page, per: perPage }, { status: 'pending_approval', sort: '', page: 1, per: 15 });
  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['ams', 'disposals', 'queue', scope, statusFilter, sort, page, perPage],
    retry: false,
    queryFn: ({signal}) => amsService.getDisposalQueue({ status: statusFilter || undefined, sort: sort || undefined, page, per_page: perPage },signal),
    placeholderData: (prev) => prev,
  });
  const disposals = data?.data ?? [];
  const meta = data?.meta;
  // Approving/rejecting shrinks the queue: if that empties the current page, step back to the last real page.
  if (meta && meta.total > 0 && page > meta.last_page) setPage(meta.last_page);

  const invalidate = () => {void queryClient.invalidateQueries({queryKey:['ams','disposals']});void queryClient.invalidateQueries({queryKey:['ams','assets']});void queryClient.invalidateQueries({queryKey:['ams','dashboard']});};

  const approve = useMutation({
    mutationFn: (uuid: string) => amsService.approveDisposal(uuid),
    onSuccess: () => { setApproveTarget(null);setApproveError('');setSuccess('Disposal approved.'); invalidate(); },
    onError: (e: unknown) => setApproveError(parseApiError(e).message),
  });

  const [rejectError, setRejectError] = useState<ParsedApiError | null>(null);
  const reject = useMutation({
    mutationFn: (reason: string) => amsService.rejectDisposal(rejectTarget!.uuid, reason),
    onSuccess: () => { setSuccess('Disposal rejected.'); setRejectTarget(null); setRejectError(null); invalidate(); },
    onError: (e: unknown) => setRejectError(parseApiError(e)),   // stays in the open dialog, with the reason kept
  });

  const visible=disposals.filter(row=>[row.asset?.asset_tag,row.asset?.name,row.disposal_method,row.reason,row.remarks].some(value=>value?.toLowerCase().includes(search.trim().toLowerCase())));
  const parsed=isError?parseApiError(error):null;const busy=approve.isPending||reject.isPending;
  function heading(label:string,key:string){return <button aria-label={`Sort by ${label}`} className="inline-flex items-center gap-2 font-semibold" onClick={()=>{setSort(nextSort(sort,key));setPage(1);}}>{label}<ArrowUpDown className="size-3"/></button>;}
  function chooseApprove(row:AmsDisposal){setApproveError('');setApproveTarget(row);}
  function chooseReject(row:AmsDisposal){setRejectError(null);setRejectTarget(row);}
  return <ListingPage title="Disposal Approvals" search={search} onSearch={setSearch} searchPlaceholder="Search this page by asset or method…">
    <p className="text-[13px] text-muted-foreground">Review disposal requests and their supporting information before deciding.</p>
    <div className="overflow-hidden border border-border bg-background"><ListingToolbar filters={<><Popover open={filterOpen} onOpenChange={setFilterOpen}><PopoverTrigger asChild><Button variant="outline" className={`${listingButton} border-accent bg-accent text-accent-foreground`}><SlidersHorizontal className="size-3.5"/>Filter<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-sm font-semibold">Filter disposals</h2><label className="block text-xs font-medium">Status</label><SearchableSelect aria-label="Disposal status" widthClass="w-full" allowAll={false} value={statusFilter} options={[{value:'pending_approval',label:'Pending Approval'},{value:'approved',label:'Approved'},{value:'rejected',label:'Rejected'}]} onChange={value=>{setStatusFilter(value);setPage(1);setSearch('');}}/><Button variant="outline" className={listingButton} onClick={()=>{setStatusFilter('pending_approval');setSort('');setPage(1);setSearch('');}}>Reset filters</Button></PopoverContent></Popover><Button aria-label="Refresh disposals" size="icon" variant="ghost" className="size-8" disabled={isFetching} onClick={()=>refetch()}><RefreshCw className="size-3.5"/></Button><span className="text-xs text-muted-foreground">{statusFilter==='pending_approval'?'Pending approval':statusFilter==='approved'?'Approved':'Rejected'}</span>{isFetching&&!isLoading&&<AppLoader variant="inline" label="Updating…"/>}</>} actions={<span className="text-xs text-muted-foreground">{meta?.total??'—'} requests</span>}/>
    {search&&<p className="border-b border-border px-4 py-2 text-xs text-muted-foreground">Search applies to the current page.</p>}
    {parsed?<div role="alert" data-testid="queue-error" className="space-y-3 p-6 text-sm"><p className="text-destructive">{parsed.status===403?'The approval queue is for HR approvers. You can raise a disposal request from the asset page.':'Could not load the disposal queue.'}</p>{parsed.status!==403&&<p className="text-muted-foreground">{parsed.message}</p>}<Button variant="outline" className={listingButton} onClick={()=>refetch()}>Try again</Button></div>:<ListingTable rows={visible} rowKey={row=>row.uuid} loading={isLoading||(meta&&meta.total>0&&!disposals.length)?<div data-testid="queue-loading"><AppLoader label="Loading disposal requests…"/></div>:undefined} empty={<div data-testid="queue-empty">{search?'No requests match on this page.':statusFilter==='pending_approval'?'No disposal requests are waiting for approval.':`No ${statusFilter.replace('_',' ')} disposals.`}</div>} columns={[
    {key:'sr',label:'Sr.',className:'w-14',render:row=><span data-testid="serial-no">{((meta?.current_page??page)-1)*(meta?.per_page??perPage)+disposals.indexOf(row)+1}</span>},
    {key:'asset',label:heading('Asset','asset'),render:row=><button className="text-left font-medium hover:text-primary" onClick={()=>setView(row)}>{row.asset?`${row.asset.asset_tag} — ${row.asset.name}`:'—'}</button>},
    {key:'method',label:heading('Method','method'),render:row=><div className="capitalize">{row.disposal_method}{row.fir_number&&<span data-testid="disposal-fir" className="block text-xs normal-case text-muted-foreground">FIR: {row.fir_number}</span>}{!!row.supporting_docs?.length&&<span className="block text-xs normal-case text-muted-foreground">{row.supporting_docs.length} supporting document(s)</span>}{row.remarks&&<span title={row.remarks} className="block max-w-56 truncate text-xs normal-case text-muted-foreground">{row.remarks}</span>}</div>},
    {key:'effective',label:heading('Effective Date','effective'),render:row=>formatDate(row.disposed_at)},
    {key:'status',label:heading('Status','status'),render:row=><Badge className={`whitespace-nowrap rounded-none border shadow-none ${STATUS_COLORS[row.status]}`}>{row.status.replaceAll('_',' ')}</Badge>},
    {key:'actions',label:'Actions',className:'w-20',render:row=><ListingActions label={row.asset?.asset_tag??'disposal'} actions={[{label:'View details',icon:<Eye className="size-3.5"/>,onSelect:()=>setView(row)},...(row.status==='pending_approval'&&can.approveDisposal?[{label:'Approve',icon:<Check className="size-3.5"/>,disabled:busy,onSelect:()=>chooseApprove(row)},{label:'Reject',icon:<X className="size-3.5"/>,disabled:busy,onSelect:()=>chooseReject(row)}]:[])]}/>}
    ]}/>}
    <ListingPagination page={meta?.current_page??page} pages={Math.max(1,meta?.last_page??1)} total={meta?.total} count={disposals.length} size={meta?.per_page??perPage} onPage={value=>{setPage(value);setSearch('');}} onSize={value=>{setPerPage(value);setPage(1);setSearch('');}} disabled={isFetching||isError}/></div>
    {view&&<Modal title="Disposal request" description={view.asset?`${view.asset.asset_tag} — ${view.asset.name}`:'Request details'} onClose={()=>setView(null)} footer={<><Button variant="outline" onClick={()=>setView(null)}>Close</Button>{view.status==='pending_approval'&&can.approveDisposal&&<><Button variant="outline" onClick={()=>{chooseReject(view);setView(null);}}>Reject</Button><Button onClick={()=>{chooseApprove(view);setView(null);}}>Approve</Button></>}</>}><dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">{[['Method',view.disposal_method],['Status',view.status.replaceAll('_',' ')],['Effective date',formatDate(view.disposed_at)],['Book value (PKR)',formatAmount(view.book_value_at_disposal)],['Sale proceeds (PKR)',formatAmount(view.sale_proceeds)],['Gain / loss (PKR)',formatAmount(view.gain_or_loss)],['Reason',view.reason],['FIR number',view.fir_number],['Remarks',view.remarks],['Rejection reason',view.rejection_reason]].map(([label,value])=><div key={label} className="bg-primary/5 p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-2 break-words text-sm font-medium text-primary">{value||'—'}</dd></div>)}</dl>{!!view.supporting_docs?.length&&<div className="mt-4 space-y-2"><h3 className="text-sm font-medium">Supporting documents</h3>{view.supporting_docs.map(doc=><p key={doc.uuid} className="border border-border p-3 text-sm">{doc.title||doc.doc_type||'Document'}</p>)}</div>}</Modal>}
    {approveTarget&&<Modal title="Approve disposal?" description={approveTarget.asset?`${approveTarget.asset.asset_tag} — ${approveTarget.asset.name}`:'Disposal request'} busy={approve.isPending} onClose={()=>setApproveTarget(null)} footer={<><Button variant="outline" disabled={approve.isPending} onClick={()=>setApproveTarget(null)}>Cancel</Button><Button disabled={approve.isPending} onClick={()=>{if(!busy&&can.approveDisposal){setApproveError('');approve.mutate(approveTarget.uuid);}}}>{approve.isPending?'Approving…':'Approve disposal'}</Button></>}><p className="bg-accent/20 p-4 text-sm leading-6 text-muted-foreground">Approval applies this disposal request to the asset. Review the method, effective date and supporting information before confirming.</p>{approveError&&<p role="alert" className="mt-3 text-sm text-destructive">{approveError}</p>}</Modal>}
    {rejectTarget&&<RejectDisposalDialog assetLabel={`${rejectTarget.asset?.asset_tag??''} — ${rejectTarget.asset?.name??''}`} saving={reject.isPending} error={rejectError} onClose={()=>{if(!reject.isPending){setRejectTarget(null);setRejectError(null);}}} onSubmit={reason=>{if(!busy&&can.approveDisposal)reject.mutate(reason);}}/>}
    {success&&<Modal title="Decision recorded" description="The disposal queue has been updated." onClose={()=>setSuccess('')} footer={<Button onClick={()=>setSuccess('')}>Done</Button>}><div className="flex items-center gap-3 bg-primary/5 p-4 text-sm"><CheckCircle2 className="size-5 text-primary"/>{success}</div></Modal>}
  </ListingPage>;
}
