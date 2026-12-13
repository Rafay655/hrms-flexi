'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { LoadingSkeleton } from '@/components/ui/loading-skeleton';
import { BundleDialog, type BundleValues } from '@/components/ams/BundleDialog';
import { parseApiError, type ParsedApiError } from '@/lib/api-error';
import { amsService } from '@/services/ams.service';
import { designationService } from '@/services/designation.service';
import { useAppSelector } from '@/store/hooks';
import type { AmsAssetBundle, AmsAssetType } from '@/types/ams.types';

const getStatusBadge = (active: boolean) =>
  active ? (
    <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Active</Badge>
  ) : (
    <Badge variant="secondary">Inactive</Badge>
  );

export default function AmsBundlesPage() {
  const queryClient = useQueryClient();

  // Permission-driven UI — mirrors app/(system)/ams/licenses/page.tsx's
  // ams.license.manage gate. Soft client-side gate only; backend policy
  // (AmsAssetBundlePolicy) remains authoritative.
  const permissions = useAppSelector((s) => s.auth.permissions);
  const canManage = permissions.includes('ams.bundle.manage');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['ams', 'bundles'],
    queryFn: () => amsService.getBundles({ all: true }),
  });
  const bundles = data?.data ?? [];
  const totalBundles = data?.meta?.total ?? bundles.length;

  // Flat asset-type lookup, built from every active category's type list.
  const { data: categoriesRes } = useQuery({
    queryKey: ['ams', 'categories', 'all'],
    queryFn: () => amsService.getCategories({ active_only: true, all: true }),
  });
  const categories = categoriesRes?.data ?? [];

  const { data: assetTypesByCategory } = useQuery({
    queryKey: ['ams', 'asset-types', 'all', categories.map((c) => c.uuid)],
    queryFn: async () => {
      const lists = await Promise.all(
        categories.map((c) => amsService.getAssetTypesForCategory(c.uuid)),
      );
      return lists.flat();
    },
    enabled: categories.length > 0,
  });
  const assetTypes: AmsAssetType[] = assetTypesByCategory ?? [];

  // ── Dialog state ────────────────────────────────────
  const [dialog, setDialog] = useState<null | { mode: 'create' } | { mode: 'edit'; bundle: AmsAssetBundle }>(null);
  const [deactivateItem, setDeactivateItem] = useState<AmsAssetBundle | null>(null);
  const [saveError, setSaveError] = useState<ParsedApiError | null>(null);
  const openCreate = () => { setSaveError(null); setDialog({ mode: 'create' }); };
  const openEdit = (bundle: AmsAssetBundle) => { setSaveError(null); setDialog({ mode: 'edit', bundle }); };
  const closeDialog = () => { setDialog(null); setSaveError(null); };

  const { data: designationsRes } = useQuery({ queryKey: ['designations', 'all'], queryFn: () => designationService.getAll({ per_page: 200 }) });
  const designations = (designationsRes?.data ?? []).filter((d) => d.status === 'active');

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['ams', 'bundles'] });

  const createMutation = useMutation({
    mutationFn: (v: BundleValues) => amsService.createBundle(v),
    onSuccess: () => { toast.success('Bundle created.'); invalidate(); closeDialog(); },
    onError: (e: unknown) => setSaveError(parseApiError(e)),   // stays in the open dialog with everything typed kept
  });

  const updateMutation = useMutation({
    mutationFn: ({ uuid, values }: { uuid: string; values: BundleValues }) => amsService.updateBundle(uuid, values),
    onSuccess: () => { toast.success('Bundle updated.'); invalidate(); closeDialog(); },
    onError: (e: unknown) => setSaveError(parseApiError(e)),
  });

  const deactivateMutation = useMutation({
    mutationFn: (uuid: string) => amsService.deactivateBundle(uuid),
    onSuccess: () => { toast.success('Bundle deactivated.'); invalidate(); setDeactivateItem(null); },
    onError: (e: unknown) => toast.error(parseApiError(e).message),
  });

  return (
    <div className="p-3">
      <Card className="border border-gray-100 shadow-sm">
        <CardHeader className="border-b">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-2xl font-bold text-gray-900">Onboarding Bundles</CardTitle>
              <p className="text-sm text-gray-500 mt-1">
                {isLoading ? 'Loading…' : `${totalBundles.toLocaleString()} bundle${totalBundles === 1 ? '' : 's'}${totalBundles > bundles.length ? ` (showing the first ${bundles.length})` : ''} • Templates for provisioning new-hire equipment`}
              </p>
            </div>
            {canManage && (
              <Button className="bg-[#1E1B4B] hover:bg-[#2A2675] gap-2" onClick={openCreate}>
                Add Bundle
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-6">
          <div className="border border-gray-200 rounded-lg overflow-hidden overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="py-3 px-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider w-12">#</th>
                  <th className="py-3 px-6 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Name</th>
                  <th className="py-3 px-6 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Description</th>
                  <th className="py-3 px-6 text-right text-xs font-semibold text-gray-700 uppercase tracking-wider">Items</th>
                  <th className="py-3 px-6 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Status</th>
                  {canManage && (
                    <th className="py-3 px-6 text-right text-xs font-semibold text-gray-700 uppercase tracking-wider">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {isLoading ? (
                  <tr><td colSpan={canManage ? 6 : 5} className="p-0" data-testid="bundles-loading"><LoadingSkeleton rows={5} /></td></tr>
                ) : isError ? (
                  <tr><td colSpan={canManage ? 6 : 5} className="py-10 text-center text-sm text-red-700" role="alert">
                    Could not load bundles. <button type="button" className="underline" onClick={() => refetch()}>Try again</button>
                  </td></tr>
                ) : bundles.length === 0 ? (
                  <tr><td colSpan={canManage ? 6 : 5} className="py-10 text-center text-sm text-gray-600" data-testid="bundles-empty">
                    No bundles yet. A bundle is a kit of asset types (for example laptop + monitor) that IT can issue to a new hire in one step.
                    {canManage && <> <button type="button" className="text-blue-700 underline" onClick={openCreate}>Create the first bundle</button>.</>}
                  </td></tr>
                ) : (
                  bundles.map((bundle, i) => (
                    <tr key={bundle.uuid} className="hover:bg-gray-50 transition-colors">
                      <td className="py-4 px-3 text-sm text-gray-500 tabular-nums" data-testid="serial-no">{i + 1}</td>
                      <td className="py-4 px-6 text-sm font-medium text-gray-900">
                        {bundle.name}
                        {(bundle.designations ?? []).length > 0 && (
                          <span className="block text-xs font-normal text-gray-500" data-testid="bundle-designations">New hires: {(bundle.designations ?? []).map((d) => d.title).join(', ')}</span>
                        )}
                      </td>
                      <td className="py-4 px-6 text-sm text-gray-600">{bundle.description || '—'}</td>
                      <td className="py-4 px-6 text-sm text-right">{bundle.items.length}</td>
                      <td className="py-4 px-6 text-sm">{getStatusBadge(bundle.active)}</td>
                      {canManage && (
                        <td className="py-4 px-6 text-right space-x-2">
                          <Button variant="outline" size="sm" onClick={() => openEdit(bundle)}>Edit</Button>
                          {bundle.active && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="text-red-600 hover:text-red-700"
                              onClick={() => setDeactivateItem(bundle)}
                            >
                              Deactivate
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {dialog && (
        <BundleDialog
          initial={dialog.mode === 'edit' ? { name: dialog.bundle.name, description: dialog.bundle.description ?? '', active: dialog.bundle.active,
            items: dialog.bundle.items.map((i) => ({ asset_type_uuid: i.asset_type_uuid, quantity: i.quantity })), designation_ids: (dialog.bundle.designations ?? []).map((d) => d.id) } : undefined}
          assetTypes={assetTypes.map((t) => ({ uuid: t.uuid, label: t.category ? `${t.category.name} — ${t.name}` : t.name }))}
          designations={designations.map((d) => ({ id: d.id, title: d.title }))}
          typesLoading={categories.length > 0 && !assetTypesByCategory}
          saving={createMutation.isPending || updateMutation.isPending} error={saveError} onClose={closeDialog}
          onSubmit={(values) => (dialog.mode === 'edit' ? updateMutation.mutate({ uuid: dialog.bundle.uuid, values }) : createMutation.mutate(values))} />
      )}

      {/* ── Deactivate Confirmation ──────────────────────── */}
      <AlertDialog open={deactivateItem !== null} onOpenChange={(open) => !open && setDeactivateItem(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deactivate Bundle?</AlertDialogTitle>
            <AlertDialogDescription>
              {deactivateItem?.name} will no longer be available for new onboarding applications. Existing
              applications already using it are unaffected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deactivateItem && deactivateMutation.mutate(deactivateItem.uuid)}
              className="bg-red-600 hover:bg-red-700"
            >
              {deactivateMutation.isPending ? 'Deactivating...' : 'Deactivate'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
