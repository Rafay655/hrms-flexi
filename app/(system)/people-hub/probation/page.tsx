// app/people-hub/probation/page.tsx
"use client";
import {ListingToolbar,ListingTable,ListingPagination,listingButton} from '@/components/shared/listing-ui';
import {Popover,PopoverTrigger,PopoverContent} from '@/components/ui/popover';
import SearchableSelect from '@/components/ui/searchable-select';
import {SlidersHorizontal} from 'lucide-react';
import {AppLoader} from '@/components/ui/app-loader';

import { showApiError } from "@/lib/error-toast";
import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { EmptyState } from "@/components/shared/EmptyState";
import { api } from "@/lib/api";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";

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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  Clock3,
  SearchIcon,
  DownloadIcon,
  PlusIcon,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  Pencil,
  CheckCircle2,
  AlertTriangle,
  CalendarDays,
  ShieldCheck,
  FileText,
} from "lucide-react";

const DEFAULT_PER_PAGE = 10;

const PROBATION_STATUS_OPTIONS = [
  { label: "All Statuses", value: "all" },
  { label: "Active", value: "active" },
  { label: "Review Due", value: "review_due" },
  { label: "Extended", value: "extended" },
  { label: "Confirmed", value: "confirmed" },
  { label: "Terminated", value: "terminated" },
] as const;

const HR_DECISION_OPTIONS = [
  { label: "All Decisions", value: "all" },
  { label: "Pending", value: "pending" },
  { label: "Confirmed", value: "confirmed" },
  { label: "Extended", value: "extended" },
  { label: "Terminated", value: "terminated" },
] as const;

type ProbationStatus =
  | "active"
  | "review_due"
  | "extended"
  | "confirmed"
  | "terminated"
  | string;

type HrDecision =
  | "pending"
  | "confirmed"
  | "extended"
  | "terminated"
  | null
  | string;

type ProbationStats = {
  total: number;
  active: number;
  review_due: number;
  extended: number;
  confirmed: number;
  terminated: number;
};

type ApiProbationRecord = {
  id: string;
  employee: {
    id: string;
    name: string | null;
    employee_code: string | null;
    avatar_initials: string | null;
    manager: string | null;
  };
  timeline: {
    probation_start: string | null;
    original_end_date: string | null;
    current_end_date: string | null;
    review_scheduled_date: string | null;
  };
  review: {
    manager_recommendation: string | null;
    hr_decision: HrDecision;
    decision_date: string | null;
  };
  extensions: {
    count: number;
    days: number | null;
    reason: string | null;
  };
  manager: string | null;
  confirmation_letter_ref: string | null;
  status: ProbationStatus;
};

type ProbationRow = {
  sr: number;
  id: string;
  employee_id: string;
  employee_name: string;
  employee_code: string;
  avatar_initials: string;
  designation: string;
  department: string;
  manager: string;

  probation_start: string | null;
  original_end_date: string | null;
  current_end_date: string | null;
  review_scheduled_date: string | null;
  review_conducted_date: string | null;

  manager_recommendation: string | null;
  hr_decision: HrDecision;
  decision_date: string | null;

  extension_count: number;
  extension_days: number | null;
  extension_reason: string | null;

  confirmation_letter_id: string | null;
  termination_reason: string | null;

  status: ProbationStatus;
  raw: ApiProbationRecord;
};

type ProbationStatsResponse = {
  success: boolean;
  message: string;
  data: ProbationStats;
};

type ProbationListResponse = {
  success: boolean;
  message: string;
  data: {
    data: ApiProbationRecord[];
    links?: {
      first?: string | null;
      last?: string | null;
      prev?: string | null;
      next?: string | null;
    };
    meta: {
      current_page: number;
      from: number | null;
      last_page: number;
      path: string;
      per_page: number;
      to: number | null;
      total: number;
    };
  };
};

function getCompanyUuid() {
  if (typeof window === "undefined") return "";

  return (
    localStorage.getItem("company_uuid") ||
    localStorage.getItem("companyUuid") ||
    "6eca7723-dee6-411b-918a-830915d8605a"
  );
}

