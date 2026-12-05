"use client";

import {useQuery} from "@tanstack/react-query";
import {useAppSelector} from "@/store/hooks";
import React from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AppLoader } from "@/components/ui/app-loader";
import SearchableSelect from "@/components/ui/searchable-select";
import { ListingPage, ListingToolbar, ListingTable, ListingPagination, ListingActions, listingButton, type ListingColumn } from "@/components/shared/listing-ui";
import { SlidersHorizontal, ChevronDown, RefreshCw, Eye, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { parseApiError } from "@/lib/api-error";

/* -------------------------------------------------------------------------- */
/*  Config                                                                      */
/* -------------------------------------------------------------------------- */

const DEFAULT_PER_PAGE = 20;

/* -------------------------------------------------------------------------- */
/*  Types                                                                      */
/* -------------------------------------------------------------------------- */

type ApprovalStatus = "pending" | "approved" | "rejected" | "waiting" | string;
type ModuleType = "career_event" | "exit" | string;

type ApprovalStats = {
  pending_total: number;
  career_pending: number;
  exit_pending: number;
  high_priority: number;
};

type ApprovalEmployee = {
  uuid: string;
  employee_code: string | null;
  name: string | null;
  designation: string | null;
  department: string | null;
};

type ApprovalStep = {
  uuid: string;
  step_number: number;
  role_label: string | null;
  role_key: string | null;
  status: ApprovalStatus;
  comments: string | null;
  actioned_by: string | null;
  actioned_at: string | null;
  due_at: string | null;
};

type CareerEventDetails = {
  id?: number;
  uuid?: string;
  event_type?: string | null;
  effective_date?: string | null;
  salary_impact?: boolean | null;
  reason?: string | null;
  effective_reason?: string | null;
  status?: string | null;
  previous_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
  total_steps?: number | null;
  completed_steps?: number | null;
  created_at?: string | null;
  updated_at?: string | null;
  [key: string]: unknown;
};

type ApprovalApiItem = {
  uuid: string;
  module_type: ModuleType;
  sub_type: string | null;
  status: ApprovalStatus;
  current_step: number;
  total_steps: number;
  progress_percent: number;
  employee: ApprovalEmployee | null;
  steps: ApprovalStep[];
  rejection_reason: string | null;
  approved_at: string | null;
  rejected_at: string | null;
  created_at: string;
  approvable: CareerEventDetails | null;
};

type PaginationMeta = {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
};

type ApprovalsApiResponse = {
  success: boolean;
  message: string;
  data: {
    stats: ApprovalStats;
    data: ApprovalApiItem[];
    meta: PaginationMeta;
  };
};

type ApprovalRow = {
  sr: number;
  uuid: string;
  module_type: ModuleType;
  module_label: string;
  request_type: string;
  status: ApprovalStatus;
  status_label: string;
  employee_name: string;
  employee_code: string;
  designation: string;
  department: string;
  approval_role: string;
  approval_stage: string;
  submitted_on: string;
  due_date: string | null;
  priority: "Low" | "Medium" | "High";
  progress_label: string;
  progress_value: number;
  steps: ApprovalStep[];
  approvable: CareerEventDetails | null;
};

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function useDebounced<T>(value: T, delay = 450) {
  const [debounced, setDebounced] = React.useState(value);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

function titleCase(value?: string | null) {
  if (!value) return "—";

  return value
    .replace(/_/g, " ")
    .replace(/-/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatDate(value?: string | null) {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatDateTime(value?: string | null) {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getModuleLabel(moduleType: ModuleType) {
  switch (moduleType) {
    case "career_event":
      return "Transfer & Promotions";
    case "exit":
    case "employee_exit":
      return "Exit Management";
    default:
      return titleCase(moduleType);
  }
}

function getStatusLabel(status: ApprovalStatus) {
  return titleCase(status);
}

function getCurrentStep(item: ApprovalApiItem) {
  return (
    item.steps.find((step) => step.step_number === item.current_step) ||
    item.steps.find((step) => step.status === "pending") ||
    item.steps[0] ||
    null
  );
}

function getPriority(dueAt?: string | null): "Low" | "Medium" | "High" {
  if (!dueAt) return "Low";

  const due = new Date(dueAt).getTime();
  if (Number.isNaN(due)) return "Low";

  const now = Date.now();
  const diffDays = (due - now) / (1000 * 60 * 60 * 24);

  if (diffDays < 0) return "High";
  if (diffDays <= 2) return "Medium";
  return "Low";
}

function getStatusClass(status: ApprovalStatus) {
  switch (status) {
    case "pending":
      return "bg-brand-800 text-white border-transparent hover:bg-brand-800";
    case "approved":
      return "bg-emerald-600 text-white border-transparent hover:bg-emerald-600";
    case "rejected":
      return "bg-red-600 text-white border-transparent hover:bg-red-600";
    case "waiting":
      return "bg-slate-500 text-white border-transparent hover:bg-slate-500";
    default:
      return "bg-brand-700 text-white border-transparent hover:bg-brand-700";
  }
}

function getPriorityClass(priority: "Low" | "Medium" | "High") {
  switch (priority) {
    case "High":
      return "bg-red-600 text-white border-transparent hover:bg-red-600";
    case "Medium":
      return "bg-amber-600 text-white border-transparent hover:bg-amber-600";
    default:
      return "bg-brand-100 text-brand-800 border-gray-200 hover:bg-brand-100";
  }
}

function getModuleClass(moduleType: ModuleType) {
  switch (moduleType) {
    case "career_event":
      return "bg-brand-800 text-white border-transparent hover:bg-brand-800";
    case "exit":
    case "employee_exit":
      return "bg-brand-700 text-white border-transparent hover:bg-brand-700";
    default:
      return "bg-brand-600 text-white border-transparent hover:bg-brand-600";
  }
}

function mapApprovalRow(item: ApprovalApiItem, index: number, page: number, perPage: number): ApprovalRow {
  const currentStep = getCurrentStep(item);
  const completedSteps = item.steps.filter((step) => step.status === "approved").length;
  const progress =
    typeof item.progress_percent === "number" && item.progress_percent > 0
      ? item.progress_percent
      : item.total_steps > 0
      ? Math.round((completedSteps / item.total_steps) * 100)
      : 0;

  const requestType = item.approvable?.event_type || item.sub_type || item.module_type;
  const employeeName = item.employee?.name || item.employee?.employee_code || "—";
  const dueAt = currentStep?.due_at || null;

  return {
    sr: (page - 1) * perPage + index + 1,
    uuid: item.uuid,
    module_type: item.module_type,
    module_label: getModuleLabel(item.module_type),
    request_type: titleCase(String(requestType)),
    status: item.status,
    status_label: getStatusLabel(item.status),
    employee_name: employeeName,
    employee_code: item.employee?.employee_code || "—",
    designation: item.employee?.designation || "—",
    department: item.employee?.department || "—",
    approval_role: currentStep?.role_label || "—",
    approval_stage: `Step ${item.current_step || 1} of ${item.total_steps || item.steps.length || 1}`,
    submitted_on: item.created_at,
    due_date: dueAt,
    priority: getPriority(dueAt),
    progress_label: `${completedSteps}/${item.total_steps || item.steps.length || 0} approvals completed`,
    progress_value: progress,
    steps: item.steps || [],
    approvable: item.approvable || null,
  };
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function Page() {
  const router = useRouter();

  const [page, setPage] = React.useState(1);
  const [perPage, setPerPage] = React.useState(DEFAULT_PER_PAGE);
  const [search, setSearch] = React.useState("");
  const debouncedSearch = useDebounced(search);
  const [moduleFilter, setModuleFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [selectedPreview, setSelectedPreview] = React.useState<ApprovalRow | null>(null);
  const company=useAppSelector(state=>state.auth.company?.id);
  const user=useAppSelector(state=>state.auth.user?.id);
  const query=useQuery({
    queryKey:["people-hub","approvals",company,user,page,perPage,debouncedSearch,moduleFilter,statusFilter],
    queryFn:async({signal})=>{
      const response=await api.get<ApprovalsApiResponse>("/people-hub/approvals",{signal,params:{page,per_page:perPage,...(debouncedSearch.trim()?{search:debouncedSearch.trim()}:{}),...(moduleFilter!=="all"?{module_type:moduleFilter}:{}),...(statusFilter!=="all"?{status:statusFilter}:{})}});
      if(response.data.success===false)throw response.data;
      return response.data.data;
    },
    retry:false,gcTime:0,
  });
  const rows=(query.data?.data??[]).map((item,index)=>mapApprovalRow(item,index,page,perPage));
  const meta=query.data?.meta??{current_page:page,last_page:1,per_page:perPage,total:0};
  const isLoading=query.isPending;
  const isFetching=query.isFetching;
  const requestError=query.error;
  const fetchApprovals=()=>query.refetch();

  const columns: ListingColumn<ApprovalRow>[] = [
    { key: "sr", label: "SR", className: "w-16", render: row => row.sr },
    { key: "employee", label: "Employee", render: row => <div className="min-w-48"><p className="font-medium text-brand-900">{row.employee_name}</p><p className="mt-1 text-xs text-gray-500">{row.employee_code}</p><p className="mt-1 text-xs text-gray-500">{row.designation} · {row.department}</p></div> },
    { key: "type", label: "Module / Type", render: row => <div className="min-w-40"><p>{row.module_label}</p><p className="mt-1 text-xs text-gray-500">{row.request_type}</p></div> },
    { key: "timeline", label: "Timeline", render: row => <div className="whitespace-nowrap text-xs"><p>Submitted {formatDate(row.submitted_on)}</p><p className="mt-1 text-gray-500">Due {formatDate(row.due_date)}</p><span className={`mt-2 inline-block border px-2 py-1 ${getPriorityClass(row.priority)}`}>{row.priority}</span></div> },
    { key: "status", label: "Status / Progress", render: row => <div className="min-w-40"><span className={`inline-block whitespace-nowrap border px-2 py-1 text-xs ${getStatusClass(row.status)}`}>{row.status_label}</span><p className="mt-2 text-xs text-gray-500">{row.progress_label}</p><div className="mt-2 h-1.5 overflow-hidden bg-brand-100"><div className="h-full bg-brand-800" style={{width:`${Math.min(100,Math.max(0,row.progress_value))}%`}} /></div></div> },
    { key: "actions", label: "Actions", className: "w-20 text-center", render: row => <ListingActions label={`${row.employee_name} ${row.request_type}`} actions={[{ label: "View details", icon: <Eye className="size-4" />, onSelect: () => setSelectedPreview(row) }, { label: "Open approval", icon: <ShieldCheck className="size-4" />, onSelect: () => router.push(`/people-hub/approvals/${row.uuid}`) }]} /> },
  ];
  return <ListingPage title="Approvals" search={search} onSearch={value=>{setSearch(value);setPage(1);}} searchPlaceholder="Search employee or code…">
    <div className="border border-gray-200 bg-white"><ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton}><SlidersHorizontal className="size-3.5" />Filter{(moduleFilter!=="all"||statusFilter!=="all")&&<span className="bg-brand-100 px-1.5 text-xs text-brand-800">{Number(moduleFilter!=="all")+Number(statusFilter!=="all")}</span>}<ChevronDown className="size-3" /></Button></PopoverTrigger><PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] space-y-4 rounded-none border-gray-200 p-4 font-sidebar shadow-sm"><h2 className="text-[13px] font-semibold">Filter approvals</h2><div className="space-y-1.5"><label className="block text-xs">Module</label><SearchableSelect aria-label="Approval module" widthClass="w-full" value={moduleFilter} allowAll={false} onChange={value=>{setModuleFilter(value);setPage(1);}} options={[{value:"all",label:"All modules"},{value:"career_event",label:"Career events"},{value:"exit",label:"Exit management"}]} /></div><div className="space-y-1.5"><label className="block text-xs">Status</label><SearchableSelect aria-label="Approval status" widthClass="w-full" value={statusFilter} allowAll={false} onChange={value=>{setStatusFilter(value);setPage(1);}} options={[{value:"all",label:"All statuses"},{value:"pending",label:"Pending"},{value:"approved",label:"Approved"},{value:"rejected",label:"Rejected"}]} /></div><Button variant="outline" className={listingButton} onClick={()=>{setModuleFilter("all");setStatusFilter("all");setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button aria-label="Refresh approvals" title="Refresh approvals" variant="ghost" size="icon" className="size-8 rounded-none" disabled={isFetching} onClick={()=>void fetchApprovals()}><RefreshCw className={`size-3.5 ${isFetching?"animate-spin":""}`} /></Button></>} actions={null} />
    {requestError!=null&&<p role="alert" className="border-b border-red-200 bg-red-50 p-4 text-sm text-red-700">{parseApiError(requestError).message}</p>}
    <ListingTable columns={columns} rows={requestError?[]:rows} rowKey={row=>row.uuid} empty={requestError?"Approvals could not be loaded. Use Refresh to try again.":"No approvals match your search and filters."} loading={isLoading||isFetching?<AppLoader label="Loading approvals…" />:undefined} />
    <ListingPagination page={meta.current_page||page} pages={Math.max(1,meta.last_page)} total={meta.total} count={requestError?0:rows.length} size={perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}} disabled={isFetching||Boolean(requestError)} /></div>
      <Dialog open={!!selectedPreview} onOpenChange={() => setSelectedPreview(null)}>
        <DialogContent className="max-h-[90dvh] w-[calc(100vw-2rem)] overflow-y-auto rounded-none border border-gray-200 bg-white p-0 font-sidebar sm:max-w-[680px] [&_button]:h-8 [&_button]:rounded-none [&_button]:text-[13px] data-[state=open]:animate-none data-[state=closed]:animate-none">
          {selectedPreview && (
            <>
              <div className="border-b border-gray-200 px-5 py-4">
                <DialogHeader>
                  <DialogTitle className="text-base font-semibold text-brand-900">
                    Approval Preview
                  </DialogTitle>
                  <DialogDescription className="mt-1 text-xs text-gray-500">
                    Request and approval step summary.
                  </DialogDescription>
                </DialogHeader>
              </div>

              <div className="grid gap-4 p-5 sm:grid-cols-2">
                <div className="rounded-none border border-gray-200 p-3">
                  <div className="text-xs text-brand-700">Employee</div>
                  <div className="mt-1 font-semibold text-brand-900">
                    {selectedPreview.employee_name}
                  </div>
                  <div className="text-[11px] text-brand-700">
                    {selectedPreview.employee_code}
                  </div>
                </div>

                <div className="rounded-none border border-gray-200 p-3">
                  <div className="text-xs text-brand-700">Module</div>
                  <div className="mt-2">
                    <Badge className={getModuleClass(selectedPreview.module_type)}>
                      {selectedPreview.module_label}
                    </Badge>
                  </div>
                </div>

                <div className="rounded-none border border-gray-200 p-3">
                  <div className="text-xs text-brand-700">Request Type</div>
                  <div className="mt-1 font-medium text-brand-900">
                    {selectedPreview.request_type}
                  </div>
                </div>

                <div className="rounded-none border border-gray-200 p-3">
                  <div className="text-xs text-brand-700">Approval Role</div>
                  <div className="mt-1 font-medium text-brand-900">
                    {selectedPreview.approval_role}
                  </div>
                </div>

                <div className="rounded-none border border-gray-200 p-3">
                  <div className="text-xs text-brand-700">Status</div>
                  <div className="mt-2">
                    <Badge className={getStatusClass(selectedPreview.status)}>
                      {selectedPreview.status_label}
                    </Badge>
                  </div>
                </div>

                <div className="rounded-none border border-gray-200 p-3">
                  <div className="text-xs text-brand-700">Due Date</div>
                  <div className="mt-1 font-medium text-brand-900">
                    {formatDateTime(selectedPreview.due_date)}
                  </div>
                </div>
              </div>

              <div className="px-5 pb-5">
                <div className="rounded-none border border-gray-200 p-3">
                  <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-brand-800">
                    Approval Steps
                  </div>

                  <div className="space-y-3">
                    {selectedPreview.steps.map((step) => (
                      <div
                        key={step.uuid}
                        className="flex flex-col justify-between gap-2 rounded-lg border border-gray-200 p-3 sm:flex-row sm:items-center"
                      >
                        <div>
                          <div className="text-sm font-semibold text-brand-900">
                            Step {step.step_number}: {step.role_label || "—"}
                          </div>
                          <div className="text-xs text-brand-700">
                            Due: {formatDateTime(step.due_at)}
                          </div>
                        </div>

                        <Badge className={getStatusClass(step.status)}>
                          {getStatusLabel(step.status)}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>

                {selectedPreview.approvable && (
                  <div className="mt-4 rounded-none border border-gray-200 p-3">
                    <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-brand-800">
                      Request Details
                    </div>

                    <div className="grid gap-3 text-sm md:grid-cols-2">
                      <div>
                        <div className="text-[11px] text-brand-700">Effective Date</div>
                        <div className="font-medium text-brand-900">
                          {formatDate(selectedPreview.approvable.effective_date)}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-brand-700">Salary Impact</div>
                        <div className="font-medium text-brand-900">
                          {selectedPreview.approvable.salary_impact ? "Yes" : "No"}
                        </div>
                      </div>

                      <div className="md:col-span-2">
                        <div className="text-[11px] text-brand-700">Reason</div>
                        <div className="font-medium text-brand-900">
                          {selectedPreview.approvable.reason || "—"}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-5 flex justify-end gap-2">
                  <Button
                    variant="outline"
                    className="border-gray-200 text-brand-800 hover:bg-brand-100"
                    onClick={() => setSelectedPreview(null)}
                  >
                    Close
                  </Button>

                  <Button
                    className="bg-brand-800 text-white hover:bg-brand-900"
                    onClick={() => {
                      const uuid = selectedPreview.uuid;
                      setSelectedPreview(null);
                      router.push(`/people-hub/approvals/${uuid}`);
                    }}
                  >
                    Open Approval
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </ListingPage>; 
}
