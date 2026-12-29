'use client';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Eye, Plus, RefreshCw, MoreVertical, Pencil, Trash2, SlidersHorizontal, ChevronDown, ListFilter } from 'lucide-react';
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,listingButton} from '@/components/shared/listing-ui';
import {Popover,PopoverTrigger,PopoverContent} from '@/components/ui/popover';
import {Label} from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import SearchableSelect from '@/components/ui/searchable-select';
import { AppLoader } from '@/components/ui/app-loader';
import { ApiErrorState } from '@/components/ui/api-error-state';
import { shiftService as service } from '@/services/shift.service';
import type { Shift } from '@/types/shift';
import { useAppSelector } from '@/store/hooks';
import { showApiError } from '@/lib/error-toast';
import { ShiftFormModal, ShiftDetailsModal } from './components/shift-form-modal';


export default function ShiftTemplatesPage() {
  const company = useAppSelector(state => state.auth.company?.id);
  const user=useAppSelector(state=>state.auth.user?.id);
  return <ShiftDirectory key={`${company}-${user}`} company={company} user={user}/>;
}
function ShiftDirectory({ company,user }: { company?: string;user?:string }) {
  const [page, setPage] = useState(1), [perPage, setPerPage] = useState(10);
  const [status,setStatus]=useState('');
  const [search, setSearch] = useState(''), [term, setTerm] = useState('');
  const [view, setView] = useState<string | null>(null);
  const [editor, setEditor] = useState<string | null>(null);
  const [remove, setRemove] = useState<Shift | null>(null);
  useEffect(() => { const timer = setTimeout(() => { setTerm(search.trim()); setPage(1); }, 350); return () => clearTimeout(timer); }, [search]);
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['shifts', company,user, 'list', page, perPage, term,status], queryFn: ({signal}) => service.getAll({ page, per_page: perPage, search: term || undefined,is_active:status===''?undefined:Number(status) },signal), retry: false });
  const deletion = useMutation({ mutationFn: service.delete, retry: false, onError: error => showApiError(error), onSuccess: () => { toast.success('Shift deleted successfully'); setRemove(null); if (rows.length === 1 && page > 1) setPage(page - 1); void client.invalidateQueries({ queryKey: ['shifts'] }); } });
  const rows = query.data?.data.data ?? [], meta = query.data?.data.meta;
  const pages = Math.max(1, meta?.last_page ?? 1), total = meta?.total ?? 0;
  const busy = !meta || query.isFetching || search.trim() !== term;
  return <ListingPage title="Shift Templates" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search shift templates…">
    <p className="text-sm text-muted-foreground">Manage shift schedules, working days and attendance rules.</p>
    <section aria-label="Shift templates" className="min-w-0 overflow-hidden border border-border bg-background">
      <ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton+' bg-brand-500/30'}><SlidersHorizontal className="size-3.5"/>Filter{status?' (1)':''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-72 space-y-4 rounded-none font-sidebar"><h2 className="text-sm font-semibold text-primary">Filter templates</h2><div className="space-y-2"><Label htmlFor="shift-status">Status</Label><SearchableSelect id="shift-status" icon={ListFilter} widthClass="w-full" allLabel="All statuses" value={status} options={[{value:'1',label:'Active'},{value:'0',label:'Inactive'}]} onChange={value=>{setStatus(value);setPage(1);}}/></div><Button variant="outline" className={listingButton} onClick={()=>{setStatus('');setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button variant="outline" size="icon" className={listingButton} aria-label="Refresh shift templates" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw className="size-3.5"/></Button></>} actions={<Button permission="shift.create" className={listingButton} onClick={()=>setEditor('new')}><Plus className="size-3.5"/>Create template</Button>}/>
      {query.isError?<div className="p-5"><ApiErrorState error={query.error} onRetry={()=>void query.refetch()}/></div>:<ListingTable rows={rows} rowKey={shift=>shift.id} loading={query.isPending?<AppLoader label="Loading shift templates…"/>:undefined} empty={term||status?'No templates match your search or filters.':'No shift templates yet.'} columns={[
        {key:'sr',label:'Sr.',className:'w-14',render:(_shift,index)=>(page-1)*perPage+index+1},
        {key:'name',label:'Shift',render:shift=><div><button type="button" className="max-w-60 truncate text-left font-medium text-primary hover:underline" title={shift.name} onClick={()=>setView(shift.id)}>{shift.name}</button><p className="text-xs text-muted-foreground">{shift.code}</p></div>},
        {key:'type',label:'Type',className:'capitalize',render:shift=>shift.shift_type},
        {key:'schedule',label:'Schedule',className:'whitespace-nowrap tabular-nums',render:shift=><div><p>{shift.start_time?.slice(0,5)??'—'} – {shift.end_time?.slice(0,5)??'—'}</p><p className="text-xs text-muted-foreground">{shift.break_windows?.length??0} break windows{shift.is_night_shift?' · Night shift':''}</p></div>},
        {key:'days',label:'Working days',className:'capitalize',render:shift=>shift.working_days.map(day=>day.slice(0,3)).join(', ')||'Not configured'},
        {key:'status',label:'Status',className:'w-28',render:shift=><span className={'inline-block whitespace-nowrap border px-2 py-1 text-xs '+(shift.is_active?'border-primary/15 bg-primary/5 text-primary':'border-destructive/20 bg-destructive/5 text-destructive')}>{shift.is_active?'Active':'Inactive'}</span>},
        {key:'actions',label:'Actions',className:'w-20 text-right',render:shift=>(
<DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${shift.name}`}><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-44 rounded-none font-sidebar [&_[role=menuitem]]:rounded-none"><DropdownMenuItem onSelect={() => setView(shift.id)}><Eye className="mr-2 h-4 w-4" />View details</DropdownMenuItem><DropdownMenuItem permission="shift.edit" onSelect={() => setEditor(shift.id)}><Pencil className="mr-2 h-4 w-4" />Edit</DropdownMenuItem><DropdownMenuItem permission="shift.delete" className="text-destructive" onSelect={() => setRemove(shift)}><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
        )}
      ]}/>}
      <ListingPagination page={meta?.current_page??page} pages={pages} total={total} count={rows.length} size={meta?.per_page??perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}} disabled={busy}/>
    </section>
{view && <ShiftDetailsModal uuid={view} onClose={() => setView(null)} />}{editor && <ShiftFormModal uuid={editor === 'new' ? undefined : editor} onClose={() => setEditor(null)} />}<Dialog open={Boolean(remove)} onOpenChange={open => { if (!open && !deletion.isPending) setRemove(null); }}><DialogContent className="rounded-none border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none"><DialogHeader><DialogTitle>Delete shift template?</DialogTitle><DialogDescription>Delete “{remove?.name}”? This action cannot be undone.</DialogDescription></DialogHeader>{deletion.error&&<ApiErrorState error={deletion.error}/>}<DialogFooter><Button variant="outline" disabled={deletion.isPending} onClick={() => setRemove(null)}>Cancel</Button><Button className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={deletion.isPending} onClick={() => remove && deletion.mutate(remove.id)}>{deletion.isPending ? <AppLoader variant="inline" label="Deleting…" /> : 'Delete shift'}</Button></DialogFooter></DialogContent></Dialog></ListingPage>;
}
