"use client";

import { ChevronDown, ChevronRight, ChevronUp, ChevronsUpDown } from "lucide-react";
import type { Insight360Presentation, Insight360PresentationColumn, Insight360PresentationTotals } from "@/types/insight360";
import { breakdown, formatDate, formatDuration, formatTimeOfDay, GROUP_STYLE, minutesText } from "./format";

export interface SortState {
  field: string;
  direction: "asc" | "desc";
}

type Row = Record<string, unknown>;

interface Props {
  presentation: Insight360Presentation;
  rows: Row[];
  page: number;
  pageSize: number;
  sort: SortState | null;
  onSort: (field: string) => void;
  hidden: Set<string>;
  compact: boolean;
  collapsed: Set<string>;
  onToggleGroup: (key: string) => void;
  groupField: string | null;
  busy: boolean;
}

const GROUP_FIELD: Record<string, string> = { employee: "employee_code", date: "attendance_date", status: "status", department: "department" };

export function groupFieldFor(choice: string): string | null {
  return GROUP_FIELD[choice] ?? null;
}

function StatusPill({ status, presentation }: { status: string; presentation: Insight360Presentation }) {
  const entry = presentation.statuses.find((item) => item.key === status);
  const style = GROUP_STYLE[entry?.group ?? "non_working"];
  return <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold ${style.chip}`}><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />{entry?.label ?? status}</span>;
}

export function renderCell(column: Insight360PresentationColumn, value: unknown, presentation: Insight360Presentation) {
  const missing = value === null || value === undefined || value === "";
  const muted = (text: string) => <span className="italic text-gray-500">{text}</span>;
  if (missing) {
    if (column.format === "duration_minutes" || (column.format === "integer" && column.unit === "minutes")) return muted("Not recorded");
    if (column.key === "department") return muted("Not recorded");
    if (column.key === "first_in" || column.key === "last_out") return <span className="text-gray-400" title="No punch recorded">—</span>;
    if (column.key === "employee_name") return muted("Not recorded");
    return null;
  }
  switch (column.format) {
    case "date": return formatDate(value);
    case "time_of_day": return formatTimeOfDay(value);
    case "duration_minutes": return formatDuration(Number(value));
    case "integer": return String(Math.round(Number(value)));
    case "percent": return `${Number(value).toFixed(1)}%`;
    case "decimal_1": return Number(value).toFixed(1);
    case "status": return <StatusPill status={String(value)} presentation={presentation} />;
    default: return String(value);
  }
}

function SummaryCells({ columns, totals }: { columns: Insight360PresentationColumn[]; totals: Insight360PresentationTotals }) {
  const statusIndex = columns.findIndex((column) => column.key === "status");
  return (
    <>
      {columns.map((column, position) => {
        if (statusIndex === -1 || position <= statusIndex) return null;
        const coverage = totals.minutes[column.key];
        if (!coverage) return <td key={column.key} />;
        return <td key={column.key} className="px-3 py-2 text-right text-sm tabular-nums" title={coverage.coverage === "partial" ? `Recorded for ${coverage.recorded_records} of ${coverage.total_records} records` : undefined}>{minutesText(coverage, column.format === "duration_minutes")}</td>;
      })}
    </>
  );
}

export function RegisterTable({ presentation, rows, page, pageSize, sort, onSort, hidden, compact, collapsed, onToggleGroup, groupField, busy }: Props) {
  const columns = presentation.schema.columns.filter((column) => !hidden.has(column.key));
  const span = columns.length + 1;
  const leading = columns.findIndex((column) => column.key === "status");
  const labelSpan = (leading === -1 ? columns.length : leading + 1) + 1;
  const groupLabels = Object.fromEntries(presentation.status_groups.map((group) => [group.key, group.label]));
  const pad = compact ? "py-1.5" : "py-3";
  const groups = new Map(presentation.groups.map((group) => [String(group.key ?? ""), group]));
  const perGroupOnPage = new Map<string, number>();
  if (groupField) for (const row of rows) { const key = String(row[groupField] ?? ""); perGroupOnPage.set(key, (perGroupOnPage.get(key) ?? 0) + 1); }

  const body: React.ReactNode[] = [];
  let current: string | null = null;
  rows.forEach((row, index) => {
    const serial = (page - 1) * pageSize + index + 1;
    const key = groupField ? String(row[groupField] ?? "") : "";
    if (groupField && key !== current) {
      if (current !== null) body.push(subtotalRow(current));
      const group = groups.get(key);
      const open = !collapsed.has(key);
      const onPage = perGroupOnPage.get(key) ?? 0;
      body.push(
        <tr key={`g-${key}-${index}`} className="bg-brand-100/60">
          <td colSpan={span} className="px-3 py-2">
            <button type="button" aria-expanded={open} onClick={() => onToggleGroup(key)} className="inline-flex min-h-9 items-center gap-2 rounded-lg px-1 text-left text-sm font-semibold text-brand-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700">
              {open ? <ChevronDown aria-hidden="true" className="h-4 w-4" /> : <ChevronRight aria-hidden="true" className="h-4 w-4" />}
              {group?.label ?? (key || "Not recorded")}
              <span className="font-normal text-gray-600">· {group?.records ?? onPage} records{group && onPage < group.records ? `, ${onPage} on this page` : ""}</span>
            </button>
          </td>
        </tr>,
      );
      current = key;
    }
    if (!groupField || !collapsed.has(key)) {
      body.push(
        <tr key={`r-${serial}`} className="border-t border-gray-100 hover:bg-brand-100/30">
          <td className={`px-3 ${pad} text-center text-sm tabular-nums text-gray-600`}>{serial}</td>
          {columns.map((column, index) => (
            <td key={column.key} className={`${index === 0 ? "sticky left-0 z-[1] bg-white border-r border-gray-200" : ""} px-3 ${pad} text-sm whitespace-nowrap ${column.align === "right" ? "text-right tabular-nums" : "text-left"}`}>{renderCell(column, row[column.key], presentation)}</td>
          ))}
        </tr>,
      );
    }
  });
  if (groupField && current !== null) body.push(subtotalRow(current));

  function subtotalRow(key: string) {
    const group = groups.get(key);
    if (!group) return null;
    return (
      <tr key={`s-${key}`} className="border-t border-gray-200 bg-gray-50 font-semibold">
        <td colSpan={labelSpan} className="px-3 py-2 text-sm">Subtotal, {group.label} ({group.records} records): <span className="font-normal">{breakdown(group.by_group, groupLabels)}</span></td>
        <SummaryCells columns={columns} totals={group} />
      </tr>
    );
  }

  return (
    <div id="attendance-data" role="region" aria-label="Report data" tabIndex={0} className={`isolate scroll-mt-24 max-h-[65vh] overflow-auto ${busy ? "opacity-60" : ""}`} aria-busy={busy}>
      <table className="min-w-full border-separate border-spacing-0">
        <caption className="sr-only">Attendance register, one row per employee per day</caption>
        <thead>
          <tr>
            <th scope="col" className="sticky top-0 z-10 border-b border-gray-200 bg-gray-50 px-3 py-2 text-center text-xs font-semibold text-gray-600">S.No</th>
            {columns.map((column, index) => {
              const active = sort?.field === column.key;
              const Icon = !active ? ChevronsUpDown : sort?.direction === "asc" ? ChevronUp : ChevronDown;
              return (
                <th key={column.key} scope="col" aria-sort={active ? (sort?.direction === "asc" ? "ascending" : "descending") : "none"} className={`sticky top-0 ${index === 0 ? "left-0 z-20" : "z-10"} border-b border-gray-200 bg-gray-50 px-3 py-2 text-xs font-semibold text-gray-600 ${column.align === "right" ? "text-right" : "text-left"}`}>
                  {column.sortable ? (
                    <button type="button" onClick={() => onSort(column.key)} className="inline-flex min-h-9 items-center gap-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700" title={`Sort by ${column.label}`}>
                      {column.label}{column.format === "duration_minutes" ? " (h:mm)" : ""}<Icon aria-hidden="true" className="h-3.5 w-3.5" />
                    </button>
                  ) : column.label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>{body}</tbody>
        <tfoot>
          <tr className="font-bold">
            <td colSpan={labelSpan} className="sticky bottom-0 border-t-2 border-brand-800 bg-brand-100 px-3 py-2 text-sm">Total, all {presentation.totals.records.toLocaleString()} records in this view (every page): <span className="font-normal">{breakdown(presentation.totals.by_group, groupLabels)}</span></td>
            <SummaryCells columns={columns} totals={presentation.totals} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
