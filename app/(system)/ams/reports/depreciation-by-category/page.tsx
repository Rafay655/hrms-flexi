'use client';

import { useState } from 'react';
import { ReportSurface,ReportFilterPanel } from '@/components/ams/ReportSurface';
import { useQuery } from '@tanstack/react-query';
import { CsvDownloadButton, ReportBodyState } from '@/components/ams/ReportParts';
import { formatAmount } from '@/lib/ams-format';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { amsService } from '@/services/ams.service';
import type { AmsCategory } from '@/types/ams.types';

export default function AmsDepreciationByCategoryReportPage() {
  const [categoryId, setCategoryId] = useState<string | undefined>(undefined);

  const { data: categories } = useQuery({
    queryKey: ['ams', 'categories', 'all'],
    queryFn: () => amsService.getCategories({ all: true }),
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['ams', 'reports', 'depreciation-by-category', categoryId],
    queryFn: () => amsService.getDepreciationByCategoryReport(categoryId),
  });

  const rows = data?.rows ?? [];

  return (
    <ReportSurface>
      <Card className="border border-border shadow-none">
        <CardHeader className="border-b">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-2xl font-semibold text-foreground">Depreciation by Category</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">Current book value and accumulated depreciation, grouped by category</p>
            </div>
            <CsvDownloadButton slug="depreciation-by-category" categoryId={categoryId} />
          </div>
        </CardHeader>
        <CardContent className="p-6">
          <ReportFilterPanel>
          <div className="w-full sm:max-w-xs">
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

          </ReportFilterPanel>
          <div className="border-t border-border overflow-hidden">
            <div className="h-[clamp(320px,65vh,720px)] overflow-auto">
              <table className="w-full">
                <thead className="bg-muted/50 border-b border-border">
                  <tr>
                    <th className="py-3 px-6 text-left text-xs font-semibold text-foreground uppercase tracking-wider">Category</th>
                    <th className="py-3 px-6 text-right text-xs font-semibold text-foreground uppercase tracking-wider">Assets</th>
                    <th className="py-3 px-6 text-right text-xs font-semibold text-foreground uppercase tracking-wider">Purchase Price (PKR)</th>
                    <th className="py-3 px-6 text-right text-xs font-semibold text-foreground uppercase tracking-wider">Book Value (PKR)</th>
                    <th className="py-3 px-6 text-right text-xs font-semibold text-foreground uppercase tracking-wider">Accumulated Depreciation (PKR)</th>
                    <th className="py-3 px-6 text-right text-xs font-semibold text-foreground uppercase tracking-wider">Excluded</th>
                  </tr>
                </thead>
                <tbody className="bg-background divide-y divide-gray-100">
                  <ReportBodyState colSpan={6} isLoading={isLoading} isError={isError} isEmpty={rows.length === 0}
                    emptyText="No assets are registered yet, so there is no book value to report." onRetry={() => refetch()} />
                  {!isLoading && !isError && (
                    rows.map((row) => (
                      <tr key={row.category_id ?? 'uncategorized'} className="hover:bg-muted/50">
                        <td className="py-4 px-6 text-sm font-medium text-foreground">{row.category_name ?? 'Uncategorized'}</td>
                        <td className="py-4 px-6 text-sm text-right text-foreground">{row.asset_count}</td>
                        <td className="py-4 px-6 text-sm text-right text-foreground">{formatAmount(row.total_purchase_price)}</td>
                        <td className="py-4 px-6 text-sm text-right text-foreground">{formatAmount(row.total_book_value)}</td>
                        <td className="py-4 px-6 text-sm text-right text-foreground">{formatAmount(row.total_accumulated_depreciation)}</td>
                        <td className="py-4 px-6 text-sm text-right text-muted-foreground">{row.excluded_count}</td>
                      </tr>
                    ))
                  )}
                </tbody>
                {!isLoading && !isError && rows.length > 0 && data && (
                  <tfoot className="bg-muted/50 border-t-2 border-border font-semibold">
                    <tr>
                      <td className="py-3 px-6 text-sm text-foreground">Total</td>
                      <td className="py-3 px-6 text-sm text-right text-foreground">{data.totals.asset_count}</td>
                      <td className="py-3 px-6 text-sm text-right text-foreground">{formatAmount(data.totals.total_purchase_price)}</td>
                      <td className="py-3 px-6 text-sm text-right text-foreground">{formatAmount(data.totals.total_book_value)}</td>
                      <td className="py-3 px-6 text-sm text-right text-foreground">{formatAmount(data.totals.total_accumulated_depreciation)}</td>
                      <td className="py-3 px-6 text-sm text-right text-foreground">{data.totals.excluded_count}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </CardContent>
      </Card>
    </ReportSurface>
  );
}
