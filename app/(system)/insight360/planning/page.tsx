"use client";

import { useQuery } from "@tanstack/react-query";
import { CircleAlert, Info, Users } from "lucide-react";
import { useAppSelector } from "@/store/hooks";
import { insight360Service } from "@/services/insight360";
import type { Insight360PlanningCell } from "@/types/insight360";
import { ErrorPanel, LoadingPanel } from "../_components/Insight360Ui";

const STATE_TEXT: Record<string, string> = {
  calculated: "Calculated",
  reconstructed: "Reconstructed",
  unavailable: "Unavailable",
  not_calculated: "Not calculated yet",
};

function monthLabel(month: string): string {
  return new Intl.DateTimeFormat("en-PK", { month: "short", year: "numeric" }).format(new Date(`${month}-01T00:00:00`));
}

function Cell({ cell }: { cell: Insight360PlanningCell }) {
  return (
    <td className="px-3 py-2 text-right tabular-nums">
      {cell.value === null ? <span className="text-gray-500">Unavailable</span> : cell.value}
      <span className="block text-xs text-gray-500">{STATE_TEXT[cell.state] ?? cell.state}</span>
    </td>
  );
}

export default function Insight360PlanningPage() {
  const allowed = useAppSelector((state) => state.auth.permissions).includes("insight360.predictive.view");
  const plan = useQuery({ queryKey: ["insight360", "workforce-planning"], queryFn: insight360Service.workforcePlanning, enabled: allowed });

  if (!allowed) return <div className="min-h-[60vh] bg-brand-100 p-4 sm:p-6"><ErrorPanel message="Workforce planning is available to HR managers and administrators." /></div>;
  if (plan.isLoading) return <div className="min-h-[60vh] bg-brand-100 p-4 sm:p-6"><LoadingPanel label="Loading workforce planning" /></div>;
  if (plan.error || !plan.data) return <div className="min-h-[60vh] bg-brand-100 p-4 sm:p-6"><ErrorPanel message="Workforce planning could not be loaded. Try again, or ask an administrator if it continues." /></div>;

  const d = plan.data;
  const cards: Array<[string, number, string]> = [
    ["Active workforce", d.current.active_workforce, "Active, probation and notice period"],
    ["On probation", d.current.probationary, "Currently in probation"],
    ["In notice period", d.current.in_notice_period, "Already leaving"],
    [`Leaving in ${d.upcoming_departures.window_days} days`, d.upcoming_departures.recorded_exits, "Recorded exits with a last working day in the window"],
  ];

  return (
    <div className="min-h-full space-y-6 bg-white p-4 sm:p-6">
      <header className="border-b border-gray-200 pb-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-brand-700"><Users aria-hidden="true" className="h-4 w-4" />Insight360</div>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-brand-900">Workforce Planning</h1>
        <p className="mt-2 max-w-2xl text-sm text-gray-600">Where headcount stands today, who is expected to leave, and a 90-day outlook. As of {d.as_of}.</p>
      </header>

      <section aria-label="Headcount today" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([title, value, hint]) => (
          <article key={title} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-600">{title}</p>
            <p className="mt-2 text-3xl font-semibold text-brand-900">{value}</p>
            <p className="mt-1 text-xs text-gray-600">{hint}</p>
          </article>
        ))}
      </section>

      <section aria-labelledby="history-heading">
        <h2 id="history-heading" className="text-lg font-bold text-brand-900">Last six months</h2>
        <div role="region" aria-label="Workforce history" tabIndex={0} className="mt-3 overflow-x-auto rounded-xl border border-gray-200 focus-visible:outline-2 focus-visible:outline-brand-700">
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Monthly active workforce, joiners, leavers and net change</caption>
            <thead className="bg-brand-100 text-xs uppercase tracking-wide text-gray-600">
              <tr><th scope="col" className="px-3 py-2">Month</th><th scope="col" className="px-3 py-2 text-right">Active workforce</th><th scope="col" className="px-3 py-2 text-right">Joiners</th><th scope="col" className="px-3 py-2 text-right">Leavers</th><th scope="col" className="px-3 py-2 text-right">Net change</th></tr>
            </thead>
            <tbody>
              {d.history.map((row) => (
                <tr key={row.month} className="border-t border-gray-200">
                  <th scope="row" className="px-3 py-2 font-medium text-brand-900">{monthLabel(row.month)}</th>
                  <Cell cell={row.active_workforce} /><Cell cell={row.joiners} /><Cell cell={row.leavers} />
                  <td className="px-3 py-2 text-right tabular-nums">{row.net_change === null ? <span className="text-gray-500">Unavailable</span> : `${row.net_change > 0 ? "+" : ""}${row.net_change}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-gray-600">&quot;Reconstructed&quot; months are worked out from joining dates and recorded exits. &quot;Unavailable&quot; means it could not be established, and is never shown as zero.</p>
      </section>

      <section aria-labelledby="forecast-heading" className="rounded-xl border border-gray-200 bg-brand-100 p-4">
        <h2 id="forecast-heading" className="text-lg font-bold text-brand-900">{d.forecast?.horizon_days ?? 90}-day outlook</h2>
        {d.forecast ? (
          <div className="mt-2 space-y-2 text-sm text-gray-800">
            <p>From {d.forecast.headcount_at_forecast} people on {d.forecast.as_of_date}, about <strong>{d.forecast.expected_exits}</strong> may leave, leaving roughly <strong>{d.forecast.projected_headcount}</strong>. Confidence: {d.forecast.confidence}.</p>
            <p className="flex items-start gap-2 text-xs text-gray-700"><Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />{d.forecast.method}</p>
          </div>
        ) : (
          <p className="mt-2 flex items-start gap-2 text-sm text-gray-700"><CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />No outlook has been calculated yet. Ask an administrator to refresh the predictive scores.</p>
        )}
      </section>

      <ul className="space-y-1 text-xs text-gray-600">{d.notes.map((note) => <li key={note}>{note}</li>)}</ul>
    </div>
  );
}
