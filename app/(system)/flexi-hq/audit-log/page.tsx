// app/flexi-hq/audit-log/page.tsx
"use client";

import { showApiError } from "@/lib/error-toast";
import React, { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

import {
  DownloadIcon,
  SearchIcon,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Loader2,
  RefreshCw,
  Eye,
  Clock,
  User,
  ShieldCheck,
  Filter,
  Calendar,
  Activity,
  X,
  RotateCcw,
} from "lucide-react";



import { ListingPage, ListingToolbar, ListingTable, ListingPagination, ListingActions, listingButton, type ListingColumn } from "@/components/shared/listing-ui";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import SearchableSelect from "@/components/ui/searchable-select";
import { AppLoader } from "@/components/ui/app-loader";
/* -------------------------------------------------------------------------- */
/* Types                                                                       */
/* -------------------------------------------------------------------------- */

type AuditCauser = {
  id: number;
  name: string;
  email: string;
};

type AuditLogApiItem = {
  id: number;
  log_name: string | null;
  event: string | null;
  description: string | null;
  subject_type: string | null;
  subject_id: number | null;
  causer: AuditCauser | null;
  changes_count: number;
  created_at: string;
};

type AuditPagination = {
  total: number;
  per_page: number;
  current_page: number;
  last_page: number;
};

type AuditLogApiResponse = {
  success: boolean;
  message: string;
  data: {
    data: AuditLogApiItem[];
    pagination: AuditPagination;
  };
};

type AuditChangeDetail = {
  field: string;
  old_value: string | number | boolean | null;
  new_value: string | number | boolean | null;
};

type AuditLogDetail = {
  id: number;
  log_name: string | null;
  event: string | null;
  description: string | null;
  subject_type: string | null;
  subject_id: number | null;
  causer: AuditCauser | null;
  changes: AuditChangeDetail[];
  properties: {
    model?: string;
    model_id?: number | null;
    attributes?: Record<string, any>;
    old?: Record<string, any>;
    company_id?: number | null;
    ip_address?: string | null;
    user_agent?: string | null;
    [key: string]: any;
  } | null;
  created_at: string;
};

type AuditLogDetailResponse = {
  success: boolean;
  message: string;
  data: AuditLogDetail;
};

type AuditLogRow = AuditLogApiItem & {
  sr: number;
};

type FilterState = {
  search: string;
  subject_type: string;
  date_from: string;
  date_to: string;
};

/* -------------------------------------------------------------------------- */
/* Constants                                                                   */
/* -------------------------------------------------------------------------- */

const DEFAULT_PER_PAGE = 10;

const SUBJECT_OPTIONS = [
  { label: "Employee", value: "Employee" },
  { label: "User", value: "User" },
  { label: "Company", value: "Company" },
  { label: "Department", value: "Department" },
  { label: "Designation", value: "Designation" },
  { label: "Onboard Setting Field", value: "OnboardSettingField" },
  { label: "Onboard Setting Step", value: "OnboardSettingStep" },
];

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

function getInitials(name?: string | null) {
  if (!name) return "NA";

  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function normalizeEvent(event?: string | null, description?: string | null) {
  if (event) return event.toUpperCase();

  const text = description?.toLowerCase() ?? "";

  if (text.includes("login") || text.includes("logged in")) return "LOGIN";
  if (text.includes("created")) return "CREATED";
  if (text.includes("updated")) return "UPDATED";
  if (text.includes("deleted")) return "DELETED";

  return "SYSTEM";
}

function getActionBadge(action: string) {
  switch (action.toUpperCase()) {
    case "CREATED":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "UPDATED":
      return "border-blue-200 bg-blue-50 text-blue-700";
    case "DELETED":
      return "border-red-200 bg-red-50 text-red-700";
    case "LOGIN":
      return "border-slate-200 bg-slate-50 text-slate-700";
    default:
      return "border-gray-200 bg-white text-gray-700";
  }
}

function getActionDot(action: string) {
  switch (action.toUpperCase()) {
    case "CREATED":
      return "bg-emerald-500";
    case "UPDATED":
      return "bg-blue-500";
    case "DELETED":
      return "bg-red-500";
    case "LOGIN":
      return "bg-slate-500";
    default:
      return "bg-gray-400";
  }
}

function cleanSubjectType(subjectType?: string | null) {
  if (!subjectType) return "—";

  const parts = subjectType.split("\\");
  return parts[parts.length - 1] || subjectType;
}

function formatValue(value: unknown) {
  if (value === null || value === undefined) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function buildQuery(params: {
  page: number;
  perPage: number;
  filters: FilterState;
}) {
  const query = new URLSearchParams();

  query.set("page", String(params.page));
  query.set("per_page", String(params.perPage));

  if (params.filters.search.trim()) {
    query.set("search", params.filters.search.trim());
  }

  if (params.filters.subject_type.trim()) {
    query.set("subject_type", params.filters.subject_type.trim());
  }

  if (params.filters.date_from.trim()) {
    query.set("date_from", params.filters.date_from.trim());
  }

  if (params.filters.date_to.trim()) {
    query.set("date_to", params.filters.date_to.trim());
  }

  return query.toString();
}

/* -------------------------------------------------------------------------- */
/* White Fancy Details Modal                                                   */
/* -------------------------------------------------------------------------- */

/* -------------------------------------------------------------------------- */
/* Redesigned AuditDetailsModal                                               */
/* -------------------------------------------------------------------------- */

function AuditDetailsModal({
  log,
  open,
  onClose,
}: {
  log: AuditLogRow | null;
  open: boolean;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<AuditLogDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  const fetchDetail = async (id: number) => {
    try {
      setIsLoadingDetail(true);
      const response = await api.get<AuditLogDetailResponse>(`/audit-log/${id}`);
      setDetail(response.data?.data ?? null);
    } catch (error: any) {
      showApiError(error, { fallbackMessage: error?.response?.data?.message ?? "Failed to load audit detail." });
    } finally {
      setIsLoadingDetail(false);
    }
  };

  useEffect(() => {
    if (open && log?.id) {
      setDetail(null);
      fetchDetail(log.id);
    }
  }, [open, log?.id]);

  if (!log) return null;

  const activeLog = detail ?? log;
  const action = normalizeEvent(activeLog.event, activeLog.description);
  const changes = detail?.changes ?? [];

  return <Dialog open={open} onOpenChange={onClose}><DialogContent className="flex max-h-[90dvh] w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden rounded-none border border-gray-200 bg-white p-0 font-sidebar sm:max-w-[720px] data-[state=open]:animate-none data-[state=closed]:animate-none">
    <DialogHeader className="shrink-0 border-b border-gray-200 px-5 py-4 text-left"><DialogTitle className="text-base font-semibold text-brand-900">Audit log details</DialogTitle><DialogDescription className="text-xs text-gray-500">Log #{activeLog.id} · {action}</DialogDescription></DialogHeader>
    <div className="min-h-0 overflow-y-auto p-5">{isLoadingDetail ? <AppLoader label="Loading audit details…" /> : <div className="space-y-6">
      <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">{Object.entries({ Activity: activeLog.description, Timestamp: activeLog.created_at, Subject: cleanSubjectType(activeLog.subject_type), "Subject ID": activeLog.subject_id, "Changed by": activeLog.causer?.name ?? "System", Email: activeLog.causer?.email, "Log name": activeLog.log_name, "User ID": activeLog.causer?.id }).map(([label,value]) => <div key={label}><dt className="mb-1 text-xs text-gray-500">{label}</dt><dd className="break-words leading-6 text-brand-900">{value ?? "—"}</dd></div>)}</dl>
      <section><h3 className="mb-3 text-[13px] font-semibold text-brand-900">Field changes <span className="font-normal text-gray-500">({changes.length})</span></h3>{changes.length ? <div className="overflow-x-auto border border-gray-200"><table className="w-full min-w-[480px] text-left text-xs"><thead className="border-b border-gray-200 bg-gray-50"><tr>{["Field", "Before", "After"].map(label => <th key={label} className="px-3 py-2.5 font-medium text-gray-500">{label}</th>)}</tr></thead><tbody className="divide-y divide-gray-100">{changes.map((change,index) => <tr key={`${change.field}-${index}`}><td className="px-3 py-3 align-top font-medium">{change.field}</td><td className="max-w-56 break-words px-3 py-3 align-top text-red-700">{formatValue(change.old_value)}</td><td className="max-w-56 break-words px-3 py-3 align-top text-emerald-700">{formatValue(change.new_value)}</td></tr>)}</tbody></table></div> : <p className="border border-gray-200 p-4 text-xs text-gray-500">No field changes recorded for this event.</p>}</section>
      <section><h3 className="mb-3 text-[13px] font-semibold text-brand-900">Request metadata</h3><dl className="grid gap-4 border border-gray-200 p-4 text-xs sm:grid-cols-2">{Object.entries({ "IP address": detail?.properties?.ip_address, "Company ID": detail?.properties?.company_id, "Model ID": detail?.properties?.model_id, Model: detail?.properties?.model, "User agent": detail?.properties?.user_agent }).map(([label,value]) => <div key={label} className={label === "User agent" ? "sm:col-span-2" : ""}><dt className="mb-1 text-gray-500">{label}</dt><dd className="break-all leading-5 text-brand-900">{formatValue(value)}</dd></div>)}</dl></section>
    </div>}</div>
    <div className="flex shrink-0 justify-end border-t border-gray-200 bg-gray-50/60 px-5 py-3"><Button variant="outline" className="h-8 rounded-none text-[13px] shadow-none" onClick={onClose}>Close</Button></div>
  </DialogContent></Dialog>;

}

/* -------------------------------------------------------------------------- */
/* Page                                                                        */
/* -------------------------------------------------------------------------- */

export default function AuditLogPage() {
  const [logs, setLogs] = useState<AuditLogApiItem[]>([]);
  const [pagination, setPagination] = useState<AuditPagination>({
    total: 0,
    per_page: DEFAULT_PER_PAGE,
    current_page: 1,
    last_page: 1,
  });

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);

  const [draftFilters, setDraftFilters] = useState<FilterState>({
    search: "",
    subject_type: "",
    date_from: "",
    date_to: "",
  });

  const [appliedFilters, setAppliedFilters] = useState<FilterState>({
    search: "",
    subject_type: "",
    date_from: "",
    date_to: "",
  });

  const [isFetching, setIsFetching] = useState(false);
  const [selectedLog, setSelectedLog] = useState<AuditLogRow | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const currentPage = pagination.current_page || page;
  const totalPages = Math.max(1, pagination.last_page || 1);
  const totalEntries = pagination.total || 0;
  const showingFrom = totalEntries > 0 ? (currentPage - 1) * perPage + 1 : 0;
  const rows: AuditLogRow[] = useMemo(() => {
    const start = (currentPage - 1) * perPage;

    return logs.map((log, index) => ({
      ...log,
      sr: start + index + 1,
    }));
  }, [logs, currentPage, perPage]);

  const fetchAuditLogs = async () => {
    try {
      setIsFetching(true);

      const query = buildQuery({
        page,
        perPage,
        filters: appliedFilters,
      });

      const response = await api.get<AuditLogApiResponse>(`/audit-log?${query}`);

      setLogs(response.data?.data?.data ?? []);
      setPagination(
        response.data?.data?.pagination ?? {
          total: 0,
          per_page: perPage,
          current_page: page,
          last_page: 1,
        }
      );
    } catch (error: any) {
      showApiError(error, { fallbackMessage: error?.response?.data?.message ?? "Failed to load audit logs." });
    } finally {
      setIsFetching(false);
    }
  };

  useEffect(() => {
    fetchAuditLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, perPage, appliedFilters]);

  useEffect(() => {
    setPage(1);
  }, [perPage]);

  const updateDraftFilter = (key: keyof FilterState, value: string) => {
    setDraftFilters((previous) => ({
      ...previous,
      [key]: value === "__all__" ? "" : value,
    }));
  };

  const applyFilters = () => {
    setPage(1);
    setAppliedFilters(draftFilters);
  };

  const clearFilters = () => {
    const emptyFilters: FilterState = {
      search: "",
      subject_type: "",
      date_from: "",
      date_to: "",
    };

    setDraftFilters(emptyFilters);
    setAppliedFilters(emptyFilters);
    setPage(1);
  };

  const handleRefresh = () => {
    fetchAuditLogs();
  };

  const handleExportCSV = () => {
    const headers = [
      "Sr",
      "Description",
      "Event",
      "Log Name",
      "Subject Type",
      "Subject ID",
      "Changed By",
      "Changed By Email",
      "Changes Count",
      "Created At",
    ];

    const csvRows = rows.map((log) => [
      log.sr,
      log.description ?? "",
      normalizeEvent(log.event, log.description),
      log.log_name ?? "",
      cleanSubjectType(log.subject_type),
      log.subject_id ?? "",
      log.causer?.name ?? "",
      log.causer?.email ?? "",
      log.changes_count,
      log.created_at,
    ]);

    const csv = [headers, ...csvRows]
      .map((row) =>
        row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")
      )
      .join("\n");

    const file = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");

    link.href = url;
    link.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();

    URL.revokeObjectURL(url);
  };

  const columns: ListingColumn<AuditLogRow>[] = [
    { key: "sr", label: "SR", render: row => row.sr },
    { key: "activity", label: "Activity", render: row => <div className="min-w-48"><p className="max-w-80 truncate font-medium text-brand-900" title={row.description ?? ""}>{row.description || "—"}</p><p className="mt-1 text-xs text-gray-500">{row.log_name || "system"} · #{row.id}</p></div> },
    { key: "event", label: "Event", render: row => <span className={`whitespace-nowrap border px-2 py-1 text-xs ${getActionBadge(normalizeEvent(row.event,row.description))}`}>{normalizeEvent(row.event,row.description)}</span> },
    { key: "subject", label: "Subject", render: row => <div>{cleanSubjectType(row.subject_type)}<p className="mt-1 text-xs text-gray-500">ID: {row.subject_id ?? "—"}</p></div> },
    { key: "user", label: "Changed by", render: row => <div><p>{row.causer?.name ?? "System"}</p><p className="mt-1 text-xs text-gray-500">{row.causer?.email ?? "—"}</p></div> },
    { key: "time", label: "Timestamp", render: row => <span className="whitespace-nowrap text-xs">{row.created_at}</span> },
    { key: "changes", label: "Changes", className: "text-right tabular-nums", render: row => row.changes_count },
    { key: "actions", label: "Actions", className: "w-20 text-center", render: row => <ListingActions label={`audit ${row.id}`} actions={[{ label: "View details", icon: <Eye className="size-4" />, onSelect: () => { setSelectedLog(row); setModalOpen(true); } }]} /> },
  ];
  return <ListingPage title="Audit Log" search={draftFilters.search} onSearch={value => { updateDraftFilter("search",value); setPage(1); setAppliedFilters(previous => ({...previous,search:value})); }} searchPlaceholder="Search activities or users…">
    <div className="border border-gray-200 bg-white"><ListingToolbar filters={<><Popover><PopoverTrigger asChild><Button variant="outline" className={listingButton}><Filter className="size-3.5" />Filter</Button></PopoverTrigger><PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-[13px] font-semibold">Filter audit logs</h2><div className="space-y-1.5"><label className="block text-xs">Subject</label><SearchableSelect widthClass="w-full" className="h-9 w-full rounded-none text-[13px]" value={draftFilters.subject_type} onChange={value => updateDraftFilter("subject_type",value)} allLabel="All subjects" options={SUBJECT_OPTIONS} /></div><div className="space-y-1.5"><label htmlFor="audit-from" className="text-xs">From date</label><Input id="audit-from" type="date" value={draftFilters.date_from} onChange={event => updateDraftFilter("date_from",event.target.value)} className="h-8 rounded-none" /></div><div className="space-y-1.5"><label htmlFor="audit-to" className="text-xs">To date</label><Input id="audit-to" type="date" min={draftFilters.date_from || undefined} value={draftFilters.date_to} onChange={event => updateDraftFilter("date_to",event.target.value)} className="h-8 rounded-none" /></div><div className="flex gap-2"><Button className={`${listingButton} bg-brand-800 text-white`} onClick={applyFilters} disabled={Boolean(draftFilters.date_from && draftFilters.date_to && draftFilters.date_from > draftFilters.date_to)}>Apply filters</Button><Button variant="outline" className={listingButton} onClick={clearFilters}>Clear filters</Button></div></PopoverContent></Popover><Button aria-label="Refresh audit logs" variant="ghost" size="icon" className="size-8 rounded-none" onClick={handleRefresh} disabled={isFetching}><RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} /></Button></>} actions={<Button variant="outline" className={listingButton} onClick={handleExportCSV} disabled={isFetching || !rows.length}><DownloadIcon className="size-4" />Export page</Button>} />
    <ListingTable columns={columns} rows={rows} rowKey={row => String(row.id)} empty="No audit logs match your search and filters." loading={isFetching ? <AppLoader label="Loading audit logs…" /> : undefined} />
    <ListingPagination page={currentPage} pages={totalPages} total={totalEntries} count={rows.length} size={perPage} onPage={setPage} onSize={value => { setPerPage(value); setPage(1); }} disabled={isFetching} /></div>
      <AuditDetailsModal
        log={selectedLog}
        open={modalOpen}
        onClose={() => setModalOpen(false)}
      />
    </ListingPage>;
}