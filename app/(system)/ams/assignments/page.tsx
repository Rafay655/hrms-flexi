'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Plus, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ApplyBundleDialog, ReturnDialog, type ApplyBundleValues, type ReturnValues } from '@/components/ams/AssignmentDialogs';
import { parseApiError, type ParsedApiError } from '@/lib/api-error';
import type { AmsAssignment } from '@/types/ams.types';
import { ListFooter } from '@/components/ams/ListFooter';
import { formatDate } from '@/lib/ams-format';
import { initialParam, urlNumber, useUrlSync } from '@/lib/ams-url';
import { LoadingSkeleton } from '@/components/ui/loading-skeleton';
import { SortHeader } from '@/components/ams/SortHeader';
import { initialSort, type SortState } from '@/lib/ams-sort';
import { useAmsCan } from '@/lib/ams-permissions';
import { amsService } from '@/services/ams.service';
import { employeeService } from '@/services/employee.service';

export default function AssignmentManagerPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const can = useAmsCan();
  const [tab, setTab] = useState<'active' | 'returned' | 'overdue'>(() => initialParam('tab', ['active', 'returned', 'overdue'] as const, 'active'));
  const [page, setPage] = useState(() => urlNumber('page', 1));
  const [sort, setSort] = useState<SortState>(() => initialSort(['assigned', 'type']));
  const [perPage, setPerPage] = useState(() => urlNumber('per', 15, [10, 15, 25, 50, 100]));
  useUrlSync({ tab, sort, page, per: perPage }, { tab: 'active', sort: '', page: 1, per: 15 });
  const [returnTarget, setReturnTarget] = useState<AmsAssignment | null>(null);
  const [returnError, setReturnError] = useState<ParsedApiError | null>(null);
  const [applyError, setApplyError] = useState<ParsedApiError | null>(null);

  // ── Apply Bundle (Phase 3B) ──────────────────────────────
  // Lets IT provision a new hire's full onboarding kit in one action instead
  // of assigning each asset individually via /ams/assignments/new. Applying
  // creates an AmsBundleApplication (not immediate assignments) — the user is
  // routed to its detail/confirm-fulfillment page to serialize actual units
  // against each requested line, matching how amsService.applyBundle/
  // getBundleApplication (Task 8) and the bundles settings page (Task 9) are
  // already wired.
  const [applyBundleOpen, setApplyBundleOpen] = useState(false);

  const { data: employees, isLoading: employeesLoading } = useQuery({
    queryKey: ['people-hub', 'employees', 'all'],
    queryFn: () => employeeService.getAll({ per_page: 500, detailed: 0 }),
    enabled: can.manageAssets,   // only feeds the Apply Bundle dialog; asking for it as a viewer was a 403 and an "unauthorized" toast
  });

  const employeeOptions = (employees ?? []).map((e) => ({ value: e.uuid, label: e.name && e.employee_code && e.name !== e.employee_code ? `${e.name} · ${e.employee_code}` : (e.name ?? e.employee_code ?? "") }));

  const { data: bundlesRes } = useQuery({
    queryKey: ['ams', 'bundles', 'active'],
    queryFn: () => amsService.getBundles({ active_only: true, all: true }),
    enabled: can.manageAssets,
  });
  const activeBundles = bundlesRes?.data ?? [];

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['ams', 'assignments', tab, sort, page, perPage],
    queryFn: () => amsService.getAssignments({
      active_only: tab === 'active' ? true : undefined,
      returned_only: tab === 'returned' ? true : undefined,
      overdue_only: tab === 'overdue' ? true : undefined,
      sort: sort || undefined,
      page,
      per_page: perPage,
    }),
    placeholderData: (prev) => prev,
  });

  const returnMutation = useMutation({
    mutationFn: (v: ReturnValues) => amsService.returnAssignment(returnTarget!.uuid, v),
    onSuccess: (assignment) => {
      toast.success(assignment.maintenance_opened ? 'Return recorded. The asset was reported damaged, so it is now in repair: a maintenance record was opened.' : 'Return recorded.');
      queryClient.invalidateQueries({ queryKey: ['ams', 'assignments'] });
      queryClient.invalidateQueries({ queryKey: ['ams', 'assets'] });
      setReturnTarget(null); setReturnError(null);
    },
    onError: (e: unknown) => setReturnError(parseApiError(e)),
  });

  const applyBundleMutation = useMutation({
    mutationFn: (v: ApplyBundleValues) => amsService.applyBundle(v),
    onSuccess: (application) => {
      toast.success('Bundle applied. Confirm fulfillment for each item.');
      queryClient.invalidateQueries({ queryKey: ['ams', 'assignments'] });
      setApplyBundleOpen(false); setApplyError(null);
      router.push(`/ams/bundle-applications/${application.uuid}`);
    },
    onError: (e: unknown) => setApplyError(parseApiError(e)),
  });

  const assignments = data?.data ?? [];
  const meta = data?.meta;
  // A page number past the end (the list shrank after a return) goes to the last real page rather than showing "nothing".
  if (meta && meta.total > 0 && page > meta.last_page) setPage(meta.last_page);

  return (
    <div className="p-3">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-2xl">Assignment Manager</CardTitle>
            {!can.manageAssignments && <p className="text-xs text-gray-500 mt-1" data-testid="read-only-note">You can view assignments but not change them.</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {can.manageAssets && (
              <Button variant="outline" className="gap-2" onClick={() => setApplyBundleOpen(true)}>
                <Package className="h-4 w-4" /> Apply Bundle
              </Button>
            )}
            {can.manageAssignments && (
              <Button className="bg-[#1E1B4B] hover:bg-[#2A2675] gap-2" onClick={() => router.push('/ams/assignments/new')}>
                <Plus className="h-4 w-4" /> Assign Asset
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <Tabs value={tab} onValueChange={(v) => { setTab(v as typeof tab); setPage(1); }} className="mb-4">
            <TabsList>
              <TabsTrigger value="active">Active</TabsTrigger>
              <TabsTrigger value="returned">Returned</TabsTrigger>
              <TabsTrigger value="overdue">Overdue</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="border border-gray-200 rounded-lg overflow-hidden overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="py-3 px-3 text-left text-xs font-semibold text-gray-700 uppercase w-12">#</th>
                  <th className="py-3 px-6 text-left text-xs font-semibold text-gray-700 uppercase">Asset</th>
                  <SortHeader label="Assigned Date" sortKey="assigned" sort={sort} onSort={(s) => { setSort(s); setPage(1); }} />
                  <SortHeader label="Type" sortKey="type" sort={sort} onSort={(s) => { setSort(s); setPage(1); }} />
                  <th className="py-3 px-6 text-left text-xs font-semibold text-gray-700 uppercase">Status</th>
                  <th className="py-3 px-6 text-right text-xs font-semibold text-gray-700 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {isLoading || (meta && meta.total > 0 && assignments.length === 0) ? (
                  <tr><td colSpan={6} className="p-0" data-testid="assignments-loading"><LoadingSkeleton rows={8} /></td></tr>
                ) : isError ? (
                  <tr><td colSpan={6} className="py-10 text-center text-sm text-red-700">
                    Could not load assignments. <button type="button" className="underline" onClick={() => refetch()}>Try again</button>
                  </td></tr>
                ) : assignments.length === 0 ? (
                  <tr><td colSpan={6} className="py-10 text-center text-sm text-gray-600" data-testid="assignments-empty">
                    {tab === 'active' ? <>No assets are currently assigned. <button type="button" className="text-blue-700 underline" onClick={() => router.push('/ams/assignments/new')}>Assign an asset</button>.</>
                      : tab === 'overdue' ? 'Nothing is overdue.' : 'No assets have been returned yet.'}
                  </td></tr>
                ) : (
                  assignments.map((a, i) => (
                    <tr key={a.uuid} className="hover:bg-gray-50">
                      <td className="py-4 px-3 text-sm text-gray-500 tabular-nums" data-testid="serial-no">{((meta?.current_page ?? page) - 1) * perPage + i + 1}</td>
                      <td className="py-4 px-6 text-sm font-medium">{a.asset?.asset_tag} — {a.asset?.name}</td>
                      <td className="py-4 px-6 text-sm text-gray-600">{formatDate(a.assigned_date)}</td>
                      <td className="py-4 px-6 text-sm text-gray-600 capitalize">{a.assignment_type}</td>
                      <td className="py-4 px-6 text-sm">
                        {a.is_overdue && <Badge className="bg-red-100 text-red-800">Overdue</Badge>}
                        {!a.is_overdue && !a.returned_date && <Badge className="bg-blue-100 text-blue-800">Active</Badge>}
                        {a.returned_date && <Badge className="bg-gray-100 text-gray-600">Returned</Badge>}
                      </td>
                      <td className="py-4 px-6 text-right">
                        {!a.returned_date && can.manageAssignments && (
                          <Button size="sm" variant="outline" onClick={() => setReturnTarget(a)}>Record Return</Button>
                        )}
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

      {applyBundleOpen && (
        <ApplyBundleDialog
          employees={employeeOptions}
          bundles={activeBundles.map((b) => ({ uuid: b.uuid, name: b.name, itemCount: b.items.length }))}
          employeesLoading={employeesLoading}
          saving={applyBundleMutation.isPending}
          error={applyError}
          onClose={() => { setApplyBundleOpen(false); setApplyError(null); }}
          onSubmit={(v) => applyBundleMutation.mutate(v)}
        />
      )}

      {returnTarget && (
        <ReturnDialog
          assetLabel={`${returnTarget.asset?.asset_tag ?? ""} — ${returnTarget.asset?.name ?? ""}`}
          saving={returnMutation.isPending}
          error={returnError}
          onClose={() => { setReturnTarget(null); setReturnError(null); }}
          onSubmit={(v) => returnMutation.mutate(v)}
        />
      )}
    </div>
  );
}
