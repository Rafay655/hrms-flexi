'use client';
import {AssignmentCreateForm} from '@/components/ams/AssignmentCreateForm';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useAppSelector } from '@/store/hooks';
import { ListingPage, ListingToolbar, ListingTable, ListingPagination, ListingActions, listingButton } from '@/components/shared/listing-ui';
import { Modal } from '../../connect-central/access/permissions/permission-dialog';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import SearchableSelect from '@/components/ui/searchable-select';
import { Plus, Package, RefreshCw, SlidersHorizontal, ChevronDown, ArrowUpDown, Eye, Undo2, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ApplyBundleDialog, ReturnDialog, type ApplyBundleValues, type ReturnValues } from '@/components/ams/AssignmentDialogs';
import { parseApiError, type ParsedApiError } from '@/lib/api-error';
import type { AmsAssignment } from '@/types/ams.types';
import { formatDate } from '@/lib/ams-format';
import { initialParam, urlNumber, useUrlSync } from '@/lib/ams-url';
import { AppLoader } from '@/components/ui/app-loader';
import { initialSort, nextSort, type SortState } from '@/lib/ams-sort';
import { useAmsCan } from '@/lib/ams-permissions';
import { amsService } from '@/services/ams.service';
import { employeeService } from '@/services/employee.service';

