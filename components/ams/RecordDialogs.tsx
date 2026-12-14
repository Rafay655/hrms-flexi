'use client';

import { useState } from 'react';
import { Users } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import SearchableSelect from '@/components/ui/searchable-select';
import { Field, RequiredLegend } from '@/components/ams/FormField';
import { FormDialog } from '@/components/ams/FormDialog';
import type { ParsedApiError } from '@/lib/api-error';

const today = () => new Date().toISOString().slice(0, 10);
const GeneralError = ({ text }: { text?: string }) => (text ? <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-800">{text}</p> : null);
const generalOf = (e: ParsedApiError | null) => (e && Object.keys(e.fieldErrors).length === 0 ? e.message : undefined);

// ── Close a maintenance record (complete or cancel) ────────────────────────
export interface CloseMaintenanceValues { resolution_notes?: string; cost?: number }

export function CloseMaintenanceDialog({ mode, initialCost, isRepair, saving, error, onSubmit, onClose }: {
  mode: 'completed' | 'cancelled'; initialCost: string; isRepair: boolean; saving: boolean; error: ParsedApiError | null;
  onSubmit: (v: CloseMaintenanceValues) => void; onClose: () => void;
}) {
  const done = mode === 'completed';
  const [f, setF] = useState({ cost: initialCost, notes: '' });
  const [submitted, setSubmitted] = useState(false);
  const [dismissed, setDismissed] = useState<{ cost?: boolean; notes?: boolean }>({});
  const dirty = f.cost !== initialCost || f.notes !== '';
  const costProblem = done && f.cost !== '' && (!Number.isFinite(Number(f.cost)) || Number(f.cost) < 0) ? 'The cost cannot be negative.' : undefined;
  const serverCost = !dismissed.cost ? error?.fieldErrors.cost?.[0] : undefined;
  const serverNotes = !dismissed.notes ? error?.fieldErrors.resolution_notes?.[0] : undefined;
  const submit = () => {
    setSubmitted(true); setDismissed({});
    if (costProblem) return;
    onSubmit({ ...(f.notes.trim() ? { resolution_notes: f.notes.trim() } : {}), ...(done && f.cost !== '' ? { cost: Number(f.cost) } : {}) });
  };
  return (
    <FormDialog open title={done ? 'Mark Complete' : 'Cancel this record'}
      description={done ? 'Records the work as finished. Closed records can no longer be changed.' : 'Closes this record without the work being done. Closed records can no longer be changed.'}
      dirty={dirty} saving={saving} submitLabel={done ? 'Mark Complete' : 'Cancel Record'} savingLabel="Saving…" destructive={!done} onSubmit={submit} onClose={onClose}>
      <GeneralError text={generalOf(error)} />
      {done && (
        <Field label="Final cost (PKR)" id="mc-cost" optional error={(submitted ? costProblem : undefined) ?? serverCost}>
          <Input type="number" min="0" inputMode="decimal" value={f.cost} onChange={(e) => { setF((c) => ({ ...c, cost: e.target.value })); setDismissed((d) => ({ ...d, cost: true })); }} />
        </Field>
      )}
      <Field label={done ? 'What was done' : 'Reason'} id="mc-notes" optional error={serverNotes}
        hint={isRepair ? 'The asset will leave “in repair” and return to its holder or the available pool.' : undefined}>
        <Textarea rows={3} maxLength={5000} value={f.notes} onChange={(e) => { setF((c) => ({ ...c, notes: e.target.value })); setDismissed((d) => ({ ...d, notes: true })); }} />
      </Field>
    </FormDialog>
  );
}

// ── Assign a licence seat ──────────────────────────────────────────────────
export interface AssignSeatValues { employee_uuid: string; assigned_date: string }

export function AssignSeatDialog({ licenseName, availableSeats, employees, employeesLoading, saving, error, onSubmit, onClose }: {
  licenseName: string; availableSeats: number; employees: { value: string; label: string }[]; employeesLoading: boolean;
  saving: boolean; error: ParsedApiError | null; onSubmit: (v: AssignSeatValues) => void; onClose: () => void;
}) {
  const [f, setF] = useState({ employee: '', date: today() });
  const [submitted, setSubmitted] = useState(false);
  const [dismissed, setDismissed] = useState<{ employee?: boolean; date?: boolean }>({});
  const dirty = f.employee !== '' || f.date !== today();
  const problems = { employee: !f.employee ? 'Choose the employee who will use this seat.' : undefined, date: !f.date ? 'Enter the date the seat is assigned.' : undefined };
  const serverEmployee = !dismissed.employee ? error?.fieldErrors.employee_uuid?.[0] : undefined;
  const serverDate = !dismissed.date ? error?.fieldErrors.assigned_date?.[0] : undefined;
  const submit = () => {
    setSubmitted(true); setDismissed({});
    if (problems.employee || problems.date) return;
    onSubmit({ employee_uuid: f.employee, assigned_date: f.date });
  };
  return (
    <FormDialog open title="Assign Seat" description={`${licenseName} · ${availableSeats} seat${availableSeats === 1 ? '' : 's'} available`}
      dirty={dirty} saving={saving} submitLabel="Assign Seat" savingLabel="Assigning…" onSubmit={submit} onClose={onClose} className="rounded-sm border-border font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none [&_button]:rounded-none [&_input]:rounded-none">
      <RequiredLegend />
      <GeneralError text={generalOf(error)} />
      <Field label="Employee" id="seat-employee" required error={(submitted ? problems.employee : undefined) ?? serverEmployee}>
        <SearchableSelect options={employees} value={f.employee} onChange={(v) => { setF((c) => ({ ...c, employee: v })); setDismissed((d) => ({ ...d, employee: true })); }}
          placeholder={employeesLoading ? 'Loading employees…' : 'Select an employee'} searchPlaceholder="Search by name or employee code…" emptyText="No employee matches."
          allowAll={false} icon={Users} widthClass="w-full" disabled={employeesLoading} isLoading={employeesLoading} />
      </Field>
      <Field label="Assigned date" id="seat-date" required error={(submitted ? problems.date : undefined) ?? serverDate}>
        <Input type="date" value={f.date} onChange={(e) => { setF((c) => ({ ...c, date: e.target.value })); setDismissed((d) => ({ ...d, date: true })); }} />
      </Field>
    </FormDialog>
  );
}
