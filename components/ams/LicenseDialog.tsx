'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Field, RequiredLegend, fieldAria } from '@/components/ams/FormField';
import { FormDialog } from '@/components/ams/FormDialog';
import { validateWholeNumber } from '@/lib/ams-validation';
import type { ParsedApiError } from '@/lib/api-error';
import type { AmsSoftwareLicense } from '@/types/ams.types';

export interface LicenseValues {
  name: string; publisher_name: string | null; seats_purchased: number; cost_per_seat: number | null; billing_term: string;
  purchase_date: string | null; expiry_date: string | null; notes: string | null; license_type: string | null; is_active: boolean;
  /** undefined = leave the stored key alone; a string = set it; null = remove it. */
  license_key?: string | null;
}
type FieldKey = 'name' | 'publisher_name' | 'seats_purchased' | 'cost_per_seat' | 'billing_term' | 'purchase_date' | 'expiry_date' | 'license_type' | 'license_key' | 'notes';

const toForm = (l?: AmsSoftwareLicense) => ({
  name: l?.name ?? '', publisher: l?.publisher_name ?? '', seats: l ? String(l.seats_purchased) : '1', cost: l?.cost_per_seat ?? '', term: (l?.billing_term ?? 'annual') as string,
  purchase: l?.purchase_date ?? '', expiry: l?.expiry_date ?? '', type: l?.license_type ?? '', key: '', clearKey: false, notes: l?.notes ?? '', active: l ? l.is_active !== false : true,
});

