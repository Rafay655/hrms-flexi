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
import { formatAmount } from '@/lib/ams-format';
import { parseApiError } from '@/lib/api-error';
import { validateNumberRange, validateWholeNumber } from '@/lib/ams-validation';
import { amsService } from '@/services/ams.service';
import type { AmsAsset } from '@/types/ams.types';

const SELECT = 'h-9 w-full rounded-md border border-gray-300 bg-white px-2 text-sm disabled:bg-gray-100';
const METHOD_LABEL: Record<string, string> = { straight_line: 'Straight line', wdv: 'Written-down value', none: 'No depreciation' };

type FieldKey = 'category_uuid' | 'asset_type_uuid' | 'name' | 'make' | 'model' | 'color' | 'serial_number' | 'condition' | 'vendor_uuid' | 'invoice_number'
  | 'purchase_date' | 'purchase_price' | 'warranty_expiry' | 'location_uuid' | 'department_id' | 'notes' | 'depreciation_method' | 'useful_life_years' | 'residual_value_pct';
const SERVER_FIELDS: FieldKey[] = ['category_uuid', 'asset_type_uuid', 'name', 'make', 'model', 'color', 'serial_number', 'condition', 'vendor_uuid', 'invoice_number',
  'purchase_date', 'purchase_price', 'warranty_expiry', 'location_uuid', 'department_id', 'notes', 'depreciation_method', 'useful_life_years', 'residual_value_pct'];

