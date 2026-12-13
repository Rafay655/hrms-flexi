"use client";
import {ListingToolbar,ListingTable,ListingPagination,listingButton} from '@/components/shared/listing-ui';
import {Popover,PopoverTrigger,PopoverContent} from '@/components/ui/popover';
import SearchableSelect from '@/components/ui/searchable-select';
import {SlidersHorizontal} from 'lucide-react';
import {AppLoader} from '@/components/ui/app-loader';

import { showApiError } from "@/lib/error-toast";
import React, { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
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
  LogOut,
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
  Trash2,
  CalendarDays,
  FileCheck,
  Wallet,
  CheckCircle2,
  Clock3,
  Briefcase,
  ArrowUpRight,
} from "lucide-react";

/* -------------------------------------------------------------------------- */
/*  Constants                                                                 */
/* -------------------------------------------------------------------------- */

const DEFAULT_PER_PAGE = 15;

const EXIT_TYPES = [
  "Resignation",
  "Termination",
  "Retirement",
  "Contract-End",
  "Death",
  "Absconding",
] as const;

const EXIT_INITIATED_BY = ["Employee", "Manager", "HR", "System"] as const;

const EXIT_REASONS = [
  "Better Opportunity",
  "Personal",
  "Health",
  "Performance",
  "Misconduct",
  "Restructuring",
  "Other",
] as const;

const CLEARANCE_STATUSES = [
  "Not Started",
  "In Progress",
  "Completed",
  "Waived",
] as const;

const FNF_STATUSES = [
  "Pending",
  "Calculated",
  "Approved",
  "Paid",
  "Disputed",
] as const;

const PROCESS_STAGES = [
  "Initiated",
  "Notice Period",
  "Clearance",
  "FnF",
  "Completed",
] as const;

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

type ExitType = (typeof EXIT_TYPES)[number];
type ExitInitiatedBy = (typeof EXIT_INITIATED_BY)[number];
type ExitReason = (typeof EXIT_REASONS)[number];
type ClearanceStatus = (typeof CLEARANCE_STATUSES)[number];
type FnFStatus = (typeof FNF_STATUSES)[number];
type ProcessStage = (typeof PROCESS_STAGES)[number];

type ApiExitStats = {
  total: number;
  initiated: number;
  notice_period: number;
  clearance_in_progress: number;
  completed: number;
  by_type?: Record<string, number>;
};

type ApiEmployee = {
  id: string;
  employee_code: string;
  name: string;
  email: string;
};

type ApiCreatedBy = {
  id: number;
  name: string;
};

type ApiExitItem = {
  id: string;
  exit_type: string;
  initiated_by: string;
  status: string;
  status_label: string;

  employee: ApiEmployee | null;

  resignation_date: string | null;
  notice_period_days: number;
  notice_period_waived: boolean;
  notice_waiver_reason: string | null;
  last_working_date: string | null;

  exit_reason: string | null;
  exit_reason_detail: string | null;

  exit_interview_scheduled: boolean;
  exit_interview_date: string | null;

  clearance_percentage: number;
  clearance_completed_at: string | null;

  blacklisted: boolean;
  blacklist_reason: string | null;
  rehire_eligible: boolean;

  created_by: ApiCreatedBy | null;
  created_at: string;
  updated_at: string;
};

type ApiPagination = {
  total: number;
  per_page: number;
  current_page: number;
  last_page: number;
};

type ExitListResponse = {
  success: boolean;
  message: string;
  data: {
    items: ApiExitItem[];
    pagination: ApiPagination;
  };
};

type ExitStatsResponse = {
  success: boolean;
  message: string;
  data: ApiExitStats;
};