export default function AssignmentManagerPage(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <AssignmentManager key={`${user}:${company}`} scope={`${user}:${company}`}/>;}
function AssignmentManager({scope}:{scope:string}) {
  const router = useRouter();
  const [createOpen,setCreateOpen]=useState(()=>typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('create')==='1');
  function closeCreate(){setCreateOpen(false);const url=new URL(window.location.href);url.searchParams.delete('create');url.searchParams.delete('asset');window.history.replaceState(null,'',url.pathname+url.search);}
  const [search,setSearch]=useState('');const [filterOpen,setFilterOpen]=useState(false);const [success,setSuccess]=useState('');const [view,setView]=useState<AmsAssignment|null>(null);
  const queryClient = useQueryClient();
  const can = useAmsCan();
  const [tab, setTab] = useState<'active' | 'returned' | 'overdue'>(() => initialParam('tab', ['active', 'returned', 'overdue'] as const, 'active'));
  const [page, setPage] = useState(() => urlNumber('page', 1));
  const [sort, setSort] = useState<SortState>(() => initialSort(['assigned', 'type']));
  const [perPage, setPerPage] = useState(() => urlNumber('per', 15, [10, 15, 20, 25, 30, 50, 100]));
  useUrlSync({ tab, sort, page, per: perPage }, { tab: 'active', sort: '', page: 1, per: 15 });
  const [returnTarget, setReturnTarget] = useState<AmsAssignment | null>(null);
  const [returnError, setReturnError] = useState<ParsedApiError | null>(null);
  const [applyError, setApplyError] = useState<ParsedApiError | null>(null);

  // ── Apply Bundle (Phase 3B) ──────────────────────────────
  // Lets IT provision a new hire's full onboarding kit in one action instead
  // of assigning each asset individually via /ams/assignments/new. Applying
  // creates an AmsBundleApplication (not immediate assignments) — the user is
  // routed to its detail/confirm-fulfillment page to serialize actual units
  // against each requested line, matching how amsService.applyBundle/
  // getBundleApplication (Task 8) and the bundles settings page (Task 9) are
  // already wired.
  const [applyBundleOpen, setApplyBundleOpen] = useState(false);

  const { data: employees, isLoading: employeesLoading } = useQuery({
    queryKey: ['people-hub', 'employees', 'all', scope],
    queryFn: () => employeeService.getAll({ per_page: 500, detailed: 0 }),
    enabled: can.manageAssets && applyBundleOpen,   // only feeds the Apply Bundle dialog; asking for it as a viewer was a 403 and an "unauthorized" toast
  });

  const employeeOptions = (employees ?? []).map((e) => ({ value: e.uuid, label: e.name && e.employee_code && e.name !== e.employee_code ? `${e.name} · ${e.employee_code}` : (e.name ?? e.employee_code ?? "") }));

  const { data: bundlesRes } = useQuery({
    queryKey: ['ams', 'bundles', 'active', scope],
    queryFn: () => amsService.getBundles({ active_only: true, all: true }),
    enabled: can.manageAssets && applyBundleOpen,
  });
  const activeBundles = bundlesRes?.data ?? [];

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['ams', 'assignments', scope, tab, sort, page, perPage],
    queryFn: ({signal}) => amsService.getAssignments({
      active_only: tab === 'active' ? true : undefined,
      returned_only: tab === 'returned' ? true : undefined,
      overdue_only: tab === 'overdue' ? true : undefined,
      sort: sort || undefined,
      page,
      per_page: perPage,
    },signal),
    placeholderData: (prev) => prev,
  });

  const returnMutation = useMutation({
    mutationFn: (v: ReturnValues) => amsService.returnAssignment(returnTarget!.uuid, v),
    onSuccess: (assignment) => {
      setSuccess(assignment.maintenance_opened ? 'Return recorded. The asset was reported damaged, so it is now in repair: a maintenance record was opened.' : 'Return recorded.');
      queryClient.invalidateQueries({ queryKey: ['ams', 'assignments'] });
      queryClient.invalidateQueries({ queryKey: ['ams', 'assets'] });
      queryClient.invalidateQueries({ queryKey: ['ams', 'dashboard'] });
      setReturnTarget(null); setReturnError(null);
    },
    onError: (e: unknown) => setReturnError(parseApiError(e)),
  });

  const applyBundleMutation = useMutation({
    mutationFn: (v: ApplyBundleValues) => amsService.applyBundle(v),
    onSuccess: (application) => {
      queryClient.invalidateQueries({ queryKey: ['ams', 'assignments'] });
      setApplyBundleOpen(false); setApplyError(null);
      router.push(`/ams/bundle-applications/${application.uuid}`);
    },
    onError: (e: unknown) => setApplyError(parseApiError(e)),
  });

  const assignments = data?.data ?? [];
  const meta = data?.meta;
  // A page number past the end (the list shrank after a return) goes to the last real page rather than showing "nothing".
  if (meta && meta.total > 0 && page > meta.last_page) setPage(meta.last_page);

  const visible=assignments.filter(a=>[a.asset?.asset_tag,a.asset?.name,a.assignment_type,formatDate(a.assigned_date)].some(value=>value?.toLowerCase().includes(search.trim().toLowerCase())));
  function heading(label:string,key:string){return <button aria-label={`Sort by ${label}`} className="inline-flex items-center gap-2 font-semibold" onClick={()=>{setSort(nextSort(sort,key));setPage(1);}}>{label}<ArrowUpDown className="size-3"/></button>;}
  return (
    <ListingPage title="Assignment Manager" search={search} onSearch={setSearch} searchPlaceholder="Search this page by asset or type…">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[13px] text-muted-foreground">Track issued assets, expected returns and completed handovers.</p>{!can.manageAssignments&&<p data-testid="read-only-note" className="mt-1 text-xs text-muted-foreground">You can view assignments but not change them.</p>}</div><div className="flex flex-wrap gap-2">{can.manageAssets&&<Button variant="outline" className={listingButton} onClick={()=>setApplyBundleOpen(true)}><Package className="size-3.5"/>Apply Bundle</Button>}{can.manageAssignments&&<Button className={listingButton} onClick={()=>setCreateOpen(true)}><Plus className="size-3.5"/>Assign Asset</Button>}</div></div>
      <Tabs value={tab} onValueChange={value=>{setTab(value as typeof tab);setPage(1);setSearch('');}}><TabsList className="h-auto gap-1 rounded-none border border-border bg-muted/40 p-1"><TabsTrigger className="rounded-none px-5 py-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground" value="active">Active</TabsTrigger><TabsTrigger className="rounded-none px-5 py-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground" value="returned">Returned</TabsTrigger><TabsTrigger className="rounded-none px-5 py-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground" value="overdue">Overdue</TabsTrigger></TabsList></Tabs>
      <div className="overflow-hidden border border-border bg-background"><ListingToolbar filters={<><Popover open={filterOpen} onOpenChange={setFilterOpen}><PopoverTrigger asChild><Button variant="outline" className={`${listingButton} border-accent bg-accent text-accent-foreground`}><SlidersHorizontal className="size-3.5"/>Filter<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-sm font-semibold">Sort assignments</h2><SearchableSelect widthClass="w-full" value={sort} allValue="" allLabel="Default order" options={[{value:'assigned',label:'Assigned date: oldest first'},{value:'-assigned',label:'Assigned date: newest first'},{value:'type',label:'Type: A to Z'},{value:'-type',label:'Type: Z to A'}]} onChange={value=>{setSort(value);setPage(1);}}/><Button variant="outline" className={listingButton} onClick={()=>{setSort('');setSearch('');setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button aria-label="Refresh assignments" size="icon" variant="ghost" className="size-8" disabled={isFetching} onClick={()=>refetch()}><RefreshCw className="size-3.5"/></Button>{isFetching&&!isLoading&&<AppLoader variant="inline" label="Updating…"/>}</>} actions={<span className="text-xs text-muted-foreground">{meta?.total??'—'} assignments</span>}/>
      {search&&<p className="border-b border-border px-4 py-2 text-xs text-muted-foreground">Search applies to the current page. Clear it to see all rows on this page.</p>}
      {isError?<div role="alert" className="space-y-3 p-6 text-sm text-destructive">Could not load assignments. <button onClick={()=>refetch()} className="underline">Try again</button></div>:<ListingTable rows={visible} rowKey={row=>row.uuid} loading={isLoading||(meta&&meta.total>0&&!assignments.length)?<div data-testid="assignments-loading"><AppLoader label="Loading assignments…"/></div>:undefined} empty={<div data-testid="assignments-empty">{search?'No assignments match on this page.':tab==='active'?<>No assets are currently assigned. {can.manageAssignments&&<button className="text-primary underline" onClick={()=>setCreateOpen(true)}>Assign an asset</button>}</>:tab==='overdue'?'Nothing is overdue.':'No assets have been returned yet.'}</div>} columns={[
      {key:'sr',label:'Sr.',className:'w-14',render:(row)=><span data-testid="serial-no">{((meta?.current_page??page)-1)*(meta?.per_page??perPage)+assignments.indexOf(row)+1}</span>},
      {key:'asset',label:'Asset',render:row=><span className="font-medium">{row.asset?`${row.asset.asset_tag} — ${row.asset.name}`:'—'}</span>},
      {key:'date',label:heading('Assigned Date','assigned'),render:row=>formatDate(row.assigned_date)},
      {key:'expected',label:'Expected return',render:row=>formatDate(row.expected_return_date)},
      {key:'type',label:heading('Type','type'),render:row=><span className="capitalize">{row.assignment_type}</span>},
      {key:'status',label:'Status',render:row=><Badge className={`whitespace-nowrap rounded-none border shadow-none ${row.returned_date?'border-border bg-muted text-muted-foreground':row.is_overdue?'border-destructive/20 bg-destructive/5 text-destructive':'border-primary/15 bg-primary/5 text-primary'}`}>{row.returned_date?'Returned':row.is_overdue?'Overdue':'Active'}</Badge>},
      {key:'actions',label:'Actions',className:'w-20',render:row=><ListingActions label={row.asset?.asset_tag??'assignment'} actions={[{label:'View details',icon:<Eye className="size-3.5"/>,onSelect:()=>setView(row)},...(!row.returned_date&&can.manageAssignments?[{label:'Record Return',icon:<Undo2 className="size-3.5"/>,onSelect:()=>{setReturnError(null);setReturnTarget(row);}}]:[])]}/>}
      ]}/>}
      <ListingPagination page={meta?.current_page??page} pages={Math.max(1,meta?.last_page??1)} total={meta?.total} count={assignments.length} size={meta?.per_page??perPage} onPage={value=>{setPage(value);setSearch('');}} onSize={value=>{setPerPage(value);setPage(1);setSearch('');}} disabled={isFetching||isError}/></div>
      {view&&<Modal title="Assignment details" description={view.asset?`${view.asset.asset_tag} — ${view.asset.name}`:'Asset assignment'} onClose={()=>setView(null)} footer={<><Button variant="outline" onClick={()=>setView(null)}>Close</Button>{!view.returned_date&&can.manageAssignments&&<Button onClick={()=>{setReturnError(null);setReturnTarget(view);setView(null);}}>Record Return</Button>}</>}><dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">{[['Assigned date',formatDate(view.assigned_date)],['Expected return',formatDate(view.expected_return_date)],['Returned date',formatDate(view.returned_date)],['Assignment type',view.assignment_type],['Condition at issue',view.condition_at_issue],['Condition at return',view.condition_at_return],['Remarks',view.remarks]].map(([label,value])=><div key={label} className="bg-primary/5 p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-2 break-words text-sm font-medium text-primary">{value||'—'}</dd></div>)}</dl></Modal>}
      {success&&<Modal title="Changes saved" description="The assignment has been updated." onClose={()=>setSuccess('')} footer={<Button onClick={()=>setSuccess('')}>Done</Button>}><div className="flex items-center gap-3 bg-primary/5 p-4"><CheckCircle2 className="size-5 shrink-0 text-primary"/><p className="text-sm">{success}</p></div></Modal>}
      {applyBundleOpen && (
        <ApplyBundleDialog
          employees={employeeOptions}
          bundles={activeBundles.map((b) => ({ uuid: b.uuid, name: b.name, itemCount: b.items.length }))}
          employeesLoading={employeesLoading}
          saving={applyBundleMutation.isPending}
          error={applyError}
          onClose={() => { if(!applyBundleMutation.isPending){setApplyBundleOpen(false); setApplyError(null);} }}
          onSubmit={(v) => {if(!applyBundleMutation.isPending)applyBundleMutation.mutate(v);}}
        />
      )}

      {returnTarget && (
        <ReturnDialog
          assetLabel={`${returnTarget.asset?.asset_tag ?? ""} — ${returnTarget.asset?.name ?? ""}`}
          saving={returnMutation.isPending}
          error={returnError}
          onClose={() => { if(!returnMutation.isPending){setReturnTarget(null); setReturnError(null);} }}
          onSubmit={(v) => {if(!returnMutation.isPending)returnMutation.mutate(v);}}
        />
      )}
    {createOpen&&can.manageAssignments&&<AssignmentCreateForm onCancel={closeCreate} onComplete={()=>{closeCreate();setSuccess('Asset assigned. A handover note has been generated for signature.');}}/>}</ListingPage>
  );
}
