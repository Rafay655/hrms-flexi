'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { 
  Plus, Eye, Pencil, X, MoreVertical, RefreshCw, CheckCircle2, XCircle, FileClock, SlidersHorizontal, ChevronDown, ListFilter
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ListingPage, ListingTable, ListingToolbar, ListingPagination, listingButton } from '@/components/shared/listing-ui';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import SearchableSelect from '@/components/ui/searchable-select';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { AppLoader } from '@/components/ui/app-loader';
import { ApiErrorState } from '@/components/ui/api-error-state';
import { useAppSelector } from '@/store/hooks';
import { attendanceTimelineService } from '@/services/attendance-timeline.service';
import { 
  myRegularizationsService as service, 
  correctionOptions, 
  type MyRegularization, 
  type RegularizationPayload 
} from '@/services/my-regularizations.service';
import { attendanceDate, attendanceTime } from '@/lib/attendance-timeline';
import { companyDate } from '@/lib/web-punch';
import { showApiError } from '@/lib/error-toast';

const typeLabel = (value: string) => correctionOptions.find(option => option.value === value)?.label ?? value.replaceAll('_', ' ');
const statusTone = (status: string) => status === 'approved' ? 'bg-emerald-50 text-emerald-700' : status === 'rejected' ? 'bg-rose-50 text-rose-700' : status === 'pending' ? 'bg-amber-50 text-amber-800' : 'bg-gray-100 text-gray-700';

// Helper to extract HH:mm from a datetime string
function extractTime(value: string | null | undefined) {
  if (!value) return '';
  const parts = value.split(' ');
  if (parts.length > 1) return parts[1].slice(0, 5);
  const tParts = value.split('T');
  if (tParts.length > 1) return tParts[1].slice(0, 5);
  return value.slice(0, 5);
}

export default function MyRegularizationsPage() {return <Suspense fallback={<AppLoader label="Loading regularizations…" />}><RegularizationsRoute /></Suspense>;}
function RegularizationsRoute() {
  const params=useSearchParams();const initialScope=params.get('scope')==='team'?'team':'my';
  const company = useAppSelector(state => state.auth.company);
  const user = useAppSelector(state => state.auth.user?.id);
  return <Directory key={`${company?.id}-${user}-${initialScope}`} initialScope={initialScope} company={company?.id} user={user} timeZone={company?.timezone || 'Asia/Karachi'} />;
}