type ExitRow = {
  sr: number;
  id: string;

  employee_id: string;
  employee_name: string;
  employee_code: string;
  employee_email: string;

  designation: string;
  department: string;
  manager: string;

  exit_type: ExitType;
  exit_initiated_by: ExitInitiatedBy;
  exit_reason_primary: ExitReason;
  exit_reason_detail: string;

  resignation_date: string | null;
  last_working_date: string | null;
  notice_period_days: number;
  notice_period_waived: boolean;
  notice_waiver_reason: string | null;

  status: string;
  status_label: string;
  process_stage: ProcessStage;

  clearance_status: ClearanceStatus;
  clearance_progress: number;
  clearance_completed_at: string | null;

  fnf_status: FnFStatus;
  fnf_progress: number;

  rehire_eligible: boolean;
  blacklist_flag: boolean;
  blacklist_reason: string | null;
  experience_letter_issued: boolean;

  exit_interview_scheduled: boolean;
  exit_interview_date: string | null;

  created_by_name: string;
  created_at: string;
  updated_at: string;
};

type RawExitRow = Omit<ExitRow, "sr">;

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

function useDebounced<T>(value: T, delay = 450) {
  const [d, setD] = React.useState(value);

  React.useEffect(() => {
    const t = setTimeout(() => setD(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);

  return d;
}

function getInitials(name: string) {
  if (!name || name === "-") return "NA";

  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function formatDate(value?: string | null) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function toTitleCase(value?: string | null) {
  if (!value) return "-";

  return value
    .replace(/_/g, " ")
    .replace(/-/g, " ")
    .replace(/\w\S*/g, (txt) => {
      return txt.charAt(0).toUpperCase() + txt.slice(1).toLowerCase();
    });
}

function mapApiStatusToStage(status?: string | null): ProcessStage {
  switch (status) {
    case "initiated":
      return "Initiated";
    case "notice_period":
      return "Notice Period";
    case "clearance_in_progress":
      return "Clearance";
    case "completed":
      return "Completed";
    default:
      return "Initiated";
  }
}

function mapApiExitType(type?: string | null): ExitType {
  const normalized = toTitleCase(type);

  if (normalized === "Contract End") return "Contract-End";

  if (
    normalized === "Resignation" ||
    normalized === "Termination" ||
    normalized === "Retirement" ||
    normalized === "Death" ||
    normalized === "Absconding"
  ) {
    return normalized as ExitType;
  }

  return "Resignation";
}

function mapApiInitiatedBy(value?: string | null): ExitInitiatedBy {
  const normalized = toTitleCase(value);

  if (
    normalized === "Employee" ||
    normalized === "Manager" ||
    normalized === "HR" ||
    normalized === "System"
  ) {
    return normalized as ExitInitiatedBy;
  }

  return "HR";
}

function mapApiReason(value?: string | null): ExitReason {
  const normalized = toTitleCase(value);

  if (
    normalized === "Better Opportunity" ||
    normalized === "Personal" ||
    normalized === "Health" ||
    normalized === "Performance" ||
    normalized === "Misconduct" ||
    normalized === "Restructuring" ||
    normalized === "Other"
  ) {
    return normalized as ExitReason;
  }

  return "Other";
}

function mapApiExitToRow(item: ApiExitItem): RawExitRow {
  const clearanceProgress = Number(item.clearance_percentage || 0);
  const processStage = mapApiStatusToStage(item.status);

  let clearanceStatus: ClearanceStatus = "Not Started";

  if (clearanceProgress >= 100) {
    clearanceStatus = "Completed";
  } else if (clearanceProgress > 0) {
    clearanceStatus = "In Progress";
  }

  return {
    id: item.id,

    employee_id: item.employee?.id || "",
    employee_name: item.employee?.name || "-",
    employee_code: item.employee?.employee_code || "-",
    employee_email: item.employee?.email || "-",

    designation: "-",
    department: "-",
    manager: "-",

    exit_type: mapApiExitType(item.exit_type),
    exit_initiated_by: mapApiInitiatedBy(item.initiated_by),
    exit_reason_primary: mapApiReason(item.exit_reason),
    exit_reason_detail: item.exit_reason_detail || "-",

    resignation_date: item.resignation_date,
    last_working_date: item.last_working_date,
    notice_period_days: item.notice_period_days || 0,
    notice_period_waived: Boolean(item.notice_period_waived),
    notice_waiver_reason: item.notice_waiver_reason,

    status: item.status,
    status_label: item.status_label || toTitleCase(item.status),
    process_stage: processStage,

    clearance_status: clearanceStatus,
    clearance_progress: clearanceProgress,
    clearance_completed_at: item.clearance_completed_at,

    fnf_status: item.status === "completed" ? "Paid" : "Pending",
    fnf_progress: item.status === "completed" ? 100 : 0,

    rehire_eligible: Boolean(item.rehire_eligible),
    blacklist_flag: Boolean(item.blacklisted),
    blacklist_reason: item.blacklist_reason,
    experience_letter_issued: false,

    exit_interview_scheduled: Boolean(item.exit_interview_scheduled),
    exit_interview_date: item.exit_interview_date,

    created_by_name: item.created_by?.name || "-",
    created_at: item.created_at,
    updated_at: item.updated_at,
  };
}

function getExitTypeClass(type: ExitType) {
  switch (type) {
    case "Resignation":
      return "bg-brand-800 text-white border-transparent hover:bg-brand-800";
    case "Termination":
      return "bg-brand-600 text-white border-transparent hover:bg-brand-600";
    case "Retirement":
      return "bg-brand-700 text-white border-transparent hover:bg-brand-700";
    case "Contract-End":
      return "bg-brand-500 text-white border-transparent hover:bg-brand-500";
    case "Death":
      return "bg-brand-900 text-white border-transparent hover:bg-brand-900";
    case "Absconding":
      return "bg-brand-600 text-white border-transparent hover:bg-brand-600";
    default:
      return "bg-brand-700 text-white border-transparent";
  }
}

function getClearanceClass(status: ClearanceStatus) {
  switch (status) {
    case "Not Started":
      return "bg-brand-500 text-white border-transparent hover:bg-brand-500";
    case "In Progress":
      return "bg-brand-800 text-white border-transparent hover:bg-brand-800";
    case "Completed":
      return "bg-brand-700 text-white border-transparent hover:bg-brand-700";
    case "Waived":
      return "bg-brand-600 text-white border-transparent hover:bg-brand-600";
    default:
      return "bg-brand-700 text-white border-transparent";
  }
}

function getFnFClass(status: FnFStatus) {
  switch (status) {
    case "Pending":
      return "bg-brand-800 text-white border-transparent hover:bg-brand-800";
    case "Calculated":
      return "bg-brand-500 text-white border-transparent hover:bg-brand-500";
    case "Approved":
      return "bg-brand-700 text-white border-transparent hover:bg-brand-700";
    case "Paid":
      return "bg-brand-700 text-white border-transparent hover:bg-brand-700";
    case "Disputed":
      return "bg-brand-600 text-white border-transparent hover:bg-brand-600";
    default:
      return "bg-brand-700 text-white border-transparent";
  }
}

function getStageClass(stage: ProcessStage) {
  switch (stage) {
    case "Initiated":
      return "bg-brand-500 text-white border-transparent hover:bg-brand-500";
    case "Notice Period":
      return "bg-brand-800 text-white border-transparent hover:bg-brand-800";
    case "Clearance":
      return "bg-brand-700 text-white border-transparent hover:bg-brand-700";
    case "FnF":
      return "bg-brand-500 text-white border-transparent hover:bg-brand-500";
    case "Completed":
      return "bg-brand-700 text-white border-transparent hover:bg-brand-700";
    default:
      return "bg-brand-700 text-white border-transparent";
  }
}

/** Returns true if the given ISO date string is within the last 24 hours */
function isWithin24Hours(createdAt: string | null): boolean {
  if (!createdAt) return false;
  const created = new Date(createdAt);
  if (Number.isNaN(created.getTime())) return false;
  const now = new Date();
  const diffInHours = (now.getTime() - created.getTime()) / (1000 * 60 * 60);
  return diffInHours <= 24;
}

/* -------------------------------------------------------------------------- */
/*  Component                                                                 */
/* -------------------------------------------------------------------------- */

const Page = () => {
  const router = useRouter();

  const [exits, setExits] = useState<RawExitRow[]>([]);
  const [stats, setStats] = useState<ApiExitStats>({
    total: 0,
    initiated: 0,
    notice_period: 0,
    clearance_in_progress: 0,
    completed: 0,
    by_type: {},
  });

  const [pagination, setPagination] = useState<ApiPagination>({
    total: 0,
    per_page: DEFAULT_PER_PAGE,
    current_page: 1,
    last_page: 1,
  });

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);
  const [search, setSearch] = useState("");
  const q = useDebounced(search, 450);

  const [sorting, setSorting] = useState<SortingState>([]);
  const [isFetching, setIsFetching] = useState(false);

  const [activeTab, setActiveTab] = useState("all");
  const [exitTypeFilter, setExitTypeFilter] = useState<string>("all");

  const [selectedExit, setSelectedExit] = useState<ExitRow | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);

  const getApiStatus = useCallback(() => {
    if (activeTab === "all") return undefined;
    if (activeTab === "initiated") return "initiated";
    if (activeTab === "notice") return "notice_period";
    if (activeTab === "clearance") return "clearance_in_progress";
    if (activeTab === "completed") return "completed";

    return undefined;
  }, [activeTab]);

  const fetchStats = useCallback(async () => {
    try {
      const res = await api.get<ExitStatsResponse>("people-hub/exits/stats");
      setStats(res.data.data);
    } catch (error) {
      console.error(error);
      showApiError(error, { fallbackMessage: "Failed to load exit stats" });
    }
  }, []);

  const fetchExits = useCallback(async () => {
    setIsFetching(true);

    try {
      const params: Record<string, string | number> = {
        page,
        per_page: perPage,
      };

      const status = getApiStatus();

      if (status) params.status = status;
      if (q.trim()) params.search = q.trim();

      if (exitTypeFilter !== "all") {
        params.exit_type = exitTypeFilter.toLowerCase().replace("contract-end", "contract_end");
      }

      const res = await api.get<ExitListResponse>("people-hub/exits", {
        params,
      });

      setExits(res.data.data.items.map(mapApiExitToRow));
      setPagination(res.data.data.pagination);
    } catch (error) {
      console.error(error);
      showApiError(error, { fallbackMessage: "Failed to load exit cases" });
    } finally {
      setIsFetching(false);
    }
  }, [page, perPage, q, getApiStatus, exitTypeFilter]);

  React.useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  React.useEffect(() => {
    fetchExits();
  }, [fetchExits]);

  React.useEffect(() => {
    setPage(1);
  }, [perPage, q, activeTab, exitTypeFilter]);

  const totalEntries = pagination.total || 0;
  const totalPages = Math.max(1, pagination.last_page || 1);
  const currentPage = pagination.current_page || page;

  const showingFrom = totalEntries > 0 ? (currentPage - 1) * perPage + 1 : 0;
  const showingTo =
    totalEntries > 0 ? Math.min(currentPage * perPage, totalEntries) : 0;

  const rows: ExitRow[] = useMemo(() => {
    const start = (currentPage - 1) * perPage;

    return exits.map((exit, idx) => ({
      sr: start + idx + 1,
      ...exit,
    }));
  }, [exits, currentPage, perPage]);

  const totalExits = stats.total || 0;
  const initiatedCount = stats.initiated || 0;
  const noticeCount = stats.notice_period || 0;
  const clearanceCount = stats.clearance_in_progress || 0;
  const fnfCount = 0;
  const completedCount = stats.completed || 0;

  const openCreate = () => {
    router.push("/people-hub/exits/new");
  };

  const openEdit = (item: ExitRow) => {
    router.push(`/people-hub/exits/${item.id}/edit`);
  };

  // View opens the exit detail page (Overview + Clearance). 44d95ec8 had replaced this with a modal and
  // deleted the page; the page is restored, so navigate to it again (the id is the exit uuid).
  const openView = (item: ExitRow) => {
    router.push(`/people-hub/exits/${item.id}`);
  };

  const confirmCancel = async () => {
    if (!cancelId) return;

    try {
      // Use POST to the /cancel endpoint (adjust method if needed)
      await api.post(`people-hub/exits/${cancelId}/cancel`);

      toast.success("Exit cancelled", {
        description: "The employee exit case has been cancelled.",
      });

      setCancelId(null);
      fetchStats();
      fetchExits();
    } catch (error: any) {
      console.error(error);
      showApiError(error, { ...({
        description: error?.response?.data?.message || "Please try again.",
      }), fallbackMessage: "Failed to cancel exit case" });
    }
  };

  const handleExportCSV = () => {
    const headers = [
      "Sr",
      "Employee",
      "Employee Code",
      "Email",
      "Exit Type",
      "Initiated By",
      "Reason",
      "Reason Detail",
      "Resignation Date",
      "Last Working Date",
      "Notice Period",
      "Notice Waived",
      "Status",
      "Clearance Status",
      "Clearance %",
      "FnF Status",
      "Rehire Eligible",
      "Blacklist",
      "Blacklist Reason",
      "Created By",
      "Created At",
    ];

    const csvRows = rows.map((item) => [
      item.sr,
      item.employee_name,
      item.employee_code,
      item.employee_email,
      item.exit_type,
      item.exit_initiated_by,
      item.exit_reason_primary,
      item.exit_reason_detail,
      formatDate(item.resignation_date),
      formatDate(item.last_working_date),
      item.notice_period_days,
      item.notice_period_waived ? "Yes" : "No",
      item.status_label,
      item.clearance_status,
      item.clearance_progress,
      item.fnf_status,
      item.rehire_eligible ? "Yes" : "No",
      item.blacklist_flag ? "Yes" : "No",
      item.blacklist_reason || "-",
      item.created_by_name,
      formatDate(item.created_at),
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
    a.download = "employee_exit_management.csv";
    a.click();
  };

  const columns: ColumnDef<ExitRow>[] = useMemo(
    () => [
      {
        accessorKey: "sr",
        header: "Sr.",
        cell: ({ row }) => (
          <span className="font-medium text-brand-900 text-sm">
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
            <div className="flex items-start gap-3 min-w-[250px]">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-800 text-white text-xs font-bold flex-shrink-0">
                {getInitials(e.employee_name)}
              </div>

              <div className="min-w-0">
                <div className="font-semibold text-brand-900 text-sm">
                  {e.employee_name}
                </div>

                <div className="text-[11px] text-brand-700 mt-0.5">
                  {e.employee_code}
                </div>

                <div className="text-[11px] text-brand-700 mt-0.5 truncate max-w-[190px]">
                  {e.employee_email}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "exit_type",
        header: "Exit Details",
        cell: ({ row }) => {
          const e = row.original;

          return (
            <div className="min-w-[240px]">
              <div className="flex flex-wrap gap-2">
                <Badge className={getExitTypeClass(e.exit_type)}>
                  {e.exit_type}
                </Badge>

                <Badge className={getStageClass(e.process_stage)}>
                  {e.status_label}
                </Badge>
              </div>

              <div className="mt-2 text-sm font-medium text-brand-900">
                {e.exit_reason_primary}
              </div>

              <div className="text-[11px] text-brand-700 mt-1 line-clamp-2">
                {e.exit_reason_detail}
              </div>

              <div className="text-[11px] text-brand-700 mt-1">
                Initiated by {e.exit_initiated_by}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "last_working_date",
        header: "Notice / Dates",
        cell: ({ row }) => {
          const e = row.original;

          return (
            <div className="min-w-[210px]">
              <div className="text-sm font-semibold text-brand-900">
                LWD: {formatDate(e.last_working_date)}
              </div>

              <div className="text-[12px] text-brand-800 mt-1">
                Resignation: {formatDate(e.resignation_date)}
              </div>

              <div className="text-[11px] text-brand-700 mt-1">
                Notice: {e.notice_period_days} day(s)
              </div>

              {e.notice_period_waived ? (
                <Badge className="mt-2 bg-brand-100 text-brand-800 border-gray-200 hover:bg-brand-100">
                  Notice Waived
                </Badge>
              ) : null}
            </div>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="mx-auto">Actions</div>,
        cell: ({ row }) => {
          const e = row.original;

          const canProcessFnF =
            e.clearance_status === "Completed" && e.fnf_status === "Pending";

          return (
            <div className="flex items-center justify-center gap-1">
              {canProcessFnF && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    router.push(
                      `/pay-edge/final-settlement?emp=${
                        e.employee_code
                      }&name=${encodeURIComponent(e.employee_name)}`
                    )
                  }
                  className="text-brand-900 hover:text-white hover:bg-brand-800 border border-brand-300 gap-1 text-xs"
                  title="Process Final Settlement in Pay Edge"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  Process F&F
                </Button>
              )}

              <Button
                variant="ghost"
                size="sm"
                onClick={() => openView(e)}
                className="text-brand-800 hover:text-brand-900 hover:bg-brand-100"
                title="View"
              >
                <Eye className="h-4 w-4" />
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => openEdit(e)}
                className="text-brand-700 hover:text-brand-900 hover:bg-brand-100"
                title="Edit"
              >
                <Pencil className="h-4 w-4" />
              </Button>

              {/* Cancel button – visible only if within 24 hours */}
              {isWithin24Hours(e.created_at) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCancelId(e.id)}
                  className="text-brand-600 hover:text-brand-900 hover:bg-brand-100"
                  title="Cancel Exit"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [router]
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
      <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-semibold tracking-tight text-brand-900">Exit Management</h1><div className="relative w-full sm:w-72"><Input aria-label="Search Exit Management" placeholder="Search employees or codes…" value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}} className="h-8 rounded-none text-[13px] shadow-none"/></div></header>
      <div className="border border-gray-200 bg-white"><ListingToolbar filters={<Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton}><SlidersHorizontal className="size-3.5"/>Filter</Button></PopoverTrigger><PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-[13px] font-semibold">Filter records</h2><div className="space-y-1.5"><label className="block text-xs">Type</label><SearchableSelect widthClass="w-full" value={exitTypeFilter} onChange={value=>{setExitTypeFilter(value as typeof exitTypeFilter);setPage(1);}} allowAll={false} options={[{value:'all',label:'All exit types'},...EXIT_TYPES.map(value=>({value,label:value}))]}/></div><Button variant="outline" className={listingButton} onClick={()=>{setExitTypeFilter('all');setPage(1);}}>Clear filters</Button></PopoverContent></Popover>} actions={<><Button variant="outline" className={listingButton} onClick={handleExportCSV} disabled={isFetching||!table.getRowModel().rows.length}>Export page</Button><Button className={`${listingButton} bg-brand-800 text-white`} onClick={openCreate}>Add exit case</Button></>}/>
      <ListingTable columns={table.getAllLeafColumns().map(column=>({key:column.id,label:typeof column.columnDef.header==='string'?column.columnDef.header:column.id==='actions'?'Actions':column.id.replaceAll('_',' '),render:(row:ReturnType<typeof table.getRowModel>['rows'][number])=>{const cell=row.getVisibleCells().find(cell=>cell.column.id===column.id);return cell?flexRender(cell.column.columnDef.cell,cell.getContext()):null;}}))} rows={table.getRowModel().rows} rowKey={row=>row.id} empty="No records match your search and filters." loading={isFetching?<AppLoader label="Loading records…"/>:undefined}/>
      <ListingPagination page={currentPage} pages={totalPages} total={totalEntries} count={table.getRowModel().rows.length} size={perPage} onPage={setPage} onSize={value=>{setPerPage(value);setPage(1);}} disabled={isFetching}/></div>

      </div>

      <Dialog open={!!selectedExit} onOpenChange={() => setSelectedExit(null)}>
        <DialogContent className="max-w-7xl! w-[80%]! border border-gray-200 bg-white p-0 overflow-hidden">
          {selectedExit && (
            <>
              <div className="bg-brand-900 px-6 py-5">
                <DialogHeader>
                  <DialogTitle className="text-white text-base font-semibold flex items-center gap-2">
                    <LogOut className="h-4 w-4 opacity-80" />
                    Exit Case Details
                  </DialogTitle>

                  <DialogDescription className="text-brand-300 text-xs mt-1">
                    Review full details of the selected employee exit case.
                  </DialogDescription>
                </DialogHeader>
              </div>

              <div className="p-6 space-y-5">
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-xl border border-gray-200 p-4">
                    <div className="text-xs text-brand-700">Employee</div>
                    <div className="mt-1 font-semibold text-brand-900">
                      {selectedExit.employee_name}
                    </div>
                    <div className="text-[11px] text-brand-700">
                      {selectedExit.employee_code}
                    </div>
                    <div className="text-[11px] text-brand-700">
                      {selectedExit.employee_email}
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-200 p-4">
                    <div className="text-xs text-brand-700">Exit Type</div>
                    <div className="mt-2">
                      <Badge className={getExitTypeClass(selectedExit.exit_type)}>
                        {selectedExit.exit_type}
                      </Badge>
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-200 p-4">
                    <div className="text-xs text-brand-700">Status</div>
                    <div className="mt-2">
                      <Badge className={getStageClass(selectedExit.process_stage)}>
                        {selectedExit.status_label}
                      </Badge>
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-200 p-4">
                    <div className="text-xs text-brand-700">
                      Last Working Date
                    </div>
                    <div className="mt-1 font-semibold text-brand-900">
                      {formatDate(selectedExit.last_working_date)}
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-gray-200 p-5">
                    <div className="flex items-center gap-2 mb-3">
                      <Briefcase className="h-4 w-4 text-brand-800" />
                      <h3 className="font-semibold text-brand-900">
                        Employee Information
                      </h3>
                    </div>

                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between gap-4">
                        <span className="text-brand-700">Employee Code</span>
                        <span className="font-medium text-brand-900">
                          {selectedExit.employee_code}
                        </span>
                      </div>

                      <div className="flex justify-between gap-4">
                        <span className="text-brand-700">Email</span>
                        <span className="font-medium text-brand-900">
                          {selectedExit.employee_email}
                        </span>
                      </div>

                      <div className="flex justify-between gap-4">
                        <span className="text-brand-700">Initiated By</span>
                        <span className="font-medium text-brand-900">
                          {selectedExit.exit_initiated_by}
                        </span>
                      </div>

                      <div className="flex justify-between gap-4">
                        <span className="text-brand-700">Created By</span>
                        <span className="font-medium text-brand-900">
                          {selectedExit.created_by_name}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-200 p-5">
                    <div className="flex items-center gap-2 mb-3">
                      <CalendarDays className="h-4 w-4 text-brand-800" />
                      <h3 className="font-semibold text-brand-900">
                        Exit Details
                      </h3>
                    </div>

                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between gap-4">
                        <span className="text-brand-700">Reason</span>
                        <span className="font-medium text-brand-900">
                          {selectedExit.exit_reason_primary}
                        </span>
                      </div>

                      <div className="flex justify-between gap-4">
                        <span className="text-brand-700">Resignation Date</span>
                        <span className="font-medium text-brand-900">
                          {formatDate(selectedExit.resignation_date)}
                        </span>
                      </div>

                      <div className="flex justify-between gap-4">
                        <span className="text-brand-700">Notice Period</span>
                        <span className="font-medium text-brand-900">
                          {selectedExit.notice_period_days} days
                        </span>
                      </div>

                      <div className="flex justify-between gap-4">
                        <span className="text-brand-700">Notice Waived</span>
                        <span className="font-medium text-brand-900">
                          {selectedExit.notice_period_waived ? "Yes" : "No"}
                        </span>
                      </div>
                    </div>

                    {selectedExit.notice_waiver_reason ? (
                      <div className="mt-4 rounded-lg bg-brand-100 p-3 text-xs text-brand-800">
                        {selectedExit.notice_waiver_reason}
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="rounded-xl border border-gray-200 p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <LogOut className="h-4 w-4 text-brand-800" />
                    <h3 className="font-semibold text-brand-900">
                      Exit Reason Detail
                    </h3>
                  </div>

                  <p className="text-sm text-brand-700">
                    {selectedExit.exit_reason_detail}
                  </p>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-gray-200 p-5">
                    <div className="flex items-center gap-2 mb-3">
                      <FileCheck className="h-4 w-4 text-brand-800" />
                      <h3 className="font-semibold text-brand-900">
                        Clearance Progress
                      </h3>
                    </div>

                    <div className="mb-2 flex items-center justify-between text-sm">
                      <span className="text-brand-700">
                        {selectedExit.clearance_status}
                      </span>
                      <span className="font-semibold text-brand-900">
                        {selectedExit.clearance_progress}%
                      </span>
                    </div>

                    <Progress
                      value={selectedExit.clearance_progress}
                      className="h-2"
                    />

                    <div className="mt-3 text-xs text-brand-700">
                      Clearance completed at:{" "}
                      {formatDate(selectedExit.clearance_completed_at)}
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-200 p-5">
                    <div className="flex items-center gap-2 mb-3">
                      <Wallet className="h-4 w-4 text-brand-800" />
                      <h3 className="font-semibold text-brand-900">
                        FnF Progress
                      </h3>
                    </div>

                    <div className="mb-2 flex items-center justify-between text-sm">
                      <span className="text-brand-700">
                        {selectedExit.fnf_status}
                      </span>
                      <span className="font-semibold text-brand-900">
                        {selectedExit.fnf_progress}%
                      </span>
                    </div>

                    <Progress value={selectedExit.fnf_progress} className="h-2" />

                    <div className="mt-3 flex flex-wrap gap-2">
                      <Badge className="bg-brand-100 text-brand-800 border-gray-200 hover:bg-brand-100">
                        {selectedExit.rehire_eligible
                          ? "Rehire Eligible"
                          : "Rehire Blocked"}
                      </Badge>

                      {selectedExit.blacklist_flag ? (
                        <Badge className="bg-brand-600 text-white border-transparent hover:bg-brand-600">
                          Blacklisted
                        </Badge>
                      ) : (
                        <Badge className="bg-brand-100 text-brand-800 border-gray-200 hover:bg-brand-100">
                          Not Blacklisted
                        </Badge>
                      )}
                    </div>

                    {selectedExit.blacklist_reason ? (
                      <div className="mt-3 rounded-lg bg-brand-100 p-3 text-xs text-brand-800">
                        {selectedExit.blacklist_reason}
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="rounded-xl border border-brand-300 bg-gradient-to-r from-brand-100/60 to-white p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl bg-brand-800 p-2.5">
                        <Wallet className="h-5 w-5 text-white" />
                      </div>

                      <div>
                        <h3 className="text-sm font-semibold text-brand-900">
                          Final Settlement
                        </h3>

                        <div className="mt-1 flex items-center gap-2">
                          <span className="text-xs text-brand-700">Status:</span>
                          <Badge className={getFnFClass(selectedExit.fnf_status)}>
                            {selectedExit.fnf_status}
                          </Badge>
                        </div>

                        <p className="mt-1.5 text-xs text-brand-700">
                          Full &amp; Final calculation, approvals, and payout are
                          handled in Pay Edge.
                        </p>
                      </div>
                    </div>

                    {selectedExit.fnf_status !== "Paid" && (
                      <Button
                        className="bg-brand-800 text-white hover:bg-brand-900 gap-2 shrink-0"
                        onClick={() =>
                          router.push(
                            `/pay-edge/final-settlement?emp=${
                              selectedExit.employee_code
                            }&name=${encodeURIComponent(
                              selectedExit.employee_name
                            )}`
                          )
                        }
                      >
                        Process in Pay Edge
                        <ArrowUpRight className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    variant="outline"
                    className="border-gray-200 text-brand-800 hover:bg-brand-100"
                    onClick={() => setSelectedExit(null)}
                  >
                    Close
                  </Button>

                  <Button
                    className="bg-brand-800 text-white hover:bg-brand-900"
                    onClick={() => {
                      setSelectedExit(null);
                      router.push(`/people-hub/exits/${selectedExit.id}/edit`);
                    }}
                  >
                    Edit Exit Case
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Cancel Confirmation Dialog */}
      <AlertDialog
        open={cancelId !== null}
        onOpenChange={() => setCancelId(null)}
      >
        <AlertDialogContent className="border border-gray-200 bg-white">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-brand-900">
              Cancel Exit Case?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-brand-700">
              This action will mark the exit as cancelled. The employee’s record will
              remain, but the exit process will be stopped. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-gray-200 text-brand-800 hover:bg-brand-100">
              Keep
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmCancel}
              className="bg-brand-600 text-white hover:bg-brand-900"
            >
              Cancel Exit
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Page;