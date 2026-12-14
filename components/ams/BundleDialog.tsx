'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Field, RequiredLegend, fieldAria } from '@/components/ams/FormField';
import { FormDialog } from '@/components/ams/FormDialog';
import type { ParsedApiError } from '@/lib/api-error';

export interface BundleTypeOption { uuid: string; label: string }
export interface BundleDesignation { id: number; title: string }
export interface BundleValues {
  name: string; description?: string; active: boolean;
  items: { asset_type_uuid: string; quantity: number }[]; designation_ids: number[];
}
export interface BundleInitial {
  name: string; description: string; active: boolean;
  items: { asset_type_uuid: string; quantity: number }[]; designation_ids: number[];
}

interface Row { key: number; type: string; qty: string }
let rowSeq = 0;
const mk = (type = '', qty = '1'): Row => ({ key: rowSeq++, type, qty });
const GeneralError = ({ text }: { text?: string }) => (text ? <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-800">{text}</p> : null);

/** Create or edit an onboarding bundle: name, items (each an asset type and a quantity), and the designations it is auto-applied for. */
export function BundleDialog({ initial, assetTypes, designations, typesLoading, saving, error, onSubmit, onClose }: {
  initial?: BundleInitial; assetTypes: BundleTypeOption[]; designations: BundleDesignation[]; typesLoading: boolean;
  saving: boolean; error: ParsedApiError | null; onSubmit: (v: BundleValues) => void; onClose: () => void;
}) {
  const start = initial ?? { name: '', description: '', active: true, items: [], designation_ids: [] };
  const [f, setF] = useState({ name: start.name, description: start.description, active: start.active, des: start.designation_ids });
  const [rows, setRows] = useState<Row[]>(() => (start.items.length ? start.items.map((i) => mk(i.asset_type_uuid, String(i.quantity))) : [mk()]));
  const [submitted, setSubmitted] = useState(false);
  const [dismissed, setDismissed] = useState<Record<string, boolean>>({});
  const dismiss = (k: string) => setDismissed((d) => ({ ...d, [k]: true }));

  const dirty = f.name !== start.name || f.description !== start.description || f.active !== start.active
    || JSON.stringify([...f.des].sort()) !== JSON.stringify([...start.designation_ids].sort())
    || JSON.stringify(rows.map((r) => [r.type, r.qty])) !== JSON.stringify((start.items.length ? start.items.map((i) => [i.asset_type_uuid, String(i.quantity)]) : [['', '1']]));

  const labelOf = (uuid: string) => assetTypes.find((t) => t.uuid === uuid)?.label ?? 'this asset type';
  const nameProblem = !f.name.trim() ? 'Enter a name for the bundle.' : f.name.length > 200 ? 'The name can be at most 200 characters.' : undefined;
  const descProblem = f.description.length > 1000 ? 'The description can be at most 1000 characters.' : undefined;
  const filled = rows.filter((r) => r.type);
  const noItems = filled.length === 0 ? 'Add at least one item to the bundle.' : undefined;
  const rowProblem = (r: Row): string | undefined => {
    if (!r.type) return undefined;
    if (!/^\d+$/.test(r.qty) || Number(r.qty) < 1) return 'Quantity must be a whole number, 1 or more.';
    if (filled.filter((x) => x.type === r.type).length > 1) return `${labelOf(r.type)} is listed more than once. Combine it into one line.`;
    return undefined;
  };
  const rowsBad = rows.some((r) => rowProblem(r));
  const serverFor = (k: string) => (!dismissed[k] ? error?.fieldErrors[k]?.[0] : undefined);
  const serverItems = !dismissed.items ? (error?.fieldErrors.items?.[0] ?? Object.entries(error?.fieldErrors ?? {}).find(([k]) => k.startsWith('items.'))?.[1]?.[0]) : undefined;
  const general = error && Object.keys(error.fieldErrors).length === 0 ? error.message : undefined;

  const submit = () => {
    setSubmitted(true); setDismissed({});
    if (nameProblem || descProblem || noItems || rowsBad) return;
    onSubmit({
      name: f.name.trim(), ...(f.description.trim() ? { description: f.description.trim() } : {}), active: f.active,
      items: filled.map((r) => ({ asset_type_uuid: r.type, quantity: Number(r.qty) })),
      designation_ids: f.des,   // always sent: [] unlinks every designation, which is what unticking them all means
    });
  };
  const upd = (key: number, patch: Partial<Row>) => { setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r))); dismiss('items'); };

  return (
    <FormDialog open wide title={initial ? 'Edit Bundle' : 'Add Bundle'}
      description={initial ? 'Update the bundle details and its item list.' : 'Create a new onboarding asset bundle template.'}
      dirty={dirty} saving={saving} submitLabel={initial ? 'Save' : 'Create'} savingLabel={initial ? 'Saving…' : 'Creating…'} onSubmit={submit} onClose={onClose} className="rounded-sm border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none [&_textarea]:rounded-none [&_select]:rounded-none [&_button[type=submit]]:bg-primary [&_button[type=submit]]:text-primary-foreground">
      <RequiredLegend />
      <GeneralError text={general} />
      <Field label="Name" id="bd-name" required error={(submitted ? nameProblem : undefined) ?? serverFor('name')}>
        <Input maxLength={200} placeholder="e.g. Standard Developer Kit" value={f.name} onChange={(e) => { setF((c) => ({ ...c, name: e.target.value })); dismiss('name'); }} />
      </Field>
      <Field label="Description" id="bd-desc" optional error={(submitted ? descProblem : undefined) ?? serverFor('description')}>
        <Textarea rows={2} value={f.description} onChange={(e) => { setF((c) => ({ ...c, description: e.target.value })); dismiss('description'); }} />
      </Field>
      <div className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2">
        <Label htmlFor="bd-active">Active <span className="ml-1 text-xs font-normal text-gray-500">Inactive bundles cannot be applied to new hires.</span></Label>
        <Switch id="bd-active" checked={f.active} onCheckedChange={(v) => setF((c) => ({ ...c, active: v }))} />
      </div>

      <div className="grid gap-2" data-testid="bundle-items">
        <Label>Items <span className="ml-1 text-xs font-normal text-gray-500">(required, at least one)</span></Label>
        {rows.map((r, i) => {
          const problem = submitted ? rowProblem(r) : undefined;
          return (
            <div key={r.key} className="grid gap-1">
              <div className="flex items-center gap-2">
                <Select value={r.type} onValueChange={(v) => upd(r.key, { type: v })}>
                  <SelectTrigger id={`bd-type-${r.key}`} aria-label={`Asset type, item ${i + 1}`} className="flex-1" {...fieldAria(`bd-type-${r.key}`, problem)}>
                    <SelectValue placeholder={typesLoading ? 'Loading asset types…' : 'Select asset type'} />
                  </SelectTrigger>
                  <SelectContent>{assetTypes.map((t) => <SelectItem key={t.uuid} value={t.uuid}>{t.label}</SelectItem>)}</SelectContent>
                </Select>
                <Input type="number" min={1} step={1} aria-label={`Quantity, item ${i + 1}`} className="w-24" value={r.qty} onChange={(e) => upd(r.key, { qty: e.target.value })} />
                <Button type="button" variant="ghost" size="icon" aria-label={`Remove item ${i + 1}`} className="h-9 w-9 shrink-0 text-red-600" disabled={rows.length <= 1}
                  onClick={() => { setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : rs)); dismiss('items'); }}><Trash2 className="h-4 w-4" /></Button>
              </div>
              {problem && <p role="alert" className="text-xs text-red-700">{problem}</p>}
            </div>
          );
        })}
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setRows((rs) => [...rs, mk()])}>Add Item</Button>
        {(submitted ? noItems : undefined) && <p role="alert" className="text-xs text-red-700">{noItems}</p>}
        {serverItems && <p role="alert" className="text-xs text-red-700">{serverItems}</p>}
      </div>

      <div data-testid="bundle-designations-field">
        <Label className="mb-1">New-hire designations <span className="ml-1 text-xs font-normal text-gray-500">(optional)</span></Label>
        <p className="mb-2 text-xs text-gray-500">When HR completes onboarding for an employee with one of these designations, a pending application for this bundle is opened for IT to fulfil. A designation can have only one bundle.</p>
        {designations.length === 0 ? (
          <p className="text-xs text-gray-400">No designations available.</p>
        ) : (
          <ul className="grid max-h-40 grid-cols-2 gap-1 overflow-y-auto rounded-lg border border-gray-100 p-2">
            {designations.map((d) => (
              <li key={d.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" id={`bd-des-${d.id}`} checked={f.des.includes(d.id)}
                  onChange={(e) => { setF((c) => ({ ...c, des: e.target.checked ? [...c.des, d.id] : c.des.filter((x) => x !== d.id) })); dismiss('designation_ids'); }} />
                <label htmlFor={`bd-des-${d.id}`}>{d.title}</label>
              </li>
            ))}
          </ul>
        )}
        {serverFor('designation_ids') && <p role="alert" className="mt-1 text-xs text-red-700">{serverFor('designation_ids')}</p>}
      </div>
    </FormDialog>
  );
}
