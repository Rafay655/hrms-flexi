"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ShieldCheck } from "lucide-react";
import { useAppSelector } from "@/store/hooks";
import { insight360Service } from "@/services/insight360";
import type { Insight360AccessCategory, Insight360AccessEvent } from "@/types/insight360";
import { ErrorPanel, LoadingPanel } from "../_components/Insight360Ui";

const EVENT_LABELS: Record<Insight360AccessEvent["event"], string> = {
  report_run: "Ran a report",
  export_requested: "Requested an export",
  export_downloaded: "Downloaded an export",
  report_shared: "Shared a report",
  share_revoked: "Removed a share",
  public_link_viewed: "Public link opened",
  public_link_downloaded: "Public link downloaded",
  schedule_run: "Scheduled report ran",
};

const CATEGORY_OPTIONS: Array<{ value: "" | Insight360AccessCategory; label: string }> = [
  { value: "", label: "All activity" },
  { value: "run", label: "Report runs" },
  { value: "export", label: "Exports" },
  { value: "share", label: "Sharing" },
  { value: "schedule", label: "Scheduled runs" },
];

function when(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-PK", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

export default function Insight360AccessLogPage() {
  const permissions = useAppSelector((state) => state.auth.permissions);
  const allowed = permissions.includes("insight360.audit.view");
  const [category, setCategory] = useState<"" | Insight360AccessCategory>("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  const log = useQuery({
    queryKey: ["insight360", "access-log", category, from, to, page],
    queryFn: () => insight360Service.accessEvents({ category: category || undefined, from: from || undefined, to: to || undefined, page }),
    enabled: allowed,
  });

  if (!allowed) return <div className="min-h-[60vh] bg-brand-100 p-4 sm:p-6"><ErrorPanel message="The report access log is available to HR managers and administrators." /></div>;

  const items = log.data?.items ?? [];
  const meta = log.data?.meta;
  const fieldClass = "min-h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm text-brand-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600";

  return (
    <div className="min-h-full space-y-5 bg-white p-4 sm:p-6">
      <header className="border-b border-gray-200 pb-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-brand-700"><ShieldCheck aria-hidden="true" className="h-4 w-4" />Insight360</div>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-brand-900">Report Access Log</h1>
        <p className="mt-2 max-w-2xl text-sm text-gray-600">Who ran, exported, shared or scheduled reports in your company, and when. Dashboard views are not recorded. A public link is shown under the person who created it.</p>
      </header>

      <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => event.preventDefault()} aria-label="Filter access log">
        <label className="flex flex-col gap-1 text-xs font-semibold text-gray-700">Activity
          <select className={fieldClass} value={category} onChange={(event) => { setCategory(event.target.value as "" | Insight360AccessCategory); setPage(1); }}>
            {CATEGORY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-gray-700">From
          <input type="date" className={fieldClass} value={from} max={to || undefined} onChange={(event) => { setFrom(event.target.value); setPage(1); }} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-gray-700">To
          <input type="date" className={fieldClass} value={to} min={from || undefined} onChange={(event) => { setTo(event.target.value); setPage(1); }} />
        </label>
        {(category || from || to) && <button type="button" className="min-h-11 cursor-pointer rounded-lg border border-brand-600 bg-white px-3 text-sm font-semibold text-brand-700 hover:bg-brand-100" onClick={() => { setCategory(""); setFrom(""); setTo(""); setPage(1); }}>Clear filters</button>}
      </form>

      {log.isLoading ? <LoadingPanel label="Loading access log" /> : log.error ? <ErrorPanel message="The access log could not be loaded. Try again, or ask an administrator if the problem continues." /> : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-brand-100 p-8 text-center text-sm text-gray-700">No report activity matches these filters yet.</div>
      ) : (
        <div role="region" aria-label="Report access events" tabIndex={0} className="overflow-x-auto rounded-xl border border-gray-200 focus-visible:outline-2 focus-visible:outline-brand-700">
          <table className="w-full min-w-[720px] text-left text-sm">
            <caption className="sr-only">Report access events, newest first</caption>
            <thead className="bg-brand-100 text-xs uppercase tracking-wide text-gray-600">
              <tr><th scope="col" className="px-3 py-2">When</th><th scope="col" className="px-3 py-2">Who</th><th scope="col" className="px-3 py-2">Activity</th><th scope="col" className="px-3 py-2">Report</th><th scope="col" className="px-3 py-2 text-right">Rows</th></tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.uuid} className="border-t border-gray-200">
                  <td className="whitespace-nowrap px-3 py-2 text-gray-700">{when(item.occurred_at)}</td>
                  <td className="px-3 py-2 font-medium text-brand-900">{item.actor.name ?? `User ${item.actor.id}`}{item.via === "public_link" && <span className="ml-2 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">Public link</span>}</td>
                  <td className="px-3 py-2 text-gray-800">{EVENT_LABELS[item.event] ?? item.event}{item.file_name && <span className="block text-xs text-gray-500">{item.file_name}</span>}</td>
                  <td className="px-3 py-2 text-gray-800">{item.report ?? <span className="text-gray-500">Removed or unavailable</span>}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-gray-800">{item.record_count ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {meta && meta.last_page > 1 && (
        <nav className="flex items-center justify-between gap-3 text-sm text-gray-700" aria-label="Access log pages">
          <span>Page {meta.current_page} of {meta.last_page} ({meta.total} events)</span>
          <span className="flex gap-2">
            <button type="button" disabled={meta.current_page <= 1} onClick={() => setPage((p) => p - 1)} className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg border border-gray-300 px-3 font-semibold hover:bg-brand-100 disabled:cursor-not-allowed disabled:opacity-50"><ChevronLeft aria-hidden="true" className="h-4 w-4" />Previous</button>
            <button type="button" disabled={meta.current_page >= meta.last_page} onClick={() => setPage((p) => p + 1)} className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg border border-gray-300 px-3 font-semibold hover:bg-brand-100 disabled:cursor-not-allowed disabled:opacity-50">Next<ChevronRight aria-hidden="true" className="h-4 w-4" /></button>
          </span>
        </nav>
      )}
    </div>
  );
}
