"use client";

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ListingPagination, ListingTable, ListingToolbar } from '@/components/shared/listing-ui';
import { AppLoader } from '@/components/ui/app-loader';
import { Button } from '@/components/ui/button';
import SearchableSelect from '@/components/ui/searchable-select';
import { useModuleScope } from '@/hooks/use-module-visibility';
import type { ApiSession } from '@/lib/api';
import { essPersonalService, type EssAssetStatus } from '@/services/ess-personal.service';
import { PersonalApiError } from './live-state';
import { Filter, MiniStats, PersonalPage, Status } from './shared';

const statuses = [
  { value: 'assigned', label: 'Assigned' },
  { value: 'awaiting_acknowledgment', label: 'Awaiting acknowledgment' },
];

export function EssAssetsPage() {
  const { scope, company, token, user } = useModuleScope();
  if (!company) return <p className="p-6">Select a company to view your assets.</p>;
  if (!token || !user?.id) return <p className="p-6">Sign in to view your assets.</p>;
  return <AssetsContent key={scope} scope={scope} session={{ token, companyId: company }} />;
}

function AssetsContent({ scope, session }: { scope: string; session: ApiSession }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<EssAssetStatus | ''>('');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(15);
  const query = useQuery({
    queryKey: ['ess-assets', scope, search, status, page, size],
    queryFn: ({ signal }) => essPersonalService.assets({
      search: search || undefined,
      status: status || undefined,
      page,
      per_page: size,
    }, session, signal),
    retry: false,
    gcTime: 0,
  });
  const data = query.data;
  const summary = data?.summary;

  return (
    <PersonalPage sample={false} title="My assets" description="Equipment currently assigned to you."
      search={search} onSearch={value => { setSearch(value); setPage(1); }}>
      {query.isError && <PersonalApiError error={query.error} onRetry={() => void query.refetch()} />}
      {summary && <MiniStats items={[
        { label: 'Assigned assets', value: summary.assigned_assets_count ?? 'Unavailable' },
        { label: 'Awaiting acknowledgment', value: summary.pending_acknowledgments_count ?? 'Unavailable' },
        { label: 'Return requests', value: summary.return_requests_count ?? 'Unavailable' },
        { label: 'Support team', value: summary.support_team ?? 'Unavailable' },
      ]} />}
      <div className="border border-border">
        <ListingToolbar actions={null} filters={
          <Filter active={!!status}>
            <SearchableSelect aria-label="Asset status" widthClass="w-full" value={status}
              allValue="" allLabel="All statuses" options={statuses}
              onChange={value => {
                setStatus(value === 'assigned' || value === 'awaiting_acknowledgment' ? value : '');
                setPage(1);
              }}
            />
          </Filter>
        } />
        <ListingTable rows={data?.items ?? []} rowKey={row => row.uuid}
          empty={query.isError ? 'Assets could not be loaded.' : search || status ? 'No assets match your filters.' : 'You have no assigned assets.'}
          loading={query.isPending ? <AppLoader label="Loading assets…" /> : undefined}
          columns={[
            { key: 'tag', label: 'Asset tag', render: row => row.asset_tag },
            { key: 'name', label: 'Asset', render: row => <span className="font-medium">{row.name}</span> },
            { key: 'category', label: 'Category', render: row => row.category ?? '—' },
            { key: 'assigned', label: 'Assigned on', render: row => row.assigned_on ?? '—' },
            { key: 'condition', label: 'Condition', render: row => row.condition ?? '—' },
            { key: 'status', label: 'Status', render: row => <Status value={row.status_label} /> },
          ]}
        />
        {data && <ListingPagination page={data.meta.current_page} pages={Math.max(1, data.meta.last_page)}
          total={data.meta.total} count={data.items.length} size={data.meta.per_page}
          onPage={setPage} onSize={value => { setSize(value); setPage(1); }} disabled={query.isFetching}
        />}
      </div>
      {!!data?.items.length && <div className="flex flex-wrap gap-2">
        {data.capabilities.can_acknowledge
          ? <Button asChild variant="outline"><Link href="/ess/assets">Acknowledge equipment</Link></Button>
          : <Button variant="outline" disabled>Acknowledge equipment</Button>}
        {data.capabilities.can_report_fault
          ? <Button asChild variant="outline"><Link href="/ess/assets">Report a fault</Link></Button>
          : <Button variant="outline" disabled>Report a fault</Button>}
        <Button variant="outline" disabled>Request a return</Button>
      </div>}
    </PersonalPage>
  );
}
