"use client";

/**
 * FlexiDesk (system shell) — grievance statistics for HR leadership (flexidesk.report.view).
 *
 * Aggregate only: counts, percentages and averages. The API withholds small counts (fewer than the minimum cell size)
 * and this page shows them as withheld, never as zero, so nothing here can point at an individual. There is no case
 * text, no names and no per-person or per-committee breakdown to show.
 */

import React from "react";
import Link from "next/link";
import { AppLoader } from "@/components/ui/app-loader";
import { Button } from "@/components/ui/button";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { listingButton } from "@/components/shared/listing-ui";
import { useQuery } from "@tanstack/react-query";
import { flexiDeskKeys, flexiDeskService } from "@/services/flexi-desk.service";
import { GRIEVANCE_TYPES, formatReportCell, formatReportMetric, grievanceStatusLabel, grievanceTypeLabel, parseApiError } from "@/lib/flexi-desk";
import type { GrievanceStatus, GrievanceType, ReportCell } from "@/types/flexi-desk.types";

function CellTable({ title, rows, minCell }: { title: string; rows: { label: string; cell: ReportCell | undefined }[]; minCell: number }) {
  return (
    <section className="rounded-lg border border-border bg-background p-5" aria-label={title}>
      <h2 className="mb-2 text-sm font-medium text-primary">{title}</h2>
      <table className="w-full text-sm">
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row" className="py-3 pr-3 text-left font-normal text-foreground/80">{r.label}</th>
              <td className={`py-3 text-right ${r.cell?.suppressed ? "text-muted-foreground" : "text-primary"}`}>{formatReportCell(r.cell, minCell)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function GrievanceReportPage() {
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const params = React.useMemo(() => ({ ...(from ? { from } : {}), ...(to ? { to } : {}) }), [from, to]);

  const report = useQuery({
    queryKey: flexiDeskKeys.grievanceReport(from, to),
    queryFn: () => flexiDeskService.getGrievanceReport(params),
    retry: false,
  });

  const forbidden = (report.error as { response?: { status?: number } } | null)?.response?.status === 403;
  const r = report.data;

  return (
    <div className="space-y-5 py-2 font-sidebar">
      <Link href="/flexi-desk/grievances" className="inline-flex items-center gap-2 text-xs font-medium text-primary hover:underline"><ArrowLeft className="size-3.5"/>Grievances</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-primary">Grievance statistics</h1>
        <p className="mt-1 text-sm text-muted-foreground">Totals and trends only. Small counts are withheld to protect the people involved.</p>
      </div>

      <div className="flex flex-wrap items-end gap-4 rounded-lg border border-border bg-background p-4">
        <div>
          <label htmlFor="rep-from" className="mb-1 block text-xs text-muted-foreground">From</label>
          <input id="rep-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 rounded-none border border-border bg-background px-3 text-xs focus-visible:outline-primary" />
        </div>
        <div>
          <label htmlFor="rep-to" className="mb-1 block text-xs text-muted-foreground">To</label>
          <input id="rep-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 rounded-none border border-border bg-background px-3 text-xs focus-visible:outline-primary" />
        </div>
        <Button variant="outline" className={listingButton} disabled={report.isFetching} onClick={()=>void report.refetch()}><RefreshCw className="size-3.5"/>Refresh</Button>
        <Button variant="ghost" className={listingButton} onClick={()=>{setFrom("");setTo("");}}>Reset dates</Button>
        <p className="w-full text-[11px] text-muted-foreground">Defaults to the last 12 months; at most 24 months.</p>
      </div>

      {forbidden ? (
        <div role="alert" className="rounded-lg border border-border bg-background p-6 text-sm text-muted-foreground">You do not have permission to view grievance statistics.</div>
      ) : report.isError ? (
        <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">{parseApiError(report.error)?.message ?? "Could not load the statistics."}</div>
      ) : report.isPending || !r ? (
        <AppLoader label="Loading grievance statistics…"/>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">{r.window.from} to {r.window.to}</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-primary/10 bg-primary/5 p-5"><div className="text-xs text-muted-foreground">Grievances filed</div><div className="mt-3 text-2xl font-semibold tracking-tight text-primary">{r.total}</div></div>
            <div className="rounded-lg border border-brand-500/30 bg-brand-500/15 p-5"><div className="text-xs text-muted-foreground">Still open</div><div className="mt-3 text-2xl font-semibold tracking-tight text-primary">{formatReportCell(r.open_cases, r.min_cell_size)}</div></div>
            <div className="rounded-lg border border-brand-400/30 bg-brand-400/15 p-5"><div className="text-xs text-muted-foreground">Intake review overdue</div><div className="mt-3 text-2xl font-semibold tracking-tight text-primary">{formatReportCell(r.awaiting_intake_review_overdue, r.min_cell_size)}</div></div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <CellTable title="By stage" minCell={r.min_cell_size} rows={Object.keys(r.by_status).map((k) => ({ label: grievanceStatusLabel(k as GrievanceStatus), cell: r.by_status[k] }))} />
            <CellTable title="By type" minCell={r.min_cell_size} rows={GRIEVANCE_TYPES.map((t) => ({ label: grievanceTypeLabel(t.value as GrievanceType), cell: r.by_type[t.value] }))} />
          </div>

          <CellTable title="Filed per month" minCell={r.min_cell_size} rows={Object.keys(r.by_month).map((k) => ({ label: k, cell: r.by_month[k] }))} />

          <section className="rounded-lg border border-border bg-background p-5" aria-label="Rates">
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-xs text-muted-foreground">Average days from filing to ruling</dt><dd className="text-primary">{formatReportMetric(r.avg_days_filing_to_ruling)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Rulings that were appealed</dt><dd className="text-primary">{formatReportMetric(r.appeal_rate_percent, "%")}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Filed with confidential handling</dt><dd className="text-primary">{formatReportMetric(r.confidential_handling_percent, "%")}</dd></div>
            </dl>
          </section>

          <p className="text-xs text-muted-foreground">{r.notes}</p>
        </>
      )}
    </div>
  );
}
