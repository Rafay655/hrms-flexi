'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { amsService } from '@/services/ams.service';
import { useAppSelector } from '@/store/hooks';
import type { AssetAlertItem, HandoverAlertItem, LicenseAlertItem } from '@/types/ams.types';

/** "View all →" shown under an alert's title when there is something to look at: it opens the full, filtered list. */
function ViewAll({ href, label }: { href?: string; label: string }) {
  if (!href) return null;
  return <Link href={href} className="mb-2 inline-block text-xs text-blue-700 hover:underline">{label} →</Link>;
}

function AlertList({ title, count, items, href, linkLabel = 'View all' }: { title: string; count: number; items: AssetAlertItem[]; href?: string; linkLabel?: string }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold text-gray-700">{title}</h3>
        <Badge variant={count > 0 ? 'default' : 'secondary'} className={count > 0 ? 'bg-amber-100 text-amber-800 hover:bg-amber-100' : ''}>
          {count}
        </Badge>
      </div>
      {count > 0 && <ViewAll href={href} label={linkLabel} />}
      {count === 0 ? (
        <p className="text-sm text-gray-400">None</p>
      ) : (
        <ul className="space-y-1">
          {items.map((item) => (
            <li key={item.asset_uuid} className="text-sm">
              <Link href={`/ams/assets/${item.asset_uuid}`} className="text-blue-700 hover:underline">
                {item.name}
              </Link>
              <span className="text-gray-500"> — {item.metric}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LicenseAlertList({ count, items }: { count: number; items: LicenseAlertItem[] }) {
  return (
    <div data-testid="license-expiring-alert">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold text-gray-700">Licences Expiring (30 days)</h3>
        <Badge variant={count > 0 ? 'default' : 'secondary'} className={count > 0 ? 'bg-amber-100 text-amber-800 hover:bg-amber-100' : ''}>{count}</Badge>
      </div>
      {count > 0 && <ViewAll href="/ams/licenses" label="View licences" />}
      {count === 0 ? (
        <p className="text-sm text-gray-400">None</p>
      ) : (
        <ul className="space-y-1">
          {items.map((item) => (
            <li key={item.license_uuid} className="text-sm">
              <Link href={`/ams/licenses/${item.license_uuid}`} className="text-blue-700 hover:underline">{item.name}</Link>
              <span className="text-gray-500"> — {item.metric}</span>
            </li>
          ))}
          {count > items.length && <li className="text-xs text-gray-400">and {count - items.length} more</li>}
        </ul>
      )}
    </div>
  );
}

function HandoverAlertList({ count, items }: { count: number; items: HandoverAlertItem[] }) {
  return (
    <div data-testid="handover-unacknowledged-alert">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold text-gray-700">Handover Notes Unsigned (3+ working days)</h3>
        <Badge variant={count > 0 ? 'default' : 'secondary'} className={count > 0 ? 'bg-amber-100 text-amber-800 hover:bg-amber-100' : ''}>
          {count}
        </Badge>
      </div>
      {count > 0 && <ViewAll href="/ams/handover-notes?status=pending" label="View pending notes" />}
      {count === 0 ? (
        <p className="text-sm text-gray-400">None</p>
      ) : (
        <ul className="space-y-1">
          {items.map((item) => (
            <li key={item.note_uuid} className="text-sm">
              <Link href={`/ams/handover-notes/${item.note_uuid}`} className="text-blue-700 hover:underline">
                {item.employee_name} ({item.note_type})
              </Link>
              <span className="text-gray-500"> — {item.metric}</span>
            </li>
          ))}
          {count > items.length && <li className="text-xs text-gray-400">and {count - items.length} more</li>}
        </ul>
      )}
    </div>
  );
}

export default function AmsDashboardPage() {
  const { data: summary, isLoading } = useQuery({
    queryKey: ['ams', 'dashboard', 'summary'],
    queryFn: () => amsService.getDashboardSummary(),
  });

  const { data: alerts, isLoading: alertsLoading } = useQuery({
    queryKey: ['ams', 'dashboard', 'alerts'],
    queryFn: () => amsService.getDashboardAlerts(),
  });

  const { data: activity, isLoading: activityLoading } = useQuery({
    queryKey: ['ams', 'dashboard', 'activity'],
    queryFn: () => amsService.getDashboardActivity(),
  });
  const permissions = useAppSelector((st) => st.auth.permissions);
  const quickActions = [
    { label: 'Register asset', href: '/ams/assets/new', perm: 'ams.asset.manage' },
    { label: 'Assign asset', href: '/ams/assignments/new', perm: 'ams.assignment.manage' },
    { label: 'Log maintenance', href: '/ams/maintenance/new', perm: 'ams.maintenance.manage' },
    { label: 'Add licence', href: '/ams/licenses', perm: 'ams.license.manage' },
  ].filter((a) => permissions.includes(a.perm));
  const categories = summary?.by_category ?? [];
  const maxCategory = Math.max(1, ...categories.map((c) => c.count));

  // Every tile opens the records behind its number (the value tiles open the book-value report).
  const cards = [
    { label: 'Total Assets', value: summary?.total_assets ?? 0, color: 'text-gray-900', href: '/ams/assets' },
    { label: 'Assigned', value: summary?.assigned ?? 0, color: 'text-blue-700', href: '/ams/assets?status=assigned' },
    { label: 'Available', value: summary?.available ?? 0, color: 'text-green-700', href: '/ams/assets?status=available' },
    { label: 'In Repair', value: summary?.in_repair ?? 0, color: 'text-amber-700', href: '/ams/assets?status=in_repair' },
    { label: 'Disposed', value: summary?.disposed ?? 0, color: 'text-gray-500', href: '/ams/assets?status=disposed' },
    { label: 'Total Value (PKR)', value: (summary?.total_asset_value ?? 0).toLocaleString(), color: 'text-[#1E1B4B]', href: '/ams/reports/depreciation-by-category' },
    { label: 'Current Book Value (PKR)', value: (summary?.total_book_value ?? 0).toLocaleString(), color: 'text-[#1E1B4B]', href: '/ams/reports/depreciation-by-category' },
  ];

  const excludedCount = summary?.assets_excluded_from_book_value ?? 0;

  return (
    <div className="p-3">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Asset Management Dashboard</h1>
        <Link href="/ams/reports" className="text-sm text-blue-700 hover:underline">Reports &amp; exports →</Link>
      </div>
      {quickActions.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-6" data-testid="quick-actions">
          {quickActions.map((a) => (
            <Link key={a.href} href={a.href} className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-[#1E1B4B] hover:bg-gray-50">{a.label}</Link>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-4">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} data-testid="stat-tile" className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E1B4B]">
            <Card className="h-full transition-colors hover:border-gray-400">
              <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-gray-500">{c.label}</CardTitle></CardHeader>
              <CardContent>
                <p className={`text-2xl font-bold ${c.color}`}>{isLoading ? '—' : c.value}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
      {!isLoading && excludedCount > 0 && (
        <p className="text-sm text-gray-500 mt-3">
          {excludedCount} asset{excludedCount === 1 ? '' : 's'} excluded from book value (incomplete purchase data, invalid depreciation configuration, or a future purchase date).
        </p>
      )}

      <Card className="mt-6 border border-gray-100 shadow-sm">
        <CardHeader className="border-b">
          <CardTitle className="text-lg font-semibold text-gray-900">Alerts</CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          {alertsLoading ? (
            <p className="text-sm text-gray-500">Loading...</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <AlertList
                title="Warranty Expiring"
                count={alerts?.warranty_expiring.count ?? 0}
                items={alerts?.warranty_expiring.items ?? []}
                href="/ams/assets?warranty=expiring"
                linkLabel="View these assets"
              />
              <AlertList
                title="Aging Outliers"
                count={alerts?.aging_outliers.count ?? 0}
                items={alerts?.aging_outliers.items ?? []}
                href="/ams/reports/aging"
                linkLabel="Open aging report"
              />
              <AlertList
                title="Near End-of-Life"
                count={alerts?.near_end_of_life.count ?? 0}
                items={alerts?.near_end_of_life.items ?? []}
                href="/ams/reports/aging"
                linkLabel="Open aging report"
              />
              <HandoverAlertList
                count={alerts?.handover_unacknowledged?.count ?? 0}
                items={alerts?.handover_unacknowledged?.items ?? []}
              />
              <div data-testid="overdue-returns-alert">
                <AlertList title="Overdue Returns" count={alerts?.overdue_returns?.count ?? 0} items={alerts?.overdue_returns?.items ?? []} href="/ams/assignments?tab=overdue" linkLabel="View overdue assignments" />
              </div>
              {alerts?.license_expiring && <LicenseAlertList count={alerts.license_expiring.count} items={alerts.license_expiring.items} />}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="border border-gray-100 shadow-sm" data-testid="category-breakdown">
          <CardHeader className="border-b"><CardTitle className="text-lg font-semibold text-gray-900">Assets by Category</CardTitle></CardHeader>
          <CardContent className="p-6">
            {isLoading ? <p className="text-sm text-gray-500">Loading...</p> : categories.length === 0 ? <p className="text-sm text-gray-400">No assets registered yet.</p> : (
              <ul className="space-y-2">
                {categories.map((c) => (
                  <li key={c.name} className="text-sm">
                    <div className="flex justify-between">
                      {c.uuid
                        ? <Link href={`/ams/assets?cat=${c.uuid}&onreg=1`} className="text-blue-700 hover:underline" data-testid="category-link">{c.name}</Link>
                        : <span className="text-gray-700">{c.name}</span>}
                      <span className="font-medium text-gray-900">{c.count}</span>
                    </div>
                    <div className="mt-1 h-2 rounded bg-gray-100"><div className="h-2 rounded bg-[#1E1B4B]" style={{ width: `${(c.count / maxCategory) * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card className="border border-gray-100 shadow-sm" data-testid="recent-activity">
          <CardHeader className="border-b"><CardTitle className="text-lg font-semibold text-gray-900">Recent Activity</CardTitle></CardHeader>
          <CardContent className="p-6">
            {activityLoading ? <p className="text-sm text-gray-500">Loading...</p> : !activity || activity.length === 0 ? <p className="text-sm text-gray-400">No activity yet.</p> : (
              <ul className="space-y-2">
                {activity.map((a) => (
                  <li key={a.id} className="text-sm text-gray-700">
                    {a.label}
                    <span className="block text-xs text-gray-400">{a.by ? `${a.by} · ` : ''}{a.at ? new Date(a.at).toLocaleString() : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