function useDebounced<T>(value: T, delay = 400) {
  const [debounced, setDebounced] = React.useState(value);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

function getInitials(name: string, fallback?: string | null) {
  if (fallback && fallback.trim()) return fallback.trim().toUpperCase();

  if (!name || name === "—") return "EM";

  return name
    .split(" ")
    .filter(Boolean)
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

function titleCase(value?: string | null) {
  if (!value) return "Pending";

  return value
    .replace(/_/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function getStatusClass(status: ProbationStatus) {
  switch (status) {
    case "active":
      return "bg-brand-800 text-white border-transparent hover:bg-brand-800";
    case "review_due":
      return "bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-100";
    case "extended":
      return "bg-brand-500 text-white border-transparent hover:bg-brand-500";
    case "confirmed":
      return "bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100";
    case "terminated":
      return "bg-red-100 text-red-800 border-red-200 hover:bg-red-100";
    default:
      return "bg-brand-100 text-brand-800 border-gray-200";
  }
}

function getDecisionClass(status: HrDecision) {
  switch (status) {
    case "confirmed":
      return "bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100";
    case "extended":
      return "bg-brand-500 text-white border-transparent hover:bg-brand-500";
    case "terminated":
      return "bg-red-100 text-red-800 border-red-200 hover:bg-red-100";
    case "pending":
    case null:
    default:
      return "bg-brand-100 text-brand-800 border-gray-200";
  }
}

function getDaysRemaining(date?: string | null) {
  if (!date) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const endDate = new Date(date);
  endDate.setHours(0, 0, 0, 0);

  if (Number.isNaN(endDate.getTime())) return null;

  const diffMs = endDate.getTime() - today.getTime();

  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

function mapProbationRecordToRow(
  item: ApiProbationRecord,
  sr: number
): ProbationRow {
  return {
    sr,
    id: item.id,
    employee_id: item.employee?.id || "",
    employee_name: item.employee?.name || "Unnamed Employee",
    employee_code: item.employee?.employee_code || "—",
    avatar_initials: item.employee?.avatar_initials || "",
    designation: "—",
    department: "—",
    manager: item.employee?.manager || item.manager || "—",

    probation_start: item.timeline?.probation_start || null,
    original_end_date: item.timeline?.original_end_date || null,
    current_end_date: item.timeline?.current_end_date || null,
    review_scheduled_date: item.timeline?.review_scheduled_date || null,
    review_conducted_date: null,

    manager_recommendation: item.review?.manager_recommendation || null,
    hr_decision: item.review?.hr_decision || "pending",
    decision_date: item.review?.decision_date || null,

    extension_count: item.extensions?.count || 0,
    extension_days: item.extensions?.days || null,
    extension_reason: item.extensions?.reason || null,

    confirmation_letter_id: item.confirmation_letter_ref || null,
    termination_reason: null,

    status: item.status || "active",
    raw: item,
  };
}

const probationService = {
  stats: async () => {
    const companyUuid = getCompanyUuid();

    const response = await api.get<ProbationStatsResponse>("/probation/stats", {
      headers: {
        Accept: "application/json",
        "X-Company-ID": companyUuid,
      },
    });

    return response.data;
  },

  list: async ({
    page,
    perPage,
    search,
    status,
  }: {
    page: number;
    perPage: number;
    search: string;
    status: string;
  }) => {
    const companyUuid = getCompanyUuid();

    const response = await api.get<ProbationListResponse>("/probation", {
      params: {
        page,
        per_page: perPage,
        search: search || undefined,
        status: status !== "all" ? status : undefined,
      },
      headers: {
        Accept: "application/json",
        "X-Company-ID": companyUuid,
      },
    });

    return response.data;
  },
};

const Page = () => {
  const router = useRouter();

  const [stats, setStats] = useState<ProbationStats>({
    total: 0,
    active: 0,
    review_due: 0,
    extended: 0,
    confirmed: 0,
    terminated: 0,
  });

  const [rowsData, setRowsData] = useState<ProbationRow[]>([]);

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);
  const [search, setSearch] = useState("");
  const q = useDebounced(search, 400);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [isFetching, setIsFetching] = useState(false);

  const [activeTab, setActiveTab] = useState("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [decisionFilter, setDecisionFilter] = useState<string>("all");

  const [selectedRecord, setSelectedRecord] = useState<ProbationRow | null>(
    null
  );

  const [totalEntries, setTotalEntries] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [showingFrom, setShowingFrom] = useState(0);
  const [showingTo, setShowingTo] = useState(0);

  const currentPage = Math.min(page, totalPages);

  const activeStatus = activeTab !== "all" ? activeTab : statusFilter;

  async function fetchStats() {
    try {
      const response = await probationService.stats();

      if (!response.success) {
        throw new Error(response.message || "Failed to load probation stats.");
      }

      setStats(response.data);
    } catch (error: any) {
      showApiError(error, { ...({
        description:
          error?.response?.data?.message ||
          error?.message ||
          "Failed to load probation stats.",
      }), fallbackMessage: "Unable to load probation stats" });
    }
  }

  async function fetchProbationRecords() {
    try {
      setIsFetching(true);

      const response = await probationService.list({
        page,
        perPage,
        search: q,
        status: activeStatus,
      });

      if (!response.success) {
        throw new Error(
          response.message || "Failed to load probation records."
        );
      }

      const payload = response.data;
      const meta = payload.meta;

      setTotalEntries(meta.total || 0);
      setTotalPages(meta.last_page || 1);
      setShowingFrom(meta.from || 0);
      setShowingTo(meta.to || 0);

      setRowsData(
        (payload.data || []).map((item, index) =>
          mapProbationRecordToRow(
            item,
            (meta.current_page - 1) * meta.per_page + index + 1
          )
        )
      );
    } catch (error: any) {
      showApiError(error, { ...({
        description:
          error?.response?.data?.message ||
          error?.message ||
          "Failed to load probation records.",
      }), fallbackMessage: "Unable to load probation records" });

      setRowsData([]);
      setTotalEntries(0);
      setTotalPages(1);
      setShowingFrom(0);
      setShowingTo(0);
    } finally {
      setIsFetching(false);
    }
  }

  React.useEffect(() => {
    fetchStats();
  }, []);

  React.useEffect(() => {
    fetchProbationRecords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, perPage, q, activeStatus]);

  React.useEffect(() => {
    setPage(1);
  }, [perPage, q, activeTab, statusFilter, decisionFilter]);

  const rows = useMemo(() => {
    if (decisionFilter === "all") return rowsData;

    return rowsData.filter((row) => row.hr_decision === decisionFilter);
  }, [rowsData, decisionFilter]);

  const openCreate = () => {
    router.push("/people-hub/probation/new");
  };

  const openEdit = (record: ProbationRow) => {
    router.push(`/people-hub/probation/${record.id}/edit`);
  };

  const openView = (record: ProbationRow) => {
    setSelectedRecord(record);
  };

  const handleExportCSV = () => {
    const headers = [
      "Sr",
      "Employee",
      "Employee Code",
      "Manager",
      "Probation Start",
      "Original End Date",
      "Current End Date",
      "Review Scheduled",
      "Manager Recommendation",
      "HR Decision",
      "Decision Date",
      "Extension Count",
      "Extension Days",
      "Confirmation Letter",
      "Status",
    ];

    const csvRows = rows.map((item) => [
      item.sr,
      item.employee_name,
      item.employee_code,
      item.manager,
      formatDate(item.probation_start),
      formatDate(item.original_end_date),
      formatDate(item.current_end_date),
      formatDate(item.review_scheduled_date),
      item.manager_recommendation || "Pending",
      titleCase(item.hr_decision),
      formatDate(item.decision_date),
      item.extension_count,
      item.extension_days || 0,
      item.confirmation_letter_id || "",
      titleCase(item.status),
    ]);

    const csv = [headers, ...csvRows]
      .map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");

    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" })
    );
    a.download = "probation_management.csv";
    a.click();
  };

  const columns: ColumnDef<ProbationRow>[] = useMemo(
    () => [
      {
        accessorKey: "sr",
        header: "Sr.",
        cell: ({ row }) => (
          <span className="text-sm font-medium text-brand-900">
            {row.original.sr}
          </span>
        ),
      },
      {
        accessorKey: "employee_name",
        header: "Employee",
        cell: ({ row }) => {
          const e = row.original;

          return (
            <div className="flex min-w-[240px] items-start gap-3">
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-brand-800 text-xs font-bold text-white">
                {getInitials(e.employee_name, e.avatar_initials)}
              </div>

              <div className="min-w-0">
                <div className="text-sm font-semibold text-brand-900">
                  {e.employee_name}
                </div>

                <div className="mt-0.5 text-[11px] text-brand-700">
                  {e.employee_code} • Manager: {e.manager}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "probation_start",
        header: "Timeline",
        cell: ({ row }) => {
          const e = row.original;
          const daysRemaining = getDaysRemaining(e.current_end_date);

          let badgeClass =
            "bg-emerald-100 text-emerald-700 border-emerald-300 hover:bg-emerald-100";

          let badgeLabel: React.ReactNode =
            daysRemaining === null ? "No end date" : `${daysRemaining} days left`;

          if (daysRemaining !== null && daysRemaining <= 0) {
            badgeClass =
              "bg-red-100 text-red-700 border-red-300 hover:bg-red-100";
            badgeLabel = (
              <span className="flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" /> OVERDUE
              </span>
            );
          } else if (daysRemaining !== null && daysRemaining < 10) {
            badgeClass =
              "bg-red-100 text-red-700 border-red-300 hover:bg-red-100";
            badgeLabel = (
              <span className="flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" /> {daysRemaining} days left
              </span>
            );
          } else if (daysRemaining !== null && daysRemaining <= 30) {
            badgeClass =
              "bg-amber-100 text-amber-700 border-amber-300 hover:bg-amber-100";
          }

          return (
            <div className="min-w-[220px] space-y-1.5">
              <Badge className={badgeClass}>{badgeLabel}</Badge>

              <div className="text-sm font-semibold text-brand-900">
                Start: {formatDate(e.probation_start)}
              </div>

              <div className="mt-0.5 text-[12px] text-brand-800">
                Original End: {formatDate(e.original_end_date)}
              </div>

              <div className="mt-1 text-[11px] text-brand-700">
                Current End: {formatDate(e.current_end_date)}
              </div>

              <div className="text-[11px] text-brand-700">
                Review Due: {formatDate(e.review_scheduled_date)}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "manager_recommendation",
        header: "Review & Decision",
        cell: ({ row }) => {
          const e = row.original;

          return (
            <div className="min-w-[220px] space-y-2">
              <div>
                <div className="text-[11px] text-brand-700">
                  Manager Recommendation
                </div>

                <div className="text-sm font-medium text-brand-900">
                  {e.manager_recommendation || "Pending"}
                </div>
              </div>

              <div>
                <Badge className={getDecisionClass(e.hr_decision)}>
                  {titleCase(e.hr_decision)}
                </Badge>
              </div>

              <div className="text-[11px] text-brand-700">
                {e.decision_date
                  ? `Decision: ${formatDate(e.decision_date)}`
                  : "Decision pending"}
              </div>
            </div>
          );
        },
      },
    
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const e = row.original;

     

          return (
            <div className=" space-y-2">
              <Badge className={getStatusClass(e.status)}>
                {titleCase(e.status)}
              </Badge>

            
            </div>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="mx-auto">Actions</div>,
        cell: ({ row }) => {
          const e = row.original;

          return (
            <div className="flex items-center justify-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openView(e)}
                className="text-brand-800 hover:bg-brand-100 hover:text-brand-900"
                title="View"
              >
                <Eye className="h-4 w-4" />
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => openEdit(e)}
                className="text-brand-700 hover:bg-brand-100 hover:text-brand-900"
                title="Edit"
              >
                <Pencil className="h-4 w-4" />
              </Button>
            </div>
          );
        },
      },
    ],
    []
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    manualPagination: true,
  });

  return (
    <div className="space-y-4 bg-white py-2 font-sidebar [&_button:not([role=switch])]:rounded-none"><div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-semibold tracking-tight text-brand-900">Probation</h1><div className="relative w-full sm:w-72"><Input aria-label="Search Probation" placeholder="Search employees or codes…" value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}} className="h-8 rounded-none text-[13px] shadow-none"/></div></header>
      <div className="border border-gray-200 bg-white"><ListingToolbar filters={<Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton}><SlidersHorizontal className="size-3.5"/>Filter</Button></PopoverTrigger><PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-[13px] font-semibold">Filter records</h2><div className="space-y-1.5"><label className="block text-xs">Status</label><SearchableSelect widthClass="w-full" value={statusFilter} onChange={value=>{setStatusFilter(value as typeof statusFilter);setPage(1);}} allowAll={false} options={PROBATION_STATUS_OPTIONS.map(item=>({value:item.value,label:item.label}))}/></div><Button variant="outline" className={listingButton} onClick={()=>{setStatusFilter('all');setPage(1);}}>Clear filters</Button></PopoverContent></Popover>} actions={<><Button variant="outline" className={listingButton} onClick={handleExportCSV} disabled={isFetching||!table.getRowModel().rows.length}>Export page</Button><Button className={`${listingButton} bg-brand-800 text-white`} onClick={openCreate}>Add probation</Button></>}/>
      <ListingTable columns={table.getAllLeafColumns().map(column=>({key:column.id,label:typeof column.columnDef.header==='string'?column.columnDef.header:column.id==='actions'?'Actions':column.id.replaceAll('_',' '),render:(row:ReturnType<typeof table.getRowModel>['rows'][number])=>{const cell=row.getVisibleCells().find(cell=>cell.column.id===column.id);return cell?flexRender(cell.column.columnDef.cell,cell.getContext()):null;}}))} rows={table.getRowModel().rows} rowKey={row=>row.id} empty="No records match your search and filters." loading={isFetching?<AppLoader label="Loading records…"/>:undefined}/>
      <ListingPagination page={currentPage} pages={totalPages} total={totalEntries} count={table.getRowModel().rows.length} size={perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}} disabled={isFetching}/></div>

      </div>

      <Dialog
        open={Boolean(selectedRecord)}
        onOpenChange={() => setSelectedRecord(null)}
      >
        <DialogContent className="max-w-7xl! w-[80%]! overflow-hidden border border-gray-200 bg-white p-0">
          {selectedRecord ? (
            <>
              <div className="bg-brand-900 px-6 py-5">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-base font-semibold text-white">
                    <Clock3 className="h-4 w-4 opacity-80" />
                    Probation Record Details
                  </DialogTitle>

                  <DialogDescription className="mt-1 text-xs text-brand-300">
                    Review probation dates, recommendations, and decision flow.
                  </DialogDescription>
                </DialogHeader>
              </div>

              <div className="space-y-5 p-6">
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-xl border border-gray-200 p-4">
                    <div className="text-xs text-brand-700">Employee</div>
                    <div className="mt-1 font-semibold text-brand-900">
                      {selectedRecord.employee_name}
                    </div>
                    <div className="text-[11px] text-brand-700">
                      {selectedRecord.employee_code}
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-200 p-4">
                    <div className="text-xs text-brand-700">Status</div>
                    <div className="mt-2">
                      <Badge className={getStatusClass(selectedRecord.status)}>
                        {titleCase(selectedRecord.status)}
                      </Badge>
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-200 p-4">
                    <div className="text-xs text-brand-700">HR Decision</div>
                    <div className="mt-2">
                      <Badge
                        className={getDecisionClass(
                          selectedRecord.hr_decision
                        )}
                      >
                        {titleCase(selectedRecord.hr_decision)}
                      </Badge>
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-200 p-4">
                    <div className="text-xs text-brand-700">
                      Extension Count
                    </div>
                    <div className="mt-1 font-semibold text-brand-900">
                      {selectedRecord.extension_count}
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-gray-200 p-5">
                    <div className="mb-3 flex items-center gap-2">
                      <CalendarDays className="h-4 w-4 text-brand-800" />
                      <h3 className="font-semibold text-brand-900">
                        Probation Timeline
                      </h3>
                    </div>

                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between gap-4">
                        <span className="text-brand-700">Start Date</span>
                        <span className="font-medium text-brand-900">
                          {formatDate(selectedRecord.probation_start)}
                        </span>
                      </div>

                      <div className="flex justify-between gap-4">
                        <span className="text-brand-700">Original End</span>
                        <span className="font-medium text-brand-900">
                          {formatDate(selectedRecord.original_end_date)}
                        </span>
                      </div>

                      <div className="flex justify-between gap-4">
                        <span className="text-brand-700">Current End</span>
                        <span className="font-medium text-brand-900">
                          {formatDate(selectedRecord.current_end_date)}
                        </span>
                      </div>

                      <div className="flex justify-between gap-4">
                        <span className="text-brand-700">
                          Review Scheduled
                        </span>
                        <span className="font-medium text-brand-900">
                          {formatDate(selectedRecord.review_scheduled_date)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-200 p-5">
                    <div className="mb-3 flex items-center gap-2">
                      <FileText className="h-4 w-4 text-brand-800" />
                      <h3 className="font-semibold text-brand-900">
                        Decision Details
                      </h3>
                    </div>

                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between gap-4">
                        <span className="text-brand-700">
                          Manager Recommendation
                        </span>
                        <span className="font-medium text-brand-900">
                          {selectedRecord.manager_recommendation || "Pending"}
                        </span>
                      </div>

                      <div className="flex justify-between gap-4">
                        <span className="text-brand-700">Decision Date</span>
                        <span className="font-medium text-brand-900">
                          {formatDate(selectedRecord.decision_date)}
                        </span>
                      </div>

                      <div className="flex justify-between gap-4">
                        <span className="text-brand-700">Extension Days</span>
                        <span className="font-medium text-brand-900">
                          {selectedRecord.extension_days || 0}
                        </span>
                      </div>

                      <div className="flex justify-between gap-4">
                        <span className="text-brand-700">
                          Confirmation Letter
                        </span>
                        <span className="font-medium text-brand-900">
                          {selectedRecord.confirmation_letter_id ||
                            "Not Generated"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-gray-200 p-5">
                    <div className="mb-3 flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-brand-800" />
                      <h3 className="font-semibold text-brand-900">
                        Extension Reason
                      </h3>
                    </div>

                    <div className="text-sm leading-6 text-brand-900">
                      {selectedRecord.extension_reason ||
                        "No extension reason added."}
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-200 p-5">
                    <div className="mb-3 flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-brand-800" />
                      <h3 className="font-semibold text-brand-900">
                        Termination Reason
                      </h3>
                    </div>

                    <div className="text-sm leading-6 text-brand-900">
                      {selectedRecord.termination_reason ||
                        "No termination reason added."}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    variant="outline"
                    className="border-gray-200 text-brand-800 hover:bg-brand-100"
                    onClick={() => setSelectedRecord(null)}
                  >
                    Close
                  </Button>

                  <Button
                    className="bg-brand-800 text-white hover:bg-brand-900"
                    onClick={() => {
                      setSelectedRecord(null);
                      router.push(
                        `/people-hub/probation/${selectedRecord.id}/edit`
                      );
                    }}
                  >
                    Edit Probation Record
                  </Button>
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Page;