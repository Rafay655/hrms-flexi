'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ReportSurface,ReportFilterPanel } from '@/components/ams/ReportSurface';
import SearchableSelect from '@/components/ui/searchable-select';
import { AppLoader } from '@/components/ui/app-loader';
import { Modal } from '../../../connect-central/access/permissions/permission-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { amsService } from '@/services/ams.service';
import { designationService } from '@/services/designation.service';
import { FORMAT_LABEL, REGISTER_REPORTS, cleanParams, type ReportFormat } from '@/lib/ams-reports';

type ApiError = { response?: { data?: { message?: string; errors?: Record<string, string[]> } } };
const apiMessage = (e: ApiError, fallback: string) => e?.response?.data?.errors ? Object.values(e.response.data.errors).flat().join(' ') : (e?.response?.data?.message ?? fallback);

export default function AmsRegisterReportPage() {
  const { slug } = useParams<{ slug: string }>();
  const def = REGISTER_REPORTS.find((r) => r.slug === slug);
  const [downloadError,setDownloadError]=useState('');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [applied, setApplied] = useState<Record<string, string>>({});

  const report = useQuery({
    queryKey: ['ams', 'reports', slug, applied],
    queryFn: () => amsService.getRegisterReport(slug, applied),
    enabled: !!def,
    retry: false,
  });

  // Pickers for the category and vendor filters (names for people, UUIDs for the API).
  const needs = (t: string) => !!def?.filters.some((f) => f.type === t);
  const categories = useQuery({ queryKey: ['ams', 'categories', 'report-filter'], queryFn: () => amsService.getCategories({ all: true }), enabled: needs('category') });
  const vendors = useQuery({ queryKey: ['ams', 'vendors', 'report-filter'], queryFn: () => amsService.getVendors({ all: true }), enabled: needs('vendor') });
  const placement = useQuery({ queryKey: ['ams', 'placement-options'], queryFn: () => amsService.getPlacementOptions(), enabled: needs('department') || needs('branch') || needs('location') });
  const designations = useQuery({ queryKey: ['flexi-meta', 'designations', 'report-filter'], queryFn: () => designationService.getAll({ per_page: 100 }), enabled: needs('designation') });
  const optionsFor = (t: string, own?: { value: string; label: string }[]) =>
    t === 'department' ? (placement.data?.departments ?? []).map((d) => ({ value: String(d.id), label: d.name }))
      : t === 'designation' ? (designations.data?.data ?? []).map((d) => ({ value: String(d.id), label: d.title }))
        : t === 'branch' || t === 'location' ? (placement.data?.branches ?? []).map((b) => ({ value: b.uuid, label: b.name }))
    : t === 'category' ? (categories.data?.data ?? []).map((c) => ({ value: c.uuid, label: c.name }))
      : t === 'vendor' ? (vendors.data?.data ?? []).map((v) => ({ value: v.uuid, label: v.name }))
        : own;

  const download = useMutation({
    mutationFn: (format: ReportFormat) => amsService.downloadRegisterReport(slug, format, applied),
    onError: async (e: ApiError & { response?: { data?: Blob } }) => {
      // A blob error body is still JSON from the API; read it so the user sees why (e.g. "too many rows, narrow your filters").
      const blob = e?.response?.data;
      if (blob instanceof Blob) {
        try { setDownloadError(JSON.parse(await blob.text()).message ?? 'Download failed.'); return; } catch { /* fall through */ }
      }
      setDownloadError(apiMessage(e, 'Download failed.'));
    },
  });

  if (!def) {
    return <div className="p-6"><p className="text-muted-foreground">Unknown report.</p><Link className="text-blue-700 underline" href="/ams/reports">Back to reports</Link></div>;
  }

  const data = report.data;
  const columns = data ? Object.entries(data.columns) : [];

  return (
    <ReportSurface>
      <Card className="mt-2">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
          <div>
            <CardTitle className="text-2xl">{def.title}</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">{def.description}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(['csv', 'xlsx', 'pdf'] as ReportFormat[]).map((f) => (
              <Button key={f} variant="outline" disabled={download.isPending || report.isLoading || report.isError || !report.data} onClick={() => {if(!download.isPending)download.mutate(f);}} data-testid={`download-${f}`}>
                {FORMAT_LABEL[f]}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="grid gap-4">
          {def.filters.length > 0 && (
            <ReportFilterPanel><form className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" onSubmit={(e) => { e.preventDefault(); setApplied(cleanParams(draft)); }}>
              {def.filters.map((f) => (
                <div key={f.key} className="grid gap-1">
                  <Label htmlFor={`f-${f.key}`} className="text-xs text-muted-foreground">{f.label}</Label>
                  {['select', 'category', 'vendor', 'location', 'department', 'designation', 'branch'].includes(f.type) ? (
                    <SearchableSelect id={`f-${f.key}`} aria-label={f.label} widthClass="w-full" value={draft[f.key]??''} allValue="" allLabel="Any" options={optionsFor(f.type,f.options)??[]} onChange={value=>setDraft({...draft,[f.key]:value})}/>
                  ) : (
                    <Input id={`f-${f.key}`} type={f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : 'text'} placeholder={f.placeholder} value={draft[f.key] ?? ''} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} className="w-full" />
                  )}
                </div>
              ))}
              <Button type="submit" className="h-9 bg-primary text-primary-foreground hover:bg-primary/90">Apply filters</Button>
              <Button type="button" variant="ghost" onClick={() => { setDraft({}); setApplied({}); }}>Clear</Button>
            </form></ReportFilterPanel>
          )}

          {report.isLoading && <div className="p-8"><AppLoader label="Loading report…"/></div>}
          {report.isError && <p className="p-6 text-sm text-destructive" role="alert">{apiMessage(report.error as ApiError, 'Could not load this report.')} <button className="underline" onClick={()=>report.refetch()}>Try again</button></p>}

          {data && (
            <>
              <p className="px-4 py-3 text-xs text-muted-foreground" data-testid="report-summary">
                {data.total_rows} row{data.total_rows === 1 ? '' : 's'}
                {data.preview_truncated && ` — showing the first ${data.rows.length}; downloads contain every row`}
              </p>
              {data.truncated && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">This report is larger than the export limit. Narrow it with filters before downloading.</p>}
              <div className="h-[clamp(320px,65vh,720px)] overflow-auto border-t border-border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">{columns.map(([k, label]) => <th key={k} className="py-2 pr-4 font-medium whitespace-nowrap">{label}</th>)}</tr>
                  </thead>
                  <tbody>
                    {data.rows.length === 0 ? (
                      <tr><td colSpan={Math.max(columns.length, 1)} className="py-10 text-center text-muted-foreground">No rows match these filters.</td></tr>
                    ) : data.rows.map((row, i) => (
                      <tr key={i} className="border-b border-gray-100">{columns.map(([k]) => <td key={k} className="py-2 pr-4 align-top">{row[k] ?? '—'}</td>)}</tr>
                    ))}
                    {data.totals && (
                      <tr className="font-semibold bg-gray-50" data-testid="report-totals">
                        {columns.map(([k], i) => <td key={k} className="py-2 pr-4">{i === 0 ? 'TOTAL' : (data.totals?.[k] ?? '')}</td>)}
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
      {downloadError&&<Modal title="Export failed" description={downloadError} onClose={()=>setDownloadError('')} footer={<Button onClick={()=>setDownloadError('')}>Done</Button>}><p className="bg-destructive/5 p-4 text-sm text-destructive">Review the message and retry with the appropriate filters.</p></Modal>}
    </ReportSurface>
  );
}
