"use client";

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowLeft, X } from "lucide-react";
import { insight360Service } from "@/services/insight360";
import type { Insight360Filter, Insight360MatrixPresentation, Insight360MatrixRow, Insight360ReportDefinition } from "@/types/insight360";
import { ErrorPanel, LoadingPanel, refreshCadenceLabel, reportDisplayName } from "../Insight360Ui";
import { ReportDeliveryPanel } from "../ReportDeliveryPanel";
import { formatDateTime } from "./format";

/**
 * Cross-tab and Matrix for any report that declares `presentation: matrix`. Row identity columns stay fixed while the component
 * columns scroll. Every figure, total and subtotal comes from the server over the whole filtered result; nothing is summed here.
 * A blank cell means "not recorded" and is never shown as zero.
 */

interface Props {
  uuid: string;
  definition: Insight360ReportDefinition;
}

interface Params {
  search: string;
  selects: Record<string, string>;
}

const PAGE_SIZES = [10, 25, 50, 100];
const emptyParams = (): Params => ({ search: "", selects: {} });

function httpStatus(error: unknown): number | undefined {
  return (error as { response?: { status?: number } } | null)?.response?.status;
}

function money(value: number | null | undefined): string {
  return value === null || value === undefined ? "" : value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function filtersOf(params: Params): Insight360Filter[] {
  return Object.entries(params.selects).filter(([, value]) => value).map(([field, value]) => ({ field, operator: "eq", value }));
}

export function ReportMatrixWorkspace({ uuid, definition }: Props) {
  const [draft, setDraft] = useState<Params>(emptyParams);
  const [applied, setApplied] = useState<Params>(emptyParams);
  const [sort, setSort] = useState<{ field: string; direction: "asc" | "desc" } | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const query = useQuery({
    queryKey: ["insight360", "matrix", uuid, applied, sort, page, pageSize],
    queryFn: () => insight360Service.preview(uuid, { page, per_page: pageSize, filters: filtersOf(applied), sorts: sort ? [sort] : [], search: applied.search }),
    placeholderData: keepPreviousData,
  });
  const data = query.data;
  const matrix = data?.presentation as unknown as Insight360MatrixPresentation | undefined;
  const rows = (data?.rows ?? []) as unknown as Insight360MatrixRow[];
  const status = httpStatus(query.error);
  const total = data?.meta.total ?? 0;
  const lastPage = data?.meta.last_page ?? 1;
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);

  function run() { setApplied({ ...draft, selects: { ...draft.selects } }); setPage(1); if (JSON.stringify(draft) === JSON.stringify(applied)) void query.refetch(); }
  function reset() { const next = emptyParams(); setDraft(next); setApplied(next); setSort(null); setPage(1); }
  function changeSort(field: string) { setPage(1); setSort((current) => (current?.field !== field ? { field, direction: "asc" } : current.direction === "asc" ? { field, direction: "desc" } : null)); }

  const chips: Array<{ label: string; clear: () => void }> = [];
  for (const [field, value] of Object.entries(applied.selects)) if (value) chips.push({ label: `${matrix?.options.filters.find((f) => f.field === field)?.label ?? field}: ${value.replace(/_/g, " ")}`, clear: () => { const n = { ...applied, selects: { ...applied.selects, [field]: "" } }; setApplied(n); setDraft(n); setPage(1); } });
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

  const stickyBase = "sticky z-10 bg-white";
  const leftOffsets = [0, 96, 256];

  return (
    <div className="min-h-full bg-brand-100 p-2">
      <div className="mx-auto max-w-[1800px] space-y-2">
        <Link href="/insight360/catalogue" className="inline-flex min-h-8 items-center gap-2 rounded-xl px-2 text-sm font-semibold text-brand-700 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-700"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Reports</Link>

        <header className="rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
          <p className="text-sm font-semibold text-brand-700">{matrix?.identity.family ?? "Report"}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-brand-900">{reportDisplayName(definition.name)}</h1>
          {matrix?.identity.description && <p className="mt-1 max-w-3xl text-sm text-gray-600">{matrix.identity.description}</p>}
          <dl className="mt-2 grid gap-x-4 gap-y-2 border-t border-gray-100 pt-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">Applied filters</dt><dd className="mt-0.5 text-gray-900">{chips.length ? chips.map((chip) => chip.label).join(" · ") : "None: all records"}</dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">Data freshness</dt><dd className="mt-0.5 text-gray-900">As of {formatDateTime(matrix?.freshness.data_as_of)}<span className="text-gray-600"> · refreshed {refreshCadenceLabel(matrix?.freshness.refresh_tier ?? definition.refresh_tier).toLowerCase()}</span></dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">Your data scope</dt><dd className="mt-0.5 text-gray-900">{matrix?.scope.description ?? "Checking…"}</dd></div>
          </dl>
        </header>

        <details className="rounded-xl border border-gray-200 bg-white">
          <summary className="cursor-pointer px-4 py-2.5 text-sm font-semibold text-brand-800">Download, save and share</summary>
            <ReportDeliveryPanel canExport={definition.can_export === true} reportUuid={uuid} filters={filtersOf(applied)} extra={{ search: applied.search || undefined, sorts: sort ? [sort] : [] }} />
        </details>

        <details className="rounded-xl border border-brand-300 bg-white">
          <summary className="cursor-pointer px-4 py-2.5 text-sm font-semibold text-brand-800">Filters and grouping</summary>
          <section aria-label="Report parameters" className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <form onSubmit={(event) => { event.preventDefault(); run(); }} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {matrix?.options.filters.map((filter) => (
                <label key={filter.field} className="text-sm font-medium text-gray-800">{filter.label}
                  <select value={draft.selects[filter.field] ?? ""} onChange={(event) => setDraft({ ...draft, selects: { ...draft.selects, [filter.field]: event.target.value } })} className="mt-1 block min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm">
                    <option value="">All</option>
                    {filter.values.map((value) => <option key={value} value={value}>{value.replace(/_/g, " ")}</option>)}
                  </select>
                </label>
              ))}
              <label className="text-sm font-medium text-gray-800">Employee
                <input type="search" value={draft.search} onChange={(event) => setDraft({ ...draft, search: event.target.value })} placeholder="Name or code" className="mt-1 block min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm" />
              </label>
              <div className="flex items-end gap-2">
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
          ) : matrix && matrix.state.status === "unavailable" ? (
            <div className="px-6 py-14 text-center"><p className="text-base font-semibold text-brand-900">This matrix is not available to you</p><p className="mx-auto mt-1 max-w-md text-sm text-gray-600">Some of the fields it is built from are not available to your access, so it cannot be shown.</p></div>
          ) : matrix && matrix.state.status === "empty" ? (
            <div className="px-6 py-14 text-center">
              <p className="text-base font-semibold text-brand-900">No {matrix.identity.record_noun}s match these parameters</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-gray-600">Clear a filter to see records.</p>
              <button type="button" onClick={reset} className="mt-4 min-h-11 rounded-xl border border-gray-300 bg-white px-5 text-sm font-semibold text-gray-800 hover:bg-gray-50">Reset parameters</button>
            </div>
          ) : matrix && data ? (
            <>
              <div className="flex flex-wrap items-center gap-3 border-b border-gray-200 px-4 py-3">
                <p className="text-sm text-gray-700" role="status" aria-live="polite">{query.isFetching ? "Updating…" : `${total.toLocaleString()} ${matrix.identity.record_noun}${total === 1 ? "" : "s"} · ${matrix.columns.length} ${matrix.identity.column_label.toLowerCase()} columns`}</p>
                {matrix.truncated_columns && <p className="text-xs text-amber-900">More {matrix.identity.column_label.toLowerCase()} columns exist than are shown; use a filter to narrow the result.</p>}
                <span className="flex-1" />
                <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
                  {matrix.measures.map((measure) => <div key={measure.key}><dt className="text-xs text-gray-600">{measure.label} (all rows)</dt><dd className="font-semibold tabular-nums text-brand-900">{money(matrix.grand_totals[measure.key]) || "Not recorded"}</dd></div>)}
                </dl>
              </div>
              <div className="isolate max-h-[65vh] overflow-auto" tabIndex={0} role="region" aria-label={`${reportDisplayName(definition.name)} table, scrolls horizontally`}>
                <table className="min-w-full border-separate border-spacing-0 text-sm">
                  <caption className="sr-only">{reportDisplayName(definition.name)}</caption>
                  <thead className="sticky top-0 z-20">
                    <tr>
                      {matrix.row_fields.map((field, index) => (
                        <th key={field.key} scope="col" aria-sort={sort?.field === field.key ? (sort.direction === "asc" ? "ascending" : "descending") : "none"} style={{ left: leftOffsets[index] ?? 0, minWidth: index === 1 ? 160 : 96 }} className={`${stickyBase} whitespace-nowrap border-b border-gray-200 bg-gray-50 px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600`}>
                          <button type="button" onClick={() => changeSort(field.key)} className="inline-flex min-h-8 items-center gap-1 hover:text-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-700">{field.label}{sort?.field === field.key ? (sort.direction === "asc" ? " ▲" : " ▼") : ""}</button>
                        </th>
                      ))}
                      {matrix.columns.map((column) => <th key={column.key} scope="col" className="whitespace-nowrap border-b border-gray-200 bg-gray-50 px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">{column.label}</th>)}
                      {matrix.measures.map((measure) => <th key={measure.key} scope="col" className="whitespace-nowrap border-b border-l border-gray-300 bg-brand-100 px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-brand-900">Total {measure.label.toLowerCase()}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, index) => (
                      <tr key={index} className="hover:bg-brand-100/50">
                        {matrix.row_fields.map((field, column) => <th key={field.key} scope="row" style={{ left: leftOffsets[column] ?? 0 }} className={`${stickyBase} whitespace-nowrap border-b border-gray-100 px-3 py-2.5 text-left font-medium text-gray-900`}>{String(row[field.key] ?? "")}</th>)}
                        {matrix.columns.map((column) => {
                          const value = row.cells[column.key];
                          return <td key={column.key} className={`whitespace-nowrap border-b border-gray-100 px-3 py-2.5 text-right tabular-nums ${value === null || value === undefined ? "text-gray-400" : "text-gray-900"}`}>{value === null || value === undefined ? <span aria-label="not recorded">—</span> : money(value)}</td>;
                        })}
                        {matrix.measures.map((measure) => <td key={measure.key} className="whitespace-nowrap border-b border-l border-gray-300 bg-brand-100/40 px-3 py-2.5 text-right font-semibold tabular-nums text-brand-900">{row.totals[measure.key] === null ? <span aria-label="not recorded">—</span> : money(row.totals[measure.key])}</td>)}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row" colSpan={matrix.row_fields.length} style={{ left: 0 }} className={`${stickyBase} whitespace-nowrap border-t-2 border-gray-300 bg-brand-100 px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-brand-900`}>All rows (whole result)</th>
                      {matrix.columns.map((column) => <td key={column.key} className="whitespace-nowrap border-t-2 border-gray-300 bg-brand-100 px-3 py-2.5 text-right font-semibold tabular-nums text-brand-900">{matrix.column_totals[column.key] === null ? "—" : money(matrix.column_totals[column.key])}</td>)}
                      {matrix.measures.map((measure) => <td key={measure.key} className="whitespace-nowrap border-l border-t-2 border-gray-300 bg-brand-100 px-3 py-2.5 text-right font-semibold tabular-nums text-brand-900">{money(matrix.grand_totals[measure.key]) || "—"}</td>)}
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 px-4 py-3 text-sm text-gray-700">
                <span>Showing {first.toLocaleString()}–{last.toLocaleString()} of {total.toLocaleString()} · totals cover every row, not only this page</span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2">Rows per page
                    <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} className="min-h-10 rounded-xl border border-gray-300 bg-white px-2 text-sm">{PAGE_SIZES.filter((size) => size <= matrix.limits.page_size_max).map((size) => <option key={size} value={size}>{size}</option>)}</select>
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
