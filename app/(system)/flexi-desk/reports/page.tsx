"use client";

/**
 * FlexiDesk reports (flexidesk.report.view). Pick a report, set a window (default: the last 30 days, at most 12 months),
 * read it, and export it. The export button downloads exactly what is on screen — the same report, the same window, produced
 * by the same server call — and needs the export permission on top of the view permission. Resolver figures are operational,
 * not a personnel assessment, and small samples are not shown.
 */

import React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { flexiDeskKeys, flexiDeskService } from "@/services/flexi-desk.service";
import { REPORT_CATALOGUE, defaultReportWindow, parseApiError, reportWindowError } from "@/lib/flexi-desk";
import { EscalationView, HeatmapView, ReopenedView, ResolutionView, ResolverView, SlaView, VolumeView } from "@/components/flexi-desk/ReportViews";
import { AppLoader } from "@/components/ui/app-loader";
import { Button } from "@/components/ui/button";
import { RefreshCw, Download, ArrowUpRight, ChartNoAxesCombined } from "lucide-react";
import { useModuleScope } from "@/hooks/use-module-visibility";
const fieldInput = "h-9 w-full border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
const primaryButton = "h-9 bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50";
const secondaryButton = "inline-flex h-9 items-center gap-2 border border-border bg-background px-3 text-sm disabled:opacity-50 hover:bg-muted";
import type {
  EscalationRateReport, HeatmapReport, ReopenedRateReport, ResolutionTimeReport, ResolverPerformanceReport, SlaComplianceReport, TicketVolumeReport,
} from "@/types/flexi-desk.types";

const today = () => new Date().toISOString().slice(0, 10);

function ReportBody({ reportKey, from, to }: { reportKey: string; from: string; to: string }) {
  const { scope } = useModuleScope();
  const q = useQuery({
    queryKey: [...flexiDeskKeys.report(reportKey, from, to), scope],
    gcTime: 0,
    queryFn: () => flexiDeskService.getReport<unknown>(reportKey, from || undefined, to || undefined),
    retry: false,
  });

  if (q.isPending) return <AppLoader label="Loading report…" />;
  if (q.isError) return <div role="alert" className="space-y-3 border border-destructive/20 bg-destructive/5 p-4 text-sm"><p className="text-destructive">{parseApiError(q.error)?.message ?? "Could not load this report. Check your report access and try again."}</p><Button variant="outline" onClick={() => void q.refetch()}>Retry</Button></div>;

  switch (reportKey) {
    case "ticket-volume": return <VolumeView data={q.data as TicketVolumeReport} />;
    case "sla-compliance": return <SlaView data={q.data as SlaComplianceReport} />;
    case "escalation-rate": return <EscalationView data={q.data as EscalationRateReport} />;
    case "resolution-time": return <ResolutionView data={q.data as ResolutionTimeReport} />;
    case "reopened-rate": return <ReopenedView data={q.data as ReopenedRateReport} />;
    case "resolver-performance": return <ResolverView data={q.data as ResolverPerformanceReport} />;
    case "open-ticket-heatmap": return <HeatmapView data={q.data as HeatmapReport} />;
    default: return null;
  }
}

export default function ReportsPage() {
  const { scope } = useModuleScope();
  return <Reports key={scope} />;
}

