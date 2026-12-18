"use client";

/**
 * FlexiDesk reports — the body of each report (Sprint 7). Pure presentation of what the API returned: figures the server
 * withheld arrive as null and are said in words ("Not enough data"), never drawn as zero.
 */

import React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatReportValue, heatLevel } from "@/lib/flexi-desk";
import type {
  EscalationRateReport,
  HeatmapReport,
  ReopenedRateReport,
  ResolutionTimeReport,
  ResolverPerformanceReport,
  SlaComplianceReport,
  SlaTally,
  TicketVolumeReport,
} from "@/types/flexi-desk.types";

export function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex h-full min-h-32 flex-col border border-primary/15 bg-primary p-4 text-primary-foreground">
      <p className="text-xs font-medium text-primary-foreground/80">{label}</p>
      <p className="mt-3 text-2xl font-semibold tabular-nums text-primary-foreground">{value}</p>
      {hint && <p className="mt-auto pt-3 text-xs leading-5 text-primary-foreground/75">{hint}</p>}
    </div>
  );
}

export function DataTable({ caption, headers, rows }: { caption: string; headers: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto border border-border bg-background">
      <table data-table-layout="custom" className="w-full text-left font-sidebar text-[length:var(--data-table-body-size)]">
        <caption className="border-b border-border px-3 py-2 text-left text-sm font-medium text-foreground">{caption}</caption>
        <thead className="bg-muted/40 text-[length:var(--data-table-detail-size)] text-muted-foreground">
          <tr>{headers.map((h) => <th key={h} scope="col" className="border-b border-r border-border px-3 py-3 font-medium last:border-r-0">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={headers.length} className="px-3 py-3 text-muted-foreground">No data in this window.</td></tr>
          ) : (
            rows.map((r, i) => (
              <tr key={i} className="border-t border-border hover:bg-muted/30">{r.map((c, j) => <td key={j} className={`border-b border-r border-border px-3 py-3 last:border-r-0 ${j === 0 ? "text-foreground" : "text-foreground"}`}>{c}</td>)}</tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

const label = (s: string) => s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const pair = (m: Record<string, number>) => Object.entries(m).map(([k, v]) => [label(k), v] as [string, number]);

export function VolumeView({ data }: { data: TicketVolumeReport }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3"><StatCard label="Tickets raised" value={String(data.total)} /></div>
      <section aria-label="Tickets per day" className="border border-border bg-background p-3">
        <h3 className="mb-2 text-sm font-medium text-foreground">Tickets per day</h3>
        {data.by_day.length === 0 ? <p className="text-sm text-muted-foreground">No tickets in this window.</p> : (
          <div className="h-56" role="img" aria-label={`Bar chart of tickets raised per day; ${data.total} in total`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.by_day}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} width={32} tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="count" name="Tickets" fill="var(--color-brand-600)" radius={[3, 3, 0, 0]} /></BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
      <div className="grid gap-4 lg:grid-cols-3">
        <DataTable caption="By status" headers={["Status", "Tickets"]} rows={pair(data.by_status)} />
        <DataTable caption="By priority" headers={["Priority", "Tickets"]} rows={pair(data.by_priority)} />
        <DataTable caption="By category" headers={["Category", "Tickets"]} rows={data.by_category.map((c) => [c.category, c.count])} />
      </div>
    </div>
  );
}

function tallyRow(name: string, t: SlaTally): (string | number)[] {
  return [name, t.with_sla, t.met, t.breached, t.undecided, formatReportValue(t.compliance_percent, "percent")];
}

export function SlaView({ data }: { data: SlaComplianceReport }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard label="Resolution SLA met" value={formatReportValue(data.resolution.compliance_percent, "percent")} hint={`${data.resolution.met} met, ${data.resolution.breached} breached, ${data.resolution.undecided} still running`} />
        <StatCard label="First-response SLA met" value={formatReportValue(data.response.compliance_percent, "percent")} hint={`${data.response.met} met, ${data.response.breached} breached, ${data.response.undecided} still running`} />
      </div>
      <p className="bg-muted/40 text-[length:var(--data-table-detail-size)] text-muted-foreground">Compliance is met ÷ (met + breached). A ticket still inside its deadline is not counted either way.</p>
      <DataTable caption="Resolution SLA by priority" headers={["Priority", "With SLA", "Met", "Breached", "Running", "Compliance"]} rows={Object.entries(data.by_priority).map(([p, t]) => tallyRow(label(p), t))} />
    </div>
  );
}

export function EscalationView({ data }: { data: EscalationRateReport }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Escalation rate" value={formatReportValue(data.escalation_rate_percent, "percent")} hint={`${data.escalated_tickets} of ${data.tickets} tickets`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <DataTable caption="Escalations by trigger" headers={["Trigger", "Escalations"]} rows={pair(data.by_trigger)} />
        <DataTable caption="Highest level reached" headers={["Level", "Tickets"]} rows={Object.entries(data.highest_level).map(([l, n]) => [`Level ${l}`, n])} />
      </div>
    </div>
  );
}

export function ResolutionView({ data }: { data: ResolutionTimeReport }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Average resolution" value={formatReportValue(data.average_hours, "hours")} hint="Time the SLA clock was paused is not counted." />
        <StatCard label="Median resolution" value={formatReportValue(data.median_hours, "hours")} />
        <StatCard label="Tickets resolved" value={String(data.resolved)} />
      </div>
      <DataTable caption="By priority" headers={["Priority", "Resolved", "Average"]} rows={Object.entries(data.by_priority).map(([p, v]) => [label(p), v.resolved, formatReportValue(v.average_hours, "hours")])} />
    </div>
  );
}

export function ReopenedView({ data }: { data: ReopenedRateReport }) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Reopened rate" value={formatReportValue(data.reopened_rate_percent, "percent")} hint={`${data.reopened_tickets} of ${data.resolved_tickets} resolved tickets`} />
        <StatCard label="Reopened more than once" value={String(data.reopened_more_than_once)} />
      </div>
      <p className="bg-muted/40 text-[length:var(--data-table-detail-size)] text-muted-foreground">Counted from each ticket&apos;s status history, so a ticket that was reopened and is being worked again still counts.</p>
    </div>
  );
}

export function ResolverView({ data }: { data: ResolverPerformanceReport }) {
  const rows = data.resolvers.map((r) => ("insufficient_tickets" in r
    ? ["Insufficient tickets", "—", "—", "—", "—", "—"]
    : [r.resolver.name, r.assigned, r.resolved, formatReportValue(r.avg_first_response_hours, "hours"), formatReportValue(r.avg_resolution_hours, "hours"), r.sla_breached]));

  return (
    <div className="space-y-3">
      <p role="note" className="border border-brand-500/40 bg-brand-500/10 p-3 text-sm text-foreground">{data.notes}</p>
      <DataTable caption="Workload and timing per resolver" headers={["Resolver", "Assigned", "Resolved", "Avg first response", "Avg resolution", "SLA breached"]} rows={rows} />
    </div>
  );
}

const HEAT = ["bg-muted/30 text-muted-foreground", "bg-primary/10 text-primary", "bg-primary/20 text-primary", "bg-brand-600 text-primary-foreground", "bg-primary text-primary-foreground"];

export function HeatmapView({ data }: { data: HeatmapReport }) {
  const max = Math.max(0, ...data.cells.map((c) => c.count));
  const priorities = ["low", "normal", "high", "critical"];
  const rowKeys = Array.from(new Set(data.cells.map((c) => `${c.category}|||${c.department}`)));
  const count = (k: string, p: string) => data.cells.find((c) => `${c.category}|||${c.department}` === k && c.priority === p)?.count ?? 0;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3"><StatCard label="Open tickets right now" value={String(data.total_open)} hint="Not limited by the date filter: open work is open work." /></div>
      {rowKeys.length === 0 ? <p className="text-sm text-muted-foreground">Nothing is open.</p> : (
        <div className="overflow-x-auto border border-border bg-background">
          <table className="w-full text-sm">
            <caption className="border-b border-border px-3 py-2 text-left text-sm font-medium text-foreground">Open tickets by category, department and priority</caption>
            <thead className="bg-muted/40 text-[length:var(--data-table-detail-size)] text-muted-foreground"><tr><th scope="col" className="px-3 py-2 text-left font-medium">Category</th><th scope="col" className="px-3 py-2 text-left font-medium">Department</th>{priorities.map((p) => <th key={p} scope="col" className="px-3 py-2 text-center font-medium">{label(p)}</th>)}</tr></thead>
            <tbody>
              {rowKeys.map((k) => {
                const [cat, dept] = k.split("|||");

                return (
                  <tr key={k} className="border-t border-border hover:bg-muted/30">
                    <th scope="row" className="px-3 py-2 text-left font-normal text-foreground">{cat}</th>
                    <td className="px-3 py-2 text-foreground">{dept}</td>
                    {priorities.map((p) => { const n = count(k, p); return <td key={p} className={`px-3 py-2 text-center font-medium ${HEAT[heatLevel(n, max)]}`}>{n}</td>; })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
