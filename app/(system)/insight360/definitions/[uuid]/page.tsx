"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, BarChart3, Clock3, Filter, RefreshCw, Table2 } from "lucide-react";
import { insight360Service } from "@/services/insight360";
import { useAppSelector } from "@/store/hooks";
import type { Insight360Filter } from "@/types/insight360";
import { ErrorPanel, LoadingPanel, refreshCadenceLabel, reportDescription, reportDisplayName } from "../../_components/Insight360Ui";
import { filterError } from "../../_components/filterValidation";
import { ReportFilterBar } from "../../_components/ReportFilterBar";
import { ReportResultTable } from "../../_components/ReportResultTable";
import { catalogueFilters, chartSummary, unavailableMetric } from "../../_components/reportSummary";
import { ReportResultVisualization } from "../../_components/ReportResultVisualization";
import { ExternalLinks } from "../../_components/ExternalLinks";
import { ReportDeliveryPanel } from "../../_components/ReportDeliveryPanel";
import { AttendanceRegisterWorkspace } from "../../_components/workspace/AttendanceRegisterWorkspace";
import { ReportMatrixWorkspace } from "../../_components/workspace/ReportMatrixWorkspace";
import { ReportRegisterWorkspace } from "../../_components/workspace/ReportRegisterWorkspace";

function normalizeFilters(filters: Insight360Filter[]): Insight360Filter[] {
  return filters.map((filter) => {
    if (["is_null", "not_null"].includes(filter.operator)) return { field: filter.field, operator: filter.operator };
    if (["in", "not_in", "between"].includes(filter.operator)) return { ...filter, value: String(filter.value ?? "").split(",").map((value) => value.trim()).filter(Boolean) };
    return filter;
  });
}