function useDebounced<T>(value: T, ms = 400): T {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/**
 * Register (create) and edit share this form. Depreciation fields are optional on create: blank means "use the
 * asset type's override, else the category default", exactly what the server does, and the preview panel shows the
 * result before anything is saved. On edit they are pre-filled with the asset's stored configuration. The asset's
 * status is never editable here: it moves only through assignment, maintenance and disposal.
 */
export function AssetForm({ mode, asset,onComplete,onCancel }: { mode: 'create' | 'edit'; asset?: AmsAsset;onComplete?:(asset:AmsAsset)=>void;onCancel?:()=>void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const edit = mode === 'edit';

  const initial = {
    category_uuid: asset?.category?.uuid ?? '', asset_type_uuid: asset?.asset_type?.uuid ?? '', name: asset?.name ?? '', make: asset?.make ?? '', model: asset?.model ?? '',
    serial_number: asset?.serial_number ?? '', color: asset?.color ?? '', vendor_uuid: asset?.vendor?.uuid ?? '', invoice_number: asset?.invoice_number ?? '',
    purchase_date: asset?.purchase_date ?? '', purchase_price: asset?.purchase_price != null ? String(asset.purchase_price) : '', warranty_expiry: asset?.warranty_expiry ?? '',
    location_uuid: asset?.location?.uuid ?? '', department_id: asset?.department ? String(asset.department.id) : '', condition: asset?.condition ?? 'new', notes: asset?.notes ?? '',
    depreciation_method: edit ? (asset?.depreciation_method ?? '') : '', useful_life_years: edit && asset ? String(asset.useful_life_years ?? '') : '',
    residual_value_pct: edit && asset ? String(asset.residual_value_pct ?? '') : '',
  };
  const [f, setF] = useState(initial);
  const [generalError,setGeneralError]=useState('');
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const set = (k: keyof typeof f, v: string) => { setF((s) => ({ ...s, [k]: v })); setServerErrors((e) => ({ ...e, [k]: undefined })); };

  const categoriesRes = useQuery({ queryKey: ['ams', 'categories', 'all'], queryFn: () => amsService.getCategories({ active_only: true, all: true }) }).data?.data ?? [];
  const categories = categoriesRes;
  const types = useQuery({ queryKey: ['ams', 'asset-types', f.category_uuid], queryFn: () => amsService.getAssetTypesForCategory(f.category_uuid), enabled: !!f.category_uuid }).data ?? [];
  const vendors = useQuery({ queryKey: ['ams', 'vendors', 'all'], queryFn: () => amsService.getVendors({ all: true }) }).data?.data ?? [];
  const placement = useQuery({ queryKey: ['ams', 'placement-options'], queryFn: () => amsService.getPlacementOptions() }).data;
  const serialRequired = categories.find((c) => c.uuid === f.category_uuid)?.requires_serial === true;

  const depPayload = {
    ...(f.depreciation_method ? { depreciation_method: f.depreciation_method } : {}),
    ...(f.useful_life_years ? { useful_life_years: Number(f.useful_life_years) } : {}),
    ...(f.residual_value_pct !== '' ? { residual_value_pct: Number(f.residual_value_pct) } : {}),
  };
  const previewInput = useDebounced({
    category_uuid: f.category_uuid, ...(f.asset_type_uuid ? { asset_type_uuid: f.asset_type_uuid } : {}),
    purchase_date: f.purchase_date, purchase_price: f.purchase_price === '' ? null : Number(f.purchase_price), ...depPayload,
  });
  const ready = !!previewInput.category_uuid && !!previewInput.purchase_date && previewInput.purchase_price !== null;
  const preview = useQuery({ queryKey: ['ams', 'depreciation-preview', previewInput], queryFn: () => amsService.previewDepreciation(previewInput), enabled: ready, retry: false });

  const save = useMutation({
    mutationFn: () => {
      const common = {
        category_uuid: f.category_uuid, asset_type_uuid: f.asset_type_uuid, name: f.name, make: f.make || null, model: f.model || null, serial_number: f.serial_number || null,
        color: f.color || null, invoice_number: f.invoice_number || null, purchase_date: f.purchase_date || null, purchase_price: f.purchase_price === '' ? null : Number(f.purchase_price),
        warranty_expiry: f.warranty_expiry || null, vendor_uuid: f.vendor_uuid || null, location_uuid: f.location_uuid || null,
        department_id: f.department_id ? Number(f.department_id) : null, condition: f.condition, notes: f.notes || null, ...depPayload,
      };
      if (edit && asset) return amsService.updateAsset(asset.uuid, common);
      // create: blank optional values are left out rather than sent as null
      return amsService.createAsset(Object.fromEntries(Object.entries(common).filter(([, v]) => v !== null && v !== '')));
    },
    onSuccess: (saved) => {
      void qc.invalidateQueries({queryKey:['ams','dashboard']});
      if(!onComplete)toast.success(edit ? 'Asset updated.' : `Asset ${saved.asset_tag} registered.`);
      qc.invalidateQueries({ queryKey: ['ams', 'assets'] });
      qc.invalidateQueries({ queryKey: ['ams', 'asset', saved.uuid] });
      if(onComplete)onComplete(saved);else router.replace(`/ams/assets/${saved.uuid}`);
    },
    onError: (e: unknown) => {
      // Everything typed stays. A problem with one field shows under that field; a rule that belongs to no field is a message.
      const { fieldErrors, message } = parseApiError(e);
      const mapped: Partial<Record<FieldKey, string>> = {};
      for (const k of SERVER_FIELDS) if (fieldErrors[k]?.[0]) mapped[k] = fieldErrors[k][0];
      setServerErrors(mapped);
      if (Object.keys(mapped).length === 0) {if(onCancel)setGeneralError(message);else toast.error(message);}
    },
  });

  const terminal = edit && (asset?.status === 'disposed' || asset?.status === 'lost');
  // D-1: inside a closed depreciation period the price, purchase date and depreciation settings are read-only (the server refuses changes too)
  const locked = edit && asset?.financials_locked === true;
  const p = preview.data;
  const wdvNeedsResidual = f.depreciation_method === 'wdv' && (f.residual_value_pct === '' || Number(f.residual_value_pct) <= 0);
  const dirty = (Object.keys(initial) as (keyof typeof initial)[]).some((k) => f[k] !== initial[k]);

  const problems: Partial<Record<FieldKey, string>> = {
    ...(!f.category_uuid ? { category_uuid: 'Choose a category.' } : {}),
    ...(f.category_uuid && !f.asset_type_uuid ? { asset_type_uuid: 'Choose an asset type.' } : {}),
    ...(!f.category_uuid && !f.asset_type_uuid ? { asset_type_uuid: 'Choose a category first, then its asset type.' } : {}),
    ...(!f.name.trim() ? { name: 'Enter a name for the asset.' } : {}),
    ...(serialRequired && !f.serial_number.trim() ? { serial_number: 'This category requires a serial number.' } : {}),
    ...(f.purchase_price !== '' && Number(f.purchase_price) < 0 ? { purchase_price: 'The price cannot be negative.' } : {}),
    ...(f.purchase_date && f.warranty_expiry && f.warranty_expiry < f.purchase_date ? { warranty_expiry: 'The warranty cannot expire before the purchase date.' } : {}),
    ...(validateWholeNumber(f.useful_life_years, 1, 50, 'Useful life') ? { useful_life_years: validateWholeNumber(f.useful_life_years, 1, 50, 'Useful life') } : {}),
    ...(validateNumberRange(f.residual_value_pct, 0, 99.99, 'Residual value') ? { residual_value_pct: validateNumberRange(f.residual_value_pct, 0, 99.99, 'Residual value') } : {}),
  };
  const shown = (k: FieldKey) => (submitted ? problems[k] : undefined) ?? serverErrors[k];

  const submit = () => {
    setGeneralError('');
    setSubmitted(true);
    setServerErrors({});
    if (Object.keys(problems).length > 0 || wdvNeedsResidual) return;
    if(!save.isPending)save.mutate();
  };

  const formFields=(<>
      <Card>
        <CardHeader>
          <CardTitle>{edit ? `Edit ${asset?.asset_tag ?? 'asset'}` : 'Register New Asset'}</CardTitle>
          <RequiredLegend />
        </CardHeader>
        <CardContent className="grid gap-4">
          {locked && <p role="alert" data-testid="financials-locked" className="rounded-md border border-blue-300 bg-blue-50 p-3 text-sm text-blue-900">Depreciation is locked for this asset&apos;s period, so its purchase date, purchase price and depreciation settings can&apos;t be changed. Everything else can still be edited.</p>}
          {terminal && <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">This asset is {asset?.status}. Changing its purchase date, price or depreciation settings alters recorded values; its status cannot be changed here.</p>}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Category" id="af-category" required error={shown('category_uuid')}>
              <select className={SELECT} value={f.category_uuid} onChange={(e) => { set('category_uuid', e.target.value); set('asset_type_uuid', ''); }}>
                <option value="">Select category</option>{categories.map((c) => <option key={c.uuid} value={c.uuid}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Asset Type" id="af-type" required error={shown('asset_type_uuid')} hint={!f.category_uuid ? 'Choose a category first.' : undefined}>
              <select className={SELECT} value={f.asset_type_uuid} disabled={!f.category_uuid} onChange={(e) => set('asset_type_uuid', e.target.value)}>
                <option value="">Select type</option>{types.map((t) => <option key={t.uuid} value={t.uuid}>{t.name}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Asset Name" id="af-name" required error={shown('name')}>
            <Input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Dell Latitude 5440" />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Make" id="af-make" optional error={shown('make')}><Input value={f.make} onChange={(e) => set('make', e.target.value)} /></Field>
            <Field label="Model" id="af-model" optional error={shown('model')}><Input value={f.model} onChange={(e) => set('model', e.target.value)} /></Field>
            <Field label="Colour" id="af-color" optional error={shown('color')}><Input value={f.color} onChange={(e) => set('color', e.target.value)} /></Field>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Serial Number" id="af-serial" required={serialRequired} optional={!serialRequired} error={shown('serial_number')} hint={serialRequired ? 'The selected category requires a serial number.' : undefined}>
              <Input value={f.serial_number} onChange={(e) => set('serial_number', e.target.value)} />
            </Field>
            <Field label="Condition" id="af-condition" required error={shown('condition')}>
              <select className={SELECT} value={f.condition} onChange={(e) => set('condition', e.target.value)}>
                {['new', 'good', 'fair', 'poor'].map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Vendor" id="af-vendor" optional error={shown('vendor_uuid')}>
              <select className={SELECT} value={f.vendor_uuid} onChange={(e) => set('vendor_uuid', e.target.value)}>
                <option value="">None</option>{vendors.map((v) => <option key={v.uuid} value={v.uuid}>{v.name}</option>)}
              </select>
            </Field>
            <Field label="Invoice #" id="af-invoice" optional error={shown('invoice_number')}><Input value={f.invoice_number} onChange={(e) => set('invoice_number', e.target.value)} /></Field>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Purchase Date" id="af-pdate" optional error={shown('purchase_date')} hint={locked ? 'Locked: this period is closed.' : undefined}><Input type="date" disabled={locked} value={f.purchase_date} onChange={(e) => set('purchase_date', e.target.value)} /></Field>
            <Field label="Purchase Price (PKR)" id="af-price" optional error={shown('purchase_price')}><Input type="number" min="0" inputMode="decimal" disabled={locked} value={f.purchase_price} onChange={(e) => set('purchase_price', e.target.value)} /></Field>
            <Field label="Warranty Expiry" id="af-warranty" optional error={shown('warranty_expiry')}><Input type="date" min={f.purchase_date || undefined} value={f.warranty_expiry} onChange={(e) => set('warranty_expiry', e.target.value)} /></Field>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Location (branch)" id="af-location" optional error={shown('location_uuid')}>
              <select className={SELECT} value={f.location_uuid} onChange={(e) => set('location_uuid', e.target.value)}>
                <option value="">None</option>{(placement?.branches ?? []).map((b) => <option key={b.uuid} value={b.uuid}>{b.name}</option>)}
              </select>
            </Field>
            <Field label="Department" id="af-dept" optional error={shown('department_id')}>
              <select className={SELECT} value={f.department_id} onChange={(e) => set('department_id', e.target.value)}>
                <option value="">None</option>{(placement?.departments ?? []).map((d) => <option key={d.id} value={String(d.id)}>{d.name}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Notes" id="af-notes" optional error={shown('notes')}><Textarea rows={2} value={f.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
        </CardContent>
      </Card>

      <Card data-testid="depreciation-section">
        <CardHeader><CardTitle className="text-base">Depreciation</CardTitle></CardHeader>
        <CardContent className="grid gap-4">
          {!edit && <p className="text-sm text-gray-500">Leave these blank to use the asset type&apos;s setting, or the category default.</p>}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Method" id="af-method" error={shown('depreciation_method')}>
              <select className={SELECT} disabled={locked} value={f.depreciation_method} onChange={(e) => set('depreciation_method', e.target.value)}>
                {!edit && <option value="">Default</option>}
                <option value="straight_line">Straight line</option><option value="wdv">Written-down value</option><option value="none">No depreciation</option>
              </select>
            </Field>
            <Field label="Useful life (years)" id="af-life" error={shown('useful_life_years')}><Input type="number" min={1} max={50} disabled={locked} value={f.useful_life_years} onChange={(e) => set('useful_life_years', e.target.value)} /></Field>
            <Field label="Residual value (%)" id="af-residual" error={shown('residual_value_pct') ?? (wdvNeedsResidual ? 'Written-down value needs a residual value above 0%.' : undefined)}>
              <Input type="number" min={0} max={99.99} disabled={locked} value={f.residual_value_pct} onChange={(e) => set('residual_value_pct', e.target.value)} />
            </Field>
          </div>

          <div data-testid="depreciation-preview" className="rounded-md border border-gray-200 bg-gray-50 p-3 text-sm">
            <p className="mb-2 font-medium text-gray-700">Preview</p>
            {!ready ? <p className="text-gray-500">Choose a category, purchase date and price to preview depreciation.</p>
              : preview.isLoading ? <p className="text-gray-500">Calculating…</p>
              : preview.isError ? <p className="text-red-700">{parseApiError(preview.error).message}</p>
              : p && (
                <div className="space-y-2">
                  <p>{METHOD_LABEL[p.depreciation_method] ?? p.depreciation_method} · {p.useful_life_years} years · {p.residual_value_pct}% residual</p>
                  {p.valuation_status === 'available' || p.valuation_status === 'none' ? (
                    <p>Book value today: <strong>PKR {formatAmount(p.book_value)}</strong> (accumulated PKR {formatAmount(p.accumulated_depreciation)})</p>
                  ) : <p className="text-amber-800">No valuation: {p.valuation_status.replace(/_/g, ' ')}.</p>}
                  {p.schedule.length > 0 && (
                    <table className="w-full text-xs"><thead><tr className="text-left text-gray-500"><th>Year</th><th>Charge</th><th>Closing value</th></tr></thead>
                      <tbody>{p.schedule.map((r) => <tr key={r.year}><td>{r.year}</td><td>{formatAmount(r.depreciation_charge)}</td><td>{formatAmount(r.closing_value)}</td></tr>)}</tbody></table>
                  )}
                </div>
              )}
          </div>
        </CardContent>
      </Card>

</>);
  if(onCancel)return <FormDialog open title="Register Asset" description="Register the asset, purchase details and depreciation settings." dirty={dirty} saving={save.isPending} submitLabel="Register Asset" savingLabel="Saving…" onSubmit={submit} onClose={onCancel} className="rounded-sm border-border font-sidebar [&_[data-slot=card]]:border-0 [&_[data-slot=card]]:shadow-none [&_[data-slot=card-header]]:hidden [&_[data-slot=card-content]]:p-0 [&_button]:rounded-none [&_input]:rounded-none [&_select]:rounded-none [&_textarea]:rounded-none [&_button[type=submit]]:bg-primary [&_button[type=submit]]:text-primary-foreground"><RequiredLegend/>{generalError&&<p role="alert" className="text-sm text-destructive">{generalError}</p>}{formFields}</FormDialog>;
  return (
    <div className="p-3 max-w-3xl space-y-4">
      <UnsavedChangesGuard dirty={dirty && !save.isSuccess} />
      {formFields}

      <div className="flex justify-end gap-2">
        <Button asChild variant="outline"><Link href={edit && asset ? `/ams/assets/${asset.uuid}` : '/ams/assets'}>Cancel</Link></Button>
        <Button className="bg-[#1E1B4B] hover:bg-[#2A2675]" disabled={save.isPending} onClick={submit}>
          {save.isPending ? 'Saving...' : edit ? 'Save changes' : 'Register Asset'}
        </Button>
      </div>
    </div>
  );
}