function Reports() {
  const params = useSearchParams();
  const initial = REPORT_CATALOGUE.find((r) => r.key === params.get("report") && !r.href)?.key ?? "ticket-volume";
  const [refresh, setRefresh] = React.useState(0);
  const [reportSearch, setReportSearch] = React.useState("");
  const [reportKey, setReportKey] = React.useState(initial);
  const [window_, setWindow] = React.useState(defaultReportWindow(today()));
  const [applied, setApplied] = React.useState(window_);
  const [exporting, setExporting] = React.useState<"csv" | "pdf" | null>(null);
  const [exportError, setExportError] = React.useState<string | null>(null);

  const problem = reportWindowError(window_.from, window_.to, today());
  const dirty = applied.from !== window_.from || applied.to !== window_.to;
  const windowless = reportKey === "open-ticket-heatmap";
  const exportDisabled = exporting !== null || (!windowless && (!!problem || dirty));
  const current = REPORT_CATALOGUE.find((r) => r.key === reportKey)!;

  const download = async (format: "csv" | "pdf") => {
    setExporting(format);
    setExportError(null);
    try {
      const { blob, filename } = await flexiDeskService.downloadReport(reportKey, format, applied.from || undefined, applied.to || undefined);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      const status = (err as { response?: { status?: number } }).response?.status;
      setExportError(status === 403 ? "You do not have permission to export reports." : "The export did not work. Please try again.");
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-4 py-2 font-sidebar [&_button]:rounded-none [&_input]:rounded-none">
      <header className="flex flex-wrap items-start justify-between gap-3"><div>
        <h1 className="text-2xl font-semibold tracking-tight text-primary">Reports</h1>
        <p className="mt-1 text-sm text-muted-foreground">Ticket and service figures for your organisation. Counts, percentages and averages only.</p>
      </div><Button variant="outline" className="h-8 rounded-none text-sm" disabled={!!exporting} onClick={() => setRefresh(value => value + 1)}><RefreshCw className="size-3.5" />Refresh</Button></header>

      <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label="Reports" className="self-start border border-border bg-background p-2 lg:sticky lg:top-24"><div className="flex items-center gap-2 px-2 py-3 text-sm font-semibold text-primary"><ChartNoAxesCombined className="size-4" />Report library</div><input aria-label="Find a report" value={reportSearch} onChange={event => setReportSearch(event.target.value)} placeholder="Find a report…" className={fieldInput+" mb-2"} /><div className="max-h-80 space-y-1 overflow-y-auto lg:max-h-none">
          {REPORT_CATALOGUE.filter(r => `${r.title} ${r.code}`.toLowerCase().includes(reportSearch.trim().toLowerCase())).map((r) => r.href ? (
            <Link key={r.key} href={r.href} className="flex items-center gap-2 border border-transparent px-3 py-3 text-sm text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
              <span className="text-xs text-muted-foreground">{r.code}</span> {r.title} <ArrowUpRight className="ml-auto size-3.5 shrink-0" />
            </Link>
          ) : (
            <button key={r.key} type="button" disabled={!!exporting} onClick={() => { setReportKey(r.key); setExportError(null); }} aria-current={r.key === reportKey ? "page" : undefined}
              className={`block w-full border px-3 py-3 text-left text-sm disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-ring ${r.key === reportKey ? "border-primary/20 bg-primary/5 font-medium text-primary" : "border-transparent text-muted-foreground hover:bg-muted"}`}>
              <span className="text-xs text-muted-foreground">{r.code}</span> {r.title}
            </button>
          ))}
        </div>{!REPORT_CATALOGUE.some(r => `${r.title} ${r.code}`.toLowerCase().includes(reportSearch.trim().toLowerCase())) && <p className="px-3 py-5 text-xs text-muted-foreground">No matching reports.</p>}</nav>

        <section aria-labelledby="report-title" className="min-w-0 space-y-4">
          <div className="border border-border border-l-2 border-l-brand-500 bg-muted/15 p-4">
            <h2 id="report-title" className="text-lg font-semibold text-primary">{current.title}</h2>
            <p className="text-sm text-muted-foreground">{current.description}</p>
          </div>

          <form onSubmit={(e) => { e.preventDefault(); if (!problem) setApplied(window_); }} className="flex flex-wrap items-end gap-3 border border-border bg-background p-4">
            {windowless ? (
              <p className="text-sm text-muted-foreground">This report shows work that is open right now, so it has no date range.</p>
            ) : (
              <>
                <label className="grid gap-1.5 text-xs font-medium text-foreground">From date<input type="date" value={window_.from} max={today()} onChange={(e) => setWindow({ ...window_, from: e.target.value })} className={fieldInput} /></label>
                <label className="grid gap-1.5 text-xs font-medium text-foreground">To date<input type="date" value={window_.to} max={today()} onChange={(e) => setWindow({ ...window_, to: e.target.value })} className={fieldInput} /></label>
                <button type="submit" disabled={!!problem} className={primaryButton}>Apply</button>
              </>
            )}
            <div className="flex flex-wrap gap-2 xl:ml-auto">
              <button type="button" disabled={exportDisabled} onClick={() => download("csv")} className={secondaryButton}><Download className="size-3.5" />{exporting === "csv" ? "Preparing…" : "Export CSV"}</button>
              <button type="button" disabled={exportDisabled} onClick={() => download("pdf")} className={secondaryButton}><Download className="size-3.5" />{exporting === "pdf" ? "Preparing…" : "Export PDF"}</button>
            </div>
            {!windowless && problem && <p role="alert" className="w-full text-sm text-destructive">{problem}</p>}
          </form>
          {!windowless && !problem && dirty && <p className="text-xs text-muted-foreground">Apply the new dates to update the report. An export always matches what is shown.</p>}
          {exportError && <p role="alert" className="border border-destructive/20 bg-destructive/5 p-2 text-sm text-destructive">{exportError}</p>}

          <ReportBody key={`${reportKey}:${refresh}`} reportKey={reportKey} from={applied.from} to={applied.to} />
        </section>
      </div>
    </div>
  );
}
