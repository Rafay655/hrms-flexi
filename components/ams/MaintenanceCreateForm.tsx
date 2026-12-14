'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, RequiredLegend } from '@/components/ams/FormField';
import { FormDialog } from '@/components/ams/FormDialog';
import { UnsavedChangesGuard } from '@/components/ams/UnsavedChangesGuard';
import { MAINTENANCE_TYPE_LABEL } from '@/components/ams/MaintenanceBadges';
import { parseApiError } from '@/lib/api-error';
import { NoAccess } from '@/components/ams/NoAccess';
import { useAmsCan } from '@/lib/ams-permissions';
import { amsService } from '@/services/ams.service';
import type { MaintenanceType } from '@/types/ams.types';

const TYPE_HELP: Record<MaintenanceType, string> = {
  repair: 'Takes the asset out of circulation (status: in repair) until the work is completed.',
  scheduled: 'Planned servicing. The asset stays in use.',
  inspection: 'A check or audit. The asset stays in use.',
  amc: 'An annual maintenance contract visit. The asset stays in use.',
};
const today = () => new Date().toISOString().slice(0, 10);
const SELECT = 'h-9 w-full rounded-md border border-gray-300 bg-white px-2 text-sm';

type FieldKey = 'asset_uuid' | 'description' | 'started_date' | 'cost' | 'vendor_uuid';

