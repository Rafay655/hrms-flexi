import type { Insight360Preview } from "@/types/insight360";
import type { chartSummary } from "./reportSummary";

type Summary = NonNullable<ReturnType<typeof chartSummary>>;
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

export function ReportResultVisualization({ summary, preview }: { summary: Summary; preview: Insight360Preview }) {
  const { bars, title, groups, included } = summary;
  const { current_page, last_page, total } = preview.meta;
  const min = Math.min(0, ...bars.map((bar) => bar.value));
  const max = Math.max(0, ...bars.map((bar) => bar.value));
  const span = max - min || 1;
  const zero = (-min / span) * 100;

  return (
    <section aria-labelledby="visual-summary-title" className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="visual-summary-title" className="text-lg font-semibold text-brand-900">{title}</h2>
        <span className="rounded-md bg-brand-100 px-2 py-1 text-sm font-semibold text-brand-900">
          {last_page > 1 ? `Page ${current_page} of ${last_page} only` : "All results"}
        </span>
      </div>
      <p className="mt-1 text-sm text-gray-600">
        {preview.rows.length} of {total.toLocaleString()} records
        {included < preview.rows.length && ` · ${preview.rows.length - included} without a value excluded`}
        {groups > bars.length && ` · Top ${bars.length} of ${groups} groups`}
        {last_page > 1 && " · Change pages in Table to update this chart."}
      </p>
      <ol className="mt-3 divide-y divide-gray-100 text-sm text-gray-900">
        {bars.map(({ label, value }) => (
          <li key={label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[30%_1fr_minmax(6rem,auto)]">
            <span className="font-medium [overflow-wrap:anywhere]">{label}</span>
            <div aria-hidden="true" className="relative col-span-2 row-start-2 h-3 rounded-sm bg-gray-100 sm:col-span-1 sm:col-start-2 sm:row-start-1">
              <div className={`absolute h-full rounded-sm ${value < 0 ? "bg-amber-700" : "bg-brand-800"}`}
                style={{ left: `${zero + Math.min(0, value) / span * 100}%`, width: `${Math.abs(value) / span * 100}%` }} />
              {min < 0 && <span className="absolute -top-1 h-5 w-px bg-gray-500" style={{ left: `${zero}%` }} />}
            </div>
            <span className="text-right font-semibold tabular-nums">{number.format(value)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
