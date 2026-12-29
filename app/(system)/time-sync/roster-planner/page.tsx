"use client";

import { AppLoader } from "@/components/ui/app-loader";
import { ApiErrorState } from "@/components/ui/api-error-state";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { RosterAssignmentModal } from './components/roster-assignment-modal';
import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {ListingToolbar,ListingTable,ListingPagination,listingButton} from "@/components/shared/listing-ui";
import {Popover,PopoverContent,PopoverTrigger} from "@/components/ui/popover";
import {Label} from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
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
import {MoreVertical,RefreshCw,PlusIcon,Eye,Pencil,Trash2,SlidersHorizontal,ChevronDown,Users,Clock3,CalendarDays,ListFilter} from 'lucide-react';
import toast from "react-hot-toast";

import { useEmployees } from "@/hooks/useEmployees";
import { useShifts } from "@/hooks/useShifts";
import { useRosterTemplates } from "@/hooks/useRosterTemplates";
import {
  useRosters,
  useCreateRoster,
  useUpdateRoster,
  useDeleteRoster,
  usePublishRosters,
} from "@/hooks/useRosters";
import SearchableSelect from "@/components/ui/searchable-select";
import type { Option } from "@/components/ui/searchable-select";
import type { RosterAssignment, RosterFormData, RosterStatus } from "@/types/roster";

const DEFAULT_PER_PAGE = 10;

const STATUS_OPTIONS: { value: RosterStatus; label: string }[] = [
  { value: "scheduled", label: "Scheduled (draft)" },
  { value: "published", label: "Published" },
  { value: "confirmed", label: "Confirmed" },
];