function NewMaintenanceForm({onComplete,onCancel,preset=''}:{onComplete?:()=>void;onCancel?:()=>void;preset?:string}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [assetSearch, setAssetSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [assetUuid, setAssetUuid] = useState(preset);
  const [pickedLabel, setPickedLabel] = useState('');
  const [form, setForm] = useState({ maintenance_type: 'repair' as MaintenanceType, description: '', started_date: today(), vendor_uuid: '', cost: '', notes: '' });
  const [generalError,setGeneralError]=useState('');
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Partial<Record<FieldKey, string>>>({});

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(assetSearch.trim()), 350);
    return () => clearTimeout(t);
  }, [assetSearch]);

  const assets = useQuery({
    queryKey: ['ams', 'assets', 'maintenance-picker', debouncedSearch],
    queryFn: () => amsService.getAssets({ search: debouncedSearch || undefined, per_page: 20 }),
    enabled: !preset,
    placeholderData: (prev) => prev,
  });
  const vendors = useQuery({ queryKey: ['ams', 'vendors', 'maintenance-form'], queryFn: () => amsService.getVendors({ all: true }) });
  const selectable = (assets.data?.data ?? []).filter((a) => a.status !== 'disposed' && a.status !== 'lost');
  const moreAssets = Math.max(0, (assets.data?.meta?.total ?? 0) - (assets.data?.data?.length ?? 0));

  const dirty = (!preset && assetUuid !== '') || form.maintenance_type !== 'repair' || form.description !== '' || form.started_date !== today()
    || form.vendor_uuid !== '' || form.cost !== '' || form.notes !== '';

  const problems: Partial<Record<FieldKey, string>> = {
    ...(!assetUuid ? { asset_uuid: 'Choose the asset this work is for.' } : {}),
    ...(!form.description.trim() ? { description: 'Describe what needs doing.' } : {}),
    ...(!form.started_date ? { started_date: 'Enter the date the work started.' } : {}),
    ...(form.cost !== '' && Number(form.cost) < 0 ? { cost: 'The cost cannot be negative.' } : {}),
  };
  const shown = (k: FieldKey) => (submitted ? problems[k] : undefined) ?? serverErrors[k];
  const clear = (k: FieldKey) => setServerErrors((e) => ({ ...e, [k]: undefined }));

  const save = useMutation({
    mutationFn: () => amsService.logMaintenance({
      asset_uuid: assetUuid, maintenance_type: form.maintenance_type, description: form.description.trim(), started_date: form.started_date,
      ...(form.vendor_uuid ? { vendor_uuid: form.vendor_uuid } : {}), ...(form.cost ? { cost: Number(form.cost) } : {}), ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
    }),
    onSuccess: (m) => {
      void qc.invalidateQueries({queryKey:['ams','dashboard']});
      if(!onComplete)toast.success('Maintenance logged.');
      qc.invalidateQueries({ queryKey: ['ams', 'maintenance'] });
      qc.invalidateQueries({ queryKey: ['ams', 'assets'] });
      if(onComplete)onComplete();else router.replace(`/ams/maintenance/${m.uuid}`);
    },
    onError: (e: unknown) => {
      // Everything typed stays. Field problems appear under their fields; anything else (a business rule) as a message.
      const { fieldErrors, message } = parseApiError(e);
      const mapped: Partial<Record<FieldKey, string>> = {};
      for (const k of ['asset_uuid', 'description', 'started_date', 'cost', 'vendor_uuid'] as FieldKey[]) {
        if (fieldErrors[k]?.[0]) mapped[k] = fieldErrors[k][0];
      }
      setServerErrors(mapped);
      if (Object.keys(mapped).length === 0) {if(onCancel)setGeneralError(message);else toast.error(message);}
    },
  });

  const submit = () => {
    setGeneralError('');
    setSubmitted(true);
    setServerErrors({});
    if (Object.keys(problems).length > 0) return;
    if(!save.isPending)save.mutate();
  };

  const formFields=(<>
        <CardContent className="grid gap-4">
          <div className="grid gap-1">
            {preset ? (
              <>
                <p className="text-sm font-medium text-gray-900">Asset</p>
                <p className="text-sm text-gray-700" data-testid="preset-asset">Asset selected from the asset page.</p>
              </>
            ) : (
              <>
                <Field label="Asset" id="m-asset-search" required error={shown('asset_uuid')}>
                  <Input placeholder="Search by tag, name or serial…" value={assetSearch} onChange={(e) => setAssetSearch(e.target.value)} />
                </Field>
                <select aria-label="Matching assets" size={5} className="rounded-md border border-gray-300 bg-white p-1 text-sm" value={assetUuid}
                  onChange={(e) => {
                    const a = selectable.find((x) => x.uuid === e.target.value);
                    setAssetUuid(e.target.value);
                    if (a) setPickedLabel(`${a.asset_tag} — ${a.name}`);
                    clear('asset_uuid');
                  }}>
                  <option value="" disabled hidden />   {/* nothing looks selected until the user picks */}
                  {selectable.map((a) => <option key={a.uuid} value={a.uuid}>{a.asset_tag} — {a.name} ({a.status.replace('_', ' ')})</option>)}
                </select>
                <p className="text-xs text-gray-500" aria-live="polite" data-testid="asset-picker-hint">
                  {assets.isFetching ? 'Searching…'
                    : selectable.length === 0 ? (debouncedSearch ? 'No asset matches that search.' : 'There are no assets to log work against.')
                    : moreAssets > 0 ? `Showing the first ${assets.data?.data.length} of ${assets.data?.meta?.total} assets. Type to narrow the list.` : `${selectable.length} asset${selectable.length === 1 ? '' : 's'}.`}
                  {assetUuid && pickedLabel && <span className="ml-1 font-medium text-gray-800" data-testid="picked-asset">Selected: {pickedLabel}</span>}
                </p>
              </>
            )}
          </div>

          <Field label="Type" id="m-type" required hint={TYPE_HELP[form.maintenance_type]}>
            <select className={SELECT} value={form.maintenance_type} onChange={(e) => setForm({ ...form, maintenance_type: e.target.value as MaintenanceType })}>
              {(Object.keys(MAINTENANCE_TYPE_LABEL) as MaintenanceType[]).map((t) => <option key={t} value={t}>{MAINTENANCE_TYPE_LABEL[t]}</option>)}
            </select>
          </Field>

          <Field label="What needs doing" id="m-desc" required error={shown('description')}>
            <Textarea rows={3} value={form.description} onChange={(e) => { setForm({ ...form, description: e.target.value }); clear('description'); }} />
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Started" id="m-start" required error={shown('started_date')}>
              <Input type="date" max={today()} value={form.started_date} onChange={(e) => { setForm({ ...form, started_date: e.target.value }); clear('started_date'); }} />
            </Field>
            <Field label="Estimated cost (PKR)" id="m-cost" optional error={shown('cost')}>
              <Input type="number" min="0" inputMode="decimal" value={form.cost} onChange={(e) => { setForm({ ...form, cost: e.target.value }); clear('cost'); }} />
            </Field>
          </div>

          <Field label="Vendor" id="m-vendor" optional error={shown('vendor_uuid')}>
            <select className={SELECT} value={form.vendor_uuid} onChange={(e) => { setForm({ ...form, vendor_uuid: e.target.value }); clear('vendor_uuid'); }}>
              <option value="">None</option>
              {(vendors.data?.data ?? []).map((v) => <option key={v.uuid} value={v.uuid}>{v.name}</option>)}
            </select>
          </Field>

          <Field label="Notes" id="m-notes" optional>
            <Textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>

        </CardContent></>);
  if(onCancel)return <FormDialog open title="Log maintenance" description="Record a repair, inspection or service for an asset." dirty={dirty} saving={save.isPending} submitLabel="Log maintenance" savingLabel="Saving…" onSubmit={submit} onClose={onCancel} className="rounded-sm border-border font-sidebar [&_[data-slot=card-content]]:p-0 [&_button]:rounded-none [&_input]:rounded-none [&_select]:rounded-none [&_textarea]:rounded-none [&_button[type=submit]]:bg-primary [&_button[type=submit]]:text-primary-foreground"><RequiredLegend/>{generalError&&<p role="alert" className="text-sm text-destructive">{generalError}</p>}{formFields}</FormDialog>;
  return (
    <div className="p-3 max-w-2xl">
      <UnsavedChangesGuard dirty={dirty && !save.isSuccess} />
      <Card>
        <CardHeader>
          <CardTitle>Log maintenance</CardTitle>
          <RequiredLegend />
        </CardHeader>
        {formFields}
        <CardContent>          <div className="flex justify-end gap-2 pt-2">
            <Button asChild variant="outline"><Link href="/ams/maintenance">Cancel</Link></Button>
            <Button className="bg-[#1E1B4B] hover:bg-[#2A2675]" disabled={save.isPending} onClick={submit}>
              {save.isPending ? 'Saving…' : 'Log maintenance'}
            </Button>
          </div>
</CardContent>
      </Card>
    </div>
  );
}

export function MaintenanceCreateForm(props:{onComplete?:()=>void;onCancel?:()=>void;preset?:string}) {
  const can = useAmsCan();
  if (!can.manageMaintenance) return <NoAccess title="Log maintenance" what="log maintenance" backHref="/ams/maintenance" backLabel="Back to maintenance" />;
  return <NewMaintenanceForm {...props}/>;
}
