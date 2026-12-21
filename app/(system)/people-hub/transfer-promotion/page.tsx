"use client";
import {ListingToolbar,ListingTable,ListingPagination,listingButton} from '@/components/shared/listing-ui';
import {Popover,PopoverTrigger,PopoverContent} from '@/components/ui/popover';
import SearchableSelect from '@/components/ui/searchable-select';
import {SlidersHorizontal} from 'lucide-react';
import {AppLoader} from '@/components/ui/app-loader';

import { showApiError } from "@/lib/error-toast";
import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";

import { api } from "@/lib/api";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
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
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  GitBranch,
  ArrowRightLeft,
  TrendingUp,
  SearchIcon,
  PlusIcon,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Briefcase,
  Target,
  UserRound,
} from "lucide-react";

const DEFAULT_PER_PAGE = 15;

const TYPE_FILTERS = {
  all: "",
  promotions: "promotions",
  transfers: "transfers",
} as const;

const PER_PAGE_OPTIONS = [10, 15, 25, 50];

type CareerEventStatus = "pending" | "approved" | "rejected" | "cancelled" | string;
type CareerEventType = "promotion" | "transfer" | "redesignation" | string;

type CareerEventEmployee = {
  id: string;
  employee_code: string;
  name: string;
  avatar: string | null;
  manager: string | null;
};

type AssignmentValue = {
  id: number | string;
  name?: string;
  title?: string;
} | null;

type CareerEventApproval = {
  id: string;
  step_number: number;
  role_label: string;
  status: string;
  notes: string | null;
  decided_at: string | null;
  approver: {
    id: string | number;
    name: string;
  } | null;
};

type CareerEventItem = {
  id: string;
  event_type: CareerEventType;
  event_type_label: string;
  effective_date: string;
  salary_impact: boolean;
  reason: string | null;
  status: CareerEventStatus;
  completion_state?: string | null;
  approval_owner?: string | null;
  revision?: number;
  employee: CareerEventEmployee | null;
  current_assignment: {
    designation: AssignmentValue;
    department: AssignmentValue;
    branch: AssignmentValue;
    grade: AssignmentValue;
  } | null;
  new_assignment: {
    designation: AssignmentValue;
    department: AssignmentValue;
    branch: AssignmentValue;
    grade: AssignmentValue;
    reporting_manager?: AssignmentValue;
  } | null;
  approval_progress: {
    total: number;
    completed: number;
    label: string;
  };
  approvals: CareerEventApproval[];
  previous_values: Record<string, string | number | null> | null;
  new_values: Record<string, string | number | null> | null;
  supporting_documents: string | null;
  created_by: {
    id: number | string;
    name: string;
  } | null;
  created_at: string;
  updated_at: string;
};

type CareerEventsResponse = {
  success: boolean;
  message: string;
  data: {
    items: CareerEventItem[];
    pagination: {
      total: number;
      per_page: number;
      current_page: number;
      last_page: number;
    };
  };
};

type CareerEventRow = CareerEventItem & {
  sr: number;
};

function useDebounced<T>(value: T, delay = 400) {
  const [debouncedValue, setDebouncedValue] = React.useState(value);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}

function getCompanyUuid() {
  if (typeof window === "undefined") return "";
  return (
    localStorage.getItem("company_uuid") ||
    localStorage.getItem("companyUuid") ||
    ""
  );
}

