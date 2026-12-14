'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Field, RequiredLegend, fieldAria } from '@/components/ams/FormField';
import { FormDialog } from '@/components/ams/FormDialog';
import type { ParsedApiError } from '@/lib/api-error';

const today = () => new Date().toISOString().slice(0, 10);
const money = (v: string, label: string) => (v !== '' && (!Number.isFinite(Number(v)) || Number(v) < 0) ? `${label} cannot be negative.` : undefined);

/** Shared error plumbing: a server complaint shows under its field until that field is edited again. */
function useFieldErrors<K extends string>(error: ParsedApiError | null) {
  const [dismissed, setDismissed] = useState<Partial<Record<K, boolean>>>({});
  return {
    dismiss: (k: K) => setDismissed((d) => ({ ...d, [k]: true })),
    reset: () => setDismissed({}),
    server: (k: K) => (!dismissed[k] ? error?.fieldErrors[k]?.[0] : undefined),
    general: error && Object.keys(error.fieldErrors).length === 0 ? error.message : undefined,
  };
}
const GeneralError = ({ text }: { text?: string }) => (text ? <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-800">{text}</p> : null);

// ── Send to repair ─────────────────────────────────────────────────────────
export interface RepairValues { description: string; started_date: string; cost?: number; notes?: string }
type RepairKey = 'description' | 'started_date' | 'cost' | 'notes';

export function SendToRepairDialog({ saving, error, onSubmit, onClose }: { saving: boolean; error: ParsedApiError | null; onSubmit: (v: RepairValues) => void; onClose: () => void }) {
  const initial = { description: '', started: today(), cost: '', notes: '' };
  const [f, setF] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const fe = useFieldErrors<RepairKey>(error);
  const dirty = (Object.keys(initial) as (keyof typeof initial)[]).some((k) => f[k] !== initial[k]);
  const edit = (patch: Partial<typeof f>, k: RepairKey) => { setF((c) => ({ ...c, ...patch })); fe.dismiss(k); };
  const problems: Partial<Record<RepairKey, string>> = {
    ...(!f.description.trim() ? { description: 'Describe what is wrong or what needs repairing.' } : {}),
    ...(!f.started ? { started_date: 'Enter the date the repair started.' } : {}),
    ...(money(f.cost, 'The cost') ? { cost: money(f.cost, 'The cost') } : {}),
  };
  const shown = (k: RepairKey) => (submitted ? problems[k] : undefined) ?? fe.server(k);
  const submit = () => {
    setSubmitted(true); fe.reset();
    if (Object.keys(problems).length) return;
    onSubmit({ description: f.description.trim(), started_date: f.started, ...(f.cost ? { cost: Number(f.cost) } : {}), ...(f.notes.trim() ? { notes: f.notes.trim() } : {}) });
  };
  return (
    <FormDialog open title="Send to Repair" description="The asset moves to “in repair” and cannot be assigned until the repair is completed or cancelled."
      dirty={dirty} saving={saving} submitLabel="Send to Repair" savingLabel="Submitting…" onSubmit={submit} onClose={onClose}>
      <RequiredLegend />
      <GeneralError text={fe.general} />
      <Field label="Description" id="rep-desc" required error={shown('description')}><Textarea rows={3} value={f.description} onChange={(e) => edit({ description: e.target.value }, 'description')} /></Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Started date" id="rep-start" required error={shown('started_date')}><Input type="date" value={f.started} onChange={(e) => edit({ started: e.target.value }, 'started_date')} /></Field>
        <Field label="Estimated cost (PKR)" id="rep-cost" optional error={shown('cost')}><Input type="number" min="0" inputMode="decimal" value={f.cost} onChange={(e) => edit({ cost: e.target.value }, 'cost')} /></Field>
      </div>
      <Field label="Notes" id="rep-notes" optional error={shown('notes')}><Textarea rows={2} value={f.notes} onChange={(e) => edit({ notes: e.target.value }, 'notes')} /></Field>
    </FormDialog>
  );
}

// ── Complete repair ────────────────────────────────────────────────────────
export interface CompleteValues { cost?: number; notes?: string }
type CompleteKey = 'cost' | 'notes';

export function CompleteRepairDialog({ saving, error, onSubmit, onClose }: { saving: boolean; error: ParsedApiError | null; onSubmit: (v: CompleteValues) => void; onClose: () => void }) {
  const [f, setF] = useState({ cost: '', notes: '' });
  const [submitted, setSubmitted] = useState(false);
  const fe = useFieldErrors<CompleteKey>(error);
  const dirty = f.cost !== '' || f.notes !== '';
  const problems: Partial<Record<CompleteKey, string>> = { ...(money(f.cost, 'The cost') ? { cost: money(f.cost, 'The cost') } : {}) };
  const shown = (k: CompleteKey) => (submitted ? problems[k] : undefined) ?? fe.server(k);
  const submit = () => {
    setSubmitted(true); fe.reset();
    if (Object.keys(problems).length) return;
    onSubmit({ ...(f.cost ? { cost: Number(f.cost) } : {}), ...(f.notes.trim() ? { notes: f.notes.trim() } : {}) });
  };
  return (
    <FormDialog open title="Complete Repair" description="Marks the repair as finished: the asset is no longer in repair."
      dirty={dirty} saving={saving} submitLabel="Mark Complete" savingLabel="Saving…" onSubmit={submit} onClose={onClose}>
      <GeneralError text={fe.general} />
      <Field label="Final cost (PKR)" id="cmp-cost" optional error={shown('cost')}><Input type="number" min="0" inputMode="decimal" value={f.cost} onChange={(e) => { setF({ ...f, cost: e.target.value }); fe.dismiss('cost'); }} /></Field>
      <Field label="Notes" id="cmp-notes" optional error={shown('notes')}><Textarea rows={3} value={f.notes} onChange={(e) => { setF({ ...f, notes: e.target.value }); fe.dismiss('notes'); }} /></Field>
    </FormDialog>
  );
}

// ── Reject a disposal request ──────────────────────────────────────────────
export function RejectDisposalDialog({ assetLabel, saving, error, onSubmit, onClose }: {
  assetLabel: string; saving: boolean; error: ParsedApiError | null; onSubmit: (reason: string) => void; onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const fe = useFieldErrors<'rejection_reason'>(error);
  const problem = !reason.trim() ? 'Give the reason for rejecting this request.' : undefined;
  const shown = (submitted ? problem : undefined) ?? fe.server('rejection_reason');
  const submit = () => { setSubmitted(true); fe.reset(); if (problem) return; onSubmit(reason.trim()); };
  return (
    <FormDialog open title="Reject Disposal" description={assetLabel} dirty={reason !== ''} saving={saving} submitLabel="Reject" savingLabel="Rejecting…" destructive onSubmit={submit} onClose={onClose} className="rounded-sm border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none [&_textarea]:rounded-none">
      <RequiredLegend />
      <GeneralError text={fe.general} />
      <Field label="Reason for rejection" id="rej-reason" required error={shown}>
        <Textarea rows={4} value={reason} onChange={(e) => { setReason(e.target.value); fe.dismiss('rejection_reason'); }} />
      </Field>
    </FormDialog>
  );
}

// ── Initiate disposal ──────────────────────────────────────────────────────
export interface DisposalValues {
  disposal_method: string; reason: string; disposed_at: string; sale_proceeds?: number; fir_number?: string; remarks?: string; supporting_doc_uuids?: string[];
}
type DisposalKey = 'disposal_method' | 'reason' | 'disposed_at' | 'sale_proceeds' | 'fir_number' | 'remarks' | 'supporting_doc_uuids';
export interface DisposalDoc { uuid: string; title?: string | null; original_name: string }

export function DisposalDialog({ documents, saving, error, onSubmit, onClose }: {
  documents: DisposalDoc[]; saving: boolean; error: ParsedApiError | null; onSubmit: (v: DisposalValues) => void; onClose: () => void;
}) {
  const initial = { method: 'sold', reason: '', date: today(), proceeds: '', fir: '', remarks: '' };
  const [f, setF] = useState(initial);
  const [docs, setDocs] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const fe = useFieldErrors<DisposalKey>(error);
  const dirty = (Object.keys(initial) as (keyof typeof initial)[]).some((k) => f[k] !== initial[k]) || docs.length > 0;
  const edit = (patch: Partial<typeof f>, k: DisposalKey) => { setF((c) => ({ ...c, ...patch })); fe.dismiss(k); };
  const sold = f.method === 'sold';
  const lost = f.method === 'lost';
  const problems: Partial<Record<DisposalKey, string>> = {
    ...(!f.reason.trim() ? { reason: 'Explain why this asset is being disposed of.' } : {}),
    ...(!f.date ? { disposed_at: 'Enter the effective disposal date.' } : {}),
    ...(sold && money(f.proceeds, 'The sale proceeds') ? { sale_proceeds: money(f.proceeds, 'The sale proceeds') } : {}),
    ...(f.fir.length > 100 ? { fir_number: 'The FIR number can be at most 100 characters.' } : {}),
    ...(f.remarks.length > 2000 ? { remarks: 'Remarks can be at most 2000 characters.' } : {}),
  };
  const shown = (k: DisposalKey) => (submitted ? problems[k] : undefined) ?? fe.server(k);
  const submit = () => {
    setSubmitted(true); fe.reset();
    if (Object.keys(problems).length) return;
    onSubmit({
      disposal_method: f.method, reason: f.reason.trim(), disposed_at: f.date,
      ...(sold && f.proceeds ? { sale_proceeds: Number(f.proceeds) } : {}),
      ...(f.fir.trim() ? { fir_number: f.fir.trim() } : {}), ...(f.remarks.trim() ? { remarks: f.remarks.trim() } : {}),
      ...(docs.length ? { supporting_doc_uuids: docs } : {}),
    });
  };
  return (
    <FormDialog open wide title="Initiate Disposal" description="This sends a request to HR for approval. Nothing is disposed of until it is approved."
      dirty={dirty} saving={saving} submitLabel="Submit for Approval" savingLabel="Submitting…" onSubmit={submit} onClose={onClose}>
      <RequiredLegend />
      <GeneralError text={fe.general} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Method" id="disp-method" required manual error={shown('disposal_method')}>
          <Select value={f.method} onValueChange={(v) => edit({ method: v, ...(v === 'sold' ? {} : { proceeds: '' }) }, 'disposal_method')}>
            <SelectTrigger id="disp-method" className="w-full" {...fieldAria('disp-method', shown('disposal_method'))}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="sold">Sold</SelectItem><SelectItem value="scrapped">Scrapped</SelectItem><SelectItem value="donated">Donated</SelectItem>
              <SelectItem value="lost">Lost</SelectItem><SelectItem value="other">Other</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label="Effective disposal date" id="disp-date" required error={shown('disposed_at')}><Input type="date" value={f.date} onChange={(e) => edit({ date: e.target.value }, 'disposed_at')} /></Field>
      </div>
      <Field label="Reason" id="disp-reason" required error={shown('reason')}><Textarea rows={3} value={f.reason} onChange={(e) => edit({ reason: e.target.value }, 'reason')} /></Field>
      {sold && <Field label="Sale proceeds (PKR)" id="disp-proceeds" optional error={shown('sale_proceeds')}><Input type="number" min="0" inputMode="decimal" value={f.proceeds} onChange={(e) => edit({ proceeds: e.target.value }, 'sale_proceeds')} /></Field>}
      <Field label="FIR number" id="disp-fir" optional error={shown('fir_number')} hint={lost ? 'The police report number. Recommended for a lost asset.' : undefined}>
        <Input maxLength={100} value={f.fir} onChange={(e) => edit({ fir: e.target.value }, 'fir_number')} />
      </Field>
      <Field label="Remarks" id="disp-remarks" optional error={shown('remarks')}><Textarea rows={2} maxLength={2000} value={f.remarks} onChange={(e) => edit({ remarks: e.target.value }, 'remarks')} /></Field>
      <div data-testid="disposal-docs" className="grid gap-1">
        <Label>Supporting documents <span className="ml-1 text-xs font-normal text-gray-500">(optional)</span></Label>
        {documents.length === 0 ? (
          <p className="text-xs text-gray-500">No documents uploaded to this asset yet. Upload them in the Documents tab first, then attach them here.</p>
        ) : (
          <ul className="space-y-1">
            {documents.map((d) => (
              <li key={d.uuid} className="flex items-center gap-2 text-sm">
                <input type="checkbox" id={`doc-${d.uuid}`} checked={docs.includes(d.uuid)} onChange={(e) => setDocs((cur) => (e.target.checked ? [...cur, d.uuid] : cur.filter((x) => x !== d.uuid)))} />
                <label htmlFor={`doc-${d.uuid}`}>{d.title || d.original_name}</label>
              </li>
            ))}
          </ul>
        )}
        {fe.server('supporting_doc_uuids') && <p role="alert" className="text-xs text-red-700">{fe.server('supporting_doc_uuids')}</p>}
      </div>
    </FormDialog>
  );
}
