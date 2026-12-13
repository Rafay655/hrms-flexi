'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CloseMaintenanceDialog, type CloseMaintenanceValues } from '@/components/ams/RecordDialogs';
import { parseApiError, type ParsedApiError } from '@/lib/api-error';
import { MaintenanceStatusBadge, MaintenanceTypeLabel } from '@/components/ams/MaintenanceBadges';
import { amsService } from '@/services/ams.service';
import { formatDate, formatMoney } from '@/lib/ams-format';
import { useAppSelector } from '@/store/hooks';
import type { AmsMaintenanceRecord } from '@/types/ams.types';

type ApiError = { response?: { data?: { message?: string; errors?: Record<string, string[]> } } };
const apiMessage = (e: ApiError, fallback: string) => e?.response?.data?.errors ? Object.values(e.response.data.errors).flat().join(' ') : (e?.response?.data?.message ?? fallback);

function Editor({ m, canManage }: { m: AmsMaintenanceRecord; canManage: boolean }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ description: m.description, vendor_uuid: m.vendor?.uuid ?? '', cost: m.cost ?? '', notes: m.notes ?? '' });
  const [closing, setClosing] = useState<null | 'completed' | 'cancelled'>(null);
  const [closeError, setCloseError] = useState<ParsedApiError | null>(null);
  const vendors = useQuery({ queryKey: ['ams', 'vendors', 'maintenance-detail'], queryFn: () => amsService.getVendors({ all: true }), enabled: canManage && (m.status === 'open' || m.status === 'in_progress') });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['ams', 'maintenance'] }); qc.invalidateQueries({ queryKey: ['ams', 'assets'] }); };

  const save = useMutation({
    mutationFn: () => amsService.updateMaintenance(m.uuid, { description: form.description.trim(), vendor_uuid: form.vendor_uuid || null, cost: form.cost === '' ? null : Number(form.cost), notes: form.notes.trim() || null }),
    onSuccess: () => { toast.success('Saved.'); refresh(); },
    onError: (e: ApiError) => toast.error(apiMessage(e, 'Could not save.')),
  });
  const start = useMutation({
    mutationFn: () => amsService.updateMaintenance(m.uuid, { status: 'in_progress' }),
    onSuccess: () => { toast.success('Marked in progress.'); refresh(); },
    onError: (e: ApiError) => toast.error(apiMessage(e, 'Could not update the status.')),
  });
  const close = useMutation({
    mutationFn: ({ status, values }: { status: 'completed' | 'cancelled'; values: CloseMaintenanceValues }) => amsService.updateMaintenance(m.uuid, { status, resolution_notes: values.resolution_notes ?? null, ...(status === 'completed' && values.cost !== undefined ? { cost: values.cost } : {}) }),
    onSuccess: (_r, { status }) => { toast.success(status === 'completed' ? 'Marked complete.' : 'Record cancelled.'); setClosing(null); setCloseError(null); refresh(); },
    onError: (e: unknown) => setCloseError(parseApiError(e)),   // stays in the open dialog with the notes kept
  });

  const open = m.status === 'open' || m.status === 'in_progress';
  if (!open || !canManage) {
    return (
      <dl className="grid grid-cols-2 gap-4 text-sm">
        <div><dt className="text-gray-500">Vendor</dt><dd className="font-medium">{m.vendor?.name ?? '—'}</dd></div>
        <div><dt className="text-gray-500">Cost</dt><dd className="font-medium">{formatMoney(m.cost)}</dd></div>
        <div className="col-span-2"><dt className="text-gray-500">Notes</dt><dd className="font-medium whitespace-pre-wrap">{m.notes ?? '—'}</dd></div>
        {!open && <div className="col-span-2"><dt className="text-gray-500">Resolution</dt><dd className="font-medium whitespace-pre-wrap" data-testid="resolution">{m.resolution_notes ?? '—'}</dd></div>}
        {!open && <p className="col-span-2 text-xs text-gray-500">This record is closed and can no longer be changed.</p>}
      </dl>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-1"><Label htmlFor="d-desc">Description</Label><Textarea id="d-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-1">
          <Label htmlFor="d-vendor">Vendor</Label>
          <select id="d-vendor" className="h-9 rounded-md border border-gray-300 bg-white px-2 text-sm" value={form.vendor_uuid} onChange={(e) => setForm({ ...form, vendor_uuid: e.target.value })}>
            <option value="">None</option>
            {(vendors.data?.data ?? []).map((v) => <option key={v.uuid} value={v.uuid}>{v.name}</option>)}
          </select>
        </div>
        <div className="grid gap-1"><Label htmlFor="d-cost">Cost (PKR)</Label><Input id="d-cost" type="number" min="0" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} /></div>
      </div>
      <div className="grid gap-1"><Label htmlFor="d-notes">Notes</Label><Textarea id="d-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>

      <div className="flex flex-wrap gap-2">
        <Button className="bg-[#1E1B4B] hover:bg-[#2A2675]" disabled={!form.description.trim() || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save changes'}</Button>
        {m.status === 'open' && <Button variant="outline" disabled={start.isPending} onClick={() => start.mutate()}>Start work</Button>}
        <Button variant="outline" onClick={() => { setCloseError(null); setClosing('completed'); }}>Mark complete</Button>
        <Button variant="ghost" onClick={() => { setCloseError(null); setClosing('cancelled'); }}>Cancel record</Button>
      </div>

      {closing && (
        <CloseMaintenanceDialog mode={closing} initialCost={String(m.cost ?? '')} isRepair={m.maintenance_type === 'repair'}
          saving={close.isPending} error={closeError}
          onClose={() => { setClosing(null); setCloseError(null); }}
          onSubmit={(values) => close.mutate({ status: closing, values })} />
      )}
    </div>
  );
}

