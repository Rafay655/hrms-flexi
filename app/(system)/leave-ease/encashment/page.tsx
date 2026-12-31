"use client";
import { Suspense, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  Plus,
  RefreshCw,
  Eye,
  MoreVertical,
  CheckCircle2,
  XCircle,
  ChevronDown,
  SlidersHorizontal,
  CalendarDays,
  ListFilter,
} from "lucide-react";
import {ListingPage,ListingToolbar,ListingTable,ListingPagination,listingButton} from "@/components/shared/listing-ui";
import {Popover,PopoverContent,PopoverTrigger} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import SearchableSelect from "@/components/ui/searchable-select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { AppLoader } from "@/components/ui/app-loader";
import { ApiErrorState } from "@/components/ui/api-error-state";
import { useAppSelector } from "@/store/hooks";
import { useEmployees } from "@/hooks/useEmployees";
import {
  useLeaveEncashments,
  useCreateLeaveEncashment,
  leaveEncashmentKeys,
} from "@/hooks/useLeaveEncashments";
import { leaveTypeService } from "@/services/leave-type.service";
import { leaveEncashmentService as service } from "@/services/leave-encashment.service";
import { parseApiError } from "@/lib/api-error";
import { showApiError } from "@/lib/error-toast";
import { companyDate } from "@/lib/web-punch";
import type {
  LeaveEncashment,
  EncashmentFilters,
  LeaveEncashmentFormData,
} from "@/types/leave-encashment";
import type { LeaveType } from "@/types/leave-type";
const navy = "bg-primary text-primary-foreground hover:bg-primary/90";
const label = (value: string) => value.replace(/^./, (c) => c.toUpperCase());
const tone = (value: string) =>
  value === "approved" || value === "paid"
    ? "bg-primary/5 text-primary"
    : value === "rejected"
      ? "bg-destructive/5 text-destructive"
      : "bg-brand-500/15 text-foreground";
