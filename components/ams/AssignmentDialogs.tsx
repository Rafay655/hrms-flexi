'use client';

import { useState } from 'react';
import { Users } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import SearchableSelect from '@/components/ui/searchable-select';
import { Field, RequiredLegend, fieldAria } from '@/components/ams/FormField';
import { FormDialog } from '@/components/ams/FormDialog';
import type { ParsedApiError } from '@/lib/api-error';

const today = () => new Date().toISOString().slice(0, 10);
const GeneralError = ({ text }: { text?: string }) => (text ? <p role="alert" className="rounded-sm border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">{text}</p> : null);
const generalOf = (e: ParsedApiError | null) => (e && Object.keys(e.fieldErrors).length === 0 ? e.message : undefined);

// ── Record an asset return ─────────────────────────────────────────────────
export interface ReturnValues { condition_at_return: string; returned_date?: string }

export function ReturnDialog({ assetLabel, saving, error, onSubmit, onClose }: {
  assetLabel: string; saving: boolean; error: ParsedApiError | null; onSubmit: (v: ReturnValues) => void; onClose: () => void;
}) {
  const initial = { condition: 'good', date: '' };
  const [f, setF] = useState(initial);
  const [dismissed, setDismissed] = useState<{ condition?: boolean; date?: boolean }>({});
  const dirty = f.condition !== initial.condition || f.date !== initial.date;
  const dateProblem = f.date && f.date > today() ? 'The return date cannot be in the future.' : undefined;
  const [submitted, setSubmitted] = useState(false);
  const serverCondition = !dismissed.condition ? error?.fieldErrors.condition_at_return?.[0] : undefined;
  const serverDate = !dismissed.date ? error?.fieldErrors.returned_date?.[0] : undefined;
  const submit = () => {
    setSubmitted(true); setDismissed({});
    if (dateProblem) return;
    onSubmit({ condition_at_return: f.condition, ...(f.date ? { returned_date: f.date } : {}) });
  };
  return (
    <FormDialog open title="Record Asset Return" description={assetLabel} dirty={dirty} saving={saving} submitLabel="Confirm Return" savingLabel="Saving…" onSubmit={submit} onClose={onClose} className="rounded-sm border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none [&_button[type=submit]]:bg-primary [&_button[type=submit]]:text-primary-foreground">
      <RequiredLegend />
      <GeneralError text={generalOf(error)} />
      <Field label="Condition at return" id="ret-condition" required manual error={serverCondition}
        hint={f.condition === 'damaged' ? 'A damaged return puts the asset in repair and opens a maintenance record for it.' : undefined}>
        <Select value={f.condition} onValueChange={(v) => { setF((c) => ({ ...c, condition: v })); setDismissed((d) => ({ ...d, condition: true })); }}>
          <SelectTrigger id="ret-condition" className="w-full" {...fieldAria('ret-condition', serverCondition, f.condition === 'damaged' ? 'x' : undefined)}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="good">Good</SelectItem><SelectItem value="fair">Fair</SelectItem><SelectItem value="poor">Poor</SelectItem><SelectItem value="damaged">Damaged</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <Field label="Return date" id="ret-date" optional error={(submitted ? dateProblem : undefined) ?? serverDate} hint="Leave blank to record it as returned today.">
        <Input type="date" max={today()} value={f.date} onChange={(e) => { setF((c) => ({ ...c, date: e.target.value })); setDismissed((d) => ({ ...d, date: true })); }} />
      </Field>
    </FormDialog>
  );
}

// ── Apply an onboarding bundle ─────────────────────────────────────────────
export interface ApplyBundleValues { employee_uuid: string; bundle_uuid: string }