export default function MaintenanceDetailPage() {
  const { uuid } = useParams<{ uuid: string }>();
  const canManage = useAppSelector((s) => s.auth.permissions).includes('ams.maintenance.manage');
  const rec = useQuery({ queryKey: ['ams', 'maintenance', uuid], queryFn: () => amsService.getMaintenanceRecord(uuid), retry: false });

  if (rec.isLoading) return <div className="p-6 text-center text-gray-500">Loading…</div>;
  if (rec.isError || !rec.data) return <div className="p-6 text-center text-red-700" role="alert">Could not load this maintenance record.</div>;
  const m = rec.data;

  return (
    <div className="p-3 max-w-2xl">
      <Link href="/ams/maintenance" className="text-sm text-blue-700 hover:underline">← All maintenance</Link>
      <Card className="mt-2">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
          <div>
            <CardTitle className="text-xl"><MaintenanceTypeLabel type={m.maintenance_type} /></CardTitle>
            {m.asset && <p className="text-sm text-gray-600 mt-1"><Link className="text-blue-700 hover:underline" href={`/ams/assets/${m.asset.uuid}`}>{m.asset.asset_tag} — {m.asset.name}</Link></p>}
            <p className="text-xs text-gray-500 mt-1">Started {formatDate(m.started_date)}{m.ended_date ? ` · ended ${formatDate(m.ended_date)}` : ''}{m.reported_by ? ` · reported by ${m.reported_by.name}` : ''}</p>
          </div>
          <MaintenanceStatusBadge status={m.status} />
        </CardHeader>
        <CardContent className="grid gap-4">
          {!(m.status === 'open' || m.status === 'in_progress') || !canManage ? <p className="text-sm whitespace-pre-wrap" data-testid="description">{m.description}</p> : null}
          <Editor key={`${m.uuid}-${m.status}-${m.description}`} m={m} canManage={canManage} />
        </CardContent>
      </Card>
    </div>
  );
}