/** Create or edit a software licence. Mounted fresh each time it opens (the parent keys it), so it always starts from `license`. */
export function LicenseDialog({ license, saving, error, onSubmit, onClose }: {
  license?: AmsSoftwareLicense; saving: boolean; error: ParsedApiError | null; onSubmit: (v: LicenseValues) => void; onClose: () => void;
}) {
  const edit = !!license;
  const initial = toForm(license);
  const [f, setF] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [dismissed, setDismissed] = useState<Partial<Record<FieldKey, boolean>>>({});
  const dirty = (Object.keys(initial) as (keyof typeof initial)[]).some((k) => f[k] !== initial[k]);
  const edited = (patch: Partial<typeof f>, k: FieldKey) => { setF((cur) => ({ ...cur, ...patch })); setDismissed((d) => ({ ...d, [k]: true })); };
  const perpetual = f.term === 'perpetual';

  const problems: Partial<Record<FieldKey, string>> = {
    ...(!f.name.trim() ? { name: 'Enter the licence name.' } : f.name.trim().length > 200 ? { name: 'The name can be at most 200 characters.' } : {}),
    ...(f.publisher.trim().length > 200 ? { publisher_name: 'The publisher can be at most 200 characters.' } : {}),
    ...(validateWholeNumber(f.seats, 1, 1_000_000, 'Seats purchased', true) ? { seats_purchased: validateWholeNumber(f.seats, 1, 1_000_000, 'Seats purchased', true) } : {}),
    ...(f.cost !== '' && Number(f.cost) < 0 ? { cost_per_seat: 'The cost per seat cannot be negative.' } : {}),
    // The server requires an expiry date for monthly and annual licences, forbids one for perpetual, and rejects expiry before purchase.
    ...(!perpetual && !f.expiry ? { expiry_date: 'A monthly or annual licence needs an expiry date.' } : {}),
    ...(!perpetual && f.expiry && f.purchase && f.expiry < f.purchase ? { expiry_date: 'The expiry date cannot be before the purchase date.' } : {}),
    ...(f.key.length > 500 ? { license_key: 'The key can be at most 500 characters.' } : {}),
  };
  const serverFor = (k: FieldKey) => (!dismissed[k] ? error?.fieldErrors[k]?.[0] : undefined);
  const shown = (k: FieldKey) => (submitted ? problems[k] : undefined) ?? serverFor(k);
  const generalError = error && Object.keys(error.fieldErrors).length === 0 ? error.message : undefined;

  const submit = () => {
    setSubmitted(true);
    setDismissed({});
    if (Object.keys(problems).length > 0) return;
    const blank = (s: string) => (s.trim() === '' ? null : s.trim());
    onSubmit({
      name: f.name.trim(), publisher_name: blank(f.publisher), seats_purchased: Number(f.seats), cost_per_seat: f.cost === '' ? null : Number(f.cost),
      billing_term: f.term, purchase_date: f.purchase || null, expiry_date: perpetual ? null : f.expiry || null, notes: blank(f.notes),
      license_type: f.type || null, is_active: f.active,
      ...(f.clearKey ? { license_key: null } : f.key ? { license_key: f.key } : {}),
    });
  };

  return (
    <FormDialog open wide title={edit ? 'Edit License' : 'Add License'} description={edit ? 'Update the licence details.' : 'Record a software licence and its seats.'}
      dirty={dirty} saving={saving} submitLabel={edit ? 'Save changes' : 'Add License'} savingLabel="Saving…" onSubmit={submit} onClose={onClose} className="rounded-sm border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none [&_select]:rounded-none [&_textarea]:rounded-none [&_button[type=submit]]:bg-primary [&_button[type=submit]]:text-primary-foreground">
      <RequiredLegend />
      {generalError && <p role="alert" className="rounded-sm border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">{generalError}</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Name" id="lic-name" required error={shown('name')}><Input value={f.name} onChange={(e) => edited({ name: e.target.value }, 'name')} /></Field>
        <Field label="Publisher" id="lic-publisher" optional error={shown('publisher_name')}><Input value={f.publisher} onChange={(e) => edited({ publisher: e.target.value }, 'publisher_name')} /></Field>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Seats purchased" id="lic-seats" required error={shown('seats_purchased')}><Input type="number" min={1} value={f.seats} onChange={(e) => edited({ seats: e.target.value }, 'seats_purchased')} /></Field>
        <Field label="Cost / seat (PKR)" id="lic-cost" optional error={shown('cost_per_seat')}><Input type="number" min={0} inputMode="decimal" value={f.cost} onChange={(e) => edited({ cost: e.target.value }, 'cost_per_seat')} /></Field>
        <Field label="Billing term" id="lic-term" required manual error={shown('billing_term')}>
          <Select value={f.term} onValueChange={(v) => edited({ term: v, ...(v === 'perpetual' ? { expiry: '' } : {}) }, 'billing_term')}>
            <SelectTrigger id="lic-term" className="w-full" {...fieldAria('lic-term', shown('billing_term'))}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="monthly">Monthly</SelectItem>
              <SelectItem value="annual">Annual</SelectItem>
              <SelectItem value="perpetual">Perpetual</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Purchase date" id="lic-purchase" optional error={shown('purchase_date')}><Input type="date" value={f.purchase} onChange={(e) => edited({ purchase: e.target.value }, 'purchase_date')} /></Field>
        {perpetual
          ? <div className="grid gap-1"><p className="text-sm font-medium">Expiry date</p><p className="text-xs text-muted-foreground">A perpetual licence does not expire.</p></div>
          : <Field label="Expiry date" id="lic-expiry" required error={shown('expiry_date')}><Input type="date" min={f.purchase || undefined} value={f.expiry} onChange={(e) => edited({ expiry: e.target.value }, 'expiry_date')} /></Field>}
      </div>
      <Field label="Licence type" id="lic-type" optional error={shown('license_type')}>
        <select className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm" value={f.type} onChange={(e) => edited({ type: e.target.value }, 'license_type')}>
          <option value="">Not specified</option><option value="perpetual">Perpetual</option><option value="subscription">Subscription</option><option value="volume">Volume</option><option value="concurrent">Concurrent</option>
        </select>
      </Field>
      <div className="grid gap-1">
        <Field label={edit ? 'New licence key' : 'Licence key'} id="lic-key" optional error={shown('license_key')}
          hint={edit ? 'Stored encrypted. Leave blank to keep the current key.' : 'Stored encrypted.'}>
          <Input type="password" autoComplete="off" disabled={f.clearKey} value={f.key} onChange={(e) => edited({ key: e.target.value }, 'license_key')} />
        </Field>
        {edit && license?.has_license_key && (
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={f.clearKey} onChange={(e) => setF((cur) => ({ ...cur, clearKey: e.target.checked, key: e.target.checked ? '' : cur.key }))} /> Remove the stored key</label>
        )}
      </div>
      <Field label="Notes" id="lic-notes" optional error={shown('notes')}><Textarea rows={2} value={f.notes} onChange={(e) => edited({ notes: e.target.value }, 'notes')} /></Field>
      {edit && (
        <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-3 py-2">
          <div><Label htmlFor="lic-active">Active</Label><p className="text-xs text-muted-foreground">Inactive licences cannot receive new seats and raise no expiry alerts.</p></div>
          <Switch id="lic-active" checked={f.active} onCheckedChange={(v) => setF((cur) => ({ ...cur, active: v }))} />
        </div>
      )}
    </FormDialog>
  );
}