function Directory({ company, user, timeZone, initialScope }: { initialScope:'my'|'team'; company?: string; user?: string; timeZone: string }) {
  const client = useQueryClient();
  
  // Tab State
  const [scope, setScope] = useState<'my' | 'team'>(initialScope);
  
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState('');
  const [correction, setCorrection] = useState('');
  const [page, setPage] = useState(1);
  
  useEffect(() => {
    const timer = setTimeout(() => { setDebouncedSearch(search.trim()); setPage(1); }, 350);
    return () => clearTimeout(timer);
  }, [search]);
  
  const [perPage, setPerPage] = useState(10);
  const [editor, setEditor] = useState<MyRegularization | 'new' | null>(null);
  const [detail, setDetail] = useState<MyRegularization | null>(null);
  
  // Cancel State (My tab)
  const [cancel, setCancel] = useState<MyRegularization | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  
  // Reject State (Team tab)
  const [rejectRow, setRejectRow] = useState<MyRegularization | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  
  // Query
  const key = ['time-sync', 'regularizations', scope, company, user];
  const list = useQuery({ 
    queryKey: [...key, page, perPage, debouncedSearch, status, correction], 
    queryFn: ({ signal }) => service.list(page, perPage, signal, { 
      search: debouncedSearch || undefined, 
      status: status || undefined, 
      correction_type: correction || undefined,
      scope: scope
    }), 
    retry: false 
  });
  
  const profile = useQuery({ 
    queryKey: ['time-sync', 'my-timeline', company, user, 'today'], 
    queryFn: ({ signal }) => attendanceTimelineService.today(signal), 
    retry: false 
  });
  
  // Mutations
  const cancelMutation = useMutation({ 
    mutationFn: service.cancel, 
    retry: false, 
    onError: (error) => showApiError(error), 
    onSuccess: response => {
      toast.success(response.message); 
      setCancel(null); 
      setCancelReason('');
      if ((list.data?.data.length ?? 0) === 1 && page > 1) setPage(page - 1);
      void client.invalidateQueries({ queryKey: ['time-sync'] });
    } 
  });

  const approveMutation = useMutation({
    mutationFn: service.approve,
    retry: false,
    onError: (error) => showApiError(error),
    onSuccess: response => {
      toast.success(response.message || 'Request approved successfully.');
      void client.invalidateQueries({ queryKey: ['time-sync'] });
    }
  });

  const rejectMutation = useMutation({
    mutationFn: service.reject,
    retry: false,
    onError: (error) => showApiError(error),
    onSuccess: response => {
      toast.success(response.message || 'Request rejected successfully.');
      setRejectRow(null);
      setRejectReason('');
      void client.invalidateQueries({ queryKey: ['time-sync'] });
    }
  });
  
  const rows = list.data?.data ?? [];
  const meta = list.data?.meta;
  const pages = Math.max(1, meta?.last_page ?? 1);
  return <ListingPage title="My Regularizations" search={search} onSearch={setSearch} searchPlaceholder="Search regularizations…">
    <p className="text-sm text-muted-foreground">Request attendance corrections and track their progress.</p>
    <div className="flex border-b border-border" role="group" aria-label="Regularization scope">{([{value:'my',label:'My Requests'},{value:'team',label:'Team Requests'}] as const).map(tab=><Button key={tab.value} variant="ghost" aria-pressed={scope===tab.value} className={listingButton + ` h-10 border-b-2 px-4 ${scope===tab.value?'border-primary bg-primary/5 text-primary':'border-transparent text-muted-foreground'}`} onClick={()=>{setScope(tab.value);setPage(1);}}>{tab.label}</Button>)}</div>
    {profile.isError && <ApiErrorState error={profile.error} onRetry={()=>void profile.refetch()}/>}
    <section className="min-w-0 overflow-hidden border border-border bg-background" aria-label="Attendance regularizations">
      <ListingToolbar filters={<>
        <Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton + ' bg-brand-500/30'}><SlidersHorizontal className="size-3.5"/>Filter{status||correction?' (active)':''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 space-y-4 rounded-none font-sidebar"><h2 className="text-sm font-semibold text-primary">Filter requests</h2>
          <div className="space-y-2"><Label>Status</Label><SearchableSelect icon={ListFilter} aria-label="Filter by status" allLabel="All statuses" value={status} onChange={value=>{setStatus(value);setPage(1);}} options={['pending','approved','rejected','escalated'].map(value=>({value,label:value.charAt(0).toUpperCase()+value.slice(1)}))} widthClass="w-full"/></div>
          <div className="space-y-2"><Label>Correction type</Label><SearchableSelect icon={FileClock} aria-label="Filter by correction type" allLabel="All correction types" value={correction} onChange={value=>{setCorrection(value);setPage(1);}} options={correctionOptions} widthClass="w-full"/></div>
          <Button variant="outline" className={listingButton} onClick={()=>{setSearch('');setDebouncedSearch('');setStatus('');setCorrection('');setPage(1);}}>Clear filters</Button>
        </PopoverContent></Popover>
        <Button variant="outline" size="icon" className={listingButton} aria-label="Refresh regularizations" disabled={list.isFetching} onClick={()=>void list.refetch()}><RefreshCw className="size-3.5"/></Button>
      </>} actions={<Button permission="regularization.create" className={listingButton} disabled={!profile.data?.data?.employee.uuid} onClick={()=>setEditor('new')}><Plus className="size-3.5"/>Create request</Button>}/>
      {list.isError?<div className="p-5"><ApiErrorState error={list.error} onRetry={()=>void list.refetch()}/></div>:<ListingTable rows={rows} rowKey={row=>row.id} loading={list.isPending?<AppLoader label="Loading regularizations…"/>:undefined} empty={search||status||correction?'No requests match your filters.':'No regularization requests yet.'} columns={[
        {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>(page-1)*perPage+index+1},
        ...(scope==='team'?[{key:'employee',label:'Employee',render:(row:MyRegularization)=><div><p className="font-medium">{row.employee?.name??'—'}</p><p className="text-xs text-muted-foreground">{row.employee?.employee_code??'—'}</p></div>}]:[]),
        {key:'date',label:'Attendance date',className:'whitespace-nowrap',render:row=>attendanceDate(row.attendance_date)},
        {key:'correction',label:'Correction',render:row=>typeLabel(row.correction_type)},
        {key:'times',label:'Requested times',className:'whitespace-nowrap tabular-nums',render:row=><div><p>In: {attendanceTime(row.requested_in,timeZone)}</p><p className="text-xs text-muted-foreground">Out: {attendanceTime(row.requested_out,timeZone)}</p></div>},
        {key:'reason',label:'Reason',render:row=><p className="max-w-60 truncate" title={row.reason}>{row.reason}</p>},
        {key:'status',label:'Status',render:row=><span title={row.status.replaceAll('_',' ')} className={'inline-block max-w-36 truncate whitespace-nowrap border px-2 py-1 text-xs capitalize '+statusTone(row.status)}>{row.status.replaceAll('_',' ')}</span>},
        {key:'actions',label:'Actions',className:'w-20 text-right',render:row=>(
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${row.attendance_date}`}>
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              <DropdownMenuItem onSelect={() => setDetail(row)}>
                                <Eye className="mr-2 h-4 w-4" />View details
                              </DropdownMenuItem>
                              
                              {/* "My" tab actions (Edit / Cancel) */}
                              {row.status === 'pending' && scope === 'my' && (
                                <>
                                  <DropdownMenuItem permission="regularization.edit" onSelect={() => setEditor(row)}>
                                    <Pencil className="mr-2 h-4 w-4" />Edit
                                  </DropdownMenuItem>
                                  <DropdownMenuItem className="text-destructive" onSelect={() => { setCancel(row); setCancelReason(''); }}>
                                    <X className="mr-2 h-4 w-4" />Cancel request
                                  </DropdownMenuItem>
                                </>
                              )}

                              {/* "Team" tab actions (Approve / Reject) */}
                              {row.status === 'pending' && scope === 'team' && (
                                <>
                                  <DropdownMenuItem permission="regularization.approve" onSelect={() => approveMutation.mutate(row.id)} disabled={approveMutation.isPending}>
                                    <CheckCircle2 className="mr-2 h-4 w-4 text-emerald-600" />Approve
                                  </DropdownMenuItem>
                                  <DropdownMenuItem permission="regularization.reject" className="text-destructive" onSelect={() => { setRejectRow(row); setRejectReason(''); }}>
                                    <XCircle className="mr-2 h-4 w-4" />Reject
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
        )}
      ]}/>}
      <ListingPagination page={meta?.current_page??page} pages={pages} total={meta?.total??0} count={rows.length} size={meta?.per_page??perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}} disabled={list.isFetching||!meta}/>
    </section>
    {/* Editor Modal (My Tab) */}
    {editor && (
      <RequestEditor 
        key={typeof editor === 'string' ? 'new' : editor.id} 
        row={editor === 'new' ? null : editor} 
        employeeId={profile.data?.data?.employee.uuid ?? ''} 
        timeZone={timeZone} 
        onClose={() => setEditor(null)} 
        onSaved={() => { setEditor(null); void client.invalidateQueries({ queryKey: ['time-sync'] }); }} 
      />
    )}

    {/* Detail Modal */}
    <Dialog open={Boolean(detail)} onOpenChange={open => { if (!open) setDetail(null); }}>
      <DialogContent className="rounded-none border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none [&_input]:rounded-none [&_textarea]:rounded-none max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-brand-900">Request details</DialogTitle>
          <DialogDescription>{detail ? attendanceDate(detail.attendance_date) : ''}</DialogDescription>
        </DialogHeader>
        {detail && (
          <div className="space-y-4 text-sm">
            {scope === 'team' && detail.employee && (
              <div className="rounded-none bg-primary/5 p-3">
                <p className="text-xs text-muted-foreground mb-1">Employee</p>
                <p className="font-semibold text-primary">{detail.employee.name}</p>
                <p className="text-xs text-primary">{detail.employee.employee_code}</p>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <span>{typeLabel(detail.correction_type)}</span>
              <span className={`rounded-none px-2 py-1 text-xs capitalize ${statusTone(detail.status)}`}>{detail.status}</span>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-none bg-gray-50 p-3">
              <div><p className="text-xs text-gray-500">Requested in</p><p className="mt-1">{detail.requested_in || '—'}</p></div>
              <div><p className="text-xs text-gray-500">Requested out</p><p className="mt-1">{detail.requested_out || '—'}</p></div>
            </div>
            <div><p className="mb-1 text-xs text-gray-500">Reason</p><p className="whitespace-pre-wrap break-words">{detail.reason}</p></div>
            {detail.supporting_doc_path && <div><p className="text-xs text-gray-500">Supporting document path</p><p className="mt-1 break-all">{detail.supporting_doc_path}</p></div>}
            {detail.decided_by_user && <p>Decision by {detail.decided_by_user.name}{detail.decided_at ? ` · ${detail.decided_at}` : ''}</p>}
            {detail.rejection_reason && <p className="rounded-none bg-rose-50 p-3 text-rose-800">{detail.rejection_reason}</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>

    {/* Cancel Modal (My Tab) */}
    <Dialog open={Boolean(cancel)} onOpenChange={open => { if (!open && !cancelMutation.isPending) setCancel(null); }}>
      <DialogContent className="rounded-none border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none [&_textarea]:rounded-none">
        <DialogHeader>
          <DialogTitle>Cancel request?</DialogTitle>
          <DialogDescription>This will remove your pending correction request for {cancel?.attendance_date}.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="cancel-reason">Cancellation reason (optional)</Label>
          <Textarea id="cancel-reason" maxLength={2000} value={cancelReason} onChange={event => setCancelReason(event.target.value)} disabled={cancelMutation.isPending} />
        </div>
        {cancelMutation.error&&<ApiErrorState error={cancelMutation.error}/>}
        <DialogFooter>
          <Button variant="outline" disabled={cancelMutation.isPending} onClick={() => setCancel(null)}>Keep request</Button>
          <Button className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={cancelMutation.isPending} onClick={() => cancel && cancelMutation.mutate({ id: cancel.id, reason: cancelReason })}>
            {cancelMutation.isPending ? <AppLoader variant="inline" label="Cancelling…" /> : 'Cancel request'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    {/* Reject Modal (Team Tab) */}
    <Dialog open={Boolean(rejectRow)} onOpenChange={open => { if (!open && !rejectMutation.isPending) setRejectRow(null); }}>
      <DialogContent className="rounded-none border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none [&_textarea]:rounded-none">
        <DialogHeader>
          <DialogTitle>Reject request?</DialogTitle>
          <DialogDescription>This will reject the correction request for {rejectRow?.attendance_date}.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="reject-reason">Rejection reason <span className="text-red-500">*</span></Label>
          <Textarea 
            id="reject-reason" 
            required 
            maxLength={2000} 
            value={rejectReason} 
            onChange={event => setRejectReason(event.target.value)} 
            disabled={rejectMutation.isPending} 
            placeholder="Explain why this request is being rejected..."
          />
        </div>
        {rejectMutation.error&&<ApiErrorState error={rejectMutation.error}/>}
        <DialogFooter>
          <Button variant="outline" disabled={rejectMutation.isPending} onClick={() => setRejectRow(null)}>Cancel</Button>
          <Button 
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90" 
            disabled={rejectMutation.isPending || !rejectReason.trim()} 
            onClick={() => rejectRow && rejectMutation.mutate({ id: rejectRow.id, reason: rejectReason })}
          >
            {rejectMutation.isPending ? <AppLoader variant="inline" label="Rejecting…" /> : 'Reject request'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </ListingPage>;
}

function RequestEditor({ row, employeeId, timeZone, onClose, onSaved }: { row: MyRegularization | null; employeeId: string; timeZone: string; onClose: () => void; onSaved: () => void }) {
  const company=useAppSelector(state=>state.auth.company?.id);
  const user=useAppSelector(state=>state.auth.user?.id);
  const [date, setDate] = useState(row?.attendance_date.slice(0, 10) ?? companyDate(timeZone));
  const [type, setType] = useState(row?.correction_type ?? 'add_in');
  
  const [requestedIn, setIn] = useState(extractTime(row?.requested_in));
  const [requestedOut, setOut] = useState(extractTime(row?.requested_out));
  
  const [reason, setReason] = useState(row?.reason ?? '');
  const [path, setPath] = useState(row?.supporting_doc_path ?? '');

  const needsIn = ['add_in', 'modify_in', 'full_replacement'].includes(type);
  const needsOut = ['add_out', 'modify_out', 'full_replacement'].includes(type);

  // Fetch the day snapshot when the date changes
  const { data: dayData, isLoading: isLoadingDay, error:dayError,refetch:refetchDay } = useQuery({
    queryKey: ['time-sync', 'attendance-day',company,user,date],
    queryFn: ({ signal }) => service.getAttendanceDay(date, signal),
    enabled: !!date,
  });

  const snapshot = dayData?.data;
  
  const mutation = useMutation({ 
    mutationFn: service.save, 
    retry: false, 
    onError: (error) => showApiError(error), 
    onSuccess: response => { toast.success(response.message); onSaved(); } 
  });
  
  function submit(event: React.FormEvent) {
    event.preventDefault();
    const id = row?.employee_id || employeeId;
    if (!id) { toast.error('Your employee profile is unavailable. Refresh and try again.'); return; }
    if (!reason.trim()) { toast.error('Please enter a reason.'); return; }
    
    // Validation: Compare HH:mm strings (e.g. "09:00" < "18:00")
    if (needsIn && needsOut && requestedOut < requestedIn) { 
      toast.error('Clock-out must be on or after clock-in.'); 
      return; 
    }
    
    // Helper to format time back to SQL datetime (YYYY-MM-DD HH:mm:ss)
    const sql = (timeValue: string) => {
      if (!timeValue) return null;
      const timeStr = timeValue.length === 5 ? `${timeValue}:00` : timeValue;
      return `${date} ${timeStr}`;
    };

    const payload: RegularizationPayload = { 
      employee_id: id, 
      attendance_date: date, 
      correction_type: type, 
      requested_in: needsIn ? sql(requestedIn) : null, 
      requested_out: needsOut ? sql(requestedOut) : null, 
      reason: reason.trim(), 
      supporting_doc_path: path.trim() || null 
    };
    mutation.mutate({ id: row?.id, payload });
  }
  
  return (
    <Dialog open onOpenChange={open => { if (!open && !mutation.isPending) onClose(); }}>
      <DialogContent className="rounded-none border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none [&_input]:rounded-none [&_textarea]:rounded-none max-h-[92vh] overflow-y-auto gap-0 p-0 sm:max-w-3xl">
        <DialogHeader className="space-y-0 border-b bg-muted/30 px-6 py-5 pr-14 text-left">
          <DialogTitle className="text-brand-900">{row ? 'Edit regularization' : 'New regularization'}</DialogTitle>
          <DialogDescription>Request a correction to attendance.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit}>
          <fieldset disabled={mutation.isPending} className="space-y-4 px-6 py-5">
            
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="request-date">Attendance date</Label>
                <Input id="request-date" type="date" required value={date} onChange={event => setDate(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="request-type">Correction type</Label>
                <select id="request-type" className="h-9 w-full rounded-md border border-gray-200 bg-white px-3 text-sm" value={type} onChange={event => setType(event.target.value)}>
                  {correctionOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </div>
            </div>

            {/* System Snapshot Info */}
            <div className="rounded-md border border-primary/15 bg-primary/5 p-3 text-sm text-primary">
              <p className="font-semibold mb-1">System Record for {date}</p>
              {isLoadingDay ? (
                <AppLoader variant="inline" label="Loading system times…"/>
              ) : dayError ? <ApiErrorState error={dayError} onRetry={()=>void refetchDay()}/> : snapshot?.found ? (
                <div className="flex gap-4">
                  <p><span className="text-muted-foreground">Clock In:</span> {extractTime(snapshot.first_in) || '—'}</p>
                  <p><span className="text-muted-foreground">Clock Out:</span> {extractTime(snapshot.last_out) || '—'}</p>
                </div>
              ) : (
                <p className="text-muted-foreground">No system record found for this date.</p>
              )}
            </div>
            
            <div className="grid gap-3 sm:grid-cols-2">
              {needsIn && (
                <div className="space-y-1.5">
                  <Label htmlFor="requested-in">Requested clock-in</Label>
                  <Input id="requested-in" type="time" required value={requestedIn} onChange={event => setIn(event.target.value)} />
                </div>
              )}
              {needsOut && (
                <div className="space-y-1.5">
                  <Label htmlFor="requested-out">Requested clock-out</Label>
                  <Input id="requested-out" type="time" required min={needsIn ? requestedIn : undefined} value={requestedOut} onChange={event => setOut(event.target.value)} />
                </div>
              )}
            </div>
            
            <p className="text-[11px] text-gray-500">Times are entered in {timeZone}. The date from above will be applied automatically.</p>
            
            <div className="space-y-1.5">
              <Label htmlFor="request-reason">Reason</Label>
              <Textarea id="request-reason" required maxLength={2000} rows={3} value={reason} onChange={event => setReason(event.target.value)} placeholder="Explain the attendance correction…" />
              <p className="text-right text-[10px] text-gray-400">{reason.length}/2000</p>
            </div>
            
            <div className="space-y-1.5">
              <Label htmlFor="request-document">Supporting document path (optional)</Label>
              <Input id="request-document" maxLength={500} value={path} onChange={event => setPath(event.target.value)} placeholder="Path of an already uploaded document" />
            </div>
          </fieldset>
          
          {mutation.error&&<div className="px-6 pb-4"><ApiErrorState error={mutation.error}/></div>}
          <DialogFooter className="border-t bg-muted/30 px-6 py-4">
            <Button type="button" variant="outline" disabled={mutation.isPending} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending} className="bg-primary text-white hover:bg-primary/90">
              {mutation.isPending ? <AppLoader variant="inline" label="Saving…" /> : row ? 'Save changes' : 'Submit request'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}