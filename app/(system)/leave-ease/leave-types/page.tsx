"use client";

import { showApiError } from "@/lib/error-toast";
import React, { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,listingButton} from "@/components/shared/listing-ui";
import {Popover,PopoverContent,PopoverTrigger} from "@/components/ui/popover";
import {useAppSelector} from "@/store/hooks";
import {parseApiError} from "@/lib/api-error";
import { Badge } from "@/components/ui/badge";
import {Switch} from "@/components/ui/switch";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  MoreVertical, RefreshCw,
  SlidersHorizontal,
  ChevronDown,
  ListFilter,
  Loader2,
  PlusIcon,
  Eye,
  Pencil,
  Trash2,
} from "lucide-react";

import { AppLoader } from "@/components/ui/app-loader";
import { ApiErrorState } from "@/components/ui/api-error-state";
import { leaveTypeService } from "@/services/leave-type.service";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  useLeaveTypes,
  useCreateLeaveType,
  useUpdateLeaveType,
  useDeleteLeaveType,
} from "@/hooks/useLeaveTypes";
import SearchableSelect from "@/components/ui/searchable-select";
import type { Option } from "@/components/ui/searchable-select";
import type { LeaveType, LeaveTypeFormData, GenderRestriction } from "@/types/leave-type";

const DEFAULT_PER_PAGE = 10;

function useDebounced<T>(value: T, delay = 400) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

