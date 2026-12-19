"use client";

/**
 * LoanPolicyForm — create / edit a loan policy inside the DataTable modal.
 * loan_type is fixed on edit (it defines the policy's identity).
 */

import { parseApiError } from "@/lib/api-error";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { AppLoader } from "@/components/ui/app-loader";
import SearchableSelect from "@/components/ui/searchable-select";
import { Modal } from "../../connect-central/access/permissions/permission-dialog";
import { useId, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { loanHubService } from "@/services/loan-hub";
import { INTEREST_TYPE_LABELS, num } from "@/lib/loan-hub";
import type { InterestType, LoanPolicy } from "@/types/loan-hub";


export function LoanPolicyForm({
  mode,
  item,
  onClose,
  onSaved,
}: {
  mode: "create" | "edit";
  item?: LoanPolicy;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { scope } = useModuleScope();
  const types = useQuery({
    queryKey: ["loan-hub", "types", scope, "policy-options"],
    queryFn: ({ signal }) => loanHubService.getTypes({ is_active: true }, signal),
    enabled: mode === "create",
    retry: false,
    gcTime: 0,
  });
  const lock = useRef(false);
  const [f, setF] = useState({
    loan_type_id: item?.loan_type_id ?? 0,
    min_amount: item ? num(item.min_amount) : 1000,
    max_amount_absolute: item ? (item.max_amount_absolute == null ? null : num(item.max_amount_absolute)) : 500000,
    min_tenure: item?.min_tenure ?? 1,
    max_tenure: item?.max_tenure ?? 36,
    interest_type: (item?.interest_type ?? "interest_free") as InterestType,
    interest_rate: num(item?.interest_rate),
    max_concurrent_loans: item?.max_concurrent_loans ?? 2,
    max_concurrent_same_type: item?.max_concurrent_same_type ?? 1,
    cooling_period_months: item?.cooling_period_months ?? 0,
    min_tenure_months: item?.min_tenure_months ?? 0,
    max_emi_pct_of_gross: item ? num(item.max_emi_pct_of_gross) : 50,
    prepayment_penalty_pct: num(item?.prepayment_penalty_pct),
    requires_guarantor: item?.requires_guarantor ?? false,
    requires_documents: item?.requires_documents ?? false,
    allow_prepayment: item?.allow_prepayment ?? true,
    is_active: item?.is_active ?? true,
  });
  const set = (k: keyof typeof f, v: number | string | boolean | null) => setF((s) => ({ ...s, [k]: v }));

  const isSystem = item?.is_system ?? false;

  const save = useMutation({
    mutationFn: () =>
      mode === "create"
        ? loanHubService.createPolicy(f)
        // loan_type_id is not in the update whitelist server-side, so it's ignored.
        : loanHubService.updatePolicy(item!.uuid, f),
    retry: false,
    onSuccess: () => onSaved(mode === "create" ? "Loan policy created" : "Loan policy updated"),
    onSettled: () => { lock.current = false; },
  });
  const error = save.error ? parseApiError(save.error) : null;
  const [validation, setValidation] = useState<string | null>(null);
  const visibleFields = new Set(Object.keys(f));
  const otherErrors = Object.entries(error?.fieldErrors ?? {}).filter(([field]) => !visibleFields.has(field));

  return (
    <Modal title={mode === "create" ? "Add loan policy" : "Edit loan policy"} description="Set loan limits, eligibility and repayment rules."
      busy={save.isPending} onClose={onClose} footer={<>
        <Button variant="outline" onClick={onClose} disabled={save.isPending}>Cancel</Button>
        <Button form="loan-policy-form" type="submit" disabled={isSystem || save.isPending || (mode === "create" && (types.isPending || types.isError))}>
          {save.isPending ? "Saving…" : mode === "create" ? "Create policy" : "Save changes"}
        </Button>
      </>}>
    <form id="loan-policy-form" className="space-y-4" onSubmit={event => {
      event.preventDefault();
      if (lock.current || isSystem || (mode === "create" && !types.isSuccess)) return;
      const issue = !f.loan_type_id ? "Choose a loan type."
        : f.max_amount_absolute !== null && f.max_amount_absolute < f.min_amount ? "The maximum amount must be at least the minimum amount."
        : f.max_tenure < f.min_tenure ? "The maximum tenure must be at least the minimum tenure."
        : null;
      setValidation(issue);
      if (issue) return;
      lock.current = true;
      save.mutate();
    }}>
      {validation && <p role="alert" className="text-sm text-destructive">{validation}</p>}
      {error && <div role="alert" className="space-y-1 text-sm text-destructive">
        <p>{error.message}</p>
        {otherErrors.map(([field, messages]) => <p key={field}>{messages.join(" ")}</p>)}
      </div>}
      <fieldset disabled={save.isPending || isSystem} className="min-w-0 space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-3">
          <Label htmlFor="policy-loan-type">Loan type</Label>
          {mode === "edit" ? <Input id="policy-loan-type" readOnly value={item?.loan_type?.name ?? "Type #" + f.loan_type_id} />
            : types.isPending ? <AppLoader variant="inline" label="Loading loan types…" />
            : types.isError ? <div className="space-y-2 text-sm">
              <p role="alert" className="text-destructive">{parseApiError(types.error).message}</p>
              <Button type="button" variant="outline" onClick={() => void types.refetch()}>Retry loan types</Button>
            </div>
            : <SearchableSelect id="policy-loan-type" aria-label="Loan type" widthClass="w-full" allowAll={false}
                value={String(f.loan_type_id || "")} onChange={value => set("loan_type_id", Number(value))}
                options={(types.data ?? []).map(type => ({ value: String(type.id), label: type.name }))}
                disabled={save.isPending} className="rounded-none" />}
          {!!error?.fieldErrors.loan_type_id?.length && <p className="text-xs text-destructive">{error.fieldErrors.loan_type_id.join(" ")}</p>}
        </div>

        <Num label="Minimum amount (PKR)" v={f.min_amount} error={error?.fieldErrors.min_amount} on={(v) => set("min_amount", v)} />
        <Num label="Fixed maximum (PKR, optional)" nullable v={f.max_amount_absolute} error={error?.fieldErrors.max_amount_absolute} on={(v) => set("max_amount_absolute", v)} />
        <Num label="Min service (months)" v={f.min_tenure_months} error={error?.fieldErrors.min_tenure_months} on={(v) => set("min_tenure_months", v)} />
        <Num label="Min tenure (months)" v={f.min_tenure} error={error?.fieldErrors.min_tenure} on={(v) => set("min_tenure", v)} />
        <Num label="Max tenure (months)" v={f.max_tenure} error={error?.fieldErrors.max_tenure} on={(v) => set("max_tenure", v)} />
        <Num label="Max installment % of gross" v={f.max_emi_pct_of_gross} error={error?.fieldErrors.max_emi_pct_of_gross} on={(v) => set("max_emi_pct_of_gross", v)} />

        <div className="space-y-1.5">
          <Label htmlFor="policy-interest">Interest type</Label>
          <SearchableSelect id="policy-interest" aria-label="Interest type" allowAll={false} widthClass="w-full"
            value={f.interest_type} onChange={value => set("interest_type", value)}
            options={Object.entries(INTEREST_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
            disabled={save.isPending} className="rounded-none" />
          {!!error?.fieldErrors.interest_type?.length && <p className="text-xs text-destructive">{error.fieldErrors.interest_type.join(" ")}</p>}
        </div>
        <Num label="Interest rate (%)" v={f.interest_rate} error={error?.fieldErrors.interest_rate} on={(v) => set("interest_rate", v)} disabled={f.interest_type === "interest_free"} />
        <Num label="Prepayment penalty (%)" v={f.prepayment_penalty_pct} error={error?.fieldErrors.prepayment_penalty_pct} on={(v) => set("prepayment_penalty_pct", v)} />

        <Num label="Max concurrent loans" v={f.max_concurrent_loans} error={error?.fieldErrors.max_concurrent_loans} on={(v) => set("max_concurrent_loans", v)} />
        <Num label="Max of this type" v={f.max_concurrent_same_type} error={error?.fieldErrors.max_concurrent_same_type} on={(v) => set("max_concurrent_same_type", v)} />
        <Num label="Cooling period (months)" v={f.cooling_period_months} error={error?.fieldErrors.cooling_period_months} on={(v) => set("cooling_period_months", v)} />
      </div>

      <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
        <Toggle label="Requires guarantor" v={f.requires_guarantor} error={error?.fieldErrors.requires_guarantor} on={(v) => set("requires_guarantor", v)} />
        <Toggle label="Requires documents" v={f.requires_documents} error={error?.fieldErrors.requires_documents} on={(v) => set("requires_documents", v)} />
        <Toggle label="Allow prepayment" v={f.allow_prepayment} error={error?.fieldErrors.allow_prepayment} on={(v) => set("allow_prepayment", v)} />
        <Toggle label="Active" v={f.is_active} error={error?.fieldErrors.is_active} on={(v) => set("is_active", v)} />
      </div>

      </fieldset>
    </form>
    </Modal>
  );
}

function Num({ label, v, on, disabled, nullable, error }: {
  label: string; v: number | null; on: (value: number | null) => void;
  disabled?: boolean; nullable?: boolean; error?: string[];
}) {
  const id = useId();
  return <div className="space-y-1.5">
    <Label htmlFor={id}>{label}</Label>
    <Input id={id} type="number" min={0} step="any" value={v ?? ""}
      onChange={event => on(nullable && event.target.value === "" ? null : Number(event.target.value))}
      disabled={disabled} aria-invalid={!!error?.length} aria-describedby={error?.length ? id + "-error" : undefined}
      placeholder={nullable ? "No fixed cap" : undefined} />
    {!!error?.length && <p id={id + "-error"} className="text-xs text-destructive">{error.join(" ")}</p>}
  </div>;
}

function Toggle({ label, v, on, error }: { label: string; v: boolean; on: (value: boolean) => void; error?: string[] }) {
  const id = useId();
  return <div className="space-y-1 border border-border bg-muted/20 p-3">
    <div className="flex items-center justify-between gap-3">
      <Label htmlFor={id}>{label}</Label>
      <Switch id={id} checked={v} onCheckedChange={on} />
    </div>
    {!!error?.length && <p className="text-xs text-destructive">{error.join(" ")}</p>}
  </div>;
}