const amount = (value: number | string | null | undefined) =>
  value == null || String(value).trim() === ""
    ? "—"
    : Number.isFinite(Number(value))
      ? Number(value).toLocaleString("en-PK", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : "—";
export default function Page() {
  return (
    <Suspense fallback={<AppLoader label="Loading encashments…" />}>
      <Route />
    </Suspense>
  );
}
function Route() {
  const params = useSearchParams();
  const company = useAppSelector((s) => s.auth.company);
  const user = useAppSelector((s) => s.auth.user);
  return (
    <Directory
      key={`${company?.id}-${user?.id}-${params.get("view")}-${params.get("scope")}`}
      approvals={params.get("view") === "approvals" || params.get("scope") === "team"}
    />
  );
}
function Directory({ approvals }: { approvals: boolean }) {
  const company = useAppSelector((s) => s.auth.company);
  const user = useAppSelector((s) => s.auth.user);
  const permissions = user?.permissions || [];
  const can = (name: string) =>
    permissions.includes(name) || permissions.includes("*");
  const [scope,setScope]=useState<'mine'|'team'>(approvals?'team':'mine');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    if (search.trim() === debouncedSearch) return;
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search, debouncedSearch]);
  const [size, setSize] = useState(20);
  const [status, setStatus] = useState(approvals ? "pending" : "");
  const [employee, setEmployee] = useState("");
  const [leaveType, setLeaveType] = useState("");
  const [year, setYear] = useState("");
  const [payroll, setPayroll] = useState("");
  const [sort, setSort] = useState("created_at");
  const [direction, setDirection] = useState("desc");

  const [create, setCreate] = useState(false);
  const [detail, setDetail] = useState<LeaveEncashment | null>(null);
  const [decision, setDecision] = useState<{
    row: LeaveEncashment;
    kind: "approve" | "reject";
  } | null>(null);
  const types = useQuery({
    queryKey: ["leave-encashments", "types", company?.id, user?.id],
    enabled: !!company?.id,
    queryFn: async () => {
      const result: LeaveType[] = [];
      let current = 1;
      while (true) {
        const response = await leaveTypeService.getAll({
          page: current,
          per_page: 100,
        });
        result.push(...response.data.data);
        if (current >= response.data.meta.last_page) break;
        current++;
      }
      return result;
    },
    retry: false,
  });
  const filters: EncashmentFilters = {
    scope,
    search: debouncedSearch || undefined,
    page,
    per_page: size,
    status: status ? (status as EncashmentFilters["status"]) : undefined,
    employee_id: scope==='team'?employee||undefined:undefined,
    leave_type_id: leaveType || undefined,
    year: year ? Number(year) : undefined,
    payroll_included: payroll === "" ? undefined : (Number(payroll) as 0 | 1),
    sort_by: sort as EncashmentFilters["sort_by"],
    sort_dir: direction as "asc" | "desc",
  };
  const list = useLeaveEncashments(filters);
  const rows = list.data?.data || [];
  const meta = list.data?.meta;
  const pages = Math.max(1, meta?.last_page || 1);
  const current = meta?.current_page || page;
  const total = meta?.total || 0;
  function filter(set: (value: string) => void, value: string) {
    set(value);
    setPage(1);
  }
  return <ListingPage title="Leave Encashments" search={search} onSearch={setSearch} searchPlaceholder="Search employee, leave type or year…">
 <p className="text-sm text-muted-foreground">Track your encashment requests and review requests from your team.</p>
 <div role="tablist" aria-label="Encashment scope" className="flex overflow-x-auto border-b border-border">{([{value:'mine',label:'My Requests'},{value:'team',label:'Team Requests'}] as const).map(tab=><button key={tab.value} role="tab" id={`encashment-${tab.value}`} aria-controls="encashment-panel" aria-selected={scope===tab.value} className={`shrink-0 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${scope===tab.value?'border-primary bg-primary/5 text-primary':'border-transparent text-muted-foreground hover:text-foreground'}`} onClick={()=>{setScope(tab.value);setPage(1);setSearch('');setDebouncedSearch('');setEmployee('');setStatus('');setDetail(null);setDecision(null);setCreate(false);}}>{tab.label}</button>)}</div>
 <section id="encashment-panel" role="tabpanel" aria-labelledby={`encashment-${scope}`} aria-label="Leave encashments" className="min-w-0 border border-border bg-background">
 <ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton+' bg-brand-500/30'}><SlidersHorizontal className="size-3.5"/>Filter<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="max-h-[75vh] w-80 space-y-4 overflow-y-auto rounded-none font-sidebar"><h2 className="text-sm font-semibold">Filter encashments</h2>
 {scope==='team'&&<div className="space-y-2"><Label>Employee</Label><EmployeeFilter value={employee} onChange={value=>filter(setEmployee,value)}/></div>}
 <div className="space-y-2"><Label>Status</Label><SearchableSelect icon={ListFilter} aria-label="Encashment status" widthClass="w-full" value={status} allLabel="All statuses" onChange={value=>filter(setStatus,value)} options={['pending','approved','rejected','paid'].map(value=>({value,label:label(value)}))}/></div>
 <div className="space-y-2"><Label>Leave type</Label><SearchableSelect icon={CalendarDays} aria-label="Leave type filter" widthClass="w-full" value={leaveType} allLabel="All leave types" onChange={value=>filter(setLeaveType,value)} options={(types.data||[]).map(type=>({value:type.uuid||type.id,label:type.name}))}/></div>
 <div className="space-y-2"><Label>Year</Label><SearchableSelect icon={CalendarDays} aria-label="Encashment year" widthClass="w-full" value={year} allLabel="All years" onChange={value=>filter(setYear,value)} options={Array.from({length:80},(_,index)=>({value:String(2020+index),label:String(2020+index)}))}/></div>
 <div className="space-y-2"><Label>Payroll</Label><SearchableSelect icon={ListFilter} aria-label="Payroll inclusion" widthClass="w-full" value={payroll} allLabel="All payroll statuses" onChange={value=>filter(setPayroll,value)} options={[{value:'1',label:'Included in payroll'},{value:'0',label:'Not included'}]}/></div>
 <div className="space-y-2"><Label>Sort by</Label><div className="flex items-center gap-2"><SearchableSelect icon={ListFilter} aria-label="Sort encashments" widthClass="flex-1" allowAll={false} value={sort} onChange={value=>filter(setSort,value)} options={['created_at','year','days_encashed','amount','status'].map(value=>({value,label:label(value.replaceAll('_',' '))}))}/><Button variant="outline" className={listingButton} aria-label="Toggle sort direction" onClick={()=>filter(setDirection,direction==='desc'?'asc':'desc')}>{direction==='desc'?'↓':'↑'}</Button></div></div>
 <Button variant="outline" className={listingButton} onClick={()=>{setSearch('');setDebouncedSearch('');setStatus('');setEmployee('');setLeaveType('');setYear('');setPayroll('');setSort('created_at');setDirection('desc');setPage(1);}}>Clear filters</Button>
 </PopoverContent></Popover><Button variant="outline" size="icon" className={listingButton} aria-label="Refresh encashments" disabled={!company?.id||list.isFetching} onClick={()=>void list.refetch()}><RefreshCw className="size-3.5"/></Button></>} actions={<Button permission="encashment.create" className={listingButton} disabled={!can('encashment.create')} title={can('encashment.create')?'Create a new encashment':'Your account needs encashment.create permission'} onClick={()=>setCreate(true)}><Plus className="size-3.5"/>Create encashment</Button>}/>
 {types.isError&&<div className="p-4"><ApiErrorState error={types.error} onRetry={()=>void types.refetch()}/></div>}
 {!company?.id?<p className="p-6 text-sm text-muted-foreground">Select a company to view encashments.</p>:list.error?<div className="p-6"><ApiErrorState error={list.error} onRetry={()=>void list.refetch()}/></div>:<ListingTable rows={rows} rowKey={row=>row.uuid} loading={list.isPending?<AppLoader label="Loading encashments…"/>:undefined} empty="No encashment records match your search or filters." columns={[
 {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>(current-1)*(meta?.per_page||size)+index+1},
 {key:'employee',label:'Employee',render:row=><div><p className="whitespace-nowrap font-medium">{row.employee?.name||'—'}</p><p className="text-xs text-muted-foreground">{row.employee?.employee_code}</p></div>},
 {key:'type',label:'Leave type',render:row=><div><button className="whitespace-nowrap font-medium text-primary hover:underline" onClick={()=>setDetail(row)}>{row.leave_type?.name||'—'}</button><p className="text-xs text-muted-foreground">{row.leave_type?.code}</p></div>},
 {key:'year',label:'Year',render:row=>row.year},
 {key:'days',label:'Days',className:'text-right tabular-nums',render:row=>amount(row.days_encashed)},
 {key:'rate',label:'Rate / day (PKR)',className:'text-right tabular-nums',render:row=>amount(row.rate_per_day)},
 {key:'amount',label:'Amount (PKR)',className:'bg-primary/[.025] text-right font-semibold tabular-nums',render:row=>amount(row.amount)},
 {key:'status',label:'Status',render:row=><span title={label(row.status)} className={`inline-block max-w-36 truncate border px-2 py-1 align-middle text-xs font-medium ${tone(row.status)}`}>{label(row.status)}</span>},
 {key:'payroll',label:'Payroll',render:row=><span className="whitespace-nowrap text-xs text-muted-foreground">{row.payroll_included?'Included':'Not included'}</span>},
 {key:'actions',label:'Actions',className:'w-20 text-right',render:row=>                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Actions for ${row.uuid}`}
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="rounded-none font-sidebar [&_[role=menuitem]]:rounded-none">
                                <DropdownMenuItem
                                  onClick={() => setDetail(row)}
                                >
                                  <Eye className="mr-2 h-4 w-4" />
                                  View details
                                </DropdownMenuItem>
                                {scope === "team" && row.approval_owner !== "system_flex" && row.status === "pending" &&
                                  can("encashment.approve") && (
                                    <DropdownMenuItem permission="encashment.approve"
                                      onClick={() =>
                                        setDecision({ row, kind: "approve" })
                                      }
                                    >
                                      <CheckCircle2 className="mr-2 h-4 w-4" />
                                      Approve
                                    </DropdownMenuItem>
                                  )}
                                {scope === "team" && row.approval_owner !== "system_flex" && row.status === "pending" &&
                                  can("encashment.reject") && (
                                    <DropdownMenuItem permission="encashment.reject"
                                      className="text-destructive"
                                      onClick={() =>
                                        setDecision({ row, kind: "reject" })
                                      }
                                    >
                                      <XCircle className="mr-2 h-4 w-4" />
                                      Reject
                                    </DropdownMenuItem>
                                  )}
                              </DropdownMenuContent>
                            </DropdownMenu>}
 ]}/>}
 <ListingPagination page={current} pages={pages} total={total} count={rows.length} size={meta?.per_page||size} onPage={setPage} onSize={value=>{setSize(value);setPage(1);}} disabled={!meta||list.isFetching}/>
 </section>
       {create && (
        <CreateModal
          types={types.data || []}
          loading={types.isPending}
          error={types.error}
          retry={() => void types.refetch()}
          onClose={() => setCreate(false)}
        />
      )}
      {detail && <Details row={detail} onClose={() => setDetail(null)} />}
      {decision && (
        <Decision
          row={decision.row}
          kind={decision.kind}
          onClose={() => setDecision(null)}
        />
      )}

 </ListingPage>;
}

function EmployeeFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const employees = useEmployees({ per_page: 1000, detailed: 0 });
  return (
    <div className="w-full">
      <SearchableSelect
        aria-label="Employee filter"
        widthClass="w-full"
        value={value}
        onChange={onChange}
        allLabel="All employees"
        disabled={employees.isPending}
        options={(employees.data || []).map((e) => ({
          value: e.uuid || String(e.id),
          label: `${e.name} (${e.employee_code})`,
        }))}
      />
      {employees.error && (
        <ApiErrorState
          error={employees.error}
          onRetry={() => void employees.refetch()}
        />
      )}
    </div>
  );
}
function CreateModal({
  types,
  loading,
  error,
  retry,
  onClose,
}: {
  types: LeaveType[];
  loading: boolean;
  error: unknown;
  retry: () => void;
  onClose: () => void;
}) {
  const company = useAppSelector((s) => s.auth.company);
  const employees = useEmployees({ per_page: 1000, detailed: 0 });
  const mutation = useCreateLeaveEncashment();
  const [form, setForm] = useState({
    employee_id: "",
    leave_type_id: "",
    year: companyDate(company?.timezone || "Asia/Karachi").slice(0, 4),
    days_encashed: "",
    rate_per_day: "",
  });
  const [validation, setValidation] = useState("");
  const fieldErrors = mutation.error
    ? parseApiError(mutation.error).fieldErrors
    : {};
  const eligible = types.filter((t) => t.is_encashable && t.is_active);
  function update(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setValidation("");
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const year = Number(form.year),
      days = Number(form.days_encashed);
    if (
      !form.employee_id ||
      !eligible.some((t) => (t.uuid || t.id) === form.leave_type_id)
    ) {
      setValidation("Select an employee and an active encashable leave type.");
      return;
    }
    if (
      !Number.isInteger(year) ||
      year < 2020 ||
      year > 2099 ||
      !Number.isFinite(days) ||
      days < 0.5 ||
      days > 999.9
    ) {
      setValidation(
        "Choose a year from 2020–2099 and between 0.5 and 999.9 days.",
      );
      return;
    }
    const payload: LeaveEncashmentFormData = {
      employee_id: form.employee_id,
      leave_type_id: form.leave_type_id,
      year,
      days_encashed: days,
      rate_per_day: form.rate_per_day,
    };
    mutation.mutate(payload, { onSuccess: onClose });
  }
  const field = (name: string) =>
    fieldErrors[name]?.length ? (
      <p className="text-xs text-destructive">{fieldErrors[name].join(" ")}</p>
    ) : null;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) onClose();
      }}
    >
      <DialogContent className="rounded-none font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none [&_input]:rounded-none [&_textarea]:rounded-none flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-b bg-muted/20 px-6 py-5">
          <DialogTitle>Create Encashment</DialogTitle>
          <DialogDescription>
            Select eligible leave days. The server validates entitlement and
            calculates the final amount.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-col">
          <div className="space-y-4 overflow-y-auto px-6 py-5">
            {loading || employees.isPending ? (
              <AppLoader label="Loading form options…" />
            ) : error || employees.error ? (
              <ApiErrorState
                error={error || employees.error}
                onRetry={() => {
                  retry();
                  void employees.refetch();
                }}
              />
            ) : (
              <>
                <div className="space-y-2">
                  <Label>Employee *</Label>
                  <SearchableSelect
                    aria-label="Employee"
                    widthClass="w-full"
                    allowAll={false}
                    value={form.employee_id}
                    onChange={(v) => update("employee_id", v)}
                    options={(employees.data || []).map((e) => ({
                      value: e.uuid || String(e.id),
                      label: `${e.name} (${e.employee_code})`,
                    }))}
                    disabled={mutation.isPending}
                  />
                  {field("employee_id")}
                </div>
                <div className="space-y-2">
                  <Label>Leave type *</Label>
                  <SearchableSelect
                    aria-label="Leave type"
                    widthClass="w-full"
                    allowAll={false}
                    value={form.leave_type_id}
                    onChange={(v) => update("leave_type_id", v)}
                    options={eligible.map((t) => ({
                      value: t.uuid || t.id,
                      label: `${t.name} (${t.code})`,
                    }))}
                    disabled={mutation.isPending}
                  />
                  {!eligible.length && (
                    <p className="text-xs text-muted-foreground">
                      No active encashable leave types are available.
                    </p>
                  )}
                  {field("leave_type_id")}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {(
                    [
                      {
                        key: "year",
                        text: "Year *",
                        min: 2020,
                        max: 2099,
                        step: "1",
                      },
                      {
                        key: "days_encashed",
                        text: "Days to encash *",
                        min: 0.5,
                        max: 999.9,
                        step: "any",
                      },
                      {
                        key: "rate_per_day",
                        text: "Rate per day (optional)",
                        min: 0,
                        max: undefined,
                        step: "any",
                      },
                    ] as const
                  ).map((item) => (
                    <div className="space-y-2" key={item.key}>
                      <Label htmlFor={`enc-${item.key}`}>{item.text}</Label>
                      <Input
                        id={`enc-${item.key}`}
                        type="number"
                        min={item.min}
                        max={item.max}
                        step={item.step}
                        required={item.key !== "rate_per_day"}
                        value={form[item.key]}
                        disabled={mutation.isPending}
                        onChange={(e) => update(item.key, e.target.value)}
                      />
                      {field(item.key)}
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  Leave the rate blank to use the backend calculation.
                </p>
              </>
            )}
            {validation && (
              <p role="alert" className="text-sm text-destructive">
                {validation}
              </p>
            )}
            {!!mutation.error && (
              <p role="alert" className="text-sm text-destructive">
                {parseApiError(mutation.error).message}
              </p>
            )}
          </div>
          <DialogFooter className="border-t bg-muted/20 px-6 py-4">
            <Button
              type="button"
              variant="outline"
              disabled={mutation.isPending}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className={navy}
              disabled={
                mutation.isPending ||
                loading ||
                employees.isPending ||
                !!error ||
                !!employees.error ||
                !eligible.length
              }
            >
              {mutation.isPending ? "Saving…" : "Create encashment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
function Details({
  row,
  onClose,
}: {
  row: LeaveEncashment;
  onClose: () => void;
}) {
  const entries = [
    ["Employee", row.employee?.name || "—"],
    ["Leave type", row.leave_type?.name || "—"],
    ["Year", row.year],
    ["Days encashed", row.days_encashed],
    ["Rate per day", amount(row.rate_per_day)],
    ["Amount", amount(row.amount)],
    ["Payroll", row.payroll_included ? "Included" : "Not included"],
    ["Approved by", row.approved_by || "—"],
    ["Approved at", row.approved_at || "—"],
  ];
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="rounded-none font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none [&_input]:rounded-none [&_textarea]:rounded-none max-h-[90vh] overflow-y-auto p-0 sm:max-w-2xl">
        <DialogHeader className="border-b bg-muted/20 px-6 py-5">
          <DialogTitle>Encashment Details</DialogTitle>
          <DialogDescription>
            Leave encashment and payroll status.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-5 px-6 py-5">
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-medium ${tone(row.status)}`}
          >
            {label(row.status)}
          </span>
          {row.approval_owner === "system_flex"&&<p className="border border-border bg-muted/20 p-3 text-sm text-muted-foreground">This request is managed by SystemFlex. Review its assigned task in the existing workflow interface.</p>}
          <dl className="grid gap-4 sm:grid-cols-2">
            {entries.map(([key, value]) => (
              <div key={key}>
                <dt className="text-xs text-muted-foreground">{key}</dt>
                <dd className="mt-1 break-words text-sm font-medium">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          {row.rejection_reason && (
            <div>
              <Label>Rejection reason</Label>
              <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                {row.rejection_reason}
              </p>
            </div>
          )}
        </div>
        <DialogFooter className="border-t bg-muted/20 px-6 py-4">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
function Decision({
  row,
  kind,
  onClose,
}: {
  row: LeaveEncashment;
  kind: "approve" | "reject";
  onClose: () => void;
}) {
  const client = useQueryClient();
  const [reason, setReason] = useState("");
  const [stale,setStale]=useState(false);
  const mutation = useMutation({
    mutationFn: () => service.decide(row.uuid, kind, reason),
    retry: false,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: leaveEncashmentKeys.all });
      void client.invalidateQueries({ queryKey: ["leave-ease"] });
      void client.invalidateQueries({ queryKey: ["leave-balances"] });
      toast.success(
        kind === "approve" ? "Encashment approved" : "Encashment rejected",
      );
      onClose();
    },
    onError: (error: unknown) => {
      showApiError(error);
      if(parseApiError(error).status===409)setStale(true);
      void client.invalidateQueries({ queryKey: leaveEncashmentKeys.lists() });
    },
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) onClose();
      }}
    >
      <DialogContent className="rounded-none font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none [&_input]:rounded-none [&_textarea]:rounded-none gap-0 p-0">
        <DialogHeader className="border-b bg-muted/20 px-6 py-5">
          <DialogTitle>
            {kind === "approve" ? "Approve" : "Reject"} Encashment
          </DialogTitle>
          <DialogDescription>
            {row.employee?.name || "Employee"} · {row.days_encashed} days ·{" "}
            {row.year}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 px-6 py-5">
          {kind === "reject" ? (
            <>
              <Label htmlFor="enc-reason">Rejection reason *</Label>
              <Textarea
                id="enc-reason"
                value={reason}
                maxLength={500}
                disabled={mutation.isPending}
                onChange={(e) => setReason(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                5–500 characters · {reason.length}/500
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Confirm approval of this pending encashment.
            </p>
          )}
          {stale&&<p role="alert" className="text-sm text-destructive">This request changed. Close this dialog and review the refreshed listing before deciding again.</p>}
          {!!mutation.error && (
            <p role="alert" className="text-sm text-destructive">
              {parseApiError(mutation.error).message}
            </p>
          )}
        </div>
        <DialogFooter className="border-t bg-muted/20 px-6 py-4">
          <Button
            variant="outline"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            className={kind === "reject" ? "bg-red-600 hover:bg-red-700" : navy}
            disabled={
              mutation.isPending ||
              stale || row.approval_owner === "system_flex" || row.status !== "pending" ||
              (kind === "reject" &&
                (reason.trim().length < 5 || reason.trim().length > 500))
            }
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending
              ? "Saving…"
              : kind === "approve"
                ? "Approve"
                : "Reject"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
