"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronDown, ChevronRight, X } from "lucide-react";
import { insight360Service } from "@/services/insight360";
import type { Insight360Filter, Insight360RegisterMeasure, Insight360RegisterPresentation, Insight360ReportDefinition } from "@/types/insight360";
import { ErrorPanel, LoadingPanel, refreshCadenceLabel, reportDisplayName } from "../Insight360Ui";
import { ReportDeliveryPanel } from "../ReportDeliveryPanel";
import { formatDate, formatDateTime, formatShortDate } from "./format";

/**
 * Operational Register and Grouped Summary for any report that declares `presentation: register`. Every number shown is computed on
 * the server over the whole authorised, filtered result; this component only lays it out. It never sums or classifies anything.
 */

interface Props {
  uuid: string;
  definition: Insight360ReportDefinition;
}

interface Params {
  from: string;
  to: string;
  search: string;
  group: string;
  selects: Record<string, string>;
}

const PAGE_SIZES = [10, 25, 50, 100];
const emptyParams = (): Params => ({ from: "", to: "", search: "", group: "none", selects: {} });

function httpStatus(error: unknown): number | undefined {
  return (error as { response?: { status?: number } } | null)?.response?.status;
}

function number(value: unknown, digits: number): string {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }) : "";
}

function humanise(value: unknown): string {
  return String(value ?? "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

function groupLabel(label: string, format: string | undefined): string {
  if (!label) return "Not recorded";
  return format === "status" ? humanise(label) : label;
}

function cell(format: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  switch (format) {
    case "date": return formatDate(value);
    case "integer": return number(value, 0);
    case "decimal_1": return number(value, 1);
    case "decimal_2": return number(value, 2);
    case "status": return humanise(value);
    default: return String(value);
  }
}

function measureText(measure: Insight360RegisterMeasure | undefined, format: string): string {
  if (!measure || measure.coverage === "unavailable" || measure.sum === null) return "Not recorded";
  const text = cell(format, measure.sum);
  return measure.coverage === "partial" ? `${text}*` : text;
}

function buildFilters(params: Params, dateField: string | null): Insight360Filter[] {
  const filters: Insight360Filter[] = [];
  if (dateField && params.from && params.to) filters.push({ field: dateField, operator: "between", value: [params.from, params.to] });
  for (const [field, value] of Object.entries(params.selects)) if (value) filters.push({ field, operator: "eq", value });
  return filters;
}

export function ReportRegisterWorkspace({ uuid, definition }: Props) {
  const [draft, setDraft] = useState<Params>(emptyParams);
  const [applied, setApplied] = useState<Params>(emptyParams);
  const [sort, setSort] = useState<{ field: string; direction: "asc" | "desc" } | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  // One light request first: it tells the page which field carries the period (so a date range can be offered) before the table runs.
  const metaQuery = useQuery({ queryKey: ["insight360", "register-generic", "meta", uuid], queryFn: () => insight360Service.preview(uuid, { page: 1, per_page: 1 }) });
  const metadata = metaQuery.data?.presentation as unknown as Insight360RegisterPresentation | undefined;
  const metaDateField = metadata?.identity.date_field ?? null;
  const query = useQuery({
    queryKey: ["insight360", "register-generic", uuid, applied, sort, page, pageSize],
    queryFn: () => insight360Service.preview(uuid, { page, per_page: pageSize, filters: buildFilters(applied, metaDateField), sorts: sort ? [sort] : [], group_by: applied.group === "none" ? undefined : applied.group, search: applied.search }),
    placeholderData: keepPreviousData,
    enabled: metaQuery.isSuccess || metaQuery.isError,
  });
  const data = query.data;
  const presentation = data?.presentation as unknown as Insight360RegisterPresentation | undefined;
  // The filtered result only lists matching options. Keep the original choices available for switching.
  const filterOptions = metadata?.options.filters ?? presentation?.options.filters;
  const status = httpStatus(metaQuery.error ?? query.error);
  const columns = presentation?.schema.columns ?? [];
  const visible = columns.filter((column) => !hidden.has(column.key));
  const groupField = presentation?.group_choices.find((choice) => choice.key === applied.group)?.field ?? null;
  const rows = data?.rows ?? [];
  const total = data?.meta.total ?? 0;
  const lastPage = data?.meta.last_page ?? 1;
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  const measureColumns = columns.filter((column) => presentation?.totals.measures[column.key]);
  const dateField = presentation?.identity.date_field ?? null;
  const groups = useMemo(() => new Map((presentation?.groups ?? []).map((group) => [String(group.key ?? ""), group])), [presentation]);

  function run() { setApplied({ ...draft, selects: { ...draft.selects } }); setPage(1); setCollapsed(new Set()); if (JSON.stringify(draft) === JSON.stringify(applied)) void query.refetch(); }
  function reset() { const next = emptyParams(); setDraft(next); setApplied(next); setSort(null); setPage(1); setCollapsed(new Set()); }
  function changeSort(field: string) { setPage(1); setSort((current) => (current?.field !== field ? { field, direction: "asc" } : current.direction === "asc" ? { field, direction: "desc" } : null)); }
  const toggle = (key: string) => setCollapsed((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; });

  const chips: Array<{ label: string; clear: () => void }> = [];
  if (applied.from && applied.to) chips.push({ label: `${formatShortDate(applied.from)} to ${formatShortDate(applied.to)}`, clear: () => { const n = { ...applied, from: "", to: "" }; setApplied(n); setDraft(n); setPage(1); } });
  for (const [field, value] of Object.entries(applied.selects)) if (value) chips.push({ label: `${filterOptions?.find((f) => f.field === field)?.label ?? humanise(field)}: ${humanise(value)}`, clear: () => { const n = { ...applied, selects: { ...applied.selects, [field]: "" } }; setApplied(n); setDraft(n); setPage(1); } });
  if (applied.search) chips.push({ label: `Employee “${applied.search}”`, clear: () => { const n = { ...applied, search: "" }; setApplied(n); setDraft(n); setPage(1); } });

  if (status === 403) {
    return (
      <div className="min-h-full bg-brand-100 p-2"><div className="mx-auto max-w-3xl rounded-xl border border-gray-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-semibold text-brand-900">You do not have access to this report</h1>
        <p className="mt-2 text-sm text-gray-600">This report needs access to the data it reads. Ask your administrator if you need it.</p>
        <Link href="/insight360/catalogue" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-brand-800 px-5 text-sm font-semibold text-white">Back to reports</Link>
      </div></div>
    );
  }

  return (
    <div className="min-h-full bg-brand-100 p-2">
      <div className="mx-auto max-w-[1800px] space-y-2">
        <Link href="/insight360/catalogue" className="inline-flex min-h-8 items-center gap-2 rounded-xl px-2 text-sm font-semibold text-brand-700 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-700"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Reports</Link>

        <header className="rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
          <p className="text-sm font-semibold text-brand-700">{presentation?.identity.family ?? "Report"}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-brand-900">{reportDisplayName(definition.name)}</h1>
          {presentation?.identity.description && <p className="mt-1 max-w-3xl text-sm text-gray-600">{presentation.identity.description}</p>}
          <dl className="mt-2 grid gap-x-4 gap-y-2 border-t border-gray-100 pt-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">Applied filters</dt><dd className="mt-0.5 text-gray-900">{chips.length ? chips.map((chip) => chip.label).join(" · ") : "None: all records"}</dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">Grouping</dt><dd className="mt-0.5 text-gray-900">{groupField ? `By ${presentation?.group_choices.find((c) => c.key === applied.group)?.label.toLowerCase()}` : "Not grouped"}</dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">Data freshness</dt><dd className="mt-0.5 text-gray-900">As of {formatDateTime(presentation?.freshness.data_as_of)}<span className="text-gray-600"> · refreshed {refreshCadenceLabel(presentation?.freshness.refresh_tier ?? definition.refresh_tier).toLowerCase()}</span></dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">Your data scope</dt><dd className="mt-0.5 text-gray-900">{presentation?.scope.description ?? "Checking…"}</dd></div>
          </dl>
        </header>

        <details className="rounded-xl border border-gray-200 bg-white">
          <summary className="cursor-pointer px-4 py-2.5 text-sm font-semibold text-brand-800">Download, save and share</summary>
            <ReportDeliveryPanel canExport={definition.can_export === true} reportUuid={uuid} filters={buildFilters(applied, dateField)} extra={{ group_by: applied.group === "none" ? undefined : applied.group, search: applied.search || undefined, sorts: sort ? [sort] : [] }} />
        </details>

        <details className="rounded-xl border border-brand-300 bg-white">
          <summary className="cursor-pointer px-4 py-2.5 text-sm font-semibold text-brand-800">Filters and grouping</summary>
          <section aria-label="Report parameters" className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <form onSubmit={(event) => { event.preventDefault(); run(); }} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {dateField && (
                <>
                  <label className="text-sm font-medium text-gray-800">From<input type="date" value={draft.from} onChange={(event) => setDraft({ ...draft, from: event.target.value })} className="mt-1 block min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm" /></label>
                  <label className="text-sm font-medium text-gray-800">To<input type="date" value={draft.to} min={draft.from || undefined} onChange={(event) => setDraft({ ...draft, to: event.target.value })} className="mt-1 block min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm" /></label>
                </>
              )}
              {filterOptions?.map((filter) => (
                <label key={filter.field} className="text-sm font-medium text-gray-800">{filter.label}
                  <select value={draft.selects[filter.field] ?? ""} onChange={(event) => setDraft({ ...draft, selects: { ...draft.selects, [filter.field]: event.target.value } })} className="mt-1 block min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm">
                    <option value="">All</option>
                    {filter.values.map((value) => <option key={value} value={value}>{humanise(value)}</option>)}
                  </select>
                </label>
              ))}
              <label className="text-sm font-medium text-gray-800">Employee
                <input type="search" value={draft.search} onChange={(event) => setDraft({ ...draft, search: event.target.value })} placeholder="Name or code" className="mt-1 block min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm" />
              </label>
              <label className="text-sm font-medium text-gray-800">Group by
                <select value={draft.group} onChange={(event) => setDraft({ ...draft, group: event.target.value })} className="mt-1 block min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm">
                  <option value="none">Not grouped</option>
                  {presentation?.group_choices.map((choice) => <option key={choice.key} value={choice.key}>{choice.label}</option>)}
                </select>
              </label>
              <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-1">
                <button type="submit" className="min-h-11 rounded-xl bg-brand-800 px-5 text-sm font-semibold text-white hover:bg-brand-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">Run report</button>
                <button type="button" onClick={reset} className="min-h-11 rounded-xl border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-800 hover:bg-gray-50">Reset</button>
              </div>
            </form>
            {chips.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2" aria-label="Applied filters">
                {chips.map((chip) => (
                  <li key={chip.label} className="inline-flex items-center gap-1 rounded-full border border-gray-300 bg-gray-50 py-0.5 pl-3 pr-1 text-sm">{chip.label}
                    <button type="button" aria-label={`Remove filter ${chip.label}`} onClick={chip.clear} className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-gray-200"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </details>

        <section aria-label="Report result" className="rounded-xl border border-gray-200 bg-white shadow-sm">
          {query.isLoading && !data ? <LoadingPanel label="Running the report" /> :
           status ? (
            <div className="p-5">
              <ErrorPanel message={status === 422 ? "The report is not available for these parameters or its data source is not ready. Your parameters were kept." : "The report could not be run. Your parameters were kept."} />
              <button type="button" onClick={() => void query.refetch()} className="mt-3 min-h-11 rounded-xl bg-brand-800 px-5 text-sm font-semibold text-white">Try again</button>
            </div>
          ) : presentation && presentation.state.status === "empty" ? (
            <div className="px-6 py-14 text-center">
              <p className="text-base font-semibold text-brand-900">No {presentation.identity.record_noun}s match these parameters</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-gray-600">Widen the period or clear a filter to see records.</p>
              <button type="button" onClick={reset} className="mt-4 min-h-11 rounded-xl border border-gray-300 bg-white px-5 text-sm font-semibold text-gray-800 hover:bg-gray-50">Reset parameters</button>
            </div>
          ) : presentation && data ? (
            <>
              <div className="border-b border-gray-200 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Summary of the whole result</p>
                <dl className="mt-1 flex flex-wrap gap-x-8 gap-y-2">
                  <div><dt className="text-xs text-gray-600">{humanise(presentation.identity.record_noun)}s</dt><dd className="text-xl font-semibold text-brand-900">{presentation.totals.records.toLocaleString()}</dd></div>
                  {presentation.totals.employees !== null && <div><dt className="text-xs text-gray-600">Employees</dt><dd className="text-xl font-semibold text-brand-900">{presentation.totals.employees.toLocaleString()}</dd></div>}
                  {measureColumns.map((column) => (
                    <div key={column.key}><dt className="text-xs text-gray-600">{column.label}{column.unit ? ` (${column.unit})` : ""}</dt><dd className="text-xl font-semibold text-brand-900 tabular-nums">{measureText(presentation.totals.measures[column.key], column.format)}</dd></div>
                  ))}
                </dl>
                {measureColumns.some((column) => presentation.totals.measures[column.key]?.coverage === "partial") && <p className="mt-1 text-xs text-amber-900">* Not every record carries this figure; the total covers the records that do.</p>}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 px-4 py-2.5">
                <p className="text-sm text-gray-600" role="status" aria-live="polite">{query.isFetching ? "Updating…" : `${total.toLocaleString()} ${presentation.identity.record_noun}${total === 1 ? "" : "s"}`}</p>
                <span className="flex-1" />
                <div className="relative">
                  <button type="button" aria-haspopup="true" aria-expanded={columnsOpen} onClick={() => setColumnsOpen((open) => !open)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-800 hover:bg-gray-50">Columns<ChevronDown className="h-4 w-4" aria-hidden="true" /></button>
                  {columnsOpen && (
                    <div role="group" aria-label="Visible columns" className="absolute right-0 z-30 mt-1 w-56 rounded-xl border border-gray-200 bg-white p-2 shadow-lg" onKeyDown={(event) => { if (event.key === "Escape") setColumnsOpen(false); }}>
                      {columns.map((column) => (
                        <label key={column.key} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-gray-800 hover:bg-brand-100">
                          <input type="checkbox" checked={!hidden.has(column.key)} onChange={() => setHidden((current) => { const next = new Set(current); if (next.has(column.key)) next.delete(column.key); else next.add(column.key); return next; })} />{column.label}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-700">Density
                  <select value={compact ? "compact" : "comfortable"} onChange={(event) => setCompact(event.target.value === "compact")} className="min-h-10 rounded-xl border border-gray-300 bg-white px-2 text-sm"><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select>
                </label>
              </div>

              <div className="isolate max-h-[65vh] overflow-auto" tabIndex={0} role="region" aria-label="Report table">
                <table className="min-w-full border-separate border-spacing-0 text-sm">
                  <caption className="sr-only">{reportDisplayName(definition.name)}</caption>
                  <thead className="sticky top-0 z-10 bg-gray-50">
                    <tr>
                      <th scope="col" className="w-14 border-b border-gray-200 px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">#</th>
                      {visible.map((column, position) => (
                        <th key={column.key} scope="col" aria-sort={sort?.field === column.key ? (sort.direction === "asc" ? "ascending" : "descending") : "none"} className={`${position === 0 ? "sticky left-0 bg-white border-r" : ""} whitespace-nowrap border-b border-gray-200 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600 ${column.align === "right" ? "text-right" : "text-left"}`}>
                          <button type="button" onClick={() => changeSort(column.key)} className="inline-flex min-h-8 items-center gap-1 hover:text-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-700">{column.label}{column.unit ? ` (${column.unit})` : ""}{sort?.field === column.key ? (sort.direction === "asc" ? " ▲" : " ▼") : ""}</button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, index) => {
                      const key = groupField ? String(row[groupField] ?? "") : "";
                      const previous = index > 0 ? String(rows[index - 1][groupField ?? ""] ?? "") : null;
                      const startsGroup = groupField !== null && (index === 0 || previous !== key);
                      const group = groups.get(key);
                      if (groupField && collapsed.has(key) && !startsGroup) return null;
                      return (
                        <Fragment key={index}>
                          {startsGroup && (
                            <tr className="bg-brand-100">
                              <td colSpan={visible.length + 1} className="border-b border-gray-200 px-3 py-2">
                                <button type="button" aria-expanded={!collapsed.has(key)} onClick={() => toggle(key)} className="inline-flex min-h-8 items-center gap-2 font-semibold text-brand-900">
                                  {collapsed.has(key) ? <ChevronRight className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
                                  {groupLabel(group?.label ?? key, columns.find((column) => column.key === groupField)?.format)}
                                  <span className="font-normal text-gray-700">· {group?.records.toLocaleString()} {presentation.identity.record_noun}{group?.records === 1 ? "" : "s"}{measureColumns.map((column) => ` · ${column.label} ${measureText(group?.measures[column.key], column.format)}`).join("")}</span>
                                </button>
                              </td>
                            </tr>
                          )}
                          {!(groupField && collapsed.has(key)) && (
                            <tr className="odd:bg-white even:bg-gray-50/60 hover:bg-brand-100/50">
                              <td className={`border-b border-gray-100 px-3 text-right tabular-nums text-gray-500 ${compact ? "py-1" : "py-2.5"}`}>{(page - 1) * pageSize + index + 1}</td>
                              {visible.map((column, position) => {
                                const text = cell(column.format, row[column.key]);
                                return <td key={column.key} className={`${position === 0 ? "sticky left-0 bg-white border-r" : ""} whitespace-nowrap border-b border-gray-100 px-3 ${compact ? "py-1" : "py-2.5"} ${column.align === "right" ? "text-right tabular-nums" : "text-left"} ${text ? "text-gray-900" : "text-gray-500"}`}>{text || "Not recorded"}</td>;
                              })}
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 px-4 py-3 text-sm text-gray-700">
                <span>Showing {first.toLocaleString()}–{last.toLocaleString()} of {total.toLocaleString()}</span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2">Rows per page
                    <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} className="min-h-10 rounded-xl border border-gray-300 bg-white px-2 text-sm">{PAGE_SIZES.filter((size) => size <= presentation.limits.page_size_max).map((size) => <option key={size} value={size}>{size}</option>)}</select>
                  </label>
                  <nav aria-label="Result pages" className="flex items-center gap-1">
                    <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)} className="min-h-10 min-w-10 rounded-lg border border-gray-300 bg-white disabled:opacity-40">‹</button>
                    <span className="px-2 tabular-nums">Page {page} of {lastPage}</span>
                    <button type="button" aria-label="Next page" disabled={page >= lastPage} onClick={() => setPage(page + 1)} className="min-h-10 min-w-10 rounded-lg border border-gray-300 bg-white disabled:opacity-40">›</button>
                  </nav>
                </div>
              </div>
            </>
          ) : <LoadingPanel label="Loading rows" />}
        </section>
      </div>
    </div>
  );
}
