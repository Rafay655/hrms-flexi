"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAppSelector } from "@/store/hooks";
import { leaveTypeService } from "@/services/leave-type.service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,listingButton} from "@/components/shared/listing-ui";
import {parseApiError} from "@/lib/api-error";
import {companyDate} from "@/lib/web-punch";
import {Switch} from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  Loader2,
  PlusIcon,
  Eye,
  Pencil,
  Trash2,
} from "lucide-react";
import { AppLoader } from "@/components/ui/app-loader";
import { ApiErrorState } from "@/components/ui/api-error-state";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

import { useLeaveTypes } from "@/hooks/useLeaveTypes";
import { useGradeBands } from "@/hooks/useGradeBands";
import { useDepartments } from "@/hooks/useDepartments";
import {
  useLeavePolicies,
  useCreateLeavePolicy,
  useUpdateLeavePolicy,
  useDeleteLeavePolicy,
} from "@/hooks/useLeavePolicies";
import SearchableSelect from "@/components/ui/searchable-select";
import type { Option } from "@/components/ui/searchable-select";
import type { LeavePolicy, LeavePolicyFormData, AccrualPeriod } from "@/types/leave-policy";

const DEFAULT_PER_PAGE = 10;

const ACCRUAL_PERIODS: { value: AccrualPeriod; label: string }[] = [
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "annual", label: "Annual" },
];

function useDebounced<T>(value: T, delay = 400) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

