'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Field, RequiredLegend, fieldAria } from '@/components/ams/FormField';
import { FormDialog } from '@/components/ams/FormDialog';
import { validateNumberRange, validateWholeNumber } from '@/lib/ams-validation';
import type { ParsedApiError } from '@/lib/api-error';
import type { AmsCategory } from '@/types/ams.types';

export type CategoryValues = Pick<AmsCategory, 'code' | 'name' | 'icon' | 'depreciation_method' | 'useful_life_years' | 'residual_value_pct' | 'requires_serial' | 'is_active'>;
type FieldKey = 'code' | 'name' | 'icon' | 'depreciation_method' | 'useful_life_years' | 'residual_value_pct';

const DEFAULTS = { code: '', name: '', icon: '', method: 'straight_line', life: '3', residual: '10', requiresSerial: true, active: true };
const toForm = (c?: AmsCategory) => c ? {
  code: c.code, name: c.name, icon: c.icon ?? '', method: c.depreciation_method, life: String(c.useful_life_years ?? ''), residual: String(c.residual_value_pct ?? ''),
  requiresSerial: c.requires_serial, active: c.is_active,
} : DEFAULTS;

/** Create or edit an asset category. Mounted fresh each time it opens (the parent keys it), so it always starts from `category`. */
export function CategoryDialog({ category, saving, error, onSubmit, onClose }: {
  category?: AmsCategory; saving: boolean; error: ParsedApiError | null; onSubmit: (v: CategoryValues) => void; onClose: () => void;
}) {
  const edit = !!category;
  const initial = toForm(category);
  const [f, setF] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [dismissed, setDismissed] = useState<Partial<Record<FieldKey, boolean>>>({});
  const dirty = (Object.keys(initial) as (keyof typeof initial)[]).some((k) => f[k] !== initial[k]);
  const edited = (patch: Partial<typeof f>, k: FieldKey) => { setF((cur) => ({ ...cur, ...patch })); setDismissed((d) => ({ ...d, [k]: true })); };

  const wdvNeedsResidual = f.method === 'wdv' && (f.residual === '' || Number(f.residual) <= 0);
  const problems: Partial<Record<FieldKey, string>> = {
    ...(!f.code.trim() ? { code: 'Enter a short code, for example LAPTOP.' } : f.code.trim().length > 20 ? { code: 'The code can be at most 20 characters.' } : {}),
    ...(!f.name.trim() ? { name: 'Enter the category name.' } : f.name.trim().length > 100 ? { name: 'The name can be at most 100 characters.' } : {}),
    ...(f.icon.length > 50 ? { icon: 'The icon name can be at most 50 characters.' } : {}),
    ...(validateWholeNumber(f.life, 1, 50, 'Useful life') ? { useful_life_years: validateWholeNumber(f.life, 1, 50, 'Useful life') } : {}),
    ...(validateNumberRange(f.residual, 0, 99.99, 'Residual value') ? { residual_value_pct: validateNumberRange(f.residual, 0, 99.99, 'Residual value') } : wdvNeedsResidual ? { residual_value_pct: 'Written-down value needs a residual value above 0%.' } : {}),
  };
  // A server complaint shows under its field until that field is edited again.
  const serverFor = (k: FieldKey) => (!dismissed[k] ? error?.fieldErrors[k]?.[0] : undefined);
  const shown = (k: FieldKey) => (submitted ? problems[k] : undefined) ?? serverFor(k);
  const generalError = error && Object.keys(error.fieldErrors).length === 0 ? error.message : undefined;

  const submit = () => {
    setSubmitted(true);
    setDismissed({});
    if (Object.keys(problems).length > 0) return;
    onSubmit({
      code: f.code.trim(), name: f.name.trim(), icon: f.icon.trim() || null, depreciation_method: f.method as CategoryValues['depreciation_method'],
      useful_life_years: Number(f.life), residual_value_pct: Number(f.residual), requires_serial: f.requiresSerial, is_active: f.active,
    });
  };

  return (
    <FormDialog open wide className="rounded-sm border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none [&_label]:text-xs [&_button[type=submit]]:bg-primary [&_button[type=submit]]:text-primary-foreground" title={edit ? 'Edit Category' : 'Add Asset Category'} description={edit ? 'Update the category details.' : 'Create a new asset category.'}
      dirty={dirty} saving={saving} submitLabel={edit ? 'Save changes' : 'Create'} savingLabel={edit ? 'Saving…' : 'Creating…'} onSubmit={submit} onClose={onClose}>
      <RequiredLegend />
      {generalError && <p role="alert" className="rounded-md border border-destructive/20 bg-destructive/5 p-3 text-xs text-destructive">{generalError}</p>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Code" id="cat-code" required error={shown('code')} hint="Used to build asset tags."><Input value={f.code} placeholder="e.g. LAPTOP" onChange={(e) => edited({ code: e.target.value }, 'code')} /></Field>
        <Field label="Name" id="cat-name" required error={shown('name')}><Input value={f.name} placeholder="e.g. Laptops" onChange={(e) => edited({ name: e.target.value }, 'name')} /></Field>
      </div>
      <Field label="Icon" id="cat-icon" optional error={shown('icon')}><Input value={f.icon} placeholder="e.g. laptop" onChange={(e) => edited({ icon: e.target.value }, 'icon')} /></Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Depreciation method" id="cat-method" manual error={shown('depreciation_method')}>
          <Select value={f.method} onValueChange={(v) => edited({ method: v }, 'depreciation_method')}>
            <SelectTrigger id="cat-method" className="w-full" {...fieldAria('cat-method', shown('depreciation_method'))}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="straight_line">Straight Line</SelectItem>
              <SelectItem value="wdv">Written Down Value</SelectItem>
              <SelectItem value="none">None</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label="Useful life (years)" id="cat-life" error={shown('useful_life_years')}><Input type="number" min={1} max={50} value={f.life} onChange={(e) => edited({ life: e.target.value }, 'useful_life_years')} /></Field>
        <Field label="Residual value (%)" id="cat-residual" error={shown('residual_value_pct') ?? (wdvNeedsResidual && !submitted ? 'Written-down value needs a residual value above 0%.' : undefined)}>
          <Input type="number" min={0} max={99.99} value={f.residual} onChange={(e) => edited({ residual: e.target.value }, 'residual_value_pct')} />
        </Field>
      </div>
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-3 py-2">
        <div><Label htmlFor="cat-serial">Requires serial number</Label><p className="text-xs text-muted-foreground">Assets in this category cannot be registered without one.</p></div>
        <Switch id="cat-serial" checked={f.requiresSerial} onCheckedChange={(v) => setF((cur) => ({ ...cur, requiresSerial: v }))} />
      </div>
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-3 py-2">
        <div><Label htmlFor="cat-active">Active</Label><p className="text-xs text-muted-foreground">Inactive categories are hidden when registering new assets.</p></div>
        <Switch id="cat-active" checked={f.active} onCheckedChange={(v) => setF((cur) => ({ ...cur, active: v }))} />
      </div>
    </FormDialog>
  );
}
