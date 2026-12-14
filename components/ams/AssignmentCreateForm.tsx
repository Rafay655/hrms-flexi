'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import SearchableSelect from '@/components/ui/searchable-select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, RequiredLegend, fieldAria } from '@/components/ams/FormField';
import { FormDialog } from '@/components/ams/FormDialog';
import { UnsavedChangesGuard } from '@/components/ams/UnsavedChangesGuard';
import { parseApiError } from '@/lib/api-error';
import { NoAccess } from '@/components/ams/NoAccess';
import { useAmsCan } from '@/lib/ams-permissions';
import { amsService } from '@/services/ams.service';
import { employeeService } from '@/services/employee.service';

const ASSET_PICKER_PAGE = 20;
const today = () => new Date().toISOString().slice(0, 10);

type FieldKey = 'employee_uuid' | 'asset_uuid' | 'assigned_date' | 'expected_return_date' | 'condition_at_issue';

function AssignAssetForm({onComplete,onCancel}:{onComplete?:()=>void;onCancel?:()=>void}) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data: employees, isLoading: employeesLoading } = useQuery({
    queryKey: ['people-hub', 'employees', 'all'],
    // detailed: 0 returns a flat { uuid, employee_code, name } per employee: the shape this form reads.
    queryFn: () => employeeService.getAll({ per_page: 500, detailed: 0 }),
  });
  const employeeOptions = useMemo(
    () => (employees ?? []).map((e) => ({ value: e.uuid, label: `${e.name ?? e.employee_code}${e.name && e.employee_code ? ` (${e.employee_code})` : ''}` })),
    [employees],
  );

  // Server-side asset search (the API caps a page at 100, so "load everything into a dropdown" silently drops assets past 100).
  const [assetSearch, setAssetSearch] = useState('');
  const [debouncedAssetSearch, setDebouncedAssetSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedAssetSearch(assetSearch.trim()), 350);
    return () => clearTimeout(t);
  }, [assetSearch]);
  const { data: availableAssetsRes, isFetching: assetsFetching } = useQuery({
    queryKey: ['ams', 'assets', 'available', debouncedAssetSearch],
    queryFn: () => amsService.getAssets({ status: 'available', search: debouncedAssetSearch || undefined, per_page: ASSET_PICKER_PAGE }),
    placeholderData: (prev) => prev,
  });
  const availableAssets = availableAssetsRes?.data ?? [];
  const moreAssets = Math.max(0, (availableAssetsRes?.meta?.total ?? 0) - availableAssets.length);

  const [picked, setPicked] = useState<{ uuid: string; label: string } | null>(null);
  const [form, setForm] = useState({
    employee_uuid: '', assignment_type: 'permanent', assigned_date: today(), expected_return_date: '', condition_at_issue: 'new', remarks: '',
  });
  const [generalError,setGeneralError]=useState('');
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Partial<Record<FieldKey, string>>>({});

  const dirty = form.employee_uuid !== '' || picked !== null || form.assignment_type !== 'permanent' || form.assigned_date !== today()
    || form.expected_return_date !== '' || form.condition_at_issue !== 'new' || form.remarks !== '';

  // What is wrong right now, in the words the person needs. Shown after the first Save attempt, and as soon as the server objects.
  const problems: Partial<Record<FieldKey, string>> = {
    ...(!form.employee_uuid ? { employee_uuid: 'Choose the employee who is receiving the asset.' } : {}),
    ...(!picked ? { asset_uuid: 'Choose an available asset to hand over.' } : {}),
    ...(!form.assigned_date ? { assigned_date: 'Enter the date it is being handed over.' } : {}),
    ...(form.expected_return_date && form.assigned_date && form.expected_return_date <= form.assigned_date ? { expected_return_date: 'The return date must be after the handover date.' } : {}),
  };
  const shown = (k: FieldKey) => (submitted ? problems[k] : undefined) ?? serverErrors[k];
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K], clears?: FieldKey) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (clears) setServerErrors((e) => ({ ...e, [clears]: undefined }));
  };

  const mutation = useMutation({
    mutationFn: () => amsService.createAssignment({
      asset_uuid: picked!.uuid,
      employee_uuid: form.employee_uuid,
      assigned_date: form.assigned_date,
      expected_return_date: form.expected_return_date || undefined,
      assignment_type: form.assignment_type,
      condition_at_issue: form.condition_at_issue,
      remarks: form.remarks.trim() || undefined,
    }),
    onSuccess: () => {
      void queryClient.invalidateQueries({queryKey:['ams','handover-notes']});
      void queryClient.invalidateQueries({queryKey:['ams','dashboard']});
      if(!onComplete)toast.success('Asset assigned. A handover note has been generated for e-signature.');
      queryClient.invalidateQueries({ queryKey: ['ams', 'assignments'] });
      queryClient.invalidateQueries({ queryKey: ['ams', 'assets'] });
      if(onComplete)onComplete();else router.replace('/ams/assignments');
    },
    onError: (e: unknown) => {
      // Everything typed stays; field problems appear under their fields, anything else as a message.
      const { fieldErrors, message } = parseApiError(e);
      const mapped: Partial<Record<FieldKey, string>> = {};
      for (const k of ['employee_uuid', 'asset_uuid', 'assigned_date', 'expected_return_date', 'condition_at_issue'] as FieldKey[]) {
        if (fieldErrors[k]?.[0]) mapped[k] = fieldErrors[k][0];
      }
      setServerErrors(mapped);
      if (Object.keys(mapped).length === 0) {if(onCancel)setGeneralError(message);else toast.error(message);}
    },
  });

  const save = () => {
    setGeneralError('');
    setSubmitted(true);
    setServerErrors({});
    if (Object.keys(problems).length > 0) return;
    if(!mutation.isPending)mutation.mutate();
  };

  const modalFields=(<><RequiredLegend/>{generalError&&<p role="alert" className="text-sm text-destructive">{generalError}</p>}        <CardContent className="grid min-w-0 gap-4 [&>*]:min-w-0">
          <Field label="Employee" id="a-employee" required error={shown('employee_uuid')}>
            <SearchableSelect
              options={employeeOptions}
              value={form.employee_uuid}
              onChange={(v) => set('employee_uuid', v, 'employee_uuid')}
              placeholder={employeesLoading ? 'Loading employees…' : 'Select an employee'}
              searchPlaceholder="Search by name or employee code…"
              emptyText="No employee matches."
              allowAll={false}
              icon={Users}
              widthClass="w-full"
              disabled={employeesLoading}
              isLoading={employeesLoading}
            />
          </Field>

          <div className="grid min-w-0 gap-1">
            <Field label="Asset" id="a-asset-search" required error={shown('asset_uuid')} className="grid gap-1">
              <Input placeholder="Search available assets by tag, name or serial…" value={assetSearch} onChange={(e) => setAssetSearch(e.target.value)} />
            </Field>
            <select aria-label="Available assets" size={5} className="w-full min-w-0 max-w-full rounded-md border border-gray-300 bg-white p-1 text-sm" value={picked?.uuid ?? ''}
              onChange={(e) => {
                const a = availableAssets.find((x) => x.uuid === e.target.value);
                if (a) { setPicked({ uuid: a.uuid, label: `${a.asset_tag} — ${a.name}` }); setServerErrors((s) => ({ ...s, asset_uuid: undefined })); }
              }}>
              <option value="" disabled hidden />   {/* nothing looks selected until the user picks */}
              {availableAssets.map((a) => <option key={a.uuid} value={a.uuid}>{a.asset_tag} — {a.name}</option>)}
            </select>
            <p className="text-xs text-gray-500" data-testid="asset-picker-hint" aria-live="polite">
              {assetsFetching ? 'Searching…'
                : availableAssets.length === 0 ? (debouncedAssetSearch ? 'No available asset matches that search.' : 'There are no available assets to assign.')
                : moreAssets > 0 ? `Showing the first ${availableAssets.length} of ${availableAssets.length + moreAssets} available assets. Type to narrow the list.`
                : `${availableAssets.length} available asset${availableAssets.length === 1 ? '' : 's'}.`}
              {picked && <span className="ml-1 font-medium text-gray-800" data-testid="picked-asset">Selected: {picked.label}</span>}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Assignment type" id="a-type" manual>
              <Select value={form.assignment_type} onValueChange={(v) => setForm((f) => ({ ...f, assignment_type: v, expected_return_date: v === 'permanent' ? '' : f.expected_return_date }))}>
                <SelectTrigger id="a-type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="permanent">Permanent</SelectItem>
                  <SelectItem value="temporary">Temporary</SelectItem>
                  <SelectItem value="project">Project</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Condition at issue" id="a-condition" required error={shown('condition_at_issue')} manual>
              <Select value={form.condition_at_issue} onValueChange={(v) => set('condition_at_issue', v, 'condition_at_issue')}>
                <SelectTrigger id="a-condition" {...fieldAria('a-condition', shown('condition_at_issue'))}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="new">New</SelectItem>
                  <SelectItem value="good">Good</SelectItem>
                  <SelectItem value="fair">Fair</SelectItem>
                  <SelectItem value="poor">Poor</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Assigned date" id="a-date" required error={shown('assigned_date')}>
              <Input type="date" value={form.assigned_date} onChange={(e) => set('assigned_date', e.target.value, 'assigned_date')} />
            </Field>
            {form.assignment_type !== 'permanent' && (
              <Field label="Expected return date" id="a-return" optional error={shown('expected_return_date')} hint="Used to flag the assignment as overdue.">
                <Input type="date" min={form.assigned_date || undefined} value={form.expected_return_date} onChange={(e) => set('expected_return_date', e.target.value, 'expected_return_date')} />
              </Field>
            )}
          </div>

          <Field label="Remarks" id="a-remarks" optional>
            <Textarea rows={3} value={form.remarks} onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value }))} placeholder="Anything IT or the employee should know about this handover" />
          </Field>

        </CardContent></>);
  if(onCancel)return <FormDialog open title="Assign Asset" description="Assign an available asset and generate its handover note." dirty={dirty} saving={mutation.isPending} submitLabel="Assign & Generate Handover Note" savingLabel="Assigning…" onSubmit={save} onClose={onCancel} className="rounded-sm border-border font-sidebar [&_[data-slot=card-content]]:p-0 [&_button:not([role=switch])]:rounded-none [&_input]:rounded-none [&_select]:rounded-none [&_textarea]:rounded-none [&_button[type=submit]]:bg-primary [&_button[type=submit]]:text-primary-foreground">{modalFields}</FormDialog>;
  return (
    <div className="p-3 max-w-2xl">
      <UnsavedChangesGuard dirty={dirty && !mutation.isSuccess} />
      <Card>
        <CardHeader>
          <CardTitle>Assign Asset</CardTitle>
        </CardHeader>
        {modalFields}
        <CardContent>          <div className="flex justify-end gap-2 pt-4">
            <Button asChild variant="outline"><Link href="/ams/assignments">Cancel</Link></Button>
            <Button className="bg-[#1E1B4B] hover:bg-[#2A2675]" disabled={mutation.isPending} onClick={save}>
              {mutation.isPending ? 'Assigning…' : 'Assign & Generate Handover Note'}
            </Button>
          </div>
</CardContent>
      </Card>
    </div>
  );
}

export function AssignmentCreateForm(props:{onComplete?:()=>void;onCancel?:()=>void}) {
  const can = useAmsCan();
  if (!can.manageAssignments) return <NoAccess title="Assign Asset" what="assign assets" backHref="/ams/assignments" backLabel="Back to assignments" />;
  return <AssignAssetForm {...props}/>;
}
