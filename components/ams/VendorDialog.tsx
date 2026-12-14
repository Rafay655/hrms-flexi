'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Field, RequiredLegend } from '@/components/ams/FormField';
import { FormDialog } from '@/components/ams/FormDialog';
import type { ParsedApiError } from '@/lib/api-error';
import type { AmsVendor } from '@/types/ams.types';

export type VendorValues = Pick<AmsVendor, 'name' | 'contact_person' | 'phone' | 'email' | 'address' | 'ntn_number' | 'vendor_type' | 'is_active'>;
type FieldKey = 'name' | 'contact_person' | 'phone' | 'email' | 'address' | 'ntn_number' | 'vendor_type';

const toForm = (v?: AmsVendor) => ({
  name: v?.name ?? '', contact_person: v?.contact_person ?? '', phone: v?.phone ?? '', email: v?.email ?? '', address: v?.address ?? '',
  ntn_number: v?.ntn_number ?? '', vendor_type: v?.vendor_type ?? '', active: v?.is_active ?? true,
});
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Create or edit a vendor. Mounted fresh each time it opens (the parent keys it), so it always starts from `vendor`. */
export function VendorDialog({ vendor, saving, error, onSubmit, onClose }: {
  vendor?: AmsVendor; saving: boolean; error: ParsedApiError | null; onSubmit: (v: VendorValues) => void; onClose: () => void;
}) {
  const edit = !!vendor;
  const initial = toForm(vendor);
  const [f, setF] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [dismissed, setDismissed] = useState<Partial<Record<FieldKey, boolean>>>({});
  const dirty = (Object.keys(initial) as (keyof typeof initial)[]).some((k) => f[k] !== initial[k]);
  const edited = (k: FieldKey, v: string) => { setF((cur) => ({ ...cur, [k]: v })); setDismissed((d) => ({ ...d, [k]: true })); };

  const tooLong = (v: string, max: number, label: string) => (v.trim().length > max ? `${label} can be at most ${max} characters.` : undefined);
  const problems: Partial<Record<FieldKey, string>> = {
    ...(!f.name.trim() ? { name: 'Enter the vendor name.' } : tooLong(f.name, 200, 'The name') ? { name: tooLong(f.name, 200, 'The name') } : {}),
    ...(tooLong(f.contact_person, 100, 'The contact person') ? { contact_person: tooLong(f.contact_person, 100, 'The contact person') } : {}),
    ...(tooLong(f.phone, 20, 'The phone number') ? { phone: tooLong(f.phone, 20, 'The phone number') } : {}),
    ...(f.email.trim() && !EMAIL.test(f.email.trim()) ? { email: 'Enter a valid email address, for example name@company.com.' } : tooLong(f.email, 150, 'The email') ? { email: tooLong(f.email, 150, 'The email') } : {}),
    ...(tooLong(f.ntn_number, 50, 'The NTN') ? { ntn_number: tooLong(f.ntn_number, 50, 'The NTN') } : {}),
    ...(tooLong(f.vendor_type, 50, 'The vendor type') ? { vendor_type: tooLong(f.vendor_type, 50, 'The vendor type') } : {}),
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
      name: f.name.trim(), contact_person: blank(f.contact_person), phone: blank(f.phone), email: blank(f.email), address: blank(f.address),
      ntn_number: blank(f.ntn_number), vendor_type: blank(f.vendor_type), is_active: f.active,
    });
  };

  return (
    <FormDialog open title={edit ? 'Edit Vendor' : 'Add Vendor'} description={edit ? 'Update the vendor details.' : 'Add a supplier or service provider.'}
      dirty={dirty} saving={saving} submitLabel={edit ? 'Save changes' : 'Create'} savingLabel={edit ? 'Saving…' : 'Creating…'} onSubmit={submit} onClose={onClose} wide className="rounded-sm border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none [&_textarea]:rounded-none [&_label]:text-xs [&_button[type=submit]]:bg-primary [&_button[type=submit]]:text-primary-foreground">
      <RequiredLegend />
      {generalError && <p role="alert" className="rounded-sm border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">{generalError}</p>}
      <Field label="Name" id="ven-name" required error={shown('name')}><Input value={f.name} placeholder="e.g. Dell Pakistan" onChange={(e) => edited('name', e.target.value)} /></Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Contact person" id="ven-contact" optional error={shown('contact_person')}><Input value={f.contact_person} onChange={(e) => edited('contact_person', e.target.value)} /></Field>
        <Field label="Phone" id="ven-phone" optional error={shown('phone')}><Input type="tel" value={f.phone} onChange={(e) => edited('phone', e.target.value)} /></Field>
      </div>
      <Field label="Email" id="ven-email" optional error={shown('email')}><Input type="email" value={f.email} onChange={(e) => edited('email', e.target.value)} /></Field>
      <Field label="Address" id="ven-address" optional error={shown('address')}><Textarea rows={2} value={f.address} onChange={(e) => edited('address', e.target.value)} /></Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="NTN number" id="ven-ntn" optional error={shown('ntn_number')}><Input value={f.ntn_number} onChange={(e) => edited('ntn_number', e.target.value)} /></Field>
        <Field label="Vendor type" id="ven-type" optional error={shown('vendor_type')}><Input value={f.vendor_type} placeholder="e.g. Hardware" onChange={(e) => edited('vendor_type', e.target.value)} /></Field>
      </div>
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-3 py-2">
        <div><Label htmlFor="ven-active">Active</Label><p className="text-xs text-muted-foreground">Mark a vendor inactive when you stop working with them.</p></div>
        <Switch id="ven-active" checked={f.active} onCheckedChange={(v) => setF((cur) => ({ ...cur, active: v }))} />
      </div>
    </FormDialog>
  );
}
