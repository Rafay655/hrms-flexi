"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Users } from "lucide-react";
import { Modal } from "../../connect-central/access/permissions/permission-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AppLoader } from "@/components/ui/app-loader";
import SearchableSelect from "@/components/ui/searchable-select";
import { listingButton } from "@/components/shared/listing-ui";
import { usePermissions } from "@/hooks/use-permissions";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { parseApiError } from "@/lib/api-error";
import { essProfileService } from "@/services/ess-profile.service";
import { listEmployeeOptions } from "@/services/letterforge-employee-search";
import { loanHubService } from "@/services/loan-hub";

export function NewLoanApplicationButton() {
  const { can } = usePermissions();
  const delegated = can("loanhub.application.create");
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  if (!delegated && !can("loanhub.loan.apply")) return null;

  return <>
    <Button className={listingButton} onClick={() => setOpen(true)}>
      <Plus className="size-3.5" />New application
    </Button>
    {open && <ApplicationModal delegated={delegated} onClose={() => setOpen(false)}
      onSaved={() => { setOpen(false); setSaved(true); }} />}
    {saved && <Modal title="Application created" description="You can review the new application from the listing."
      onClose={() => setSaved(false)} footer={<Button onClick={() => setSaved(false)}>Done</Button>}>{null}</Modal>}
  </>;
}

const purposes = ["personal", "medical", "education", "housing", "marriage", "emergency", "festival", "vehicle", "other"];

