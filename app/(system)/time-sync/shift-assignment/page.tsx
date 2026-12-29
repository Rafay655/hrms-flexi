"use client";

import { AppLoader } from "@/components/ui/app-loader";
import { ApiErrorState } from "@/components/ui/api-error-state";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import React, { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,listingButton} from "@/components/shared/listing-ui";
import {Popover,PopoverTrigger,PopoverContent} from "@/components/ui/popover";
import {Label} from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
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
import {MoreVertical,RefreshCw,PlusIcon,Eye,Pencil,Trash2,SlidersHorizontal,ChevronDown,ListFilter,Users,Clock3} from 'lucide-react';

import { useEmployees } from "@/hooks/useEmployees";
import { useShifts } from "@/hooks/useShifts";
import {
  useShiftAssignments,
  useCreateShiftAssignment,
  useUpdateShiftAssignment,
  useDeleteShiftAssignment,
} from "@/hooks/useShiftAssignments";
import SearchableSelect from "@/components/ui/searchable-select";
import type { Option } from "@/components/ui/searchable-select";
import type { ShiftAssignment, ShiftAssignmentFormData } from "@/types/shift-assignment";

const DEFAULT_PER_PAGE = 10;

function useDebounced<T>(value: T, delay = 400) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);

  return debounced;
}

function formatDateOnly(date?: string | null) {
  if (!date) return "";
  return date.slice(0, 10);
}