export default function LeavePoliciesPage(){const company=useAppSelector(state=>state.auth.company?.id),user=useAppSelector(state=>state.auth.user?.id);return <PolicyDirectory key={`${company}-${user}`}/>;}
function PolicyDirectory() {
  // --- Table state ---
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounced(search, 400);


  // --- Dropdown data ---
  const { data: leaveTypesRaw, isLoading: isLoadingLeaveTypes } = useLeaveTypes({ per_page: 1000 });
  const leaveTypes = useMemo(() => leaveTypesRaw?.data?.data ?? [], [leaveTypesRaw]);
  const leaveTypeOptions: Option[] = useMemo(
    () =>
      leaveTypes.map((lt) => ({
        value: String(lt.uuid ?? lt.id),
        label: `${lt.name} (${lt.code})`,
      })),
    [leaveTypes]
  );

  const { data: gradeBandsRaw, isLoading: isLoadingGradeBands } = useGradeBands({ per_page: 1000 });
  const gradeBands = useMemo(() => gradeBandsRaw?.data ?? [], [gradeBandsRaw]);
  const gradeBandOptions: Option[] = useMemo(
    () => [
      { value: "", label: "— None —" },
      ...gradeBands.map((gb) => ({
        value: String(gb.id),
        label: gb.name,
      })),
    ],
    [gradeBands]
  );

  const { data: departmentsRaw, isLoading: isLoadingDepartments } = useDepartments({ per_page: 1000 });
  const departments = useMemo(() => departmentsRaw?.data ?? [], [departmentsRaw]);
  const departmentOptions: Option[] = useMemo(
    () => [
      { value: "", label: "— None —" },
      ...departments.map((d) => ({
        value: String(d.id),
        label: d.name,
      })),
    ],
    [departments]
  );

  // --- Policies data ---
  const { data, isLoading, isFetching, error, refetch } = useLeavePolicies({
    page,
    per_page: perPage,
    search: debouncedSearch || undefined,
  });

  const policies = useMemo(() => data?.data?.data ?? [], [data]);
  const totalEntries = data?.data?.meta?.total ?? 0;
  const totalPages = Math.max(1, data?.data?.meta?.last_page ?? 1);
  if (data && !isFetching && page > totalPages) setPage(totalPages);

  // --- Mutations ---
  const createMutation = useCreateLeavePolicy();
  const updateMutation = useUpdateLeavePolicy();
  const deleteMutation = useDeleteLeavePolicy();

  // --- Modal state ---
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"view" | "edit" | "create">("create");
  const [selectedItem, setSelectedItem] = useState<LeavePolicy | null>(null);
  const [formData, setFormData] = useState<LeavePolicyFormData>({
    leave_type_id: "",
    grade_band_id: "",
    department_id: "",
    annual_entitlement: 0,
    carry_forward_limit: "",
    encashment_limit: "",
    accrual_rate: "",
    accrual_period: "",
    probation_eligible: false,
    min_service_months: 0,
    max_consecutive_days: "",
    requires_approval: true,
    effective_from: "",
    is_active: true,
  });

  const [deleteUuid, setDeleteUuid] = useState<string | null>(null);
  const [deleteName,setDeleteName]=useState('');
  const [localErrors,setLocalErrors]=useState<Record<string,string>>({});
  const timezone=useAppSelector(state=>state.auth.company?.timezone)||'Asia/Karachi';
  const company = useAppSelector(state => state.auth.company?.id);
  const user = useAppSelector(state => state.auth.user?.id);
  const typeCapabilities = useQuery({
    queryKey: ['leave-types', 'list', 'policy-capabilities', company, user, formData.leave_type_id],
    queryFn: () => leaveTypeService.getById(formData.leave_type_id),
    enabled: isModalOpen && !!formData.leave_type_id,
    staleTime: 0,
  });
  const selectedType = typeCapabilities.data;


  // ---------- Handlers ----------
  const populateForm = (item: LeavePolicy) => {
    setLocalErrors({});createMutation.reset();updateMutation.reset();
    setSelectedItem(item);
    setFormData({
      leave_type_id: item.leave_type?.uuid || item.leave_type?.id || "",
      grade_band_id: item.grade_band_id ?? "",
      department_id: item.department_id ?? "",
      annual_entitlement: item.annual_entitlement,
      carry_forward_limit: item.carry_forward_limit?.toString() ?? "",
      encashment_limit: item.encashment_limit?.toString() ?? "",
      accrual_rate: item.accrual_rate?.toString() ?? "",
      accrual_period: item.accrual_rate == null ? "" : ACCRUAL_PERIODS.some(option => option.value === item.accrual_period) ? item.accrual_period! : "",
      probation_eligible: item.probation_eligible,
      min_service_months: item.min_service_months,
      max_consecutive_days: item.max_consecutive_days?.toString() ?? "",
      requires_approval: item.requires_approval,
      effective_from: item.effective_from?.slice(0, 10) || "",
      is_active: item.is_active,
    });
  };

  const handleView = (item: LeavePolicy) => {
    populateForm(item);
    setModalMode("view");
    setIsModalOpen(true);
  };

  const handleEdit = (item: LeavePolicy) => {
    populateForm(item);
    setModalMode("edit");
    setIsModalOpen(true);
  };

  const handleCreate = () => {
    setLocalErrors({});createMutation.reset();updateMutation.reset();
    setSelectedItem(null);
    setFormData({
      leave_type_id: "",
      grade_band_id: "",
      department_id: "",
      annual_entitlement: 0,
      carry_forward_limit: "",
      encashment_limit: "",
      accrual_rate: "",
      accrual_period: "",
      probation_eligible: false,
      min_service_months: 0,
      max_consecutive_days: "",
      requires_approval: true,
      effective_from: companyDate(timezone),
      is_active: true,
    });
    setModalMode("create");
    setIsModalOpen(true);
  };

  const handleDelete = (uuid: string) => {deleteMutation.reset();setDeleteName(policies.find(row=>(row.uuid||row.id)===uuid)?.leave_type?.name||'policy');setDeleteUuid(uuid);};
  const confirmDelete = () => {
    if (deleteUuid) {
      deleteMutation.mutate(deleteUuid, { onSuccess: () => {setDeleteUuid(null);if (policies.length === 1 && page > 1) setPage(page - 1);} });
    }
  };

  const handleSave = () => {
    if(createMutation.isPending||updateMutation.isPending)return;
    const invalid:Record<string,string>={};
    if(modalMode==='create'&&!formData.leave_type_id)invalid.leave_type_id='Select a leave type.';
    if(!formData.effective_from)invalid.effective_from='Select an effective date.';
    const limits:[string,string,number|string,number,number,boolean][]=[
      ['annual_entitlement','Annual entitlement',formData.annual_entitlement,0,999.9,false],
      ['carry_forward_limit','Carry-forward limit',formData.carry_forward_limit,0,999.9,false],
      ['encashment_limit','Encashment limit',formData.encashment_limit,0,999.9,false],
      ['accrual_rate','Accrual rate',formData.accrual_rate,0,99.99,false],
      ['min_service_months','Minimum service',formData.min_service_months,0,120,true],
      ['max_consecutive_days','Maximum consecutive days',formData.max_consecutive_days,1,365,true]
    ];
    for(const [key,label,value,min,max,integer] of limits)if(value!==''&&(!Number.isFinite(Number(value))||Number(value)<min||Number(value)>max||integer&&!Number.isInteger(Number(value))))invalid[key]=`${label} must be ${integer?'a whole number ':''}between ${min} and ${max}.`;
    if(formData.accrual_rate!==''&&!formData.accrual_period)invalid.accrual_period='Select an accrual period when a rate is set.';
    if(modalMode==='create')for(const key of ['grade_band_id','department_id'] as const){const value=formData[key];if(value!==''&&(!Number.isInteger(value)||Number(value)<1))invalid[key]='Select a valid option.';}
    if(Number(formData.carry_forward_limit)>0||Number(formData.encashment_limit)>0){
      if(typeCapabilities.isFetching||typeCapabilities.isError||!selectedType)invalid.leave_type_id='Load leave type capabilities before setting positive limits.';
      else {if(Number(formData.carry_forward_limit)>0&&!selectedType.carry_forward_allowed)invalid.carry_forward_limit='Enable carry forward on the Leave Type before setting a positive limit.';if(Number(formData.encashment_limit)>0&&!selectedType.is_encashable)invalid.encashment_limit='Enable encashment on the Leave Type before setting a positive limit.';}
    }
    setLocalErrors(invalid);if(Object.keys(invalid).length)return;
    const payload = { ...formData, accrual_period: formData.accrual_rate === "" ? "" as const : formData.accrual_period };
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
  return <ListingPage title="Leave Policies" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search leave policies…">
 <p className="text-sm text-muted-foreground">Configure entitlement, accrual and eligibility by leave type, grade and department.</p>
 <section aria-label="Leave policies" className="min-w-0 border border-border bg-background">
 <ListingToolbar filters={<><Button variant="outline" size="icon" className={listingButton} aria-label="Refresh leave policies" disabled={isFetching} onClick={()=>void refetch()}><RefreshCw className="size-3.5"/></Button><span className="text-xs text-muted-foreground">Company policy configuration</span></>} actions={<Button permission="leave-policies.manage" className={listingButton} onClick={handleCreate}><PlusIcon className="size-3.5"/>Create policy</Button>}/>
 {error?<div className="p-5"><ApiErrorState error={error} onRetry={()=>void refetch()}/></div>:<ListingTable rows={policies} rowKey={row=>row.uuid||row.id} loading={isLoading?<AppLoader label="Loading leave policies…"/>:undefined} empty="No policies match your search." columns={[
 {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>(page-1)*perPage+index+1},
 {key:'type',label:'Leave type',render:row=><div><button className="whitespace-nowrap font-medium text-primary hover:underline" onClick={()=>handleView(row)}>{row.leave_type?.name??'—'}</button><p className="text-xs text-muted-foreground">{row.leave_type?.code}</p></div>},
 {key:'entitlement',label:'Days / year',className:'text-right tabular-nums',render:row=>row.annual_entitlement},
 {key:'grade',label:'Grade',render:row=>row.grade_band?.name??'All grades'},
 {key:'department',label:'Department',render:row=>row.department?.name??'All departments'},
 {key:'accrual',label:'Accrual',render:row=>row.accrual_rate==null?<span className="text-muted-foreground">Not configured</span>:<span className="capitalize">{row.accrual_rate} / {row.accrual_period??'—'}</span>},
 {key:'effective',label:'Effective from',className:'whitespace-nowrap',render:row=>row.effective_from?.split('T')[0]??'—'},
 {key:'status',label:'Status',render:row=><span className={`inline-block border px-2 py-1 text-xs ${row.is_active?'border-primary/15 bg-primary/5 text-primary':'border-border bg-muted/30 text-muted-foreground'}`}>{row.is_active?'Active':'Inactive'}</span>},
 {key:'actions',label:'Actions',className:'w-20 text-right',render:row=><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${row.leave_type?.name||'policy'}`}><MoreVertical className="size-4"/></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="rounded-none font-sidebar [&_[role=menuitem]]:rounded-none"><DropdownMenuItem onClick={()=>handleView(row)}><Eye className="size-3.5"/>View details</DropdownMenuItem><DropdownMenuItem permission="leave-policies.manage" onClick={()=>handleEdit(row)}><Pencil className="size-3.5"/>Edit</DropdownMenuItem><DropdownMenuItem permission="leave-policies.manage" className="text-destructive" onClick={()=>handleDelete(row.uuid||row.id)}><Trash2 className="size-3.5"/>Delete</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
 ]}/>}
 <ListingPagination page={page} pages={totalPages} total={totalEntries} count={policies.length} size={perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}} disabled={isFetching||!!error||!data}/>
 </section>
      {/* Modal */}
      <Dialog open={isModalOpen} onOpenChange={open=>{if (!createMutation.isPending && !updateMutation.isPending) setIsModalOpen(open);}}>
        <DialogContent className="rounded-none font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none [&_[data-slot=select-trigger]]:rounded-none sm:max-w-[740px] max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0">
          <DialogHeader className="shrink-0 border-b bg-muted/20 px-6 py-4">
            <DialogTitle>
              {modalMode === "create" ? "Add Leave Policy" : modalMode === "edit" ? "Edit Leave Policy" : "View Leave Policy"}
            </DialogTitle>
            <DialogDescription>
              {modalMode === "view" ? "Read-only view." :
               modalMode === "edit" ? "Only policy values can be updated (scope locked)." :
               "Set the scope, entitlement and eligibility rules for this policy."}
            </DialogDescription>
          </DialogHeader>
{typeCapabilities.isFetching && formData.leave_type_id && <p role="status" className="px-6 pt-4 text-xs text-muted-foreground">Checking leave type capabilities…</p>}
{typeCapabilities.error && <div className="px-6 pt-4"><ApiErrorState error={typeCapabilities.error} onRetry={() => void typeCapabilities.refetch()} /></div>}
<fieldset disabled={modalMode === "view" || createMutation.isPending || updateMutation.isPending} className="min-h-0 overflow-y-auto p-6 space-y-5 divide-y divide-border [&>section+section]:pt-5"><section className="space-y-4"><h3 className="text-sm font-semibold text-primary">Scope & effective date</h3><div className="grid grid-cols-1 gap-4 sm:grid-cols-2">            {/* Leave Type (disabled on edit/view) */}
            <div className="space-y-1.5">
              <label htmlFor="policy-leave_type_id" className="text-sm font-medium">Leave Type *</label>
              <SearchableSelect
                id="policy-leave_type_id"
                options={leaveTypeOptions}
                value={formData.leave_type_id || ""}
                onChange={v => setFormData(p => ({ ...p, leave_type_id: v as string }))}
                placeholder="Select leave type"
                groupLabel="Leave Types"
                allowAll={false}
                widthClass="w-full"
                disabled={modalMode !== "create" || isLoadingLeaveTypes || createMutation.isPending}
                multiple={false}
              />{fieldError('leave_type_id')}
            </div>

            {/* Effective From */}
            <div className="space-y-1.5">
              <label htmlFor="policy-effective_from" className="text-sm font-medium">Effective From *</label>
              <Input id="policy-effective_from" aria-invalid={!!localErrors.effective_from||!!fieldErrors.effective_from} type="date" value={formData.effective_from} onChange={e => setFormData(p => ({ ...p, effective_from: e.target.value }))} disabled={modalMode === "view"} />{fieldError('effective_from')}
            </div>

            {/* Grade Band (disabled on edit/view) */}
            <div className="space-y-1.5">
              <label htmlFor="policy-grade_band_id" className="text-sm font-medium">Grade Band</label>
              <SearchableSelect
                id="policy-grade_band_id"
                options={gradeBandOptions}
                value={formData.grade_band_id ? String(formData.grade_band_id) : ""}
                onChange={v => setFormData(p => ({ ...p, grade_band_id: v === "" ? "" : Number(v) }))}
                placeholder="Select grade band (optional)"
                groupLabel="Grade Bands"
                allowAll={false}
                widthClass="w-full"
                disabled={modalMode !== "create" || isLoadingGradeBands || createMutation.isPending}
                multiple={false}
              />
            </div>

            {/* Department (disabled on edit/view) */}
            <div className="space-y-1.5">
              <label htmlFor="policy-department_id" className="text-sm font-medium">Department</label>
              <SearchableSelect
                id="policy-department_id"
                options={departmentOptions}
                value={formData.department_id ? String(formData.department_id) : ""}
                onChange={v => setFormData(p => ({ ...p, department_id: v === "" ? "" : Number(v) }))}
                placeholder="Select department (optional)"
                groupLabel="Departments"
                allowAll={false}
                widthClass="w-full"
                disabled={modalMode !== "create" || isLoadingDepartments || createMutation.isPending}
                multiple={false}
              />
            </div>

</div></section><p className="text-xs text-muted-foreground">Leave type, grade and department are fixed after creation. Empty grade or department applies to all.</p><section className="space-y-4"><h3 className="text-sm font-semibold text-primary">Entitlement & accrual</h3><div className="grid grid-cols-1 gap-4 sm:grid-cols-2">            {/* Annual Entitlement */}
            <div className="space-y-1.5">
              <label htmlFor="policy-annual_entitlement" className="text-sm font-medium">Annual Entitlement *</label>
              <Input id="policy-annual_entitlement" aria-invalid={!!localErrors.annual_entitlement||!!fieldErrors.annual_entitlement} type="number" min={0} max={999.9} step="0.1" value={formData.annual_entitlement} onChange={e => setFormData(p => ({ ...p, annual_entitlement: Number(e.target.value) || 0 }))} disabled={modalMode === "view"} />{fieldError('annual_entitlement')}
            </div>

            {/* Carry Forward Limit */}
            <div className="space-y-1.5">
              <label htmlFor="policy-carry_forward_limit" className="text-sm font-medium">Carry Fwd Limit</label>
              <Input id="policy-carry_forward_limit" aria-invalid={!!localErrors.carry_forward_limit||!!fieldErrors.carry_forward_limit} type="number" step="0.1" min={0} max={selectedType?.carry_forward_allowed === false ? 0 : 999.9} value={formData.carry_forward_limit} onChange={e => setFormData(p => ({ ...p, carry_forward_limit: e.target.value }))} disabled={modalMode === "view"} />{fieldError('carry_forward_limit')}
              {selectedType?.carry_forward_allowed === false && <p className="text-xs text-amber-700">Enable carry forward on the Leave Type to set a positive limit.</p>}
            </div>

            {/* Encashment Limit */}
            <div className="space-y-1.5">
              <label htmlFor="policy-encashment_limit" className="text-sm font-medium">Encashment Limit</label>
              <Input id="policy-encashment_limit" aria-invalid={!!localErrors.encashment_limit||!!fieldErrors.encashment_limit} type="number" step="0.1" min={0} max={selectedType?.is_encashable === false ? 0 : 999.9} value={formData.encashment_limit} onChange={e => setFormData(p => ({ ...p, encashment_limit: e.target.value }))} disabled={modalMode === "view"} />{fieldError('encashment_limit')}
              {selectedType?.is_encashable === false && <p className="text-xs text-amber-700">Enable encashment on the Leave Type to set a positive limit.</p>}
            </div>

            {/* Accrual Rate */}
            <div className="space-y-1.5">
              <label htmlFor="policy-accrual_rate" className="text-sm font-medium">Accrual Rate</label>
              <Input id="policy-accrual_rate" aria-invalid={!!localErrors.accrual_rate||!!fieldErrors.accrual_rate} type="number" step="0.01" min={0} max={99.99} value={formData.accrual_rate} onChange={e => setFormData(p => ({ ...p, accrual_rate: e.target.value, accrual_period: e.target.value === "" ? "" : p.accrual_period }))} disabled={modalMode === "view"} />{fieldError('accrual_rate')}
            </div>

            <p className="text-xs text-muted-foreground sm:col-span-2">Clear the accrual rate to disable accrual and clear its period.</p>
            {/* Accrual Period */}
            <div className="space-y-1.5">
              <label htmlFor="policy-accrual-period" className="text-sm font-medium">Accrual Period</label>
              <Select value={formData.accrual_period || "unspecified"} onValueChange={v => setFormData(p => ({ ...p, accrual_period: v === "unspecified" ? "" : v as AccrualPeriod }))} disabled={modalMode === "view" || createMutation.isPending || updateMutation.isPending || formData.accrual_rate === ""}>
                <SelectTrigger id="policy-accrual-period" className="w-full"><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent><SelectItem value="unspecified">Not specified</SelectItem>{ACCRUAL_PERIODS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
              </Select>{fieldError('accrual_period')}
            </div>

</div></section><section className="space-y-4"><h3 className="text-sm font-semibold text-primary">Eligibility & approval</h3><div className="grid grid-cols-1 gap-4 sm:grid-cols-2">            {/* Min Service Months */}
            <div className="space-y-1.5">
              <label htmlFor="policy-min_service_months" className="text-sm font-medium">Min Service (months)</label>
              <Input id="policy-min_service_months" aria-invalid={!!localErrors.min_service_months||!!fieldErrors.min_service_months} type="number" min={0} max={120} value={formData.min_service_months} onChange={e => setFormData(p => ({ ...p, min_service_months: Number(e.target.value) || 0 }))} disabled={modalMode === "view"} />{fieldError('min_service_months')}
            </div>

            {/* Max Consecutive Days */}
            <div className="space-y-1.5">
              <label htmlFor="policy-max_consecutive_days" className="text-sm font-medium">Max Consecutive Days</label>
              <Input id="policy-max_consecutive_days" aria-invalid={!!localErrors.max_consecutive_days||!!fieldErrors.max_consecutive_days} type="number" min={1} max={365} value={formData.max_consecutive_days} onChange={e => setFormData(p => ({ ...p, max_consecutive_days: e.target.value }))} disabled={modalMode === "view"} placeholder="Optional" />{fieldError('max_consecutive_days')}
            </div>

            {/* Checkboxes */}
            <label htmlFor="policy-probation_eligible" className="flex cursor-pointer items-center justify-between gap-3 rounded-none border border-border px-3 py-2.5"><span><span className="block text-sm font-medium text-foreground">Probation eligible</span><span className="block text-xs text-muted-foreground">Allow leave during probation.</span></span><Switch id="policy-probation_eligible" checked={formData.probation_eligible} onCheckedChange={v=>setFormData(p=>({...p,probation_eligible:v === true}))} /></label>
            <label htmlFor="policy-requires_approval" className="flex cursor-pointer items-center justify-between gap-3 rounded-none border border-border px-3 py-2.5"><span><span className="block text-sm font-medium text-foreground">Approval required</span><span className="block text-xs text-muted-foreground">Require approval before leave is granted.</span></span><Switch id="policy-requires_approval" checked={formData.requires_approval} onCheckedChange={v=>setFormData(p=>({...p,requires_approval:v === true}))} /></label>
            <label htmlFor="policy-is_active" className="flex cursor-pointer items-center justify-between gap-3 rounded-none border border-border px-3 py-2.5"><span><span className="block text-sm font-medium text-foreground">Active policy</span><span className="block text-xs text-muted-foreground">Make this policy available for use.</span></span><Switch id="policy-is_active" checked={formData.is_active} onCheckedChange={v=>setFormData(p=>({...p,is_active:v === true}))} /></label>
</div></section></fieldset>
          <div className="shrink-0 border-t border-border px-6 py-3 text-xs text-muted-foreground">Policy changes do not reset or credit existing balances, or change the approval hierarchy.</div>
          {!!mutationError&&<div className="px-6 pb-4"><ApiErrorState error={mutationError}/></div>}
          <DialogFooter className="shrink-0 border-t bg-muted/20 px-6 py-4">
            {modalMode !== "view" ? (
              <>
                <Button variant="outline" disabled={createMutation.isPending || updateMutation.isPending} onClick={() => setIsModalOpen(false)}>Cancel</Button>
                <Button className="bg-primary text-primary-foreground hover:bg-primary/90" onClick={handleSave} disabled={createMutation.isPending || updateMutation.isPending}>
                  {(createMutation.isPending || updateMutation.isPending) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {modalMode === "create" ? "Create policy" : "Save changes"}
                </Button>
              </>
            ) : (
              <Button variant="outline" onClick={() => setIsModalOpen(false)}>Close</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteUuid} onOpenChange={open=>{if (!open && !deleteMutation.isPending) setDeleteUuid(null);}}>
        <AlertDialogContent className="rounded-none font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none">
          <AlertDialogHeader><AlertDialogTitle>Delete Policy?</AlertDialogTitle><AlertDialogDescription>Delete the policy for “{deleteName}”? The server will check for existing references.</AlertDialogDescription></AlertDialogHeader>
          {!!deleteMutation.error&&<ApiErrorState error={deleteMutation.error}/>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={e=>{e.preventDefault();confirmDelete();}} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={deleteMutation.isPending}>
              {deleteMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ListingPage>;
}
