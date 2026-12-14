'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppLoader } from '@/components/ui/app-loader';
import { Modal } from '../../connect-central/access/permissions/permission-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ams/FormField';
import { UnsavedChangesGuard } from '@/components/ams/UnsavedChangesGuard';
import { parseApiError } from '@/lib/api-error';
import { validateNumberRange, validateTagFormat, validateWholeNumber } from '@/lib/ams-validation';
import { amsService } from '@/services/ams.service';
import type { AmsSettings } from '@/types/ams.types';
import { useAppSelector } from '@/store/hooks';

const SELECT = 'h-9 w-full rounded-md border border-border bg-background px-2 text-sm disabled:bg-muted';
const DEFAULT_FORMAT = '{CAT}-{YEAR}-{SEQ}';

type FieldKey = 'asset_tag_format' | 'asset_tag_seq_digits' | 'handover_terms' | 'default_depreciation_method' | 'default_useful_life_years' | 'default_residual_value_pct' | 'depreciation_locked_through';

/** Local preview of a tag, mirroring the server's rendering (the saved example comes from the server). */
function previewTag(format: string, digits: number) {
  return (format || DEFAULT_FORMAT).replace('{CAT}', 'IT').replace('{YEAR}', String(new Date().getFullYear())).replace('{SEQ}', '1'.padStart(digits, '0'));
}

const toForm = (data: AmsSettings) => ({
  format: data.asset_tag_format ?? '', digits: String(data.asset_tag_seq_digits), terms: data.handover_terms ?? '',
  method: data.default_depreciation_method ?? '', life: data.default_useful_life_years != null ? String(data.default_useful_life_years) : '',
  residual: data.default_residual_value_pct != null ? String(data.default_residual_value_pct) : '',
  lock: data.depreciation_locked_through ?? '',
});

export default function AmsSettingsPage(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <Settings key={`${user}:${company}`} scope={`${user}:${company}`}/>;}
function Settings({scope}:{scope:string}) {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['ams', 'settings',scope], queryFn: () => amsService.getSettings() });
  if (isLoading) return <AppLoader label="Loading AMS settings…"/>;
  if (isError || !data) return <p className="p-3 text-sm text-red-700">You do not have access to the AMS settings, or they could not be loaded. <button type="button" className="underline" onClick={() => refetch()}>Try again</button></p>;
  return <SettingsForm data={data} />;
}

