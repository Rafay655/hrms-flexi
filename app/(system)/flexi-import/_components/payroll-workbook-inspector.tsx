"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { parseApiError } from "@/lib/api-error";

type Head = { id: number; code: string; name: string; type: string };
type Suggestion = {
  action: "control" | "ignore" | "review_subtotal" | "use_existing" | "choose";
  field?: string;
  pay_head_id?: number;
  candidates?: Head[];
};
type Inspection = {
  sheets: string[];
  headers: Record<string, string>;
  mapping_suggestions: Record<string, Suggestion>;
  can_create_pay_head: boolean;
};

const controls: Record<string, string> = {
  employee_code: "Employee Code",
  last_working_day: "Last Working Day",
  source_net_pay: "Payroll Net Pay",
  actual_paid_amount: "Actual Paid Amount",
};

export function PayrollWorkbookInspector({ fields }: { fields: { key: string; label: string }[] }) {
  const [file, setFile] = useState<File>();
  const [sheet, setSheet] = useState("");
  const [headerRow, setHeaderRow] = useState("1");
  const [sheets, setSheets] = useState<string[]>([]);
  const [report, setReport] = useState<Inspection>();
  const inspection = useMutation({
    mutationFn: async ({ source, selected, row }: { source: File; selected?: string; row?: string }) => {
      const form = new FormData();
      form.append("file", source);
      if (selected && row) {
        form.append("sheet", selected);
        form.append("header_row", row);
      }
      const response = await api.post<{ data: Inspection }>("/flexi-import/payroll/workbook", form);
      return response.data.data;
    },
    onSuccess: (result, request) => {
      setSheets(result.sheets);
      if (request.selected) {
        setReport(result);
      } else {
        setSheet(result.sheets.includes("Compiled Payrolls") ? "Compiled Payrolls" : (result.sheets[0] ?? ""));
        setHeaderRow(result.sheets.includes("Compiled Payrolls") ? "2" : "1");
      }
    },
  });
  const pending = inspection.isPending;
  const rowNumber = Number(headerRow);

  return (
    <details className="border border-gray-200 bg-white p-4">
      <summary className="cursor-pointer font-medium text-brand-900">Inspect an existing payroll workbook</summary>
      <p className="my-3 text-sm text-gray-600">Select the Finance-approved worksheet. Use the suggestions to populate your saved template before uploading it for review.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">
          Source payroll workbook
          <input type="file" accept=".xlsx" disabled={pending} onChange={(event) => {
            const source = event.currentTarget.files?.[0];
            setFile(source);
            setSheet("");
            setSheets([]);
            setReport(undefined);
            inspection.reset();
            if (source) inspection.mutate({ source });
          }} />
        </label>
        {sheets.length > 0 && <>
          <label className="grid gap-1 text-sm">
            Worksheet
            <select className="border p-2" value={sheet} disabled={pending} onChange={(event) => {
              setSheet(event.target.value);
              setReport(undefined);
            }}>
              {sheets.map((name) => <option key={name}>{name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Header row
            <input className="w-24 border p-2" type="number" min={1} max={100} value={headerRow} disabled={pending}
              onChange={(event) => { setHeaderRow(event.target.value); setReport(undefined); }} />
          </label>
          <Button variant="outline" disabled={pending || !file || !sheet || !Number.isInteger(rowNumber) || rowNumber < 1 || rowNumber > 100}
            onClick={() => { if (file) inspection.mutate({ source: file, selected: sheet, row: headerRow }); }}>
            Inspect columns
          </Button>
        </>}
      </div>
      {pending && <p role="status" className="mt-3 text-sm">Reading workbook…</p>}
      {inspection.error && <p role="alert" className="mt-3 text-sm text-rose-700">{parseApiError(inspection.error).message}</p>}
      {report && <div className="mt-4 max-h-96 overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-gray-50"><tr><th className="p-2">Column</th><th className="p-2">Workbook header</th><th className="p-2">Template mapping</th></tr></thead>
          <tbody>{Object.entries(report.headers).map(([column, header]) => {
            const suggestion = report.mapping_suggestions[column];
            const field = fields.find(({ key }) => key === (suggestion?.pay_head_id ? `pay_head_${suggestion.pay_head_id}` : suggestion?.field));
            return <tr key={column} className="border-t">
              <td className="p-2">{column}</td><td className="p-2">{header}</td>
              <td className="p-2">{suggestion?.action === "ignore" ? "Exclude from the payroll template"
                : suggestion?.action === "review_subtotal" ? "Confirm subtotal before mapping"
                : suggestion?.action === "control" ? (field?.label ?? controls[suggestion.field ?? ""] ?? "Reconciliation reference")
                : suggestion?.candidates?.length ? suggestion.candidates.map((head) => {
                  const selectedField = fields.find(({ key }) => key === `pay_head_${head.id}`);
                  return `${head.name} (${head.code}, ${head.type})${selectedField ? "" : " · outside this template"}`;
                }).join(" / ")
                : field?.label ?? (report.can_create_pay_head ? "Review PayEdge pay heads or create one in PayEdge" : "Ask a PayEdge administrator to review")}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
    </details>
  );
}