export default function Insight360DefinitionPage() {
  const { uuid } = useParams<{ uuid: string }>();
  const [filters, setFilters] = useState<Insight360Filter[]>([]);
  const [appliedFilters, setAppliedFilters] = useState<Insight360Filter[]>([]);
  const [hiddenColumns, setHiddenColumns] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [view, setView] = useState<"visual" | "table">("visual");
  const permissions = useAppSelector((state) => state.auth.permissions);
  const canShareExternally = permissions.includes("insight360.share.external");
  const definitionQuery = useQuery({ queryKey: ["insight360", "definition", uuid], queryFn: () => insight360Service.definition(uuid) });
  const definition = definitionQuery.data;
  const fieldsQuery = useQuery({ queryKey: ["insight360", "fields", definition?.primary_provider], queryFn: () => insight360Service.fields(definition!.primary_provider), enabled: Boolean(definition?.primary_provider) });
  const previewQuery = useQuery({
    queryKey: ["insight360", "preview", uuid, page, appliedFilters],
    queryFn: () => insight360Service.preview(uuid, { page, per_page: 25, filters: appliedFilters }),
    enabled: Boolean(definition) && definition?.definition?.presentation !== "attendance_register" && definition?.definition?.presentation !== "register" && definition?.definition?.presentation !== "matrix",
  });
  const preview = previewQuery.data;
  const fields = fieldsQuery.data ?? [];
  const reportFields = definition?.primary_provider === "catalogue_wave"
    ? catalogueFilters(fields, definition.definition?.fields ?? preview?.columns ?? [], definition.report_key)
    : fields;
  const summary = preview ? chartSummary(preview, fields, definition?.report_key) : null;
  const missingMetric = preview && definition ? unavailableMetric(preview, definition.report_key) : undefined;
  const canVisualize = !!summary;
  const effectiveView = view === "visual" && !canVisualize ? "table" : view;
  const hasDraftChanges = useMemo(() => JSON.stringify(normalizeFilters(filters)) !== JSON.stringify(appliedFilters), [filters, appliedFilters]);

  const [attempted, setAttempted] = useState(false);
  const errors = filters.map((filter) => filterError(filter, reportFields));

  function applyFilters() {
    if (errors.some(Boolean)) {
      setAttempted(true);
      document.getElementById("runtime-value-" + errors.findIndex(Boolean))?.focus();
      return;
    }
    setAttempted(false);
    const next = normalizeFilters(filters);
    setAppliedFilters(next);
    setPage(1);
    setFiltersOpen(false);
    if (!hasDraftChanges && page === 1) previewQuery.refetch();
  }

  if (definitionQuery.isLoading) return <div className="min-h-full bg-brand-100 p-6"><LoadingPanel label="Opening report" /></div>;
  if (definitionQuery.error || !definition) return <div className="min-h-full bg-brand-100 p-6"><ErrorPanel message="This report was not found or you do not have access to it." /></div>;

  // Reports that declare a presentation get the reporting workspace; every other report keeps the generic viewer below.
  if (definition.definition?.presentation === "attendance_register") return <AttendanceRegisterWorkspace uuid={uuid} definition={definition} />;
  if (definition.definition?.presentation === "register") return <ReportRegisterWorkspace uuid={uuid} definition={definition} />;
  if (definition.definition?.presentation === "matrix") return <ReportMatrixWorkspace uuid={uuid} definition={definition} />;

  return (
    <div className="min-h-full bg-brand-100 p-2">
      <div className="mx-auto max-w-[1800px] space-y-2">
        <Link href="/insight360/catalogue" className="transition-colors inline-flex min-h-8 items-center gap-2 rounded-xl px-2 text-sm font-semibold text-brand-700 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"><ArrowLeft aria-hidden="true" className="h-4 w-4" /> All reports</Link>

        <header className="rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl"><p className="text-sm font-semibold text-brand-700">{definition.category}</p><h1 className="text-2xl font-semibold tracking-tight text-brand-900">{reportDisplayName(definition.name)}</h1><p className="mt-1 text-sm leading-5 text-gray-600">{reportDescription(definition.name, definition.description)}</p><div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-500"><span className="inline-flex items-center gap-2"><Clock3 aria-hidden="true" className="h-4 w-4" />Updates {refreshCadenceLabel(definition.refresh_tier).toLowerCase()}</span>{preview && <><span>{preview.meta.total.toLocaleString()} result{preview.meta.total === 1 ? "" : "s"}</span><span>Data as of {new Date(preview.run.data_as_of).toLocaleString()}</span></>}</div></div>
            <div className="flex shrink-0 flex-wrap gap-2"><button type="button" onClick={() => setFiltersOpen((open) => !open)} className={`transition-colors inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 ${filtersOpen || filters.length > 0 ? "border-brand-300 bg-brand-100 text-brand-900" : "border-gray-300 bg-white text-brand-800 hover:bg-brand-100"}`}><Filter aria-hidden="true" className="h-4 w-4" />Filters{filters.length > 0 ? ` (${filters.length})` : ""}</button><button type="button" onClick={() => previewQuery.refetch()} disabled={previewQuery.isFetching} className="transition-colors inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-800 px-4 text-sm font-semibold text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 disabled:opacity-60"><RefreshCw aria-hidden="true" className={`h-4 w-4 ${previewQuery.isFetching ? "animate-spin motion-reduce:animate-none" : ""}`} />{previewQuery.isFetching ? "Refreshing…" : "Refresh data"}</button></div>
          </div>
        </header>

        {filtersOpen && (
          <div className="space-y-3">
            <ReportFilterBar fields={reportFields} filters={filters} onChange={setFilters} errors={attempted ? errors : []} disabled={previewQuery.isFetching} title="Choose filters" description="Narrow the report to the records you need, then apply your changes." />
            <div className="flex justify-end gap-2"><button type="button" onClick={() => { setAttempted(false); setFilters(appliedFilters); setFiltersOpen(false); }} className="transition-colors min-h-11 rounded-xl px-4 text-sm font-semibold text-gray-700 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700">Cancel</button><button type="button" onClick={applyFilters} disabled={previewQuery.isFetching} className="transition-colors min-h-11 rounded-xl bg-brand-800 px-5 text-sm font-semibold text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 disabled:opacity-50">Apply filters</button></div>
          </div>
        )}

        {preview && <ReportDeliveryPanel canExport={definition.can_export === true} reportUuid={uuid} filters={appliedFilters} />}

        {canShareExternally && preview && <ExternalLinks key={uuid} uuid={uuid} canExport={definition.can_export === true} />}

        {previewQuery.isLoading ? <LoadingPanel label="Running the latest report" /> : previewQuery.error ? <ErrorPanel message="The report could not run. Check your data access and try again." /> : preview ? (
          <section aria-labelledby="report-output-title" className="space-y-2">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 id="report-output-title" className="text-xl font-semibold text-brand-900">Report output</h2><p className="mt-1 text-sm text-gray-600">Switch between a visual summary and the complete data table.</p></div><div className="inline-flex self-start rounded-xl border border-gray-300 bg-white p-1" role="group" aria-label="Report view"><button type="button" onClick={() => setView("visual")} disabled={!canVisualize} aria-pressed={effectiveView === "visual"} className={`transition-colors inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 disabled:cursor-not-allowed disabled:opacity-40 ${effectiveView === "visual" ? "bg-brand-800 text-white" : "text-gray-700 hover:bg-brand-100"}`}><BarChart3 aria-hidden="true" className="h-4 w-4" />Visual</button><button type="button" onClick={() => setView("table")} aria-pressed={effectiveView === "table"} className={`transition-colors inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 ${effectiveView === "table" ? "bg-brand-800 text-white" : "text-gray-700 hover:bg-brand-100"}`}><Table2 aria-hidden="true" className="h-4 w-4" />Table</button></div></div>
            {missingMetric && (
              <p role="status" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-950">
                {missingMetric} is unavailable for this page. The table shows the recorded values.
              </p>
            )}
            {effectiveView === "visual" && summary ? <ReportResultVisualization summary={summary} preview={preview} /> : <ReportResultTable hidden={hiddenColumns} onHiddenChange={setHiddenColumns} preview={preview} onPage={setPage} disabled={previewQuery.isFetching} />}
          </section>
        ) : null}
      </div>
    </div>
  );
}
