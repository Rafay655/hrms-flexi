'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AssetDocuments } from '@/components/ams/AssetDocuments';
import { AssetPhoto } from '@/components/ams/AssetPhoto';
import { AssetPlacement } from '@/components/ams/AssetPlacement';
import { RecordHistory, RecordDates } from '@/components/ams/RecordHistory';
import { MaintenanceStatusBadge, MaintenanceTypeLabel } from '@/components/ams/MaintenanceBadges';
import { useAmsCan } from '@/lib/ams-permissions';
import { amsService } from '@/services/ams.service';
import { formatAmount, formatDate, formatMoney } from '@/lib/ams-format';
import { CompleteRepairDialog, DisposalDialog, SendToRepairDialog, type CompleteValues, type DisposalValues, type RepairValues } from '@/components/ams/AssetActionDialogs';
import { parseApiError, type ParsedApiError } from '@/lib/api-error';
import { useAppSelector } from '@/store/hooks';
import type { ValuationStatus } from '@/types/ams.types';

const VALUATION_STATUS_MESSAGES: Record<ValuationStatus, string> = {
  available: '',
  none: 'No depreciation applies to this asset.',
  missing_data: 'Purchase information is incomplete.',
  invalid_configuration: 'Depreciation configuration requires correction.',
  pre_acquisition: 'This asset’s purchase date is in the future.',
};