export function ApplyBundleDialog({ employees, bundles, employeesLoading, saving, error, onSubmit, onClose }: {
  employees: { value: string; label: string }[]; bundles: { uuid: string; name: string; itemCount: number }[]; employeesLoading: boolean;
  saving: boolean; error: ParsedApiError | null; onSubmit: (v: ApplyBundleValues) => void; onClose: () => void;
}) {
  const [f, setF] = useState({ employee: '', bundle: '' });
  const [submitted, setSubmitted] = useState(false);
  const [dismissed, setDismissed] = useState<{ employee?: boolean; bundle?: boolean }>({});
  const dirty = f.employee !== '' || f.bundle !== '';
  const problems = { employee: !f.employee ? 'Choose the employee who is receiving the bundle.' : undefined, bundle: !f.bundle ? 'Choose a bundle to apply.' : undefined };
  const serverEmployee = !dismissed.employee ? error?.fieldErrors.employee_uuid?.[0] : undefined;
  const serverBundle = !dismissed.bundle ? error?.fieldErrors.bundle_uuid?.[0] : undefined;
  const submit = () => {
    setSubmitted(true); setDismissed({});
    if (problems.employee || problems.bundle) return;
    onSubmit({ employee_uuid: f.employee, bundle_uuid: f.bundle });
  };
  return (
    <FormDialog open title="Apply Bundle" description="Provision a new hire's equipment kit. You will confirm each item on the next screen."
      dirty={dirty} saving={saving} submitLabel="Apply" savingLabel="Applying…" onSubmit={submit} onClose={onClose} className="rounded-sm border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none [&_button[type=submit]]:bg-primary [&_button[type=submit]]:text-primary-foreground">
      <RequiredLegend />
      <GeneralError text={generalOf(error)} />
      <Field label="Employee" id="ab-employee" required error={(submitted ? problems.employee : undefined) ?? serverEmployee}>
        <SearchableSelect options={employees} value={f.employee} onChange={(v) => { setF((c) => ({ ...c, employee: v })); setDismissed((d) => ({ ...d, employee: true })); }}
          placeholder={employeesLoading ? 'Loading employees…' : 'Select an employee'} searchPlaceholder="Search by name or employee code…" emptyText="No employee matches."
          allowAll={false} icon={Users} widthClass="w-full" disabled={employeesLoading} isLoading={employeesLoading} />
      </Field>
      <Field label="Bundle" id="ab-bundle" required manual error={(submitted ? problems.bundle : undefined) ?? serverBundle}
        hint={bundles.length === 0 ? 'There are no active bundles. Create one under Settings → Bundles.' : undefined}>
        <Select value={f.bundle} onValueChange={(v) => { setF((c) => ({ ...c, bundle: v })); setDismissed((d) => ({ ...d, bundle: true })); }}>
          <SelectTrigger id="ab-bundle" className="w-full" {...fieldAria('ab-bundle', (submitted ? problems.bundle : undefined) ?? serverBundle)}><SelectValue placeholder="Select a bundle" /></SelectTrigger>
          <SelectContent>{bundles.map((b) => <SelectItem key={b.uuid} value={b.uuid}>{b.name} ({b.itemCount} item{b.itemCount === 1 ? '' : 's'})</SelectItem>)}</SelectContent>
        </Select>
      </Field>
    </FormDialog>
  );
}

// ── Assign several selected assets to one employee ─────────────────────────
export interface BulkAssignValues {
  employee_uuid: string; assigned_date: string; assignment_type: string; condition_at_issue: string; expected_return_date?: string; remarks?: string;
}

