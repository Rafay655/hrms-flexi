"use client";

import { useQuery } from "@tanstack/react-query";
import { insight360Service } from "@/services/insight360";
import type { Insight360Filter, Insight360Presentation, Insight360PresentationGroup, Insight360Sort } from "@/types/insight360";
import { LoadingPanel } from "../Insight360Ui";
import { breakdown, formatDateTime } from "./format";
import { renderCell } from "./RegisterTable";

type Row = Record<string, unknown>;

interface Props {
  uuid: string;
  title: string;
  filters: Insight360Filter[];
  sorts: Insight360Sort[];
  groupBy: string;
  search: string;
  groupField: string | null;
  hidden: Set<string>;
  parametersText: string;
}

const PAGE_SIZE = 100;
const MAX_PAGES = 5;
const LINES_PER_PAGE = 20;

type Line = { kind: "group"; label: string; records: number; continued: boolean } | { kind: "row"; row: Row; serial: number } | { kind: "subtotal"; group: Insight360PresentationGroup } | { kind: "total" };

/**
 * A preview of the formal printout built from the same authorised records, parameters, sorting and server-computed totals as the
 * Report view (up to the first 500 rows). The page breaks drawn here are a layout estimate: the real PDF is paginated by the
 * renderer, so it can break elsewhere.
 */