// Depreciation/Maintenance/Documents tabs from the Bible spec are Phase 2 —
// only Overview and Assignment tabs shipped in Phase 1. Phase 2A added the
// depreciation card to Overview itself. Phase 2B adds a real Maintenance tab
// (design spec §7) and a Disposal Pending badge + Initiate Disposal action on
// Overview — disposal has no dedicated tab since it's a terminal, one-time
// action, not an ongoing concern like maintenance history.
export default function AssetDetailPage() {
  const { uuid } = useParams<{ uuid: string }>();
  const queryClient = useQueryClient();
  const can = useAmsCan();
  const canManageAssets = useAppSelector((st) => st.auth.permissions).includes('ams.asset.manage');
  const [scheduleExpanded, setScheduleExpanded] = useState(false);
  const [sendToRepairOpen, setSendToRepairOpen] = useState(false);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [disposalOpen, setDisposalOpen] = useState(false);

  // A server refusal stays in the open dialog under its field, with everything typed kept (each dialog mounts fresh when opened).
  const [repairError, setRepairError] = useState<ParsedApiError | null>(null);
  const [completeError, setCompleteError] = useState<ParsedApiError | null>(null);
  const [disposalError, setDisposalError] = useState<ParsedApiError | null>(null);
  const { data: disposalDocs } = useQuery({ queryKey: ['ams', 'asset-documents', uuid], queryFn: () => amsService.getAssetDocuments(uuid), enabled: disposalOpen });

  const { data: asset, isLoading } = useQuery({
    queryKey: ['ams', 'assets', uuid],
    queryFn: () => amsService.getAsset(uuid),
  });

  const { data: schedule, isLoading: scheduleLoading } = useQuery({
    queryKey: ['ams', 'assets', uuid, 'depreciation-schedule'],
    queryFn: () => amsService.getAssetDepreciationSchedule(uuid),
    enabled: scheduleExpanded,
  });

  const { data: maintenanceRes } = useQuery({
    queryKey: ['ams', 'assets', uuid, 'maintenance'],
    queryFn: () => amsService.getAssetMaintenance(uuid),
  });
  const maintenanceHistory = maintenanceRes?.data ?? [];
  // Only an open REPAIR takes the asset out of circulation; inspections, AMC visits and scheduled work do not.
  const openMaintenance = maintenanceHistory.find((m) => m.is_open && m.maintenance_type === 'repair') ?? null;

  const invalidateAsset = () => {
    queryClient.invalidateQueries({ queryKey: ['ams', 'assets', uuid] });
    queryClient.invalidateQueries({ queryKey: ['ams', 'assets', uuid, 'maintenance'] });
  };

  const sendToRepair = useMutation({
    mutationFn: (values: RepairValues) => amsService.createMaintenance(uuid, values),
    onSuccess: () => {
      toast.success('Asset sent for repair.');
      setSendToRepairOpen(false);
      setRepairError(null);
      invalidateAsset();
    },
    onError: (e: unknown) => setRepairError(parseApiError(e)),
  });

  const completeRepair = useMutation({
    mutationFn: (values: CompleteValues) => amsService.completeMaintenance(openMaintenance!.uuid, values),
    onSuccess: () => {
      toast.success('Repair marked complete.');
      setCompleteOpen(false);
      setCompleteError(null);
      invalidateAsset();
    },
    onError: (e: unknown) => setCompleteError(parseApiError(e)),
  });

  const cancelRepair = useMutation({
    mutationFn: () => amsService.cancelMaintenance(openMaintenance!.uuid),
    onSuccess: () => {
      toast.success('Maintenance record cancelled.');
      invalidateAsset();
    },
    onError: (e: unknown) => toast.error(parseApiError(e).message),
  });

  const initiateDisposal = useMutation({
    mutationFn: (values: DisposalValues) => amsService.initiateDisposal(uuid, values),
    onSuccess: () => {
      toast.success('Disposal request submitted for approval.');
      setDisposalOpen(false);
      setDisposalError(null);
      invalidateAsset();
    },
    onError: (e: unknown) => setDisposalError(parseApiError(e)),
  });

  if (isLoading || !asset) {
    return <div className="p-6 text-center text-gray-500">Loading asset...</div>;
  }

  const canSendToRepair = !openMaintenance && !['in_repair', 'lost', 'disposed'].includes(asset.status);
  const canInitiateDisposal = !asset.pending_disposal && !['lost', 'disposed'].includes(asset.status);

  return (
    <div className="p-3">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <AssetPhoto uuid={uuid} hasImage={asset.has_image} canManage={canManageAssets} />
            <div>
              <CardTitle className="text-2xl">{asset.name}</CardTitle>
              <p className="text-sm text-gray-500 font-mono">{asset.asset_tag}</p>
              <RecordDates createdAt={asset.created_at} updatedAt={asset.updated_at} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            {canManageAssets && (
              <Link href={`/ams/assets/${uuid}/edit`} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-[#1E1B4B] hover:bg-gray-50">Edit</Link>
            )}
            {asset.pending_disposal && (
              <Badge className="bg-purple-100 text-purple-800">Disposal Pending</Badge>
            )}
            <Badge>{asset.status.replace('_', ' ')}</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="overview">
            <TabsList>
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="assignment">Assignment</TabsTrigger>
              <TabsTrigger value="maintenance">Maintenance</TabsTrigger>
              <TabsTrigger value="documents">Documents</TabsTrigger>
              <TabsTrigger value="history">History</TabsTrigger>
            </TabsList>
            <TabsContent value="overview" className="pt-4 space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div><p className="text-sm text-gray-500">Category</p><p className="font-medium">{asset.category?.name ?? '—'}</p></div>
                <div><p className="text-sm text-gray-500">Asset Type</p><p className="font-medium">{asset.asset_type?.name ?? '—'}</p></div>
                <div><p className="text-sm text-gray-500">Make / Model</p><p className="font-medium">{asset.make ?? '—'} {asset.model ?? ''}</p></div>
                <div><p className="text-sm text-gray-500">Serial Number</p><p className="font-medium">{asset.serial_number ?? '—'}</p></div>
                <div><p className="text-sm text-gray-500">Vendor</p><p className="font-medium">{asset.vendor?.name ?? '—'}</p></div>
                <div><p className="text-sm text-gray-500">Purchase Price</p><p className="font-medium">{formatMoney(asset.purchase_price)}</p></div>
                <AssetPlacement asset={asset} canManage={canManageAssets} />
                <div><p className="text-sm text-gray-500">Warranty Expiry</p><p className="font-medium">{asset.warranty_expiry ?? '—'}</p></div>
              </div>

              <Card className="bg-gray-50">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Depreciation</CardTitle>
                </CardHeader>
                <CardContent>
                  {asset.book_value === null ? (
                    <p className="text-sm text-gray-500">{VALUATION_STATUS_MESSAGES[asset.valuation_status]}</p>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-4 mb-3">
                        <div>
                          <p className="text-sm text-gray-500">Current Book Value</p>
                          <p className="text-xl font-semibold">{formatMoney(asset.book_value)}</p>
                        </div>
                        <div>
                          <p className="text-sm text-gray-500">Accumulated Depreciation</p>
                          <p className="text-xl font-semibold">{formatMoney(asset.accumulated_depreciation)}</p>
                        </div>
                      </div>
                      <p className="text-sm text-gray-600 mb-3 capitalize">
                        {asset.depreciation_method.replace('_', ' ')} · {asset.useful_life_years} Years · Residual {asset.residual_value_pct}%
                      </p>

                      {asset.depreciation_method !== 'none' && (
                        <>
                          <button
                            type="button"
                            onClick={() => setScheduleExpanded((v) => !v)}
                            className="flex items-center gap-1 text-sm text-blue-700 hover:underline"
                          >
                            View Depreciation Schedule
                            {scheduleExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </button>

                          {scheduleExpanded && (
                            <div className="mt-3 border border-gray-200 rounded-lg overflow-hidden overflow-x-auto">
                              {scheduleLoading || !schedule ? (
                                <p className="p-4 text-sm text-gray-500">Loading schedule…</p>
                              ) : schedule.valuation_status !== 'available' ? (
                                <p className="p-4 text-sm text-gray-500">{VALUATION_STATUS_MESSAGES[schedule.valuation_status]}</p>
                              ) : (
                                <table className="w-full text-sm">
                                  <thead className="bg-gray-100">
                                    <tr>
                                      <th className="py-2 px-3 text-left">Year</th>
                                      <th className="py-2 px-3 text-right">Months</th>
                                      <th className="py-2 px-3 text-right">Opening</th>
                                      <th className="py-2 px-3 text-right">Depreciation</th>
                                      <th className="py-2 px-3 text-right">Accumulated</th>
                                      <th className="py-2 px-3 text-right">Closing</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-100 bg-white">
                                    {schedule.schedule.map((row) => (
                                      <tr key={row.year}>
                                        <td className="py-2 px-3">{row.year}</td>
                                        <td className="py-2 px-3 text-right">{row.months_depreciated}</td>
                                        <td className="py-2 px-3 text-right">{formatAmount(row.opening_value)}</td>
                                        <td className="py-2 px-3 text-right">{formatAmount(row.depreciation_charge)}</td>
                                        <td className="py-2 px-3 text-right">{formatAmount(row.accumulated_depreciation)}</td>
                                        <td className="py-2 px-3 text-right">{formatAmount(row.closing_value)}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>

              {canInitiateDisposal && can.initiateDisposal && (
                <Button variant="outline" onClick={() => setDisposalOpen(true)}>Initiate Disposal</Button>
              )}
            </TabsContent>
            <TabsContent value="assignment" className="pt-4">
              {asset.current_assignment ? (
                <div>
                  <p className="text-sm text-gray-500">Currently assigned to</p>
                  <p className="font-medium">{asset.current_assignment.employee_name}</p>
                  <p className="text-sm text-gray-500 mt-2">Since {formatDate(asset.current_assignment.assigned_date)}</p>
                </div>
              ) : (
                <p className="text-gray-500">Not currently assigned.</p>
              )}
            </TabsContent>
            <TabsContent value="maintenance" className="pt-4 space-y-4">
              {openMaintenance ? (
                <div className="p-4 bg-amber-50 rounded-lg border border-amber-200">
                  <p className="font-medium">Currently in repair</p>
                  <p className="text-sm text-gray-600">{openMaintenance.description}</p>
                  <p className="text-sm text-gray-500 mt-1">Since {formatDate(openMaintenance.started_date)}{openMaintenance.vendor ? ` · ${openMaintenance.vendor.name}` : ''}</p>
                  <div className="flex gap-2 mt-3">
                    {can.manageMaintenance && <Button size="sm" onClick={() => setCompleteOpen(true)}>Mark Complete</Button>}
                    {can.manageMaintenance && <Button size="sm" variant="outline" onClick={() => cancelRepair.mutate()} disabled={cancelRepair.isPending}>Cancel</Button>}
                  </div>
                </div>
              ) : (
                canSendToRepair && can.manageMaintenance && (
                  <Button size="sm" onClick={() => setSendToRepairOpen(true)}>Send to Repair</Button>
                )
              )}

              <div className="border border-gray-200 rounded-lg overflow-hidden overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-100">
                    <tr>
                      <th className="py-2 px-3 text-left">Type</th>
                      <th className="py-2 px-3 text-left">Description</th>
                      <th className="py-2 px-3 text-left">Vendor</th>
                      <th className="py-2 px-3 text-left">Started</th>
                      <th className="py-2 px-3 text-left">Ended</th>
                      <th className="py-2 px-3 text-left">Status</th>
                      <th className="py-2 px-3 text-right">Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {maintenanceHistory.length === 0 ? (
                      <tr><td colSpan={7} className="py-6 text-center text-gray-500">No maintenance history.</td></tr>
                    ) : (
                      maintenanceHistory.map((m) => (
                        <tr key={m.uuid}>
                          <td className="py-2 px-3"><MaintenanceTypeLabel type={m.maintenance_type} /></td>
                          <td className="py-2 px-3"><a className="text-blue-700 hover:underline" href={`/ams/maintenance/${m.uuid}`}>{m.description}</a></td>
                          <td className="py-2 px-3">{m.vendor?.name ?? '—'}</td>
                          <td className="py-2 px-3">{formatDate(m.started_date)}</td>
                          <td className="py-2 px-3">{m.ended_date ?? '—'}</td>
                          <td className="py-2 px-3"><MaintenanceStatusBadge status={m.status} /></td>
                          <td className="py-2 px-3 text-right">{m.cost ? formatMoney(m.cost) : '—'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </TabsContent>
            <TabsContent value="documents" className="pt-4">
              <AssetDocuments uuid={uuid} canManage={canManageAssets} />
            </TabsContent>
            <TabsContent value="history" className="pt-4">
              <RecordHistory queryKey={['ams', 'assets', uuid, 'history']} load={() => amsService.getAssetHistory(uuid)} />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {sendToRepairOpen && (
        <SendToRepairDialog saving={sendToRepair.isPending} error={repairError} onClose={() => { setSendToRepairOpen(false); setRepairError(null); }} onSubmit={(v) => sendToRepair.mutate(v)} />
      )}
      {completeOpen && openMaintenance && (
        <CompleteRepairDialog saving={completeRepair.isPending} error={completeError} onClose={() => { setCompleteOpen(false); setCompleteError(null); }} onSubmit={(v) => completeRepair.mutate(v)} />
      )}
      {disposalOpen && (
        <DisposalDialog documents={disposalDocs ?? []} saving={initiateDisposal.isPending} error={disposalError} onClose={() => { setDisposalOpen(false); setDisposalError(null); }} onSubmit={(v) => initiateDisposal.mutate(v)} />
      )}
    </div>
  );
}