function getInitials(name?: string | null) {
  if (!name) return "NA";
  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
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

function getAssignmentLabel(value: AssignmentValue | undefined) {
  if (!value) return "—";
  return value.title || value.name || "—";
}

function getStatusLabel(status?: string | null) {
  if (!status) return "—";
  return status
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function getStatusClass(status?: string | null) {
  switch (status) {
    case "pending":
      return "bg-brand-800 text-white border-transparent hover:bg-brand-800";
    case "approved":
      return "bg-brand-700 text-white border-transparent hover:bg-brand-700";
    case "rejected":
      return "bg-brand-600 text-white border-transparent hover:bg-brand-600";
    case "cancelled":
      return "bg-brand-500 text-white border-transparent hover:bg-brand-500";
    default:
      return "bg-brand-700 text-white border-transparent";
  }
}

function getEventTypeClass(type?: string | null) {
  switch (type) {
    case "promotion":
      return "bg-brand-800 text-white border-transparent hover:bg-brand-800";
    case "transfer":
    case "department_transfer":
    case "branch_transfer":
      return "bg-brand-700 text-white border-transparent hover:bg-brand-700";
    case "redesignation":
      return "bg-brand-600 text-white border-transparent hover:bg-brand-600";
    default:
      return "bg-brand-700 text-white border-transparent";
  }
}

const careerEventsService = {
  list: async ({
    page,
    perPage,
    search,
    type,
  }: {
    page: number;
    perPage: number;
    search: string;
    type: string;
  }) => {
    const companyUuid = getCompanyUuid();
    const response = await api.get<CareerEventsResponse>("/career-events", {
      params: {
        per_page: perPage,
        page,
        search: search || undefined,
        type: type || undefined,
      },
      headers: {
        Accept: "application/json",
        ...(companyUuid ? { "X-Company-ID": companyUuid } : {}),
      },
    });
    return response.data;
  },
};

// Explicit column widths so table-fixed distributes space correctly
const COL_WIDTHS = {
  sr: "w-[52px]",
  employee: "w-[220px]",
  event: "w-[150px]",
  date: "w-[110px]",
  approval: "w-[160px]",
  status: "w-[110px]",
  actions: "w-[72px]",
};

const CareerEventsPage = () => {
  const router = useRouter();

  const [events, setEvents] = useState<CareerEventItem[]>([]);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounced(search, 400);
  const [typeFilter, setTypeFilter] = useState<keyof typeof TYPE_FILTERS>("all");
  const [isFetching, setIsFetching] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<CareerEventRow | null>(null);

  const [pagination, setPagination] = useState({
    total: 0,
    per_page: DEFAULT_PER_PAGE,
    current_page: 1,
    last_page: 1,
  });

  React.useEffect(() => {
    setPage(1);
  }, [perPage, debouncedSearch, typeFilter]);

  React.useEffect(() => {
    let ignore = false;

    async function fetchCareerEvents() {
      try {
        setIsFetching(true);
        const response = await careerEventsService.list({
          page,
          perPage,
          search: debouncedSearch,
          type: TYPE_FILTERS[typeFilter],
        });

        if (!response.success) {
          throw new Error(response.message || "Failed to load career events.");
        }

        if (ignore) return;

        setEvents(response.data.items || []);
        setPagination(
          response.data.pagination || {
            total: 0,
            per_page: perPage,
            current_page: page,
            last_page: 1,
          }
        );
      } catch (error: any) {
        if (ignore) return;
        showApiError(error, { ...({
          description:
            error?.response?.data?.message ||
            error?.message ||
            "Something went wrong while fetching career events.",
        }), fallbackMessage: "Unable to load career events" });
        setEvents([]);
        setPagination({
          total: 0,
          per_page: perPage,
          current_page: page,
          last_page: 1,
        });
      } finally {
        if (!ignore) setIsFetching(false);
      }
    }

    fetchCareerEvents();
    return () => { ignore = true; };
  }, [page, perPage, debouncedSearch, typeFilter]);

  const rows: CareerEventRow[] = useMemo(() => {
    const start = (pagination.current_page - 1) * pagination.per_page;
    return events.map((event, index) => ({
      ...event,
      sr: start + index + 1,
    }));
  }, [events, pagination.current_page, pagination.per_page]);

  const totalPages = Math.max(1, pagination.last_page || 1);
  const currentPage = Math.min(page, totalPages);
  const totalEntries = pagination.total || 0;
  const showingFrom = totalEntries > 0 ? (currentPage - 1) * perPage + 1 : 0;
  const showingTo = totalEntries > 0 ? Math.min(currentPage * perPage, totalEntries) : 0;

  const pageStats = useMemo(() => ({
    total: totalEntries,
    pending: rows.filter((item) => item.status === "pending").length,
    promotions: rows.filter((item) => item.event_type === "promotion").length,
    transfers: rows.filter((item) =>
      ["transfer", "department_transfer", "branch_transfer"].includes(item.event_type)
    ).length,
  }), [rows, totalEntries]);

  const openCreate = () => router.push("/people-hub/transfer-promotion/new");
  const openView = (event: CareerEventRow) => setSelectedEvent(event);

  const columns: ColumnDef<CareerEventRow>[] = useMemo(
    () => [
      {
        accessorKey: "sr",
        header: "Sr.",
        cell: ({ row }) => (
          <span className="text-xs font-semibold text-brand-900">
            {row.original.sr}
          </span>
        ),
      },
      {
        accessorKey: "employee",
        header: "Employee",
        cell: ({ row }) => {
          const employee = row.original.employee;
          return (
            <div className="flex items-start gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-800 text-[11px] font-bold text-white">
                {getInitials(employee?.name)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-brand-900">
                  {employee?.name || "—"}
                </div>
                <div className="truncate text-[11px] text-brand-700">
                  {employee?.employee_code || "—"}
                </div>
                {employee?.manager && (
                  <div className="truncate text-[11px] text-brand-700">
                    Manager: {employee.manager}
                  </div>
                )}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "event_type",
        header: "Event",
        cell: ({ row }) => {
          const event = row.original;
          return (
            <div className="space-y-1.5">
              <Badge className={getEventTypeClass(event.event_type)}>
                {event.event_type_label || getStatusLabel(event.event_type)}
              </Badge>
              <div className="text-[11px] text-brand-700">
                {event.salary_impact ? "Salary impact" : "No salary impact"}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "effective_date",
        header: "Date",
        cell: ({ row }) => (
          <div className="text-sm font-medium text-brand-900 whitespace-nowrap">
            {formatDate(row.original.effective_date)}
          </div>
        ),
      },
      {
        accessorKey: "approval_progress",
        header: "Approval",
        cell: ({ row }) => {
          const event = row.original;
          const total = event.approval_progress?.total || 0;
          const completed = event.approval_progress?.completed || 0;
          const percentage = total > 0 ? (completed / total) * 100 : 0;
          return (
            <div className="w-full">
              <div className="mb-1.5 flex items-center justify-between gap-1 text-xs">
                <span className="text-brand-700">Progress</span>
                <span className="font-semibold text-brand-900 tabular-nums">
                  {event.approval_progress?.label || `${completed}/${total}`}
                </span>
              </div>
              <Progress value={percentage} className="h-1.5" />
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge className={getStatusClass(row.original.status)}>
            {getStatusLabel(row.original.status)}
          </Badge>
        ),
      },
      {
        id: "actions",
        header: () => <span className="block text-center">Action</span>,
        cell: ({ row }) => (
          <div className="flex items-center justify-center">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openView(row.original)}
              className="h-8 w-8 p-0 text-brand-800 hover:bg-brand-100 hover:text-brand-900"
              title="View"
            >
              <Eye className="h-4 w-4" />
            </Button>
          </div>
        ),
      },
    ],
    []
  );

  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
  });

  // Column width map for colgroup
  const colWidthStyles = [
    "52px",   // sr
    "220px",  // employee
    "150px",  // event
    "110px",  // date
    "160px",  // approval
    "110px",  // status
    "72px",   // actions
  ];

  return (
    <div className="space-y-4 bg-white py-2 font-sidebar [&_button:not([role=switch])]:rounded-none"><div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-semibold tracking-tight text-brand-900">Transfers & Promotions</h1><div className="relative w-full sm:w-72"><Input aria-label="Search Transfers & Promotions" placeholder="Search employees or codes…" value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}} className="h-8 rounded-none text-[13px] shadow-none"/></div></header>
      <div className="border border-gray-200 bg-white"><ListingToolbar filters={<Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton}><SlidersHorizontal className="size-3.5"/>Filter</Button></PopoverTrigger><PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-[13px] font-semibold">Filter records</h2><div className="space-y-1.5"><label className="block text-xs">Type</label><SearchableSelect widthClass="w-full" value={typeFilter} onChange={value=>{setTypeFilter(value as typeof typeFilter);setPage(1);}} allowAll={false} options={[{value:'all',label:'All types'},{value:'promotions',label:'Promotions'},{value:'transfers',label:'Transfers'}]}/></div><Button variant="outline" className={listingButton} onClick={()=>{setTypeFilter('all');setPage(1);}}>Clear filters</Button></PopoverContent></Popover>} actions={<><Button className={`${listingButton} bg-brand-800 text-white`} onClick={openCreate}>Add career event</Button></>}/>
      <ListingTable columns={table.getAllLeafColumns().map(column=>({key:column.id,label:typeof column.columnDef.header==='string'?column.columnDef.header:column.id==='actions'?'Actions':column.id.replaceAll('_',' '),render:(row:ReturnType<typeof table.getRowModel>['rows'][number])=>{const cell=row.getVisibleCells().find(cell=>cell.column.id===column.id);return cell?flexRender(cell.column.columnDef.cell,cell.getContext()):null;}}))} rows={table.getRowModel().rows} rowKey={row=>row.id} empty="No records match your search and filters." loading={isFetching?<AppLoader label="Loading records…"/>:undefined}/>
      <ListingPagination page={currentPage} pages={totalPages} total={totalEntries} count={table.getRowModel().rows.length} size={perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}} disabled={isFetching}/></div>

      </div>

      {/* ── Detail dialog ── */}
      <Dialog open={!!selectedEvent} onOpenChange={() => setSelectedEvent(null)}>
        <DialogContent className="max-h-[90vh] w-[92vw] max-w-5xl overflow-y-auto border border-gray-200 bg-white p-0">
          {selectedEvent && (
            <>
              <div className="bg-brand-900 px-6 py-5">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-base font-semibold text-white">
                    <GitBranch className="h-4 w-4 opacity-80" />
                    Career Event Details
                  </DialogTitle>
                  <DialogDescription className="mt-1 text-xs text-brand-300">
                    Full approval and assignment change details.
                  </DialogDescription>
                </DialogHeader>
              </div>

              <div className="space-y-5 p-6">

                {/* Row 1: four info chips */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="rounded-xl border border-gray-200 p-4">
                    <div className="mb-1 flex items-center gap-1.5 text-xs text-brand-700">
                      <UserRound className="h-3.5 w-3.5" />
                      Employee
                    </div>
                    <div className="truncate font-semibold text-brand-900">
                      {selectedEvent.employee?.name || "—"}
                    </div>
                    <div className="truncate text-[11px] text-brand-700">
                      {selectedEvent.employee?.employee_code || "—"}
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-200 p-4">
                    <div className="mb-1 text-xs text-brand-700">Event Type</div>
                    <Badge className={getEventTypeClass(selectedEvent.event_type)}>
                      {selectedEvent.event_type_label || getStatusLabel(selectedEvent.event_type)}
                    </Badge>
                  </div>

                  <div className="rounded-xl border border-gray-200 p-4">
                    <div className="mb-1 text-xs text-brand-700">Status</div>
                    <Badge className={getStatusClass(selectedEvent.status)}>
                      {getStatusLabel(selectedEvent.status)}
                    </Badge>
                  </div>

                  <div className="rounded-xl border border-gray-200 p-4">
                    <div className="mb-1 flex items-center gap-1.5 text-xs text-brand-700">
                      <CalendarDays className="h-3.5 w-3.5" />
                      Effective Date
                    </div>
                    <div className="font-semibold text-brand-900">
                      {formatDate(selectedEvent.effective_date)}
                    </div>
                  </div>
                </div>

                {/* Row 2: current vs new assignment */}
                <div className="grid gap-4 lg:grid-cols-2">
                  {[
                    {
                      icon: <Briefcase className="h-4 w-4 text-brand-800" />,
                      title: "Current Assignment",
                      data: selectedEvent.current_assignment,
                    },
                    {
                      icon: <Target className="h-4 w-4 text-brand-800" />,
                      title: "New Assignment",
                      data: selectedEvent.new_assignment,
                    },
                  ].map(({ icon, title, data }) => (
                    <div key={title} className="rounded-xl border border-gray-200 p-5">
                      <div className="mb-3 flex items-center gap-2">
                        {icon}
                        <h3 className="font-semibold text-brand-900">{title}</h3>
                      </div>
                      <dl className="space-y-2 text-sm">
                        {(["designation", "department", "branch"] as const).map((field) => (
                          <div key={field} className="flex items-baseline justify-between gap-4">
                            <dt className="shrink-0 capitalize text-brand-700">{field}</dt>
                            <dd className="text-right font-medium text-brand-900">
                              {getAssignmentLabel(data?.[field])}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ))}
                </div>

                {/* Row 3: approvals + reason */}
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-gray-200 p-5">
                    <div className="mb-3 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-brand-800" />
                      <h3 className="font-semibold text-brand-900">Approval Steps</h3>
                    </div>
                    <div className="space-y-2">
                      {(selectedEvent.approvals || []).map((approval) => (
                        <div
                          key={approval.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-brand-900">
                              Step {approval.step_number}: {approval.role_label}
                            </div>
                            <div className="truncate text-[11px] text-brand-700">
                              {approval.approver?.name || "Approver not assigned"}
                            </div>
                          </div>
                          <Badge className={`${getStatusClass(approval.status)} shrink-0`}>
                            {getStatusLabel(approval.status)}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-200 p-5">
                    <div className="mb-3 flex items-center gap-2">
                      <CalendarDays className="h-4 w-4 text-brand-800" />
                      <h3 className="font-semibold text-brand-900">Reason</h3>
                    </div>
                    <p className="text-sm leading-6 text-brand-800">
                      {selectedEvent.reason || "—"}
                    </p>
                    <div className="mt-4 space-y-1 text-xs text-brand-700">
                      <div>Created by: {selectedEvent.created_by?.name || "—"}</div>
                      <div>Created: {formatDate(selectedEvent.created_at)}</div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <Button
                    variant="outline"
                    className="border-gray-200 text-brand-800 hover:bg-brand-100"
                    onClick={() => setSelectedEvent(null)}
                  >
                    Close
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CareerEventsPage;