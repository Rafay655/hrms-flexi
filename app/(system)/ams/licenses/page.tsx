'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { LoadingSkeleton } from '@/components/ui/loading-skeleton';
import { FilterChips, type FilterChip } from '@/components/ams/FilterChips';
import { ListFooter } from '@/components/ams/ListFooter';
import { LicenseDialog, type LicenseValues } from '@/components/ams/LicenseDialog';
import { formatDate } from '@/lib/ams-format';
import { parseApiError, type ParsedApiError } from '@/lib/api-error';
import { SortHeader } from '@/components/ams/SortHeader';
import { initialSort, type SortState } from '@/lib/ams-sort';
import { urlNumber, urlText, useUrlSync } from '@/lib/ams-url';
import { amsService } from '@/services/ams.service';
import { useAppSelector } from '@/store/hooks';

const EXPIRY_COLORS: Record<string, string> = {
  active: 'bg-green-100 text-green-800',
  expired: 'bg-red-100 text-red-800',
};

// License register (design spec §8) — one flat, filterable list; no dashboard
// cards or utilization analytics in Phase 2C (deferred to Phase 2D per §11).
export default function LicensesPage() {
  const queryClient = useQueryClient();

  // Permission-driven UI (design spec §8, final-review fix #5) — mirrors the
  // established pattern in app/(system)/ams/handover-notes/[uuid]/page.tsx:
  // ams.license.view alone is read-only, ams.license.manage unlocks mutation UI.
  // This is a soft client-side gate only — the backend policy remains authoritative.
  const permissions = useAppSelector((s) => s.auth.permissions);
  const canManage = permissions.includes('ams.license.manage');

  const [search, setSearch] = useState(() => urlText('q'));
  const [expiryState, setExpiryState] = useState<string>(() => urlText('expiry', 'all'));
  const [hasAvailableSeats, setHasAvailableSeats] = useState<string>(() => urlText('seats', 'all'));
  const [debouncedSearch, setDebouncedSearch] = useState(() => urlText('q'));
  const [page, setPage] = useState(() => urlNumber('page', 1));
  const [sort, setSort] = useState<SortState>(() => initialSort(['name', 'publisher', 'seats', 'expiry']));
  const [perPage, setPerPage] = useState(() => urlNumber('per', 15, [10, 15, 25, 50, 100]));
  useUrlSync({ q: debouncedSearch, expiry: expiryState, seats: hasAvailableSeats, sort, page, per: perPage }, { q: '', expiry: 'all', seats: 'all', sort: '', page: 1, per: 15 });
  const [createOpen, setCreateOpen] = useState(false);

  // Wait for a pause in typing, then search (and go back to page 1) once, instead of one request per keystroke.
  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSearch(search.trim()); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['ams', 'licenses', { search: debouncedSearch, expiryState, hasAvailableSeats, sort, page, perPage }],
    queryFn: () => amsService.getLicenses({
      search: debouncedSearch || undefined,
      expiry_state: expiryState === 'all' ? undefined : (expiryState as 'active' | 'expired'),
      has_available_seats: hasAvailableSeats === 'all' ? undefined : hasAvailableSeats === 'yes',
      sort: sort || undefined,
      page,
      per_page: perPage,
    }),
    placeholderData: (prev) => prev,
  });
  const licenses = data?.data ?? [];
  const meta = data?.meta;
  if (meta && meta.total > 0 && page > meta.last_page) setPage(meta.last_page);
  const firstSerial = ((meta?.current_page ?? page) - 1) * perPage;

  const chips: FilterChip[] = [
    ...(debouncedSearch ? [{ key: 'q', label: `Search: “${debouncedSearch}”`, clear: () => { setSearch(''); setDebouncedSearch(''); } }] : []),
    ...(expiryState !== 'all' ? [{ key: 'expiry', label: `Expiry: ${expiryState === 'active' ? 'Active' : 'Expired'}`, clear: () => setExpiryState('all') }] : []),
    ...(hasAvailableSeats !== 'all' ? [{ key: 'seats', label: hasAvailableSeats === 'yes' ? 'Has available seats' : 'Fully allocated', clear: () => setHasAvailableSeats('all') }] : []),
  ];
  const clearAll = () => { setSearch(''); setDebouncedSearch(''); setExpiryState('all'); setHasAvailableSeats('all'); setPage(1); };

  // The dialog hands back clean values; a create leaves out anything left blank rather than sending nulls.
  const [dialogError, setDialogError] = useState<ParsedApiError | null>(null);
  const create = useMutation({
    mutationFn: (values: LicenseValues) => amsService.createLicense(Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null && v !== undefined))),
    onSuccess: () => {
      toast.success('License created.');
      setCreateOpen(false);
      setDialogError(null);
      queryClient.invalidateQueries({ queryKey: ['ams', 'licenses'] });
    },
    onError: (e: unknown) => setDialogError(parseApiError(e)),   // stays in the open dialog, under the field, with everything typed kept
  });

  return (
    <div className="p-3">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-2xl">Software Licenses</CardTitle>
            <p className="mt-1 text-sm text-gray-500">{meta ? `${meta.total} license${meta.total === 1 ? '' : 's'}` : 'Loading…'}</p>
          </div>
          {canManage && <Button onClick={() => setCreateOpen(true)}>Add License</Button>}
        </CardHeader>
        <CardContent>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <Input aria-label="Search licenses" placeholder="Search by name or publisher…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-64" />
            <Select value={expiryState} onValueChange={(v) => { setExpiryState(v); setPage(1); }}>
              <SelectTrigger className="w-36"><SelectValue placeholder="Expiry" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All expiry</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
              </SelectContent>
            </Select>
            <Select value={hasAvailableSeats} onValueChange={(v) => { setHasAvailableSeats(v); setPage(1); }}>
              <SelectTrigger className="w-40"><SelectValue placeholder="Seats" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All seats</SelectItem>
                <SelectItem value="yes">Has available</SelectItem>
                <SelectItem value="no">Fully allocated</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <FilterChips chips={chips} onClearAll={clearAll} onChange={() => setPage(1)} />

          <div className="border border-gray-200 rounded-lg overflow-hidden overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="py-3 px-3 text-left text-xs font-semibold text-gray-700 uppercase w-12">#</th>
                  <SortHeader label="Name" sortKey="name" sort={sort} onSort={(s) => { setSort(s); setPage(1); }} />
                  <SortHeader label="Publisher" sortKey="publisher" sort={sort} onSort={(s) => { setSort(s); setPage(1); }} />
                  <th className="py-3 px-6 text-left text-xs font-semibold text-gray-700 uppercase">Billing</th>
                  <SortHeader label="Seats" sortKey="seats" sort={sort} onSort={(s) => { setSort(s); setPage(1); }} className="py-3 px-6 text-right" />
                  <th className="py-3 px-6 text-right text-xs font-semibold text-gray-700 uppercase">Available</th>
                  <SortHeader label="Expiry" sortKey="expiry" sort={sort} onSort={(s) => { setSort(s); setPage(1); }} />
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {isLoading || (meta && meta.total > 0 && licenses.length === 0) ? (
                  <tr><td colSpan={7} className="p-0" data-testid="licenses-loading"><LoadingSkeleton rows={8} /></td></tr>
                ) : isError ? (
                  <tr><td colSpan={7} className="py-10 text-center text-sm text-red-700" role="alert">
                    Could not load licenses. <button type="button" className="underline" onClick={() => refetch()}>Try again</button>
                  </td></tr>
                ) : licenses.length === 0 ? (
                  <tr><td colSpan={7} className="py-10 text-center text-sm text-gray-600" data-testid="licenses-empty">
                    {chips.length > 0
                      ? <>No licenses match. <button type="button" className="text-blue-700 underline" onClick={clearAll}>Clear all filters</button></>
                      : <>No software licenses yet.{canManage && <> <button type="button" className="text-blue-700 underline" onClick={() => setCreateOpen(true)}>Add the first license</button> to track seats and expiry.</>}</>}
                  </td></tr>
                ) : (
                  licenses.map((l, i) => (
                    <tr key={l.uuid} className="hover:bg-gray-50">
                      <td className="py-4 px-3 text-sm text-gray-500 tabular-nums" data-testid="serial-no">{firstSerial + i + 1}</td>
                      <td className="py-4 px-6 text-sm">
                        <Link href={`/ams/licenses/${l.uuid}`} className="text-blue-700 hover:underline font-medium">{l.name}</Link>
                      </td>
                      <td className="py-4 px-6 text-sm text-gray-600">{l.publisher_name ?? '—'}</td>
                      <td className="py-4 px-6 text-sm capitalize">{l.billing_term}</td>
                      <td className="py-4 px-6 text-sm text-right">{l.seats_purchased}</td>
                      <td className="py-4 px-6 text-sm text-right">{l.available_seats}</td>
                      <td className="py-4 px-6 text-sm">
                        <Badge className={EXPIRY_COLORS[l.expiry_state]}>
                          {l.expiry_date ? formatDate(l.expiry_date) : 'Perpetual'}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <ListFooter meta={meta} onPage={setPage} perPage={perPage} onPerPage={(n) => { setPerPage(n); setPage(1); }} isFetching={isFetching} />
        </CardContent>
      </Card>

      {createOpen && (
        <LicenseDialog
          saving={create.isPending}
          error={dialogError}
          onClose={() => { setCreateOpen(false); setDialogError(null); }}
          onSubmit={(values) => create.mutate(values)}
        />
      )}
    </div>
  );
}