export default function LeaveTypesPage(){const company=useAppSelector(state=>state.auth.company?.id),user=useAppSelector(state=>state.auth.user?.id);return <LeaveTypesDirectory key={`${company}-${user}`}/>;}
function LeaveTypesDirectory() {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounced(search, 400);
  const [activeFilter, setActiveFilter] = useState<string>("all");


  const isActiveParam = activeFilter === "all" ? undefined : activeFilter === "active" ? 1 : 0;

  const genderOptions: Option[] = [{value:"male",label:"Male"},{value:"female",label:"Female"}];
  const [detailBusy, setDetailBusy] = useState(false);
  const [detailError,setDetailError]=useState<unknown>(null);
  const [localErrors,setLocalErrors]=useState<Record<string,string>>({});
  const [deleteName,setDeleteName]=useState('');
  // Leave types data
  const { data, isLoading, isFetching, error, refetch } = useLeaveTypes({
    page,
    per_page: perPage,
    search: debouncedSearch || undefined,
    is_active: isActiveParam,
  });

  const leaveTypes = useMemo(() => data?.data?.data ?? [], [data]);
  const totalEntries = data?.data?.meta?.total ?? 0;
  const totalPages = Math.max(1, data?.data?.meta?.last_page ?? 1);
  if (data && !isFetching && page > totalPages) setPage(totalPages);

  const createMutation = useCreateLeaveType();
  const updateMutation = useUpdateLeaveType();
  const deleteMutation = useDeleteLeaveType();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"view" | "edit" | "create">("create");
  const [selectedItem, setSelectedItem] = useState<LeaveType | null>(null);
  const [formData, setFormData] = useState<LeaveTypeFormData>({
    name: "",
    code: "",
    is_paid: false,
    is_encashable: false,
    carry_forward_allowed: false,
    requires_attachment: false,
    min_days_notice: 0,
    allow_half_day: false,
    is_gender_specific: false,
    gender_restriction: "",
    is_active: true,
  });

  const [deleteUuid, setDeleteUuid] = useState<string | null>(null);

  const handleView = async (row: LeaveType, mode: "view" | "edit" = "view") => {
    if (detailBusy) return;
    setDetailBusy(true);setDetailError(null);setLocalErrors({});createMutation.reset();updateMutation.reset();setSelectedItem(row);setModalMode(mode);setIsModalOpen(true);
    try {
    const item = await leaveTypeService.getById(row.uuid || row.id);
    setSelectedItem(item);
    setFormData({
      name: item.name,
      code: item.code,
      is_paid: item.is_paid,
      is_encashable: item.is_encashable,
      carry_forward_allowed: item.carry_forward_allowed,
      requires_attachment: item.requires_attachment,
      min_days_notice: item.min_days_notice,
      allow_half_day: item.allow_half_day,
      is_gender_specific: item.is_gender_specific,
      gender_restriction: item.gender_restriction ?? "",
      is_active: item.is_active,
    });
    setModalMode(mode);
    setIsModalOpen(true);
    } catch (error) { setDetailError(error);showApiError(error); } finally { setDetailBusy(false); }
  };

  const handleEdit = (item: LeaveType) => void handleView(item, "edit");
  const handleCreate = () => {
    setDetailError(null);setLocalErrors({});createMutation.reset();updateMutation.reset();
    setSelectedItem(null);
    setFormData({
      name: "",
      code: "",
      is_paid: false,
      is_encashable: false,
      carry_forward_allowed: false,
      requires_attachment: false,
      min_days_notice: 0,
      allow_half_day: false,
      is_gender_specific: false,
      gender_restriction: "",
      is_active: true,
    });
    setModalMode("create");
    setIsModalOpen(true);
  };

  const handleDelete = (uuid: string) => {deleteMutation.reset();setDeleteName(leaveTypes.find(row=>(row.uuid||row.id)===uuid)?.name||'leave type');setDeleteUuid(uuid);};
  const confirmDelete = () => {
    if (deleteUuid) {
      deleteMutation.mutate(deleteUuid, { onSuccess: () => { setDeleteUuid(null); if (leaveTypes.length === 1 && page > 1) setPage(page - 1); } });
    }
  };

  const handleSave = () => {
    if (createMutation.isPending || updateMutation.isPending) return;
    const trimmedName = formData.name.trim();
    const trimmedCode = formData.code.trim();
    const invalid:Record<string,string>={};
    if(!trimmedName)invalid.name='Enter a leave name.';else if(trimmedName.length>100)invalid.name='Use no more than 100 characters.';
    if(!trimmedCode)invalid.code='Enter a leave code.';else if(trimmedCode.length>20)invalid.code='Use no more than 20 characters.';
    if(formData.is_gender_specific&&!formData.gender_restriction)invalid.gender_restriction='Select an eligible gender.';
    if(!Number.isInteger(formData.min_days_notice)||formData.min_days_notice<0||formData.min_days_notice>255)invalid.min_days_notice='Enter a whole number between 0 and 255.';
    setLocalErrors(invalid);if(Object.keys(invalid).length||detailBusy||detailError)return;
    const payload = { ...formData, name: trimmedName, code: trimmedCode };
    if (modalMode === "create") {
      createMutation.mutate(payload, { onSuccess: () => setIsModalOpen(false) });
    } else if (selectedItem) {
      updateMutation.mutate(
        { uuid: selectedItem.uuid || selectedItem.id, data: payload },
        { onSuccess: () => setIsModalOpen(false) }
      );
    }
  };

  const mutationError=createMutation.error||updateMutation.error;
  const fieldErrors=parseApiError(mutationError).fieldErrors;
  const fieldError=(name:string)=>{const message=localErrors[name]||fieldErrors[name]?.join(' ');return message?<p role="alert" className="text-xs text-destructive">{message}</p>:null;};
  return <ListingPage title="Leave Types" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search leave name or code…">
 <p className="text-sm text-muted-foreground">Manage leave types, request rules and eligibility. Entitlements and limits remain in Leave Policies.</p>
 <section aria-label="Leave types" className="min-w-0 border border-border bg-background">
 <ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton+' bg-brand-500/30'}><SlidersHorizontal className="size-3.5"/>Filter{activeFilter!=='all'?' (1)':''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-72 space-y-4 rounded-none font-sidebar"><h2 className="text-sm font-semibold">Filter leave types</h2><div className="space-y-2"><label className="text-sm font-medium">Status</label><SearchableSelect icon={ListFilter} aria-label="Filter by status" widthClass="w-full" value={activeFilter==='all'?'':activeFilter} allLabel="All statuses" onChange={value=>{setActiveFilter(value||'all');setPage(1);}} options={[{value:'active',label:'Active'},{value:'inactive',label:'Inactive'}]}/></div><Button variant="outline" className={listingButton} onClick={()=>{setActiveFilter('all');setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button variant="outline" size="icon" className={listingButton} aria-label="Refresh leave types" disabled={isFetching} onClick={()=>void refetch()}><RefreshCw className="size-3.5"/></Button></>} actions={<Button permission="leave-types.manage" className={listingButton} onClick={handleCreate}><PlusIcon className="size-3.5"/>Create leave type</Button>}/>
 {error?<div className="p-5"><ApiErrorState error={error} onRetry={()=>void refetch()}/></div>:<ListingTable rows={leaveTypes} rowKey={row=>row.uuid||row.id} loading={isLoading?<AppLoader label="Loading leave types…"/>:undefined} empty="No leave types match your search or filters." columns={[
 {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>(page-1)*perPage+index+1},
 {key:'code',label:'Code',render:row=><span className="font-medium text-muted-foreground">{row.code}</span>},
 {key:'name',label:'Leave name',render:row=><button disabled={detailBusy} className="whitespace-nowrap font-medium text-primary hover:underline" onClick={()=>void handleView(row)}>{row.name}</button>},
 {key:'capabilities',label:'Capabilities',render:row=><div className="flex max-w-sm flex-wrap gap-1">{[{on:row.is_paid,label:'Paid'},{on:row.is_encashable,label:'Encashment'},{on:row.carry_forward_allowed,label:'Carry forward'},{on:row.requires_attachment,label:'Attachment'},{on:row.allow_half_day,label:'Half day'}].filter(flag=>flag.on).map(flag=><Badge key={flag.label} variant="outline" className="rounded-none border-primary/15 bg-primary/5 text-xs font-normal text-primary">{flag.label}</Badge>)}{!row.is_paid&&<span className="text-xs text-muted-foreground">Unpaid</span>}</div>},
 {key:'notice',label:'Notice (days)',className:'text-right tabular-nums',render:row=>row.min_days_notice??'—'},
 {key:'status',label:'Status',render:row=><span className={`inline-block border px-2 py-1 text-xs ${row.is_active?'border-primary/15 bg-primary/5 text-primary':'border-border bg-muted/30 text-muted-foreground'}`}>{row.is_active?'Active':'Inactive'}</span>},
 {key:'actions',label:'Actions',className:'w-20 text-right',render:row=><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${row.name}`} disabled={detailBusy}><MoreVertical className="size-4"/></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="rounded-none font-sidebar [&_[role=menuitem]]:rounded-none"><DropdownMenuItem onClick={()=>void handleView(row)}><Eye className="size-3.5"/>View details</DropdownMenuItem><DropdownMenuItem permission="leave-types.manage" onClick={()=>handleEdit(row)}><Pencil className="size-3.5"/>Edit</DropdownMenuItem><DropdownMenuItem permission="leave-types.manage" className="text-destructive" onClick={()=>handleDelete(row.uuid||row.id)}><Trash2 className="size-3.5"/>Delete</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
 ]}/>}
 <ListingPagination page={page} pages={totalPages} total={totalEntries} count={leaveTypes.length} size={perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}} disabled={isFetching||!!error||!data}/>
 </section>
      {/* Modal */}
      <Dialog open={isModalOpen} onOpenChange={open => {if (!createMutation.isPending && !updateMutation.isPending) setIsModalOpen(open);}}>
        <DialogContent className="rounded-none font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none sm:max-w-[740px] max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0">
          <DialogHeader className="shrink-0 border-b bg-muted/20 px-6 py-4">
            <DialogTitle>{modalMode === "create" ? "Add Leave Type" : modalMode === "edit" ? "Edit Leave Type" : "View Leave Type"}</DialogTitle>
            <DialogDescription>{modalMode === "view" ? "Review identity, capabilities and request rules." : "Define the leave identity and the capabilities available to its policies."}</DialogDescription>
          </DialogHeader>
          {detailBusy?<AppLoader label="Loading leave type…"/>:detailError?<div className="p-5"><ApiErrorState error={detailError} onRetry={()=>{if(selectedItem)void handleView(selectedItem,modalMode==='edit'?'edit':'view');}}/></div>:<fieldset disabled={modalMode === "view" || createMutation.isPending || updateMutation.isPending} className="min-h-0 overflow-y-auto p-6 space-y-5">
            <section className="space-y-4" aria-labelledby="leave-basics">
              <div className="flex items-center gap-3"><span className="flex h-7 w-7 items-center justify-center rounded-none bg-primary/5 text-xs font-semibold text-primary">01</span><h3 id="leave-basics" className="text-sm font-semibold text-foreground">Basic details</h3></div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5"><label htmlFor="leave-type-name" className="text-sm font-medium text-foreground">Leave name <span className="text-destructive">*</span></label><Input id="leave-type-name" required maxLength={100} placeholder="e.g. Annual leave" aria-invalid={!!localErrors.name||!!fieldErrors.name} value={formData.name} onChange={e=>setFormData(p=>({...p,name:e.target.value}))} />{fieldError('name')}</div>
                <div className="space-y-1.5"><label htmlFor="leave-type-code" className="text-sm font-medium text-foreground">Code <span className="text-destructive">*</span></label><Input id="leave-type-code" required maxLength={20} placeholder="e.g. AL" aria-invalid={!!localErrors.code||!!fieldErrors.code} value={formData.code} onChange={e=>setFormData(p=>({...p,code:e.target.value}))} />{fieldError('code')}</div>
              </div>
              <label htmlFor="leave-type-active" className="flex cursor-pointer items-center justify-between gap-4 rounded-none border border-border px-3 py-2.5"><span><span className="block text-sm font-medium text-foreground">Active leave type</span><span className="block text-xs text-muted-foreground">Available for use in leave policies.</span></span><Switch id="leave-type-active" checked={formData.is_active} onCheckedChange={v=>setFormData(p=>({...p,is_active:v === true}))} /></label>
            </section>
            <section className="space-y-4 border-t border-border pt-5" aria-labelledby="leave-entitlement">
              <div className="flex items-center gap-3"><span className="flex h-7 w-7 items-center justify-center rounded-none bg-primary/5 text-xs font-semibold text-primary">02</span><h3 id="leave-entitlement" className="text-sm font-semibold text-foreground">Leave capabilities</h3></div>
              <p className="text-xs text-muted-foreground">Configure entitlement, numeric limits and accrual in Leave Policies.</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {([{key:"is_paid",label:"Paid leave",hint:"Leave days are paid."},{key:"is_encashable",label:"Encashment",hint:"Allow unused leave to be encashed."},{key:"allow_half_day",label:"Half-day leave",hint:"Allow requests for half a day."},{key:"carry_forward_allowed",label:"Carry forward",hint:"Allow unused days to carry forward."}] as const).map(item=><label key={item.key} htmlFor={`leave-${item.key}`} className="flex cursor-pointer items-center justify-between gap-3 rounded-none border border-border px-3 py-2.5"><span><span className="block text-sm font-medium text-foreground">{item.label}</span><span className="block text-xs text-muted-foreground">{item.hint}</span></span><Switch id={`leave-${item.key}`} checked={formData[item.key]} onCheckedChange={v=>setFormData(p=>({...p,[item.key]:v === true}))} /></label>)}
              </div>
            </section>
            <section className="space-y-4 border-t border-border pt-5" aria-labelledby="leave-eligibility">
              <div className="flex items-center gap-3"><span className="flex h-7 w-7 items-center justify-center rounded-none bg-primary/5 text-xs font-semibold text-primary">03</span><h3 id="leave-eligibility" className="text-sm font-semibold text-foreground">Request rules & eligibility</h3></div>
              <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
                <div className="space-y-1.5"><label htmlFor="leave-notice" className="text-sm font-medium text-foreground">Minimum notice (days)</label><Input id="leave-notice" type="number" min={0} max={255} step={1} value={formData.min_days_notice} onChange={e=>setFormData(p=>({...p,min_days_notice:Number(e.target.value)}))} /><p className="text-xs text-muted-foreground">Set to 0 for no advance notice.</p>{fieldError('min_days_notice')}</div>
                <label htmlFor="leave-attachment" className="flex cursor-pointer items-center justify-between gap-3 rounded-none border border-border px-3 py-2.5"><span><span className="block text-sm font-medium text-foreground">Attachment required</span><span className="block text-xs text-muted-foreground">Require a supporting document.</span></span><Switch id="leave-attachment" checked={formData.requires_attachment} onCheckedChange={v=>setFormData(p=>({...p,requires_attachment:v === true}))} /></label>
              </div>
              <label htmlFor="leave-gender-specific" className="flex cursor-pointer items-center justify-between gap-3 rounded-none border border-border px-3 py-2.5"><span><span className="block text-sm font-medium text-foreground">Gender-specific eligibility</span><span className="block text-xs text-muted-foreground">Restrict this leave type to a selected gender.</span></span><Switch id="leave-gender-specific" checked={formData.is_gender_specific} onCheckedChange={v=>setFormData(p=>({...p,is_gender_specific:v === true}))} /></label>
              {formData.is_gender_specific && <div className="space-y-1.5 rounded-none border border-border bg-muted/20 p-3"><label htmlFor="leave-gender" className="text-sm font-medium text-foreground">Eligible gender <span className="text-destructive">*</span></label><SearchableSelect id="leave-gender" options={genderOptions} value={formData.gender_restriction || ""} onChange={v=>setFormData(p=>({...p,gender_restriction:v as GenderRestriction}))} placeholder="Select gender" allowAll={false} widthClass="w-full sm:w-[260px]" disabled={modalMode === "view" || createMutation.isPending || updateMutation.isPending} />{fieldError('gender_restriction')}</div>}
            </section>
          </fieldset>}
          {!!mutationError&&<div className="px-6 pb-4"><ApiErrorState error={mutationError}/></div>}
          <DialogFooter className="shrink-0 border-t bg-muted/20 px-6 py-4">
            {modalMode !== "view" ? (
              <>
                <Button variant="outline" disabled={createMutation.isPending || updateMutation.isPending} onClick={() => setIsModalOpen(false)}>Cancel</Button>
                <Button className="bg-primary text-primary-foreground hover:bg-primary/90" onClick={handleSave} disabled={detailBusy||!!detailError||createMutation.isPending || updateMutation.isPending}>
                  {(createMutation.isPending || updateMutation.isPending) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {modalMode === "create" ? "Create leave type" : "Save changes"}
                </Button>
              </>
            ) : (
              <Button variant="outline" onClick={() => setIsModalOpen(false)}>Close</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteUuid} onOpenChange={open => {if (!open && !deleteMutation.isPending) setDeleteUuid(null);}}>
        <AlertDialogContent className="rounded-none font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none">
          <AlertDialogHeader><AlertDialogTitle>Delete Leave Type?</AlertDialogTitle><AlertDialogDescription>Delete “{deleteName}”? The server will check whether existing policies or records prevent deletion.</AlertDialogDescription></AlertDialogHeader>
          {!!deleteMutation.error&&<ApiErrorState error={deleteMutation.error}/>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={e => {e.preventDefault();confirmDelete();}} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={deleteMutation.isPending}>
              {deleteMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ListingPage>;
}