function SettingsForm({ data }: { data: AmsSettings }) {
  const qc = useQueryClient();
  const canManage = useAppSelector((s) => s.auth.permissions).includes('ams.settings.manage');
  const saved = toForm(data);
  const [f, setF] = useState(saved);
  const [success,setSuccess]=useState(false);const [generalError,setGeneralError]=useState('');
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Partial<Record<FieldKey, string>>>({});

  // Dirty = differs from what the server last gave us, so it clears by itself after a successful save (the query refetches).
  const dirty = (Object.keys(saved) as (keyof typeof saved)[]).some((k) => f[k] !== saved[k]);
  const wdvNeedsResidual = f.method === 'wdv' && (f.residual === '' || Number(f.residual) <= 0);
  const digits = Math.min(8, Math.max(2, Number(f.digits) || 3));

  const problems: Partial<Record<FieldKey, string>> = {
    ...(validateTagFormat(f.format) ? { asset_tag_format: validateTagFormat(f.format) } : {}),
    ...(validateWholeNumber(f.digits, 2, 8, 'Number of digits', true) ? { asset_tag_seq_digits: validateWholeNumber(f.digits, 2, 8, 'Number of digits', true) } : {}),
    ...(validateWholeNumber(f.life, 1, 50, 'Useful life') ? { default_useful_life_years: validateWholeNumber(f.life, 1, 50, 'Useful life') } : {}),
    ...(validateNumberRange(f.residual, 0, 99.99, 'Residual value') ? { default_residual_value_pct: validateNumberRange(f.residual, 0, 99.99, 'Residual value') } : {}),
    ...(f.lock && f.lock > new Date().toISOString().slice(0, 10) ? { depreciation_locked_through: 'The lock date cannot be in the future.' } : {}),
  };
  const shown = (k: FieldKey) => (submitted ? problems[k] : undefined) ?? serverErrors[k];
  const edit = (patch: Partial<typeof f>, clears?: FieldKey) => { setF((cur) => ({ ...cur, ...patch })); if (clears) setServerErrors((e) => ({ ...e, [clears]: undefined })); };

  const save = useMutation({
    mutationFn: () => amsService.updateSettings({
      asset_tag_format: f.format.trim() || null, asset_tag_seq_digits: Number(f.digits), handover_terms: f.terms.trim() || null,
      default_depreciation_method: f.method || null, default_useful_life_years: f.life ? Number(f.life) : null, default_residual_value_pct: f.residual !== '' ? Number(f.residual) : null,
      depreciation_locked_through: f.lock || null,
    }),
    onSuccess: () => { setServerErrors({}); setSubmitted(false); setGeneralError('');setSuccess(true); qc.invalidateQueries({ queryKey: ['ams', 'settings'] }); },
    onError: (e: unknown) => {
      const { fieldErrors, message } = parseApiError(e);
      const mapped: Partial<Record<FieldKey, string>> = {};
      for (const k of ['asset_tag_format', 'asset_tag_seq_digits', 'handover_terms', 'default_depreciation_method', 'default_useful_life_years', 'default_residual_value_pct', 'depreciation_locked_through'] as FieldKey[]) {
        if (fieldErrors[k]?.[0]) mapped[k] = fieldErrors[k][0];
      }
      setServerErrors(mapped);
      setGeneralError(Object.keys(mapped).length?'':message);
    },
  });

  const submit = () => {
    setSubmitted(true);
    setServerErrors({});
    if (Object.keys(problems).length > 0) return;
    if(!save.isPending)save.mutate();
  };

  return (
    <div className="space-y-5 py-2 font-sidebar [&_input]:rounded-none [&_textarea]:rounded-none [&_button]:rounded-none">
      <UnsavedChangesGuard dirty={canManage && dirty} />
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight text-brand-900">AMS Settings</h1>
        <Link href="/ams/settings/bundles" className="text-sm text-primary hover:underline">Asset bundles →</Link>
      </div>
      {!canManage && <p role="status" className="rounded-md border border-gray-200 bg-gray-50 p-3 text-sm text-muted-foreground">You can view these settings but not change them.</p>}
      {canManage && <p className="text-xs text-muted-foreground">Leave a field blank to use the standard value.</p>}

      {generalError&&<p role="alert" className="border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">{generalError}</p>}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
      <Card data-testid="tag-format-card" className="h-full rounded-none border-border shadow-none">
        <CardHeader><CardTitle className="text-base">Asset tag format</CardTitle></CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Format" id="st-format" className="grid gap-1 sm:col-span-2" error={shown('asset_tag_format')}>
              <Input value={f.format} disabled={!canManage} placeholder={DEFAULT_FORMAT} onChange={(e) => edit({ format: e.target.value }, 'asset_tag_format')} />
            </Field>
            <Field label="Number digits" id="st-digits" required error={shown('asset_tag_seq_digits')}>
              <Input type="number" min={2} max={8} value={f.digits} disabled={!canManage} onChange={(e) => edit({ digits: e.target.value }, 'asset_tag_seq_digits')} />
            </Field>
          </div>
          <p className="text-sm text-muted-foreground">Example: <span className="font-mono font-medium" data-testid="tag-example">{previewTag(f.format, digits)}</span></p>
          <p className="text-xs text-muted-foreground">Use {'{CAT}'} (category code), {'{YEAR}'} and {'{SEQ}'} (required, once). Separate tokens with a character such as &quot;-&quot;. Leave blank for {DEFAULT_FORMAT}. Tags already issued are never renamed.</p>
        </CardContent>
      </Card>

      <Card className="h-full rounded-none border-border shadow-none">
        <CardHeader><CardTitle className="text-base">Handover note terms</CardTitle></CardHeader>
        <CardContent className="grid gap-2">
          <Field label="Terms and conditions printed on every new handover note" id="st-terms" error={shown('handover_terms')} hint="Leave blank to use the standard wording. Notes already issued keep the text they were issued with.">
            <Textarea rows={5} maxLength={5000} disabled={!canManage} value={f.terms} placeholder={data.effective.handover_terms} onChange={(e) => edit({ terms: e.target.value }, 'handover_terms')} />
          </Field>
        </CardContent>
      </Card>

      <Card className="h-full rounded-none border-border shadow-none">
        <CardHeader><CardTitle className="text-base">Depreciation defaults for new categories</CardTitle></CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Method" id="st-method" error={shown('default_depreciation_method')}>
              <select className={SELECT} value={f.method} disabled={!canManage} onChange={(e) => edit({ method: e.target.value }, 'default_depreciation_method')}>
                <option value="">Standard (straight line)</option><option value="straight_line">Straight line</option><option value="wdv">Written-down value</option><option value="none">No depreciation</option>
              </select>
            </Field>
            <Field label="Useful life (years)" id="st-life" error={shown('default_useful_life_years')}>
              <Input type="number" min={1} max={50} value={f.life} disabled={!canManage} placeholder="3" onChange={(e) => edit({ life: e.target.value }, 'default_useful_life_years')} />
            </Field>
            <Field label="Residual value (%)" id="st-residual" error={shown('default_residual_value_pct') ?? (wdvNeedsResidual ? 'Written-down value needs a residual value above 0%.' : undefined)}>
              <Input type="number" min={0} max={99.99} value={f.residual} disabled={!canManage} placeholder="10" onChange={(e) => edit({ residual: e.target.value }, 'default_residual_value_pct')} />
            </Field>
          </div>
          <p className="text-xs text-muted-foreground">Used when a new category is created without its own values. Existing categories and assets are not changed.</p>
        </CardContent>
      </Card>

      <Card data-testid="lock-card" className="h-full rounded-none border-border shadow-none">
        <CardHeader><CardTitle className="text-base">Depreciation period lock</CardTitle></CardHeader>
        <CardContent className="grid gap-2">
          <Field label="Depreciation locked through" id="st-lock" error={shown('depreciation_locked_through')}
            hint="Assets purchased on or before this date can no longer have their purchase price, purchase date or depreciation settings changed, so book values already reported stay as they were. Clear the date to unlock. Every change to this date is logged.">
            <Input type="date" max={new Date().toISOString().slice(0, 10)} value={f.lock} disabled={!canManage} onChange={(e) => edit({ lock: e.target.value }, 'depreciation_locked_through')} />
          </Field>
          {data.depreciation_locked_through && f.lock !== data.depreciation_locked_through && f.lock < data.depreciation_locked_through && <p role="alert" className="text-sm text-amber-800">Moving the lock earlier reopens closed periods for editing.</p>}
        </CardContent>
      </Card>

      </div>
      {canManage && (
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-3 border border-border bg-background p-4">
          <span className="text-sm text-muted-foreground" role="status" data-testid="save-state">{dirty ? 'You have unsaved changes.' : 'All changes saved.'}</span>
          {dirty && <Button variant="outline" onClick={() => { setF(saved); setSubmitted(false); setServerErrors({}); }} disabled={save.isPending}>Discard changes</Button>}
          <Button className="bg-primary text-primary-foreground hover:bg-primary/90" disabled={save.isPending || wdvNeedsResidual || !dirty} onClick={submit}>{save.isPending ? 'Saving...' : 'Save settings'}</Button>
        </div>
      )}
      {success&&<Modal title="Settings saved" description="Your AMS configuration has been updated." onClose={()=>setSuccess(false)} footer={<Button onClick={()=>setSuccess(false)}>Done</Button>}><p className="bg-primary/5 p-4 text-sm text-primary">Settings saved successfully.</p></Modal>}
    </div>
  );
}
