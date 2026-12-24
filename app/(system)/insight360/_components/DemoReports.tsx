import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { ReportLoadError } from "./ReportLoadError";

type Sample = {
  key: string;
  name: string;
  category: string;
  dependency: string;
  rows: Record<string, string | number>[];
};

export function DemoReports() {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const query = useQuery({
    queryKey: ["insight360", "demo-reports"],
    queryFn: async () => (await api.get<{ data: Sample[] }>("/insight360/demo-reports")).data.data,
    enabled: open,
    retry: false,
    gcTime: 0,
  });
  const reports = query.data ?? [];
  const active = reports.find(item => item.key === key) ?? reports[0];
  const columns = Object.keys(active?.rows[0] ?? {});

  return (
    <details onToggle={event => setOpen(event.currentTarget.open)} className="min-w-0 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-gray-900">
      <summary className="cursor-pointer font-semibold">QA only &middot; Synthetic previews of blocked reports</summary>
      {query.isLoading && <p role="status">Loading samples...</p>}
      {query.error && <ReportLoadError error={query.error} retry={() => void query.refetch()} />}
      {active && <>
        <label className="mt-4 block font-semibold">Sample report ({reports.length})
          <select className="mt-1 block w-full rounded border bg-white p-2" value={active.key} onChange={event => setKey(event.target.value)}>
            {reports.map(item => <option key={item.key} value={item.key}>{item.category} / {item.name}</option>)}
          </select>
        </label>
        <p className="my-3" role="status">Synthetic data only. {active.dependency}</p>
        <div className="overflow-x-auto rounded border bg-white" tabIndex={0}>
          <table className="w-full whitespace-nowrap text-left">
            <caption className="p-2 text-left font-semibold">{active.name} &middot; QA sample</caption>
            <thead className="bg-brand-100"><tr>{columns.map(column => <th key={column} scope="col" className="p-3">{column}</th>)}</tr></thead>
            <tbody>{active.rows.map((row, index) => <tr key={index} className="border-t">{columns.map(column => <td className="p-3 tabular-nums" key={column}>{row[column]}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </>}
    </details>
  );
}
