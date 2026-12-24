"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowLeft, BarChart3, ChevronDown, X } from "lucide-react";
import { insight360Service } from "@/services/insight360";
import type { Insight360ReportDefinition } from "@/types/insight360";
import { ErrorPanel, LoadingPanel, refreshCadenceLabel, reportDisplayName } from "../Insight360Ui";
import { ReportDeliveryPanel } from "../ReportDeliveryPanel";
import { breakdown, formatDateTime, formatShortDate, GROUP_STYLE, minutesText, rateText } from "./format";
import { baseFilters, defaultParams, interactiveFilters, NO_INTERACTIVE, paramsFromFilters, type InteractiveFilters, type RegisterParams } from "./params";
import { RegisterAnalysis } from "./RegisterAnalysis";
import { RegisterParameters } from "./RegisterParameters";
import { RegisterPrintPreview } from "./RegisterPrintPreview";
import { groupFieldFor, RegisterTable, type SortState } from "./RegisterTable";

const DESCRIPTION = "Daily attendance for each employee: status, punch times, and worked, late and early-out minutes. One row per employee per day, from TimeSync.";
const DEFAULT_HIDDEN = ["overtime_minutes"];
const PAGE_SIZES = [10, 25, 50, 100];

function httpStatus(error: unknown): number | undefined {
  return (error as { response?: { status?: number } } | null)?.response?.status;
}

interface Props {
  uuid: string;
  definition: Insight360ReportDefinition;
}