function ShiftAssignmentListingPage() {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounced(search, 400);
  const [activeFilter, setActiveFilter] = useState<string>("all");

  const isActiveParam =
    activeFilter === "all" ? undefined : activeFilter === "active" ? 1 : 0;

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
  const shifts = useMemo(() => {
    if (!shiftsRaw) return [];
    return shiftsRaw?.data?.data ?? [];
  }, [shiftsRaw]);

  const shiftOptions: Option[] = useMemo(
    () =>
      shifts.map((s) => ({
        value: String(s.uuid ?? s.id),
        label: `${s.name} (${s.code})`,
      })),
    [shifts]
  );

  const { data, isLoading, isFetching, error, refetch } = useShiftAssignments({
    page,
    per_page: perPage,
    search: debouncedSearch || undefined,
    is_active: isActiveParam,
  });

  const assignments = useMemo(() => data?.data ?? [], [data]);
  const totalEntries = data?.meta?.total ?? 0;
  const totalPages = data?.meta?.last_page ?? 1;

  const createMutation = useCreateShiftAssignment();
  const updateMutation = useUpdateShiftAssignment();
  const deleteMutation = useDeleteShiftAssignment();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"view" | "edit" | "create">("create");
  const [selectedItem, setSelectedItem] = useState<ShiftAssignment | null>(null);
  const [formData, setFormData] = useState<ShiftAssignmentFormData>({
    employee_id: "",
    shift_id: "",
    valid_from: "",
    valid_to: null,
    is_active: true,
  });

  const isSaving = createMutation.isPending || updateMutation.isPending;
  const [formError, setFormError] = useState("");

  const [deleteUuid, setDeleteUuid] = useState<string | null>(null);





  const fillForm = (item: ShiftAssignment) => {
    setFormError("");
    setSelectedItem(item);
    setFormData({
      employee_id: String(item.employee_id),
      shift_id: String(item.shift_id),
      valid_from: formatDateOnly(item.valid_from),
      valid_to: item.valid_to ? formatDateOnly(item.valid_to) : null,
      is_active: item.is_active,
    });
  };

  const handleView = (item: ShiftAssignment) => {
    fillForm(item);
    setModalMode("view");
    setIsModalOpen(true);
  };

  const handleEdit = (item: ShiftAssignment) => {
    fillForm(item);
    setModalMode("edit");
    setIsModalOpen(true);
  };

  const handleCreate = () => {
    setFormError("");
    setSelectedItem(null);
    setFormData({
      employee_id: "",
      shift_id: "",
      valid_from: "",
      valid_to: null,
      is_active: true,
    });
    setModalMode("create");
    setIsModalOpen(true);
  };

  const handleDelete = (uuid: string) => setDeleteUuid(uuid);

  const confirmDelete = () => {
    if (deleteUuid) {
      deleteMutation.mutate(deleteUuid, { onSuccess: () => { setDeleteUuid(null); if (assignments.length === 1 && page > 1) setPage(page - 1); } });
    }
  };

  const handleSave = () => {
    if (isSaving || modalMode === "view") return;
    if (!formData.employee_id) return setFormError("Choose an employee.");
    if (!formData.shift_id) return setFormError("Choose a shift.");
    if (!formData.valid_from) return setFormError("Choose a start date.");
    if (formData.valid_to && formData.valid_to < formData.valid_from) {
      return setFormError("End date must be on or after the start date.");
    }

    const payload = { ...formData };

    if (modalMode === "create") {
      createMutation.mutate(payload, { onSuccess: () => setIsModalOpen(false) });
    } else if (modalMode === "edit" && selectedItem) {
      updateMutation.mutate(
        { uuid: selectedItem.id, data: payload },
        { onSuccess: () => setIsModalOpen(false) }
      );
    }
  };

  return (
    <ListingPage title="Shift Assignments" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search by employee, shift, or code…">
      <p className="text-sm text-muted-foreground">Assign shifts to employees and manage their effective dates.</p>
      <section aria-label="Shift assignments" className="min-w-0 overflow-hidden border border-border bg-background">
        <ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton+' bg-brand-500/30'}><SlidersHorizontal className="size-3.5"/>Filter{activeFilter!=='all'?' (1)':''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-72 space-y-4 rounded-none font-sidebar"><h2 className="text-sm font-semibold text-primary">Filter assignments</h2><div className="space-y-2"><Label htmlFor="assignment-status">Status</Label><SearchableSelect id="assignment-status" icon={ListFilter} aria-label="Filter by status" widthClass="w-full" options={[{value:'active',label:'Active'},{value:'inactive',label:'Inactive'}]} value={activeFilter==='all'?'':activeFilter} allLabel="All statuses" onChange={value=>{setActiveFilter(value||'all');setPage(1);}}/></div><Button variant="outline" className={listingButton} onClick={()=>{setActiveFilter('all');setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button variant="outline" size="icon" className={listingButton} aria-label="Refresh shift assignments" disabled={isFetching} onClick={()=>void refetch()}><RefreshCw className="size-3.5"/></Button></>} actions={<Button permission="shift_assignment.create" className={listingButton} onClick={handleCreate} disabled={createMutation.isPending}><PlusIcon className="size-3.5"/>Assign Shift</Button>}/>
        {error?<div className="p-5"><ApiErrorState error={error} onRetry={()=>void refetch()}/></div>:<ListingTable rows={assignments} rowKey={row=>row.id} loading={isLoading?<AppLoader label="Loading shift assignments…"/>:undefined} empty={search||activeFilter!=='all'?'No assignments match your search or filters.':'No shift assignments yet.'} columns={[
          {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>(page-1)*perPage+index+1},
          {key:'employee',label:'Employee',render:row=><div><p className="font-medium text-primary">{row.employee?.name??'Employee unavailable'}</p><p className="text-xs text-muted-foreground">{row.employee?.employee_code??'—'}</p></div>},
          {key:'shift',label:'Shift',render:row=><div><p className="font-medium">{row.shift?.name??'Shift unavailable'}</p><p className="text-xs text-muted-foreground">{row.shift?.code??'—'}</p></div>},
          {key:'from',label:'Start date',className:'whitespace-nowrap tabular-nums',render:row=>formatDateOnly(row.valid_from)||'—'},
          {key:'to',label:'End date',className:'whitespace-nowrap tabular-nums',render:row=>formatDateOnly(row.valid_to)||'Ongoing'},
          {key:'status',label:'Status',className:'w-28',render:row=><span className={'inline-block whitespace-nowrap border px-2 py-1 text-xs '+(row.is_active?'border-primary/15 bg-primary/5 text-primary':'border-destructive/20 bg-destructive/5 text-destructive')}>{row.is_active?'Active':'Inactive'}</span>},
          {key:'actions',label:'Actions',className:'w-20 text-right',render:row=><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${row.employee?.name??row.employee_id}`}><MoreVertical className="size-4"/></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-44 rounded-none font-sidebar [&_[role=menuitem]]:rounded-none"><DropdownMenuItem onSelect={()=>handleView(row)}><Eye className="size-3.5"/>View details</DropdownMenuItem><DropdownMenuItem permission="shift_assignment.edit" onSelect={()=>handleEdit(row)}><Pencil className="size-3.5"/>Edit</DropdownMenuItem><DropdownMenuItem permission="shift_assignment.delete" className="text-destructive" onSelect={()=>handleDelete(row.id)}><Trash2 className="size-3.5"/>Delete</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
        ]}/>}
        <ListingPagination page={data?.meta?.current_page??page} pages={Math.max(1,totalPages)} total={totalEntries} count={assignments.length} size={data?.meta?.per_page??perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}} disabled={isFetching||search!==debouncedSearch}/>
      </section>

      <Dialog open={isModalOpen} onOpenChange={open => { if (!isSaving) setIsModalOpen(open); }}>
        <DialogContent className="rounded-none border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none [&_input]:rounded-none flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
          <DialogHeader className="border-b bg-muted/30 px-6 py-5 pr-14 text-left"><DialogTitle>{modalMode === "create" ? "Assign shift" : modalMode === "edit" ? "Edit shift assignment" : "Shift assignment details"}</DialogTitle><DialogDescription>Choose an employee and shift, then set when the assignment applies.</DialogDescription></DialogHeader>
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={event => { event.preventDefault(); handleSave(); }} noValidate>
            <fieldset disabled={isSaving || modalMode === "view"} className="min-h-0 min-w-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {formError && <p role="alert" className="rounded-none border border-red-200 bg-red-50 p-3 text-sm text-red-700">{formError}</p>}
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <div className="min-w-0 space-y-1.5"><label htmlFor="assignment-employee" className="text-sm font-medium">Employee *</label><SearchableSelect id="assignment-employee" icon={Users} allowAll={false} widthClass="w-full" options={employeeOptions.some(option => option.value === formData.employee_id) || !formData.employee_id ? employeeOptions : [...employeeOptions, { value: formData.employee_id, label: selectedItem?.employee?.name ?? `Saved employee (${formData.employee_id})` }]} value={formData.employee_id} placeholder="Choose an employee" disabled={isSaving || modalMode === "view" || isLoadingEmployees} onChange={value => { setFormError(""); setFormData(previous => ({ ...previous, employee_id: value })); }} /></div>
                <div className="min-w-0 space-y-1.5"><label htmlFor="assignment-shift" className="text-sm font-medium">Shift *</label><SearchableSelect id="assignment-shift" icon={Clock3} allowAll={false} widthClass="w-full" options={shiftOptions.some(option => option.value === formData.shift_id) || !formData.shift_id ? shiftOptions : [...shiftOptions, { value: formData.shift_id, label: selectedItem?.shift?.name ?? `Saved shift (${formData.shift_id})` }]} value={formData.shift_id} placeholder="Choose a shift" disabled={isSaving || modalMode === "view" || isLoadingShifts} onChange={value => { setFormError(""); setFormData(previous => ({ ...previous, shift_id: value })); }} /></div>
              </div>
              <section className="space-y-3 border-t pt-4"><div><h3 className="text-sm font-semibold">Assignment period</h3><p className="mt-1 text-xs text-muted-foreground">Leave the end date empty for an ongoing assignment.</p></div><div className="grid gap-4 sm:grid-cols-2">
                <div className="min-w-0 space-y-1.5"><label htmlFor="assignment-from" className="text-sm font-medium">Start date *</label><Input id="assignment-from" type="date" value={formData.valid_from} onChange={event => { setFormError(""); setFormData(previous => ({ ...previous, valid_from: event.target.value })); }} /></div>
                <div className="min-w-0 space-y-1.5"><label htmlFor="assignment-to" className="text-sm font-medium">End date (optional)</label><Input id="assignment-to" type="date" min={formData.valid_from || undefined} value={formData.valid_to ?? ""} onChange={event => { setFormError(""); setFormData(previous => ({ ...previous, valid_to: event.target.value || null })); }} /></div>
              </div></section>
              <label className="flex items-center gap-3 rounded-none border bg-muted/30 p-3 text-sm"><Checkbox checked={formData.is_active} onCheckedChange={value => setFormData(previous => ({ ...previous, is_active: value === true }))} /><span><span className="block font-medium">Active assignment</span><span className="text-xs text-muted-foreground">Enable this shift assignment for the selected period.</span></span></label>
            </fieldset>
            {modalMode!=="view"&&(createMutation.error||updateMutation.error)&&<div className="px-6 pb-4"><ApiErrorState error={modalMode==="create"?createMutation.error:updateMutation.error}/></div>}
            <DialogFooter className="shrink-0 items-center gap-3 border-t bg-muted/30 px-6 py-4 sm:justify-between"><span className="text-xs text-muted-foreground">{modalMode === "view" ? "Assignment details" : "* Required fields"}</span><div className="flex gap-2"><Button type="button" variant="outline" disabled={isSaving} onClick={() => setIsModalOpen(false)}>{modalMode === "view" ? "Close" : "Cancel"}</Button>{modalMode !== "view" && <Button type="submit" disabled={isSaving} className="bg-primary hover:bg-primary/90">{isSaving ? <AppLoader variant="inline" label="Saving…" /> : modalMode === "create" ? "Assign shift" : "Save changes"}</Button>}</div></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteUuid} onOpenChange={open => { if (!open && !deleteMutation.isPending) setDeleteUuid(null); }}>
        <AlertDialogContent className="font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none rounded-none border-border bg-background">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-bold text-primary">Delete Assignment?</AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground">
              This action cannot be undone. The selected shift assignment will be removed permanently.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteMutation.error&&<ApiErrorState error={deleteMutation.error}/>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending} className="rounded-none">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={event => { event.preventDefault(); confirmDelete(); }}
              className="rounded-none bg-destructive text-destructive-foreground font-semibold hover:bg-destructive/90"
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending && <AppLoader variant="inline" label="Deleting…" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ListingPage>
  );
}

export default ShiftAssignmentListingPage;
