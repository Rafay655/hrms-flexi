import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Insight360Preview } from "@/types/insight360";

function formatCell(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return new Intl.NumberFormat().format(value);
  return String(value);
}

function CellValue({ value }: { value: unknown }) {
  const text = formatCell(value);
  if (text.length <= 80) return text;
  return (
    <details className="w-64">
      <summary className="cursor-pointer font-medium text-brand-800">{text.slice(0, 24)}…</summary>
      <p className="mt-1">{text}</p>
    </details>
  );
}

function formatColumn(column: string): string {
  return column
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function ReportResultTable({ preview, onPage, hidden, onHiddenChange, disabled = false }: {
  preview: Insight360Preview;
  hidden: string[];
  onHiddenChange: (columns: string[]) => void;
  onPage: (page: number) => void;
  disabled?: boolean;
}) {
  const columns = preview.columns.filter((column) => !hidden.includes(column));
  const viewport = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const container = viewport.current;
    if (!container) return;
    const measure = () => setWide(container.scrollWidth > container.clientWidth + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    if (container.firstElementChild) observer.observe(container.firstElementChild);
    return () => observer.disconnect();
  }, []);

  return (
    <section aria-labelledby="preview-results" className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-3 py-2">
        <div><h2 id="preview-results" className="font-semibold text-brand-900">Report results</h2><p className="mt-1 text-sm text-gray-600">{preview.meta.total} result{preview.meta.total === 1 ? "" : "s"}</p></div>
        <p className="text-xs font-medium text-gray-500">Updated {new Date(preview.run.data_as_of).toLocaleString()}</p>
      </div>
      <details className="border-b border-gray-200 px-3 text-sm">
        <summary className="cursor-pointer py-2 font-semibold text-brand-800">
          Columns ({columns.length} of {preview.columns.length})
          {wide && <span className="ml-3 font-normal text-gray-600">Scroll sideways for more columns →</span>}
        </summary>
        <div className="grid gap-2 pb-3 sm:grid-cols-3 lg:grid-cols-4">
          {preview.columns.map((column) => (
            <label key={column} className="flex items-center gap-2">
              <input type="checkbox" checked={columns.includes(column)}
                disabled={columns.length === 1 && columns.includes(column)}
                onChange={(event) => onHiddenChange(event.target.checked
                  ? hidden.filter((key) => key !== column) : [...hidden, column])} />
              {formatColumn(column)}
            </label>
          ))}
          <button type="button" onClick={() => onHiddenChange([])} className="text-left font-semibold text-brand-800">Show all</button>
        </div>
      </details>
      <div ref={viewport} role="region" aria-label="Report data" tabIndex={wide ? 0 : undefined}
        className="isolate max-h-[65vh] overflow-auto focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-700">
        <table className="w-full border-separate border-spacing-0 text-left text-sm">
          <caption className="sr-only">Insight360 report results</caption>
          <thead className="text-white">
            <tr>{columns.map((column) => (
              <th key={column} scope="col" className="sticky top-0 z-10 whitespace-nowrap bg-brand-800 px-3 py-2 font-semibold first:left-0 first:z-20">
                {formatColumn(column)}
              </th>
            ))}</tr>
          </thead>
          <tbody>
            {preview.rows.map((row, index) => (
              <tr key={preview.meta.current_page + "-" + index} className="group">
                {columns.map((column) => (
                  <td key={column} className="min-w-24 max-w-80 border-b border-gray-100 bg-white px-3 py-2 text-gray-800 tabular-nums [overflow-wrap:anywhere] first:sticky first:left-0 first:z-[1] first:border-r first:font-medium group-hover:bg-brand-100">
                    <CellValue value={row[column]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {preview.rows.length === 0 && <p className="p-10 text-center text-sm text-gray-600">No rows match the current filters.</p>}
      <div className="flex items-center justify-between border-t border-gray-200 px-5 py-4">
        <p className="text-sm text-gray-600">Page {preview.meta.current_page} of {Math.max(preview.meta.last_page, 1)}</p>
        <div className="flex gap-2">
          <button type="button" disabled={disabled || preview.meta.current_page <= 1} onClick={() => onPage(preview.meta.current_page - 1)} aria-label="Previous result page" className="transition-colors flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-gray-300 text-gray-700 hover:bg-brand-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft aria-hidden="true" className="h-5 w-5" /></button>
          <button type="button" disabled={disabled || preview.meta.current_page >= preview.meta.last_page} onClick={() => onPage(preview.meta.current_page + 1)} aria-label="Next result page" className="transition-colors flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-gray-300 text-gray-700 hover:bg-brand-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 disabled:cursor-not-allowed disabled:opacity-40"><ChevronRight aria-hidden="true" className="h-5 w-5" /></button>
        </div>
      </div>
    </section>
  );
}