function ApplicationModal({ delegated, onClose, onSaved }: { delegated: boolean; onClose: () => void; onSaved: () => void }) {
  const client = useQueryClient();
  const { scope } = useModuleScope();
  const [employeeIdSelection, setEmployeeIdSelection] = useState("");
  const [form, setForm] = useState({ loan_type_id: "", requested_amount: "", requested_tenure_months: "", purpose: "personal", purpose_detail: "", remarks: "" });
  const lock = useRef(false);

  const types = useQuery({
    queryKey: ["loan-hub", "types", scope, "application-options"],
    queryFn: ({ signal }) => loanHubService.getTypes({ is_active: true }, signal),
    retry: false,
  });
  const profile = useQuery({
    queryKey: ["loan-hub", "applicant", scope],
    queryFn: ({ signal }) => essProfileService.profile(signal),
    enabled: !delegated,
    gcTime: 0,
    retry: false,
  });
  const people = useQuery({
    queryKey: ["loan-hub", "employee-options", scope],
    queryFn: ({ signal }) => listEmployeeOptions(signal),
    enabled: delegated,
    gcTime: 0,
    retry: false,
  });
  const employeeId = delegated ? employeeIdSelection : profile.data?.employee.uuid;
  const amount = Number(form.requested_amount);
  const months = Number(form.requested_tenure_months);
  const save = useMutation({
    mutationFn: (id: string) => loanHubService.createApplication({
      employee_id: id,
      loan_type_id: Number(form.loan_type_id),
      requested_amount: amount,
      requested_tenure_months: months,
      purpose: form.purpose,
      ...(form.purpose_detail.trim() && { purpose_detail: form.purpose_detail.trim() }),
      ...(form.remarks.trim() && { remarks: form.remarks.trim() }),
    }),
    retry: false,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["loan-hub", "applications"] });
      void client.invalidateQueries({ queryKey: ["loan-hub", "my"] });
      onSaved();
    },
    onSettled: () => { lock.current = false; },
  });
  const error = save.error ? parseApiError(save.error) : null;
  const blocked = !employeeId || !types.data?.some(type => type.is_active && String(type.id) === form.loan_type_id)
    || !Number.isFinite(amount) || amount <= 0 || !Number.isSafeInteger(months) || months < 1 || save.isPending;
  const lookupError = types.error ?? (!delegated ? profile.error : null);

  return <Modal title="New loan application" description="Create an application. You can submit it for approval from the application record."
    busy={save.isPending} onClose={onClose} footer={<>
      <Button variant="outline" disabled={save.isPending} onClick={onClose}>Cancel</Button>
      <Button type="submit" form="new-loan-application" disabled={blocked}>{save.isPending ? "Creating…" : "Create application"}</Button>
    </>}>
    <form id="new-loan-application" className="space-y-4" onSubmit={event => {
      event.preventDefault();
      if (blocked || !employeeId || lock.current) return;
      lock.current = true;
      save.mutate(employeeId);
    }}>
      {lookupError && <div role="alert" className="space-y-2 text-sm text-destructive">
        <p>{parseApiError(lookupError).message}</p>
        <Button type="button" variant="outline" onClick={() => {
          if (types.isError) void types.refetch();
          if (!delegated && profile.isError) void profile.refetch();
        }}>Retry</Button>
      </div>}
      <fieldset disabled={save.isPending} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="loan-applicant">Employee</Label>
          {delegated ? <>
            <SearchableSelect id="loan-applicant" aria-label="Employee" widthClass="w-full"
              icon={Users} allowAll={false} disabled={save.isPending} value={employeeIdSelection}
              placeholder={people.isPending ? "Loading employees…" : "Select an employee"}
              searchPlaceholder="Search by name or employee code…"
              emptyText={people.isPending ? "Loading employees…" : people.isError ? "Unable to load employees." : "No matching employees."}
              options={(people.data ?? []).map(person => ({
                value: person.uuid,
                label: person.employee_code ? person.name + " · " + person.employee_code : person.name,
              }))}
              onChange={setEmployeeIdSelection} />
            {people.isError && <div className="space-y-2">
              <p role="alert" className="text-sm text-destructive">{parseApiError(people.error).message}</p>
              <Button type="button" variant="outline" onClick={() => void people.refetch()}>Retry employee list</Button>
            </div>}
          </> : profile.isPending ? <AppLoader variant="inline" label="Loading your employee profile…" />
            : <Input id="loan-applicant" readOnly value={profile.data?.employee.name ?? ""} />}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="application-loan-type">Loan type</Label>
            <SearchableSelect id="application-loan-type" aria-label="Loan type" widthClass="w-full" allowAll={false}
              isLoading={types.isPending} disabled={save.isPending || !types.isSuccess} value={form.loan_type_id}
              options={(types.data ?? []).filter(type => type.is_active).map(type => ({ value: String(type.id), label: type.name }))}
              onChange={loan_type_id => setForm({ ...form, loan_type_id })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="application-purpose">Purpose</Label>
            <SearchableSelect id="application-purpose" aria-label="Purpose" widthClass="w-full" allowAll={false}
              disabled={save.isPending} value={form.purpose} options={purposes.map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) }))}
              onChange={purpose => setForm({ ...form, purpose })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="application-amount">Requested amount (PKR)</Label>
            <Input id="application-amount" required type="number" min="0.01" step="0.01" value={form.requested_amount}
              onChange={event => setForm({ ...form, requested_amount: event.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="application-tenure">Tenure (months)</Label>
            <Input id="application-tenure" required type="number" min="1" step="1" value={form.requested_tenure_months}
              onChange={event => setForm({ ...form, requested_tenure_months: event.target.value })} />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="application-detail">Purpose details (optional)</Label>
          <Textarea id="application-detail" value={form.purpose_detail} onChange={event => setForm({ ...form, purpose_detail: event.target.value })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="application-remarks">Remarks (optional)</Label>
          <Textarea id="application-remarks" value={form.remarks} onChange={event => setForm({ ...form, remarks: event.target.value })} />
        </div>
      </fieldset>
      {error && <div role="alert" className="space-y-1 text-sm text-destructive">
        <p>{error.message}</p>
        {Object.entries(error.fieldErrors).map(([field, messages]) => <p key={field}>{messages.join(" ")}</p>)}
      </div>}
    </form>
  </Modal>;
}
