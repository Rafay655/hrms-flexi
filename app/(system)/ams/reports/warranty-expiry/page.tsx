'use client';

import { useState } from 'react';
import { ReportSurface,ReportFilterPanel } from '@/components/ams/ReportSurface';
import { useQuery } from '@tanstack/react-query';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CsvDownloadButton, ReportBodyState } from '@/components/ams/ReportParts';
import { amsService } from '@/services/ams.service';
import { formatDate } from '@/lib/ams-format';
import type { AmsCategory } from '@/types/ams.types';

export default function AmsWarrantyExpiryReportPage() {
  const [categoryId, setCategoryId] = useState<string | undefined>(undefined);
  const [daysAhead, setDaysAhead] = useState<number | undefined>(undefined);

  const { data: categories } = useQuery({
    queryKey: ['ams', 'categories', 'all'],
    queryFn: () => amsService.getCategories({ all: true }),
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['ams', 'reports', 'warranty-expiry', categoryId, daysAhead],
    queryFn: () => amsService.getWarrantyExpiryReport(categoryId, daysAhead),
  });

  const rows = data?.rows ?? [];

  return (
    <ReportSurface>
      <Card className="border border-border shadow-none">
        <CardHeader className="border-b">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-2xl font-semibold text-foreground">Warranty Expiry</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">{daysAhead ? `Warranties expiring in the next ${daysAhead} days, soonest first` : 'Every asset with a warranty on file, soonest first'}{!isLoading && !isError && data && ` · ${rows.length} asset${rows.length === 1 ? '' : 's'}`}</p>
            </div>
            <CsvDownloadButton slug="warranty-expiry" categoryId={categoryId} daysAhead={daysAhead} />
          </div>
        </CardHeader>
        <CardContent className="p-6">
          <ReportFilterPanel>
          <div className="flex flex-wrap gap-4">
          <div className="w-48">
            <select aria-label="Expiring within" className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm" value={daysAhead ?? ''} onChange={(e) => setDaysAhead(e.target.value ? Number(e.target.value) : undefined)}>
              <option value="">Any date</option>
              {[30, 60, 90, 180, 365].map((d) => <option key={d} value={d}>Next {d} days</option>)}
            </select>
          </div>
          <div className="max-w-xs">
            <Select
              value={categoryId ?? 'all'}
              onValueChange={(v) => setCategoryId(v === 'all' ? undefined : v)}
            >
              <SelectTrigger className="border-border"><SelectValue placeholder="All categories" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {(categories?.data ?? []).map((c: AmsCategory) => (
                  <SelectItem key={c.uuid} value={c.uuid}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          </div>

          </ReportFilterPanel>
          <div className="border-t border-border overflow-hidden">
            <div className="h-[clamp(320px,65vh,720px)] overflow-auto">
              <table className="w-full">
                <thead className="bg-muted/50 border-b border-border">
                  <tr>
                    <th className="py-3 px-3 text-left text-xs font-semibold text-foreground uppercase tracking-wider w-12">Sr.</th>
                    <th className="py-3 px-6 text-left text-xs font-semibold text-foreground uppercase tracking-wider">Asset Tag</th>
                    <th className="py-3 px-6 text-left text-xs font-semibold text-foreground uppercase tracking-wider">Name</th>
                    <th className="py-3 px-6 text-left text-xs font-semibold text-foreground uppercase tracking-wider">Category</th>
                    <th className="py-3 px-6 text-left text-xs font-semibold text-foreground uppercase tracking-wider">Warranty Expiry</th>
                    <th className="py-3 px-6 text-right text-xs font-semibold text-foreground uppercase tracking-wider">Days Remaining</th>
                  </tr>
                </thead>
                <tbody className="bg-background divide-y divide-gray-100">
                  <ReportBodyState colSpan={6} isLoading={isLoading} isError={isError} isEmpty={rows.length === 0}
                    emptyText={daysAhead ? `No warranties expire in the next ${daysAhead} days.` : 'No warranties on file. Add a warranty expiry date to an asset to track it here.'} onRetry={() => refetch()} />
                  {!isLoading && !isError && (
                    rows.map((row, i) => (
                      <tr key={row.asset_uuid} className="hover:bg-muted/50">
                        <td className="py-4 px-3 text-sm text-muted-foreground tabular-nums" data-testid="serial-no">{i + 1}</td>
                        <td className="py-4 px-6 text-sm font-medium text-foreground">{row.asset_tag}</td>
                        <td className="py-4 px-6 text-sm text-foreground">{row.name}</td>
                        <td className="py-4 px-6 text-sm text-foreground">{row.category_name ?? '—'}</td>
                        <td className="py-4 px-6 text-sm text-foreground">{formatDate(row.warranty_expiry)}</td>
                        <td className={`py-4 px-6 text-sm text-right font-medium ${row.days_remaining < 0 ? 'text-destructive' : row.days_remaining <= 30 ? 'text-amber-700' : 'text-foreground'}`}>
                          {row.days_remaining}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </CardContent>
      </Card>
    </ReportSurface>
  );
}
