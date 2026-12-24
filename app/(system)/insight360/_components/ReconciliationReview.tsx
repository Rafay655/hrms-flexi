import type { Insight360CatalogueWaveReport } from "@/types/insight360";

export function ReconciliationReview({ report }: { report: Insight360CatalogueWaveReport }) {
  const result = report.reconciliation;
  const review = result?.review;
  if (!review || !result) return null;
  const fields = Array.from(new Set([...Object.keys(review.source), ...Object.keys(review.report)]));
  return (
    <div className="my-4 min-w-0 space-y-2 text-sm text-gray-900">
      <p>Contract version {review.version} · Checked {new Date(result.reconciled_at).toLocaleString()}</p>
      {report.formula && <p>{report.formula}</p>}
      {report.caveat && <p className="text-amber-900">{report.caveat}</p>}
      <div role="region" tabIndex={0} aria-label="Compare reconciliation totals"
        className="max-h-72 overflow-auto rounded-lg border border-gray-300 focus-visible:ring-2 focus-visible:ring-brand-700">
        <table className="w-full text-left tabular-nums">
          <caption className="sr-only">Reconciliation totals for {report.name}</caption>
          <thead className="sticky top-0 bg-gray-100">
            <tr><th scope="col" className="p-2">Measure</th><th scope="col" className="p-2 text-right">Source</th><th scope="col" className="p-2 text-right">Report</th></tr>
          </thead>
          <tbody>{fields.map(field => (
            <tr key={field} className="border-t border-gray-200">
              <th scope="row" className="p-2 font-medium first-letter:uppercase">{field.replaceAll("_", " ")}</th>
              <td className="p-2 text-right">{review.source[field] ?? "Missing"}</td>
              <td className="p-2 text-right">{review.report[field] ?? "Missing"}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p>These sums check data transfer. Verify the business calculation separately, especially for rates and percentages.</p>
    </div>
  );
}