const RosterListingPage: React.FC = () => {
  // Table state
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [employeeFilterId, setEmployeeFilterId] = useState<string>("");

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const changePage = (value: React.SetStateAction<number>) => { setSelectedIds([]); setPage(value); };

  // Fetch dropdown data
  const { data: employeesRaw, isLoading: isLoadingEmployees } = useEmployees({
    per_page: 1000,
    detailed: 0,
  });
  const employees = useMemo(() => employeesRaw ?? [], [employeesRaw]);
  const employeeOptions: Option[] = useMemo(
    () =>
      employees.map((e) => ({
        value: String(e.uuid),
        label: `${e.employee_code} – ${e.name}`,
      })),
    [employees]
  );

  const { data: shiftsRaw, isLoading: isLoadingShifts } = useShifts({ per_page: 1000 });
  const shifts = useMemo(() => shiftsRaw?.data?.data ?? [], [shiftsRaw]);
  const shiftOptions: Option[] = useMemo(
    () => [
      { value: "", label: "— None —" },
      ...shifts.map((s) => ({
        value: String(s.uuid ?? s.id),
        label: `${s.name} (${s.code})`,
      })),
    ],
    [shifts]
  );

  const { data: templatesRaw, isLoading: isLoadingTemplates } = useRosterTemplates({
    per_page: 1000,
  });
  const templates = useMemo(() => templatesRaw?.data ?? [], [templatesRaw]);
  const templateOptions: Option[] = useMemo(
    () => [
      { value: "", label: "— None —" },
      ...templates.map((t) => ({
        value: String(t.id),
        label: t.name,
      })),
    ],
    [templates]
  );

  // Fetch roster data
  const { data, isLoading, isFetching, error, refetch } = useRosters({
    page,
    per_page: perPage,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    status: statusFilter !== "all" ? statusFilter : undefined,
    employee_id: employeeFilterId || undefined,
  });

  const rosters = useMemo(() => data?.data ?? [], [data]);
  const totalEntries = data?.meta?.total ?? 0;
  const totalPages = data?.meta?.last_page ?? 1;

  // Mutations
  const createMutation = useCreateRoster();
  const updateMutation = useUpdateRoster();
  const deleteMutation = useDeleteRoster();
  const publishMutation = usePublishRosters();

  const isSaving = createMutation.isPending || updateMutation.isPending;

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"view" | "edit" | "create">("create");
  const [selectedItem, setSelectedItem] = useState<RosterAssignment | null>(null);
  const [formData, setFormData] = useState<RosterFormData>({
    employee_id: "",
    shift_id: "",
    roster_date: "",
    is_weekly_off: false,
    is_holiday: false,
    status: "scheduled",
    notes: "",
    template_id: "",
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [deleteUuid, setDeleteUuid] = useState<string | null>(null);

  // CRUD handlers
  const handleView = (item: RosterAssignment) => {
    setSelectedItem(item);
    setFormData({
      employee_id: String(item.employee_id),
      shift_id: item.shift_id == null ? "" : String(item.shift_id),
      roster_date: item.roster_date.slice(0, 10),
      is_weekly_off: item.is_weekly_off,
      is_holiday: item.is_holiday,
      status: item.status,
      notes: item.notes ?? "",
      template_id: item.template_id == null ? "" : String(item.template_id),
    });
    setModalMode("view");
    setIsModalOpen(true);
  };

  const handleEdit = (item: RosterAssignment) => {
    setSelectedItem(item);
    setFormData({
      employee_id: String(item.employee_id),
      shift_id: item.shift_id == null ? "" : String(item.shift_id),
      roster_date: item.roster_date.slice(0, 10),
      is_weekly_off: item.is_weekly_off,
      is_holiday: item.is_holiday,
      status: item.status,
      notes: item.notes ?? "",
      template_id: item.template_id == null ? "" : String(item.template_id),
    });
    setModalMode("edit");
    setIsModalOpen(true);
  };

  const handleCreate = () => { setCreateOpen(true); };
  const handleDelete = (uuid: string) => setDeleteUuid(uuid);

  const confirmDelete = () => {
    if (deleteUuid) {
      deleteMutation.mutate(deleteUuid, { onSuccess: () => { setDeleteUuid(null); setSelectedIds(ids => ids.filter(id => id !== deleteUuid)); if (rosters.length === 1 && page > 1) setPage(page - 1); } });
    }
  };

  const handleSave = () => {
    if (!formData.employee_id) {
      toast.error("Employee is required");
      return;
    }
    if (!formData.roster_date) {
      toast.error("Roster date is required");
      return;
    }

    if (isSaving) return;
    const payload = { ...formData };

    if (modalMode === "create") {
      createMutation.mutate(payload, { onSuccess: () => setIsModalOpen(false) });
    } else if (selectedItem) {
      updateMutation.mutate(
        { uuid: selectedItem.id, data: payload },
        { onSuccess: () => setIsModalOpen(false) }
      );
    }
  };

  // Bulk publish handler
  const handlePublishSelected = () => {
    if (selectedIds.length === 0) {
      toast.error("Select at least one roster to publish");
      return;
    }
    publishMutation.mutate(selectedIds, {
      onSuccess: () => setSelectedIds([]),
    });
  };

  const resetSelection=()=>{setPage(1);setSelectedIds([]);};
  const selectedOnPage=rosters.filter(row=>selectedIds.includes(row.id));
  const allSelected=rosters.length>0&&selectedOnPage.length===rosters.length;
  return (
    <div className="min-w-0 space-y-4 py-2 font-sidebar [&_button:not([role=switch])]:rounded-none">
      <header><h1 className="text-2xl font-semibold tracking-tight text-primary">Roster Planner</h1><p className="mt-1 text-sm text-muted-foreground">Plan employee shifts, review assignments and publish selected rosters.</p></header>
      <section aria-label="Roster assignments" className="min-w-0 overflow-hidden border border-border bg-background">
        <ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton+' bg-brand-500/30'}><SlidersHorizontal className="size-3.5"/>Filter{dateFrom||dateTo||employeeFilterId||statusFilter!=='all'?' (active)':''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-[min(380px,calc(100vw-2rem))] space-y-4 rounded-none font-sidebar [&_input]:rounded-none"><h2 className="text-sm font-semibold text-primary">Filter assignments</h2><div className="space-y-2"><Label htmlFor="planner-employee">Employee</Label><SearchableSelect id="planner-employee" icon={Users} options={employeeOptions} value={employeeFilterId} allLabel="All employees" widthClass="w-full" disabled={isLoadingEmployees} onChange={value=>{setEmployeeFilterId(value);resetSelection();}}/></div><div className="grid grid-cols-2 gap-3"><div className="space-y-2"><Label htmlFor="planner-from">From date</Label><Input id="planner-from" type="date" value={dateFrom} max={dateTo||undefined} onChange={event=>{setDateFrom(event.target.value);resetSelection();}}/></div><div className="space-y-2"><Label htmlFor="planner-to">To date</Label><Input id="planner-to" type="date" value={dateTo} min={dateFrom||undefined} onChange={event=>{setDateTo(event.target.value);resetSelection();}}/></div></div><div className="space-y-2"><Label htmlFor="planner-status">Status</Label><SearchableSelect id="planner-status" icon={ListFilter} options={STATUS_OPTIONS} value={statusFilter==='all'?'':statusFilter} allLabel="All statuses" widthClass="w-full" onChange={value=>{setStatusFilter(value||'all');resetSelection();}}/></div><Button variant="outline" className={listingButton} onClick={()=>{setDateFrom('');setDateTo('');setEmployeeFilterId('');setStatusFilter('all');resetSelection();}}>Clear filters</Button></PopoverContent></Popover><Button variant="outline" size="icon" className={listingButton} aria-label="Refresh roster assignments" disabled={isFetching} onClick={()=>{setSelectedIds([]);void refetch();}}><RefreshCw className="size-3.5"/></Button>{selectedIds.length>0&&<><span className="text-xs text-muted-foreground">{selectedIds.length} selected</span><Button variant="ghost" className={listingButton} disabled={publishMutation.isPending} onClick={()=>setSelectedIds([])}>Clear selection</Button></>}</>} actions={<>{selectedIds.length>0&&<Button permission="roster_assignment.publish" variant="outline" className={listingButton} disabled={publishMutation.isPending||isFetching} onClick={handlePublishSelected}>{publishMutation.isPending?<AppLoader variant="inline" label="Publishing…"/>:`Publish Selected (${selectedIds.length})`}</Button>}<Button permission="roster_assignment.create" className={listingButton} onClick={handleCreate} disabled={createMutation.isPending}><PlusIcon className="size-3.5"/>Add Assignment</Button></>}/>
        {publishMutation.error&&<div className="p-4"><ApiErrorState error={publishMutation.error}/></div>}
        {error?<div className="p-5"><ApiErrorState error={error} onRetry={()=>void refetch()}/></div>:<ListingTable rows={rosters} rowKey={row=>row.id} isSelected={row=>selectedIds.includes(row.id)} loading={isLoading?<AppLoader label="Loading roster assignments…"/>:undefined} empty="No roster assignments match the selected filters." columns={[
          {key:'select',label:<Checkbox aria-label="Select all assignments on this page" checked={allSelected?true:selectedOnPage.length?'indeterminate':false} disabled={isFetching||publishMutation.isPending||!rosters.length} onCheckedChange={checked=>setSelectedIds(checked===true?rosters.map(row=>row.id):[])}/>,className:'w-12',render:row=><Checkbox aria-label={`Select assignment for ${row.employee?.name??row.employee_id}`} checked={selectedIds.includes(row.id)} disabled={isFetching||publishMutation.isPending} onCheckedChange={checked=>setSelectedIds(ids=>checked===true?[...new Set([...ids,row.id])]:ids.filter(id=>id!==row.id))}/>},
          {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>(page-1)*perPage+index+1},
          {key:'employee',label:'Employee',render:row=><div><p className="font-medium text-primary">{row.employee?.name??'Employee unavailable'}</p><p className="text-xs text-muted-foreground">{row.employee?.employee_code??'—'}</p></div>},
          {key:'shift',label:'Shift',render:row=><div><p className="font-medium">{row.shift?.name??'No shift assigned'}</p>{row.shift&&<p className="text-xs tabular-nums text-muted-foreground">{row.shift.start_time?.slice(0,5)??'—'} – {row.shift.end_time?.slice(0,5)??'—'}</p>}</div>},
          {key:'date',label:'Date',className:'whitespace-nowrap tabular-nums',render:row=>row.roster_date.slice(0,10)},
          {key:'status',label:'Status',className:'w-36',render:row=><span title={row.status} className={'inline-block max-w-32 truncate whitespace-nowrap border px-2 py-1 text-xs '+(row.status==='scheduled'?'border-brand-500/40 bg-brand-500/15 text-primary':'border-primary/15 bg-primary/5 text-primary')}>{STATUS_OPTIONS.find(option=>option.value===row.status)?.label??row.status}</span>},
          {key:'type',label:'Day type',render:row=>[row.is_weekly_off?'Weekly off':'',row.is_holiday?'Holiday':''].filter(Boolean).join(' · ')||'Working day'},
          {key:'actions',label:'Actions',className:'w-20 text-right',render:row=><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${row.employee?.name??row.employee_id}`}><MoreVertical className="size-4"/></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-44 rounded-none font-sidebar [&_[role=menuitem]]:rounded-none"><DropdownMenuItem onSelect={()=>handleView(row)}><Eye className="size-3.5"/>View details</DropdownMenuItem><DropdownMenuItem permission="roster_assignment.edit" onSelect={()=>handleEdit(row)}><Pencil className="size-3.5"/>Edit</DropdownMenuItem><DropdownMenuItem permission="roster_assignment.delete" className="text-destructive" onSelect={()=>handleDelete(row.id)}><Trash2 className="size-3.5"/>Delete</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
        ]}/>}
        <ListingPagination page={data?.meta?.current_page??page} pages={Math.max(1,totalPages)} total={totalEntries} count={rosters.length} size={data?.meta?.per_page??perPage} onPage={changePage} onSize={value=>{setPerPage(value);resetSelection();}} disabled={isFetching||publishMutation.isPending}/>
      </section>

      {createOpen && <RosterAssignmentModal onClose={() => setCreateOpen(false)} />}
      {/* Modal */}
      <Dialog open={isModalOpen} onOpenChange={open => { if (!isSaving) setIsModalOpen(open); }}>
        <DialogContent className="rounded-none border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none [&_input]:rounded-none [&_textarea]:rounded-none flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
          <DialogHeader className="border-b bg-muted/30 px-6 py-5 pr-14 text-left">
            <DialogTitle>
              {modalMode === "create"
                ? "Add Assignment"
                : modalMode === "edit"
                ? "Edit Assignment"
                : "View Assignment"}
            </DialogTitle>
            <DialogDescription>
              {modalMode === "view"
                ? "Read‑only view."
                : "Choose an employee and date, then assign a shift and scheduling options."}
            </DialogDescription>
          </DialogHeader>
          <fieldset disabled={isSaving} className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto px-6 py-5 sm:grid-cols-2">
            {/* Employee */}
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="assignment-employee" className="text-sm font-medium">Employee *</label>
              <SearchableSelect
                id="assignment-employee" icon={Users}
                options={employeeOptions.some(option => option.value === formData.employee_id) || !formData.employee_id ? employeeOptions : [...employeeOptions, { value: formData.employee_id, label: selectedItem?.employee?.name ?? `Saved employee (${formData.employee_id})` }]}
                value={formData.employee_id}
                onChange={(v) =>
                  setFormData((p) => ({ ...p, employee_id: v as string }))
                }
                placeholder="Select employee"
                groupLabel="Employees"
                allowAll={false}
                widthClass="w-full"
                disabled={modalMode === "view" || isLoadingEmployees}
                multiple={false}
              />
            </div>
            {/* Shift */}
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="assignment-shift" className="text-sm font-medium">Shift</label>
              <SearchableSelect
                id="assignment-shift" icon={Clock3}
                options={shiftOptions.some(option => option.value === formData.shift_id) || !formData.shift_id ? shiftOptions : [...shiftOptions, { value: formData.shift_id, label: selectedItem?.shift?.name ?? `Saved shift (${formData.shift_id})` }]}
                value={formData.shift_id}
                onChange={(v) =>
                  setFormData((p) => ({ ...p, shift_id: v as string }))
                }
                placeholder="Select shift (optional)"
                groupLabel="Shifts"
                allowAll={false}
                widthClass="w-full"
                disabled={modalMode === "view" || isLoadingShifts}
                multiple={false}
              />
            </div>
            {/* Date */}
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="assignment-date" className="text-sm font-medium">Date *</label>
              <Input id="assignment-date"
                type="date"
                value={formData.roster_date}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, roster_date: e.target.value }))
                }
                disabled={modalMode === "view"}
              />
            </div>
            {/* Checkboxes */}
            <div className="flex flex-wrap items-center gap-4 rounded-none border bg-muted/30 p-3 sm:col-span-2">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={formData.is_weekly_off}
                  onCheckedChange={(c) =>
                    setFormData((p) => ({ ...p, is_weekly_off: !!c }))
                  }
                  disabled={modalMode === "view"}
                />
                Weekly Off
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={formData.is_holiday}
                  onCheckedChange={(c) =>
                    setFormData((p) => ({ ...p, is_holiday: !!c }))
                  }
                  disabled={modalMode === "view"}
                />
                Holiday
              </label>
            </div>
            {/* Status */}
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="assignment-status" className="text-sm font-medium">Status</label>
              <Select
                value={formData.status}
                onValueChange={(v) =>
                  setFormData((p) => ({ ...p, status: v as RosterStatus }))
                }
                disabled={modalMode === "view"}
              >
                <SelectTrigger id="assignment-status" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {/* Template */}
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="assignment-template" className="text-sm font-medium">Template</label>
              <SearchableSelect
                id="assignment-template" icon={CalendarDays}
                options={templateOptions.some(option => option.value === formData.template_id) || !formData.template_id ? templateOptions : [...templateOptions, { value: formData.template_id, label: selectedItem?.template?.name ?? `Saved template (${formData.template_id})` }]}
                value={formData.template_id}
                onChange={(v) =>
                  setFormData((p) => ({ ...p, template_id: v as string }))
                }
                placeholder="Select template (optional)"
                groupLabel="Templates"
                allowAll={false}
                widthClass="w-full"
                disabled={modalMode === "view" || isLoadingTemplates}
                multiple={false}
              />
            </div>
            {/* Notes */}
            <div className="min-w-0 space-y-1.5 sm:col-span-2">
              <label htmlFor="assignment-notes" className="text-sm font-medium">Notes</label>
              <textarea id="assignment-notes" className="min-h-24 w-full rounded-none border border-input px-3 py-2 text-sm"
                value={formData.notes}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, notes: e.target.value }))
                }
                disabled={modalMode === "view"}
                maxLength={2000}
              />
            </div>
          </fieldset>
          {modalMode!=="view"&&(createMutation.error||updateMutation.error)&&<div className="px-6 pb-4"><ApiErrorState error={modalMode==="create"?createMutation.error:updateMutation.error}/></div>}
          <DialogFooter className="shrink-0 border-t bg-muted/30 px-6 py-4">
            {modalMode !== "view" ? (
              <>
                <Button variant="outline" disabled={isSaving} onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={handleSave}
                  disabled={
                    createMutation.isPending || updateMutation.isPending
                  }
                >
                  {(createMutation.isPending || updateMutation.isPending) && (
                    <AppLoader variant="inline" label="Please wait…" />
                  )}
                  {modalMode === "create" ? "Create assignment" : "Save changes"}
                </Button>
              </>
            ) : (
              <Button variant="outline" onClick={() => setIsModalOpen(false)}>
                Close
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog
        open={!!deleteUuid}
        onOpenChange={open => { if (!open && !deleteMutation.isPending) setDeleteUuid(null); }}
      >
        <AlertDialogContent className="rounded-none border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Assignment?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteMutation.error&&<ApiErrorState error={deleteMutation.error}/>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={event => { event.preventDefault(); confirmDelete(); }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending && (
                <AppLoader variant="inline" label="Please wait…" />
              )}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default RosterListingPage;