export function RegisterPrintPreview({ uuid, title, filters, sorts, groupBy, search, groupField, hidden, parametersText }: Props) {
  const query = useQuery({
    queryKey: ["insight360", "register-print", uuid, filters, sorts, groupBy, search],
    queryFn: async () => {
      const first = await insight360Service.preview(uuid, { page: 1, per_page: PAGE_SIZE, filters, sorts, group_by: groupBy, search });
      const rows: Row[] = [...first.rows];
      const groups = new Map<string, Insight360PresentationGroup>();
      first.presentation?.groups.forEach((group) => groups.set(String(group.key ?? ""), group));
      const last = Math.min(first.meta.last_page, MAX_PAGES);
      for (let page = 2; page <= last; page += 1) {
        const next = await insight360Service.preview(uuid, { page, per_page: PAGE_SIZE, filters, sorts, group_by: groupBy, search });
        rows.push(...next.rows);
        next.presentation?.groups.forEach((group) => groups.set(String(group.key ?? ""), group));
      }
      return { presentation: first.presentation as Insight360Presentation, rows, groups, total: first.meta.total };
    },
  });

  if (query.isLoading) return <LoadingPanel label="Preparing the print preview" />;
  if (query.error || !query.data?.presentation) return <div role="alert" className="p-5 text-sm text-rose-800">The print preview could not be prepared.</div>;

  const { presentation, rows, groups, total } = query.data;
  const columns = presentation.schema.columns.filter((column) => !hidden.has(column.key));
  const labels = Object.fromEntries(presentation.status_groups.map((group) => [group.key, group.label]));
  const lines: Line[] = [];
  let current: string | null = null;
  rows.forEach((row, index) => {
    const key = groupField ? String(row[groupField] ?? "") : "";
    if (groupField && key !== current) {
      if (current !== null && groups.get(current)) lines.push({ kind: "subtotal", group: groups.get(current)! });
      lines.push({ kind: "group", label: groups.get(key)?.label ?? (key || "Not recorded"), records: groups.get(key)?.records ?? 0, continued: false });
      current = key;
    }
    lines.push({ kind: "row", row, serial: index + 1 });
  });
  if (groupField && current !== null && groups.get(current) && rows.length === total) lines.push({ kind: "subtotal", group: groups.get(current)! });
  lines.push({ kind: "total" });

  // Estimated pagination: a group heading is never left alone at the bottom of a page, and a group continued onto a new page says so.
  const pages: Line[][] = [];
  let page: Line[] = [];
  let used = 0;
  let openGroup: Line | null = null;
  lines.forEach((line) => {
    const need = line.kind === "group" || line.kind === "total" ? 2 : 1;
    if (used + need > LINES_PER_PAGE) {
      pages.push(page); page = []; used = 0;
      if (line.kind === "row" && openGroup && openGroup.kind === "group") { page.push({ ...openGroup, continued: true }); used += 1; }
    }
    if (line.kind === "group") openGroup = line;
    if (line.kind === "subtotal") openGroup = null;
    page.push(line);
    used += line.kind === "total" ? 2 : 1;
  });
  if (page.length) pages.push(page);
  const truncated = total > rows.length;
  const totalBreakdown = breakdown(presentation.totals.by_group, labels);
  const colSpan = columns.length + 1;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-200 px-4 py-3 text-sm text-gray-700">
        <p className="max-w-3xl"><span className="mr-2 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">Layout preview</span>Page breaks here are an estimate from this layout. The PDF export is paginated by the renderer, so its page breaks can differ.</p>
        {truncated && <p role="status" className="max-w-md text-amber-900">Showing the first {rows.length} of {total} records. The PDF includes up to {presentation.limits.pdf_row_limit.toLocaleString()}.</p>}
      </div>
      <div className="space-y-5 overflow-auto bg-gray-200 p-4" tabIndex={0} aria-label="Print preview pages">
        {pages.map((lns, pageIndex) => (
          <article key={pageIndex} className="mx-auto flex aspect-[297/210] w-[1056px] max-w-none flex-col bg-white p-9 text-[10.5px] text-gray-900 shadow-md">
            <header className="flex items-start justify-between gap-6 border-b-2 border-brand-800 pb-2">
              <div className="flex items-center gap-3"><div className="grid h-9 w-28 place-items-center border border-dashed border-gray-400 text-[10px] text-gray-500">Company logo</div><div><h2 className="text-base font-bold text-brand-800">{title}</h2><p className="text-gray-600">Company name</p></div></div>
              <p className="text-right text-gray-600">Data as of {formatDateTime(presentation.freshness.data_as_of)}</p>
            </header>
            <p className="my-1.5 text-gray-700"><strong>Parameters:</strong> {parametersText}</p>
            <table className="w-full border-collapse">
              <thead><tr className="bg-brand-800 text-white"><th className="px-1.5 py-1 text-left">S.No</th>{columns.map((column) => <th key={column.key} className={`px-1.5 py-1 ${column.align === "right" ? "text-right" : "text-left"}`}>{column.label}{column.format === "duration_minutes" ? " (h:mm)" : ""}</th>)}</tr></thead>
              <tbody>
                {lns.map((line, lineIndex) => {
                  if (line.kind === "group") return <tr key={lineIndex} className="bg-brand-100 font-semibold"><td colSpan={colSpan} className="px-1.5 py-1">{line.label} ({line.records} records){line.continued ? " (continued)" : ""}</td></tr>;
                  if (line.kind === "subtotal") return <tr key={lineIndex} className="bg-gray-100 font-semibold"><td colSpan={colSpan} className="px-1.5 py-1">Subtotal, {line.group.label}: {breakdown(line.group.by_group, labels)}</td></tr>;
                  if (line.kind === "total") return <tr key={lineIndex} className="border-t-2 border-brand-800 bg-brand-100 font-bold"><td colSpan={colSpan} className="px-1.5 py-1">Grand total, all {presentation.totals.records} records: {totalBreakdown}</td></tr>;
                  return <tr key={lineIndex} className="border-b border-gray-200"><td className="px-1.5 py-0.5">{line.serial}</td>{columns.map((column) => <td key={column.key} className={`whitespace-nowrap px-1.5 py-0.5 ${column.align === "right" ? "text-right tabular-nums" : ""}`}>{renderCell(column, line.row[column.key], presentation)}</td>)}</tr>;
                })}
              </tbody>
            </table>
            <footer className="mt-auto flex justify-between border-t border-gray-300 pt-1 text-[9.5px] text-gray-600"><span>Confidential: contains employee attendance data</span><span>Layout preview, page {pageIndex + 1} of {pages.length}</span></footer>
          </article>
        ))}
      </div>
    </div>
  );
}
