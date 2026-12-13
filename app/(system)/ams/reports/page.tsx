'use client';

import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { LEGACY_REPORTS, REGISTER_REPORTS } from '@/lib/ams-reports';

export default function AmsReportsHubPage() {
  return (
    <div className="p-3">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">AMS Reports</h1>
      <p className="text-sm text-gray-500 mb-6">Preview any report with filters, then download it as CSV, Excel or PDF.</p>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {REGISTER_REPORTS.map((r) => (
          <Link key={r.slug} href={`/ams/reports/${r.slug}`} data-testid={`report-card-${r.slug}`}>
            <Card className="h-full hover:border-[#1E1B4B] transition-colors">
              <CardHeader className="pb-2"><CardTitle className="text-base">{r.title}</CardTitle></CardHeader>
              <CardContent className="text-sm text-gray-600">{r.description}</CardContent>
            </Card>
          </Link>
        ))}
        {LEGACY_REPORTS.map((r) => (
          <Link key={r.href} href={r.href} data-testid={`report-card-${r.href.split('/').pop()}`}>
            <Card className="h-full hover:border-[#1E1B4B] transition-colors">
              <CardHeader className="pb-2"><CardTitle className="text-base">{r.title}</CardTitle></CardHeader>
              <CardContent className="text-sm text-gray-600">{r.description}</CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
