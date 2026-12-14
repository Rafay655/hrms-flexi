'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus,RefreshCw,SlidersHorizontal,ChevronDown,Eye,Pencil,Power,CheckCircle2 } from 'lucide-react';
import { ListingPage,ListingToolbar,ListingTable,ListingPagination,ListingActions,listingButton } from '@/components/shared/listing-ui';
import { Popover,PopoverTrigger,PopoverContent } from '@/components/ui/popover';
import SearchableSelect from '@/components/ui/searchable-select';
import { Modal } from '../../../connect-central/access/permissions/permission-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

import { AppLoader } from '@/components/ui/app-loader';
import { BundleDialog, type BundleValues } from '@/components/ams/BundleDialog';
import { parseApiError, type ParsedApiError } from '@/lib/api-error';
import { amsService } from '@/services/ams.service';
import { designationService } from '@/services/designation.service';
import { useAppSelector } from '@/store/hooks';
import type { AmsAssetBundle, AmsAssetType } from '@/types/ams.types';

const getStatusBadge = (active: boolean) =>
  active ? (
    <Badge className="rounded-none border-primary/15 bg-primary/5 text-primary">Active</Badge>
  ) : (
    <Badge variant="secondary">Inactive</Badge>
  );

export default function AmsBundlesPage(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <Bundles key={`${user}:${company}`} scope={`${user}:${company}`}/>;}
function Bundles({scope}:{scope:string}) {
  const queryClient = useQueryClient();
  const [search,setSearch]=useState('');const [status,setStatus]=useState('all');const [page,setPage]=useState(1);const [size,setSize]=useState(15);const [filter,setFilter]=useState(false);const [view,setView]=useState<AmsAssetBundle|null>(null);const [success,setSuccess]=useState('');const [deactivateError,setDeactivateError]=useState('');

  // Permission-driven UI — mirrors app/(system)/ams/licenses/page.tsx's
  // ams.license.manage gate. Soft client-side gate only; backend policy
  // (AmsAssetBundlePolicy) remains authoritative.
  const permissions = useAppSelector((s) => s.auth.permissions);
  const canManage = permissions.includes('ams.bundle.manage');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['ams', 'bundles',scope],
    queryFn: () => amsService.getBundles({ all: true }),
  });
  const bundles = data?.data ?? [];
  const totalBundles = data?.meta?.total ?? bundles.length;

  // Flat asset-type lookup, built from every active category's type list.
  const { data: categoriesRes } = useQuery({
    queryKey: ['ams', 'categories', 'all',scope],
    queryFn: () => amsService.getCategories({ active_only: true, all: true }),
  });
  const categories = categoriesRes?.data ?? [];

  const { data: assetTypesByCategory } = useQuery({
    queryKey: ['ams', 'asset-types', 'all',scope, categories.map((c) => c.uuid)],
    queryFn: async () => {
      const lists = await Promise.all(
        categories.map((c) => amsService.getAssetTypesForCategory(c.uuid)),
      );
      return lists.flat();
    },
    enabled: categories.length > 0,
  });
  const assetTypes: AmsAssetType[] = assetTypesByCategory ?? [];

  // ── Dialog state ────────────────────────────────────
  const [dialog, setDialog] = useState<null | { mode: 'create' } | { mode: 'edit'; bundle: AmsAssetBundle }>(null);
  const [deactivateItem, setDeactivateItem] = useState<AmsAssetBundle | null>(null);
  const [saveError, setSaveError] = useState<ParsedApiError | null>(null);
  const openCreate = () => { setSaveError(null); setDialog({ mode: 'create' }); };
  const openEdit = (bundle: AmsAssetBundle) => { setSaveError(null); setDialog({ mode: 'edit', bundle }); };
  const closeDialog = () => { setDialog(null); setSaveError(null); };

  const { data: designationsRes } = useQuery({ queryKey: ['designations', 'all',scope], queryFn: () => designationService.getAll({ per_page: 200 }) });
  const designations = (designationsRes?.data ?? []).filter((d) => d.status === 'active');

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['ams', 'bundles'] });

  const createMutation = useMutation({
    mutationFn: (v: BundleValues) => amsService.createBundle(v),
    onSuccess: () => { setSuccess('Bundle created.'); invalidate(); closeDialog(); },
    onError: (e: unknown) => setSaveError(parseApiError(e)),   // stays in the open dialog with everything typed kept
  });

  const updateMutation = useMutation({
    mutationFn: ({ uuid, values }: { uuid: string; values: BundleValues }) => amsService.updateBundle(uuid, values),
    onSuccess: () => { setSuccess('Bundle updated.'); invalidate(); closeDialog(); },
    onError: (e: unknown) => setSaveError(parseApiError(e)),
  });

  const deactivateMutation = useMutation({
    mutationFn: (uuid: string) => amsService.deactivateBundle(uuid),
    onSuccess: () => { setSuccess('Bundle deactivated.'); invalidate(); setDeactivateItem(null); },
    onError: (e: unknown) => setDeactivateError(parseApiError(e).message),
  });

  const filtered=bundles.filter(row=>(status==='all'||row.active===(status==='active'))&&[row.name,row.description,...(row.designations??[]).map(d=>d.title)].some(value=>value?.toLowerCase().includes(search.trim().toLowerCase())));const pages=Math.max(1,Math.ceil(filtered.length/size));const current=Math.min(page,pages);const visible=filtered.slice((current-1)*size,current*size);
  return <ListingPage title="Onboarding Bundles" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search bundles or designations…"><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-[13px] text-muted-foreground">Equipment templates for new-hire provisioning.</p>{canManage&&<Button className={listingButton} onClick={openCreate}><Plus className="size-3.5"/>Add Bundle</Button>}</div><div className="overflow-hidden border border-border bg-background"><ListingToolbar filters={<><Popover open={filter} onOpenChange={setFilter}><PopoverTrigger asChild><Button variant="outline" className={`${listingButton} border-accent bg-accent text-accent-foreground`}><SlidersHorizontal className="size-3.5"/>Filter<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-sm font-semibold">Filter bundles</h2><SearchableSelect widthClass="w-full" value={status} allValue="all" allLabel="All statuses" options={[{value:'active',label:'Active'},{value:'inactive',label:'Inactive'}]} onChange={value=>{setStatus(value);setPage(1);}}/><Button variant="outline" className={listingButton} onClick={()=>{setStatus('all');setSearch('');setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button variant="ghost" size="icon" className="size-8" aria-label="Refresh bundles" onClick={()=>refetch()}><RefreshCw className="size-3.5"/></Button></>} actions={<span className="text-xs text-muted-foreground">{totalBundles} bundles{totalBundles>bundles.length?` (showing the first ${bundles.length})`:''}</span>}/>{isError?<div role="alert" className="p-6 text-sm text-destructive">Could not load bundles. <button className="underline" onClick={()=>refetch()}>Try again</button></div>:<ListingTable rows={visible} rowKey={row=>row.uuid} loading={isLoading?<div data-testid="bundles-loading"><AppLoader label="Loading bundles…"/></div>:undefined} empty={<div data-testid="bundles-empty">{search||status!=='all'?'No bundles match these filters.':<>No bundles yet. A bundle is a kit of asset types (for example laptop + monitor) that IT can issue to a new hire in one step.{canManage&&<> <button className="text-primary underline" onClick={openCreate}>Create the first bundle</button>.</>}</>}</div>} columns={[
 {key:'sr',label:'Sr.',className:'w-14',render:(_,i)=><span data-testid="serial-no">{(current-1)*size+i+1}</span>},
 {key:'name',label:'Name',render:row=><div><span className="font-medium">{row.name}</span>{!!row.designations?.length&&<span data-testid="bundle-designations" className="block text-xs text-muted-foreground">New hires: {row.designations.map(d=>d.title).join(', ')}</span>}</div>},
 {key:'description',label:'Description',className:'max-w-64 truncate',render:row=><span title={row.description??undefined}>{row.description||'—'}</span>},
 {key:'items',label:'Items',className:'text-right tabular-nums',render:row=>row.items.length},
 {key:'status',label:'Status',render:row=>getStatusBadge(row.active)},
 {key:'actions',label:'Actions',className:'w-20',render:row=><ListingActions label={row.name} actions={[{label:'View details',icon:<Eye className="size-3.5"/>,onSelect:()=>setView(row)},...(canManage?[{label:'Edit',icon:<Pencil className="size-3.5"/>,onSelect:()=>openEdit(row)},...(row.active?[{label:'Deactivate',icon:<Power className="size-3.5"/>,onSelect:()=>{setDeactivateError('');setDeactivateItem(row);}}]:[])]:[])]}/>}
 ]}/>}<ListingPagination page={current} pages={pages} total={filtered.length} count={visible.length} size={size} onPage={setPage} onSize={value=>{setSize(value);setPage(1);}} disabled={isLoading||isError}/></div>
 {view&&<Modal title={view.name} description={view.description??'Bundle details'} onClose={()=>setView(null)} footer={<><Button variant="outline" onClick={()=>setView(null)}>Close</Button>{canManage&&<Button onClick={()=>{openEdit(view);setView(null);}}>Edit</Button>}</>}><div className="space-y-3">{view.items.map((item,i)=><div key={`${item.asset_type_uuid}:${i}`} className="flex justify-between gap-4 border border-border p-3 text-sm"><span>{item.asset_type_name||assetTypes.find(t=>t.uuid===item.asset_type_uuid)?.name||'Asset type'}</span><span>Quantity: {item.quantity}</span></div>)}</div></Modal>}
      {dialog && (
        <BundleDialog
          initial={dialog.mode === 'edit' ? { name: dialog.bundle.name, description: dialog.bundle.description ?? '', active: dialog.bundle.active,
            items: dialog.bundle.items.map((i) => ({ asset_type_uuid: i.asset_type_uuid, quantity: i.quantity })), designation_ids: (dialog.bundle.designations ?? []).map((d) => d.id) } : undefined}
          assetTypes={assetTypes.map((t) => ({ uuid: t.uuid, label: t.category ? `${t.category.name} — ${t.name}` : t.name }))}
          designations={designations.map((d) => ({ id: d.id, title: d.title }))}
          typesLoading={categories.length > 0 && !assetTypesByCategory}
          saving={createMutation.isPending || updateMutation.isPending} error={saveError} onClose={()=>{if(!createMutation.isPending&&!updateMutation.isPending)closeDialog();}}
          onSubmit={(values) => {if(!canManage||createMutation.isPending||updateMutation.isPending)return; if(dialog.mode==='edit')updateMutation.mutate({uuid:dialog.bundle.uuid,values});else createMutation.mutate(values);}} />
      )}

      {deactivateItem&&<Modal title="Deactivate Bundle?" description={deactivateItem.name} busy={deactivateMutation.isPending} onClose={()=>setDeactivateItem(null)} footer={<><Button variant="outline" disabled={deactivateMutation.isPending} onClick={()=>setDeactivateItem(null)}>Cancel</Button><Button variant="destructive" disabled={deactivateMutation.isPending} onClick={()=>{if(!deactivateMutation.isPending&&canManage)deactivateMutation.mutate(deactivateItem.uuid);}}>{deactivateMutation.isPending?'Deactivating…':'Deactivate'}</Button></>}><p className="bg-destructive/5 p-4 text-sm text-muted-foreground">This bundle will no longer be available for new onboarding applications. Existing applications remain unchanged.</p>{deactivateError&&<p role="alert" className="text-sm text-destructive">{deactivateError}</p>}</Modal>}
      {success&&<Modal title="Changes saved" description="The bundle directory has been updated." onClose={()=>setSuccess('')} footer={<Button onClick={()=>setSuccess('')}>Done</Button>}><div className="flex items-center gap-3 bg-primary/5 p-4 text-sm"><CheckCircle2 className="size-5 text-primary"/>{success}</div></Modal>}
 </ListingPage>;
}