export function AttendanceRegisterWorkspace({ uuid, definition }: Props) {
  const [draft, setDraft] = useState<RegisterParams>(defaultParams);
  const [applied, setApplied] = useState<RegisterParams>(defaultParams);
  const [interactive, setInteractive] = useState<InteractiveFilters>(NO_INTERACTIVE);
  const [sort, setSort] = useState<SortState | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [hidden, setHidden] = useState<Set<string>>(new Set(DEFAULT_HIDDEN));
  const [compact, setCompact] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [analysis, setAnalysis] = useState(false);
  const [view, setView] = useState<"report" | "print">("report");
  const [columnsOpen, setColumnsOpen] = useState(false);

  const sorts = useMemo(() => (sort ? [{ field: sort.field, direction: sort.direction }] : []), [sort]);

  // Base result: the person's parameters only. It feeds the summary, the chart and the department list, and does not move when
  // they click a chart day or status chip.
  const baseQuery = useQuery({
    queryKey: ["insight360", "register", "base", uuid, applied],
    queryFn: () => insight360Service.preview(uuid, { page: 1, per_page: 1, filters: baseFilters(applied), search: applied.search, with_daily: true }),
    placeholderData: keepPreviousData,
  });
  const base = baseQuery.data?.presentation;

  // The table: the same parameters plus any interactive filters, sorting, grouping and the current page.
  const filters = useMemo(() => interactiveFilters(applied, interactive, base), [applied, interactive, base]);
  const tableQuery = useQuery({
    queryKey: ["insight360", "register", "table", uuid, applied, interactive, sort, page, pageSize, Boolean(base)],
    queryFn: () => insight360Service.preview(uuid, { page, per_page: pageSize, filters, sorts, group_by: applied.group, search: applied.search }),
    placeholderData: keepPreviousData,
    enabled: Boolean(base) || baseQuery.isError,
  });
  const table = tableQuery.data;
  const presentation = table?.presentation;
  const narrowed = applied.department !== "" || applied.statuses.length > 0 || applied.search !== "";
  // Departments to choose from: those present in the chosen period, regardless of the department or statuses already applied.
  const departmentsQuery = useQuery({
    queryKey: ["insight360", "register", "departments", uuid, applied.from, applied.to],
    queryFn: () => insight360Service.preview(uuid, { page: 1, per_page: 1, filters: applied.from && applied.to ? [{ field: "attendance_date", operator: "between", value: [applied.from, applied.to] }] : [] }),
    placeholderData: keepPreviousData,
    enabled: narrowed,
  });
  const departments = (narrowed ? departmentsQuery.data?.presentation?.options.departments : base?.options.departments) ?? [];
  const savedQuery = useQuery({ queryKey: ["insight360", "saved-views"], queryFn: insight360Service.savedViews });
  const savedViews = (savedQuery.data?.items ?? []).filter((item) => item.report.uuid === uuid);

  const groupField = applied.group === "none" ? null : groupFieldFor(applied.group);
  const hasDepartment = Boolean(presentation?.schema.columns.some((column) => column.key === "department") || base?.schema.columns.some((column) => column.key === "department"));
  const filtered = interactive.day !== null || interactive.group !== null;
  const status = httpStatus(baseQuery.error ?? tableQuery.error);
  const busy = baseQuery.isFetching || tableQuery.isFetching;

  function run() {
    const next = { ...draft, statuses: [...draft.statuses] };
    const unchanged = JSON.stringify(next) === JSON.stringify(applied);
    setApplied(next); setInteractive(NO_INTERACTIVE); setPage(1); setCollapsed(new Set());
    if (unchanged) { void baseQuery.refetch(); void tableQuery.refetch(); }
  }

  function reset() {
    const next = defaultParams();
    setDraft(next); setApplied(next); setInteractive(NO_INTERACTIVE); setSort(null); setPage(1); setCollapsed(new Set());
  }

  function applySaved(savedUuid: string) {
    const saved = savedViews.find((item) => item.uuid === savedUuid);
    if (!saved) return;
    const next = paramsFromFilters(saved.filters);
    setDraft(next); setApplied(next); setInteractive(NO_INTERACTIVE); setPage(1);
    setSort(saved.sorts[0] ? { field: saved.sorts[0].field, direction: saved.sorts[0].direction } : null);
  }

  function changeSort(field: string) {
    setPage(1);
    setSort((current) => (current?.field !== field ? { field, direction: "asc" } : current.direction === "asc" ? { field, direction: "desc" } : null));
  }

  const toggleGroup = (key: string) => setCollapsed((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const setDay = (day: string | null) => { setInteractive((current) => ({ ...current, day })); setPage(1); };
  const setGroup = (group: string | null) => { setInteractive((current) => ({ ...current, group })); setPage(1); };

  const labels = Object.fromEntries((base ?? presentation)?.status_groups.map((group) => [group.key, group.label]) ?? []);
  const parametersText = [
    `${formatShortDate(applied.from)} to ${formatShortDate(applied.to)}`,
    applied.department || "All departments",
    applied.statuses.length ? `${applied.statuses.length} status${applied.statuses.length === 1 ? "" : "es"}` : "All statuses",
    applied.search ? `Employee “${applied.search}”` : "All employees",
    applied.group === "none" ? "Not grouped" : `Grouped by ${applied.group}`,
    ...(interactive.day ? [`Day ${formatShortDate(interactive.day)}`] : []),
    ...(interactive.group ? [`Status: ${labels[interactive.group] ?? interactive.group}`] : []),
  ].join(" · ");

  if (status === 403) {
    return (
      <div className="min-h-full bg-brand-100 p-2"><div className="mx-auto max-w-3xl rounded-xl border border-gray-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-semibold text-brand-900">You do not have access to this report</h1>
        <p className="mt-2 text-sm text-gray-600">The Attendance Register needs access to company attendance. Ask your administrator if you need it.</p>
        <Link href="/insight360/catalogue" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-brand-800 px-5 text-sm font-semibold text-white">Back to reports</Link>
      </div></div>
    );
  }

  const totals = base?.totals;
  const measures = totals?.measures;
  const rate = measures ? rateText(measures) : null;
  const total = table?.meta.total ?? 0;
  const lastPage = table?.meta.last_page ?? 1;
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  const sizes = PAGE_SIZES.filter((size) => size <= (presentation?.limits.page_size_max ?? 100));
  const schemaColumns = (presentation ?? base)?.schema.columns ?? [];
  const workCoverage = totals?.minutes.work_minutes;

  return (
    <div className="min-h-full bg-brand-100 p-2">
      <div className="mx-auto max-w-[1800px] space-y-2">
        <Link href="/insight360/catalogue" className="transition-colors inline-flex min-h-8 items-center gap-2 rounded-xl px-2 text-sm font-semibold text-brand-700 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"><ArrowLeft aria-hidden="true" className="h-4 w-4" />All reports</Link>

        <header className="rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
          <p className="text-sm font-semibold text-brand-700">Attendance and leave</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-brand-900">{reportDisplayName(definition.name)}</h1>
          <p className="mt-1 max-w-3xl text-sm text-gray-600">{DESCRIPTION}</p>
          <dl className="mt-2 grid gap-x-4 gap-y-2 border-t border-gray-100 pt-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">Period</dt><dd className="mt-0.5 text-gray-900">{formatShortDate(applied.from)} to {formatShortDate(applied.to)}</dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">Applied filters</dt><dd className="mt-0.5 text-gray-900">{[applied.department || "All departments", applied.statuses.length ? `${applied.statuses.length} status${applied.statuses.length === 1 ? "" : "es"}` : "All statuses", applied.search ? `“${applied.search}”` : "All employees"].join(" · ")}</dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">Data freshness</dt><dd className="mt-0.5 text-gray-900">As of {formatDateTime(base?.freshness.data_as_of)}<span className="text-gray-500"> · refreshed {refreshCadenceLabel(base?.freshness.refresh_tier ?? definition.refresh_tier).toLowerCase()}</span></dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">Your data scope</dt><dd className="mt-0.5 text-gray-900">{base?.scope.description ?? "Checking…"}</dd></div>
          </dl>
        </header>

        <details className="rounded-xl border border-gray-200 bg-white">
          <summary className="cursor-pointer px-4 py-2.5 text-sm font-semibold text-brand-800">Download, save and share</summary>
            <ReportDeliveryPanel canExport={definition.can_export === true} reportUuid={uuid} filters={baseFilters(applied)} exportFilters={filters} extra={{ group_by: applied.group === "none" ? undefined : applied.group, search: applied.search || undefined, sorts }} />
        </details>

        <details className="rounded-xl border border-brand-300 bg-white">
          <summary className="cursor-pointer px-4 py-2.5 text-sm font-semibold text-brand-800">Filters and grouping</summary>
          <RegisterParameters draft={draft} applied={applied} onChange={setDraft} onRun={run} onReset={reset} busy={baseQuery.isFetching} presentation={base ?? presentation} departments={departments} hasDepartment={hasDepartment} savedViews={savedViews} onApplySaved={applySaved} />
        </details>

        <section aria-label="Report result" className="rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-4 py-3">
            <div role="group" aria-label="Result view" className="inline-flex overflow-hidden rounded-xl border border-gray-300">
              {(["report", "print"] as const).map((option) => (
                <button key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)} className={`min-h-10 px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-700 ${view === option ? "bg-brand-800 text-white" : "bg-white text-gray-800 hover:bg-gray-50"}`}>{option === "report" ? "Report" : "Print preview"}</button>
              ))}
            </div>
            {view === "report" && !!table?.rows.length && (
              <a href="#attendance-data" className="py-2 text-sm font-semibold text-brand-800 underline">Jump to table</a>
            )}
            <p className="text-sm text-gray-600" role="status" aria-live="polite">{busy ? "Updating…" : table ? `${table.meta.total.toLocaleString()} record${table.meta.total === 1 ? "" : "s"}${filtered ? " in the filtered view" : ""}` : ""}</p>
          </div>

          {baseQuery.isLoading && !base ? <LoadingPanel label="Running the report" /> :
           status && status !== 403 ? (
            <div className="p-5">
              <ErrorPanel message={status === 422 ? "The report is not available for these parameters or its data source is not ready. Your parameters were kept." : "The report could not be run. Your parameters were kept."} />
              <button type="button" onClick={() => { void baseQuery.refetch(); void tableQuery.refetch(); }} className="mt-3 min-h-11 rounded-xl bg-brand-800 px-5 text-sm font-semibold text-white">Try again</button>
            </div>
          ) : base && base.state.status === "empty" ? (
            <div className="px-6 py-14 text-center">
              <p className="text-base font-semibold text-brand-900">No attendance records for these parameters</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-gray-600">Nothing matched {formatShortDate(applied.from)} to {formatShortDate(applied.to)}. Widen the period or clear a parameter.</p>
              <button type="button" onClick={reset} className="mt-4 min-h-11 rounded-xl border border-gray-300 bg-white px-5 text-sm font-semibold text-gray-800 hover:bg-gray-50">Reset parameters</button>
            </div>
          ) : view === "print" ? (
            <RegisterPrintPreview uuid={uuid} title={reportDisplayName(definition.name)} filters={filters} sorts={sorts} groupBy={applied.group} search={applied.search} groupField={groupField} hidden={hidden} parametersText={parametersText} />
          ) : (
            <>
              {totals && measures && rate && (
                <div className="border-b border-gray-200 px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Summary of your parameters{filtered ? " (not affected by the filters below)" : ""}</p>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-6 gap-y-1">
                    <p className="text-sm text-gray-800"><strong className="text-xl text-brand-900">{totals.records.toLocaleString()}</strong> records · <strong className="text-brand-900">{totals.employees ?? 0}</strong> employees</p>
                    <p className="text-sm text-gray-800">Attendance rate <strong className="text-xl text-brand-900">{rate.value}</strong> <span className="text-gray-600">{rate.note}</span></p>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Filter the table by status group">
                    {Object.entries(totals.by_group).filter(([, count]) => count > 0).map(([group, count]) => (
                      <button key={group} type="button" aria-pressed={interactive.group === group} onClick={() => setGroup(interactive.group === group ? null : group)} className={`transition-colors inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 ${interactive.group === group ? "border-brand-800 ring-1 ring-brand-800" : "border-gray-300"} bg-white text-gray-800 hover:bg-gray-50`}>
                        <span aria-hidden="true" className="inline-block h-3 w-3 rounded-sm" style={{ backgroundColor: GROUP_STYLE[group]?.fill }} />{labels[group] ?? group} <strong className="tabular-nums">{count}</strong>
                      </button>
                    ))}
                  </div>
                  {workCoverage && workCoverage.coverage !== "complete" && (
                    <p className="mt-2 text-xs text-amber-900">{workCoverage.coverage === "unavailable" ? "Work minutes are not recorded for any record in this result." : `Work minutes are recorded for ${workCoverage.recorded_records} of ${workCoverage.total_records} records; totals marked * are partial (${minutesText(workCoverage, true)}).`}</p>
                  )}
                  <p className="mt-1 text-xs text-gray-600">{breakdown(totals.by_group, labels)}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 px-4 py-2.5">
                <button type="button" aria-expanded={analysis} onClick={() => setAnalysis((open) => !open)} className="transition-colors inline-flex min-h-10 items-center gap-2 rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-800 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"><BarChart3 aria-hidden="true" className="h-4 w-4" />Chart<ChevronDown aria-hidden="true" className={`h-4 w-4 ${analysis ? "rotate-180" : ""}`} /></button>
                <span className="flex-1" />
                <div className="relative">
                  <button type="button" aria-haspopup="true" aria-expanded={columnsOpen} onClick={() => setColumnsOpen((open) => !open)} className="transition-colors inline-flex min-h-10 items-center gap-2 rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-800 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700">Columns<ChevronDown aria-hidden="true" className="h-4 w-4" /></button>
                  {columnsOpen && (
                    <div role="group" aria-label="Visible columns" className="absolute right-0 z-30 mt-1 w-56 rounded-xl border border-gray-200 bg-white p-2 shadow-lg" onKeyDown={(event) => { if (event.key === "Escape") setColumnsOpen(false); }}>
                      {schemaColumns.map((column) => (
                        <label key={column.key} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-gray-800 hover:bg-brand-100">
                          <input type="checkbox" checked={!hidden.has(column.key)} onChange={() => setHidden((current) => { const next = new Set(current); if (next.has(column.key)) next.delete(column.key); else next.add(column.key); return next; })} className="h-4 w-4 accent-brand-800" />{column.label}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-700">Density
                  <select value={compact ? "compact" : "comfortable"} onChange={(event) => setCompact(event.target.value === "compact")} className="min-h-10 rounded-xl border border-gray-300 bg-white px-2 text-sm"><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select>
                </label>
              </div>

              {filtered && (
                <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 bg-gray-50 px-4 py-2 text-sm">
                  <span className="text-gray-700">Table filtered by:</span>
                  {interactive.day && <span className="inline-flex items-center gap-1 rounded-full border border-gray-300 bg-white py-0.5 pl-3 pr-1">Day: {formatShortDate(interactive.day)}<button type="button" aria-label="Remove day filter" onClick={() => setDay(null)} className="grid h-7 w-7 place-items-center rounded-full hover:bg-gray-100"><X aria-hidden="true" className="h-3.5 w-3.5" /></button></span>}
                  {interactive.group && <span className="inline-flex items-center gap-1 rounded-full border border-gray-300 bg-white py-0.5 pl-3 pr-1">Status: {labels[interactive.group] ?? interactive.group}<button type="button" aria-label="Remove status filter" onClick={() => setGroup(null)} className="grid h-7 w-7 place-items-center rounded-full hover:bg-gray-100"><X aria-hidden="true" className="h-3.5 w-3.5" /></button></span>}
                  <button type="button" onClick={() => setInteractive(NO_INTERACTIVE)} className="font-semibold text-brand-800 underline">Clear all</button>
                  <span className="text-gray-600">· {total.toLocaleString()} of {totals?.records.toLocaleString()} records</span>
                </div>
              )}

              {analysis && base && <RegisterAnalysis presentation={base} selectedDay={interactive.day} selectedGroup={interactive.group} onDay={setDay} onGroup={setGroup} />}

              {presentation && table ? (
                total === 0 ? (
                  <div className="px-6 py-12 text-center text-sm text-gray-600"><p className="font-semibold text-brand-900">No records match the filters you added</p><button type="button" onClick={() => setInteractive(NO_INTERACTIVE)} className="mt-3 min-h-11 rounded-xl border border-gray-300 bg-white px-5 font-semibold text-gray-800 hover:bg-gray-50">Clear filters</button></div>
                ) : (
                  <>
                    <RegisterTable presentation={presentation} rows={table.rows} page={page} pageSize={pageSize} sort={sort} onSort={changeSort} hidden={hidden} compact={compact} collapsed={collapsed} onToggleGroup={toggleGroup} groupField={groupField} busy={tableQuery.isFetching} />
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 px-4 py-3 text-sm text-gray-700">
                      <span>Showing {first.toLocaleString()}–{last.toLocaleString()} of {total.toLocaleString()} records{presentation.totals.minutes.work_minutes?.coverage === "partial" ? " · * partial total, some work minutes not recorded" : ""}</span>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-2">Rows per page
                          <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} className="min-h-10 rounded-xl border border-gray-300 bg-white px-2 text-sm">{sizes.map((size) => <option key={size} value={size}>{size}</option>)}</select>
                        </label>
                        <nav aria-label="Result pages" className="flex items-center gap-1">
                          <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)} className="min-h-10 min-w-10 rounded-lg border border-gray-300 bg-white disabled:opacity-40">‹</button>
                          <span className="px-2 tabular-nums">Page {page} of {lastPage}</span>
                          <button type="button" aria-label="Next page" disabled={page >= lastPage} onClick={() => setPage(page + 1)} className="min-h-10 min-w-10 rounded-lg border border-gray-300 bg-white disabled:opacity-40">›</button>
                        </nav>
                      </div>
                    </div>
                  </>
                )
              ) : <LoadingPanel label="Loading rows" />}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