export function BulkAssignDialog({ count, unavailableTags, employees, employeesLoading, saving, error, onSubmit, onClose }: {
  count: number; unavailableTags: string[]; employees: { value: string; label: string }[]; employeesLoading: boolean;
  saving: boolean; error: ParsedApiError | null; onSubmit: (v: BulkAssignValues) => void; onClose: () => void;
}) {
  const initial = { employee: '', date: today(), ret: '', type: 'permanent', cond: 'good', remarks: '' };
  const [f, setF] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [dismissed, setDismissed] = useState<Record<string, boolean>>({});
  const dirty = (Object.keys(initial) as (keyof typeof initial)[]).some((k) => f[k] !== initial[k]);
  const edit = (patch: Partial<typeof f>, k: string) => { setF((c) => ({ ...c, ...patch })); setDismissed((d) => ({ ...d, [k]: true })); };
  const problems = {
    employee: !f.employee ? 'Choose the employee who is receiving these assets.' : undefined,
    date: !f.date ? 'Enter the assigned date.' : undefined,
    ret: f.ret && f.date && f.ret < f.date ? 'The expected return cannot be before the assigned date.' : undefined,
  };
  const blocked = unavailableTags.length > 0;
  const server = (k: string) => (!dismissed[k] ? error?.fieldErrors[k]?.[0] : undefined);
  const submit = () => {
    setSubmitted(true); setDismissed({});
    if (blocked || problems.employee || problems.date || problems.ret) return;
    onSubmit({ employee_uuid: f.employee, assigned_date: f.date, assignment_type: f.type, condition_at_issue: f.cond,
      ...(f.ret ? { expected_return_date: f.ret } : {}), ...(f.remarks.trim() ? { remarks: f.remarks.trim() } : {}) });
  };
  return (
    <FormDialog open title={`Assign ${count} asset${count === 1 ? '' : 's'} to one employee`}
      description="All assets are assigned together, with one handover note for signature. If any cannot be assigned, none are."
      dirty={dirty} saving={saving} submitLabel="Assign all" savingLabel="Assigning…" onSubmit={submit} onClose={onClose} wide className="rounded-sm border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none [&_textarea]:rounded-none [&_button[type=submit]]:bg-primary [&_button[type=submit]]:text-primary-foreground">
      <RequiredLegend />
      {blocked && (
        <p className="rounded border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900" role="alert" data-testid="bulk-unavailable-warning">
          {unavailableTags.length} selected asset{unavailableTags.length === 1 ? ' is' : 's are'} not available ({unavailableTags.join(', ')}). The assignment is all-or-nothing, so deselect {unavailableTags.length === 1 ? 'it' : 'them'} first.
        </p>
      )}
      <GeneralError text={generalOf(error)} />
      <Field label="Employee" id="bulk-employee" required error={(submitted ? problems.employee : undefined) ?? server('employee_uuid')}>
        <SearchableSelect options={employees} value={f.employee} onChange={(v) => edit({ employee: v }, 'employee_uuid')}
          placeholder={employeesLoading ? 'Loading employees…' : 'Select an employee'} searchPlaceholder="Search by name or employee code…" emptyText="No employee matches."
          allowAll={false} icon={Users} widthClass="w-full" disabled={employeesLoading} isLoading={employeesLoading} />
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Assigned date" id="bulk-date" required error={(submitted ? problems.date : undefined) ?? server('assigned_date')}>
          <Input type="date" value={f.date} onChange={(e) => edit({ date: e.target.value }, 'assigned_date')} />
        </Field>
        <Field label="Expected return" id="bulk-ret" optional error={(submitted ? problems.ret : undefined) ?? server('expected_return_date')}>
          <Input type="date" min={f.date || undefined} value={f.ret} onChange={(e) => edit({ ret: e.target.value }, 'expected_return_date')} />
        </Field>
        <Field label="Type" id="bulk-type" required manual error={server('assignment_type')}>
          <Select value={f.type} onValueChange={(v) => edit({ type: v }, 'assignment_type')}>
            <SelectTrigger id="bulk-type" aria-label="Assignment type" className="w-full" {...fieldAria('bulk-type', server('assignment_type'))}><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="permanent">Permanent</SelectItem><SelectItem value="temporary">Temporary</SelectItem><SelectItem value="project">Project</SelectItem></SelectContent>
          </Select>
        </Field>
        <Field label="Condition at issue" id="bulk-cond" required manual error={server('condition_at_issue')}>
          <Select value={f.cond} onValueChange={(v) => edit({ cond: v }, 'condition_at_issue')}>
            <SelectTrigger id="bulk-cond" aria-label="Condition at issue" className="w-full" {...fieldAria('bulk-cond', server('condition_at_issue'))}><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="new">New</SelectItem><SelectItem value="good">Good</SelectItem><SelectItem value="fair">Fair</SelectItem><SelectItem value="poor">Poor</SelectItem></SelectContent>
          </Select>
        </Field>
      </div>
      <Field label="Remarks" id="bulk-remarks" optional error={server('remarks')}>
        <Textarea rows={2} value={f.remarks} onChange={(e) => edit({ remarks: e.target.value }, 'remarks')} />
      </Field>
    </FormDialog>
  );
}
