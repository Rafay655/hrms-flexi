"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, UserRound } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { parseApiError } from "@/lib/api-error";
import { usePermissions } from "@/hooks/use-permissions";
import { Modal } from "@/app/(system)/connect-central/access/permissions/permission-dialog";
import { ExitEvidence } from "@/components/exit-evidence";
import { essExitService } from "@/services/ess-exit.service";
import { useModuleScope } from "@/hooks/use-module-visibility";
import SearchableSelect from "@/components/ui/searchable-select";
import { AppLoader } from "@/components/ui/app-loader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { listingButton } from "@/components/shared/listing-ui";

export const EXIT_TYPES = [
  "Resignation",
  "Termination",
  "Retirement",
  "Contract-End",
  "Death",
  "Absconding",
] as const;

export const EXIT_INITIATED_BY = ["Employee", "Manager", "HR", "System"] as const;

export const EXIT_REASONS = [
  "Better Opportunity",
  "Personal",
  "Health",
  "Performance",
  "Misconduct",
  "Restructuring",
  "Retirement",
  "Other",
] as const;

export const CLEARANCE_STATUSES = [
  "Not Started",
  "In Progress",
  "Completed",
  "Waived",
] as const;

export const FNF_STATUSES = [
  "Pending",
  "Calculated",
  "Approved",
  "Paid",
  "Disputed",
] as const;

export const PROCESS_STAGES = ["Notice Period", "Clearance", "FnF", "Completed"] as const;

/* -------------------------------------------------------------------------- */
/*  Types                                                                      */
/* -------------------------------------------------------------------------- */

export type ExitType = (typeof EXIT_TYPES)[number];
export type ExitInitiatedBy = (typeof EXIT_INITIATED_BY)[number];
export type ExitReason = (typeof EXIT_REASONS)[number];
export type ClearanceStatus = (typeof CLEARANCE_STATUSES)[number];
export type FnFStatus = (typeof FNF_STATUSES)[number];
export type ProcessStage = (typeof PROCESS_STAGES)[number];

type ApiEmployee = {
  id: number;
  uuid: string;
  employee_code: string;
  employment_status: string;
  name: string;
  avatar_initials?: string | null;
  manager?: {
    id: number;
    uuid: string;
    name: string;
    employee_code: string;
  } | null;
  department?: {
    id: number;
    name: string;
  } | null;
  designation?: {
    id: number;
    name: string;
  } | null;
  location?: {
    id: number;
    name: string;
  } | null;
  probation?: {
    id: string;
    probation_start: string | null;
    original_end_date: string | null;
    current_end_date: string | null;
    review_scheduled_date: string | null;
    review_conducted_date: string | null;
    extension_count: number;
    extension_days: number;
    extension_reason: string | null;
    status: string;
  } | null;
};

export type ExitCaseFormValues = {
  employee_id: string;
  employee_name: string;
  employee_code: string;
  designation: string;
  department: string;
  location: string;
  manager: string;

  exit_type: ExitType;
  exit_initiated_by: ExitInitiatedBy;
  exit_reason_primary: ExitReason;

  resignation_date: string;
  last_working_date: string;
  notice_period_days: number;
  notice_period_waived: boolean;
  notice_waiver_reason: string;

  process_stage: ProcessStage;
  clearance_status: ClearanceStatus;
  clearance_progress: number;

  fnf_status: FnFStatus;
  fnf_progress: number;

  rehire_eligible: boolean;
  blacklist_flag: boolean;
  blacklist_reason: string;
  experience_letter_issued: boolean;
  exit_interview_conducted: boolean;

  notes: string;
};

type ExitCaseFormProps = {
  mode: "create" | "edit";
  initialValues?: Partial<ExitCaseFormValues>;
  exitId?: string;
};


function todayInputValue() { return new Date().toISOString().slice(0, 10); }
function addDays(value: string, days: number) {
  if (!value || !Number.isFinite(days)) return "";
  const date = new Date(value + "T00:00:00Z");
  if (Number.isNaN(date.getTime())) return "";
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
function toApiValue(value: string) { return value.toLowerCase().replaceAll("-", "_").replaceAll(" ", "_"); }
function getDefaultValues(): ExitCaseFormValues {
  return {
    employee_id: "",
    employee_name: "",
    employee_code: "",
    designation: "",
    department: "",
    location: "",
    manager: "",

    exit_type: "Resignation",
    exit_initiated_by: "Employee",
    exit_reason_primary: "Better Opportunity",

    resignation_date: todayInputValue(),
    last_working_date: addDays(todayInputValue(), 30),
    notice_period_days: 30,
    notice_period_waived: false,
    notice_waiver_reason: "",

    process_stage: "Notice Period",
    clearance_status: "Not Started",
    clearance_progress: 0,

    fnf_status: "Pending",
    fnf_progress: 0,

    rehire_eligible: true,
    blacklist_flag: false,
    blacklist_reason: "",
    experience_letter_issued: false,
    exit_interview_conducted: false,

    notes: "",
  };
}


function normalizeEmployees(body: unknown): ApiEmployee[] {
  if (Array.isArray(body)) return body;
  if (!body || typeof body !== "object") throw new Error("The employee list response is unavailable.");
  const envelope = body as { success?: boolean; data?: unknown };
  if (envelope.success === false) throw body;
  if (Array.isArray(envelope.data)) return envelope.data;
  const content = envelope.data as { data?: unknown; items?: unknown } | undefined;
  const rows = content?.data ?? content?.items;
  if (!Array.isArray(rows)) throw new Error("The employee list response has an unsupported format.");
  return rows;
}

export default function ExitCaseForm(props: ExitCaseFormProps) {
  const { scope } = useModuleScope();
  return <CompanyExitForm key={JSON.stringify([scope, props.mode, props.exitId])} {...props} scope={scope} />;
}

function CompanyExitForm({ mode, initialValues, exitId, scope }: ExitCaseFormProps & { scope: string }) {
  const router = useRouter();
  const { can } = usePermissions();
  const permittedTypes = EXIT_TYPES.filter(type => can("exits.initiate." + toApiValue(type)));
  const client = useQueryClient();
  const [form, setForm] = useState<ExitCaseFormValues>(() => {
    const result = { ...getDefaultValues(), ...(mode === "create" ? { exit_type: permittedTypes[0] ?? "Resignation", exit_initiated_by: "HR" as const } : {}), ...initialValues };
    if (mode === "create" && ["Termination","Absconding","Death"].includes(result.exit_type)) {
      result.notice_period_days = 0;
      result.last_working_date = result.resignation_date;
    }
    return result;
  });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [failure, setFailure] = useState<string>();
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const [confirmation, setConfirmation] = useState(false);
  const [savedId, setSavedId] = useState<string>();
  const [uncertain, setUncertain] = useState(false);
  const evidence = useQuery({
    queryKey: ["exit-initiation-evidence", scope, savedId],
    queryFn: ({signal}) => essExitService.detail(savedId!, signal),
    enabled: Boolean(savedId),
    retry: false,
    gcTime: 0,
  });
  const employees = useQuery({
    queryKey: ["people-hub", "exit-employee-options", scope],
    queryFn: async ({ signal }) => {
      const { data } = await api.get("/probation/employees", { signal });
      return normalizeEmployees(data);
    },
    retry: false,
  });
  const options = (employees.data ?? []).map(employee => ({
    value: employee.uuid, label: [employee.name, employee.employee_code].filter(Boolean).join(" · "),
  }));
  if (form.employee_id && !options.some(option => option.value === form.employee_id)) {
    options.unshift({ value: form.employee_id, label: [form.employee_name, form.employee_code].filter(Boolean).join(" · ") || "Selected employee" });
  }
  const immediate = ["Termination", "Absconding", "Death"].includes(form.exit_type);

  function change<K extends keyof ExitCaseFormValues>(key: K, value: ExitCaseFormValues[K]) {
    setForm(previous => {
      const next = { ...previous, [key]: value };
      if (["exit_type", "resignation_date", "notice_period_days"].includes(key)) {
        if (["Termination", "Absconding", "Death"].includes(next.exit_type)) next.notice_period_days = 0;
        next.last_working_date = addDays(next.resignation_date, next.notice_period_days);
      }
      return next;
    });
  }

  function selectEmployee(uuid: string) {
    const employee = employees.data?.find(item => item.uuid === uuid);
    if (!employee) return;
    setForm(previous => ({
      ...previous, employee_id: employee.uuid, employee_name: employee.name, employee_code: employee.employee_code,
      designation: employee.designation?.name ?? "", department: employee.department?.name ?? "",
      location: employee.location?.name ?? "", manager: employee.manager?.name ?? "",
    }));
  }

  const errorFor = (key: string) => errors[key]?.length
    ? <p id={"exit-error-" + key} className="text-xs text-destructive">{errors[key].join(" ")}</p> : null;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (lock.current || savedId || uncertain) return;
    if (mode === "create" && !can("exits.initiate." + toApiValue(form.exit_type))) { setFailure("You do not have permission to initiate this exit type."); return; }
    const validation: Record<string, string[]> = {};
    if (!form.employee_id) validation.employee_id = ["Select an employee."];
    if (!form.resignation_date) validation.resignation_date = ["Enter the initiation date."];
    if (!form.last_working_date) validation.last_working_date = ["Enter the last working date."];
    if (form.last_working_date && form.resignation_date && form.last_working_date < form.resignation_date) validation.last_working_date = ["Last working date must be on or after the initiation date."];
    if (!Number.isInteger(form.notice_period_days) || form.notice_period_days < 0) validation.notice_period_days = ["Enter a whole number of days, zero or greater."];
    if (!form.notes.trim() || form.notes.length > 1000) validation.exit_reason_detail = ["Enter reason details up to 1000 characters."];
    if (form.notice_period_waived && (!form.notice_waiver_reason.trim() || form.notice_waiver_reason.length > 500)) validation.notice_waiver_reason = ["Enter the notice waiver reason."];
    if (form.blacklist_flag && (!form.blacklist_reason.trim() || form.blacklist_reason.length > 500)) validation.blacklist_reason = ["Enter the blacklist reason."];
    setErrors(validation);
    setFailure(undefined);
    if (Object.keys(validation).length) return;
    if (mode === "create") { setConfirmation(true); return; }
    await performSave();
  }

  async function performSave() {
    if (lock.current || savedId || uncertain) return;
    if (mode === "create" && !can("exits.initiate." + toApiValue(form.exit_type))) {
      setConfirmation(false); setFailure("Your permission to initiate this exit type is unavailable."); return;
    }
    lock.current = true;
    setSaving(true);
    try {
      const payload = {
        employee_id: form.employee_id, exit_type: toApiValue(form.exit_type),
        initiated_by: toApiValue(form.exit_initiated_by), resignation_date: form.resignation_date,
        notice_period_days: form.notice_period_days, notice_period_waived: form.notice_period_waived,
        notice_waiver_reason: form.notice_period_waived ? form.notice_waiver_reason.trim() : null,
        last_working_date: form.last_working_date, exit_reason: toApiValue(form.exit_reason_primary),
        exit_reason_detail: form.notes.trim(), rehire_eligible: form.rehire_eligible,
        blacklisted: form.blacklist_flag, blacklist_reason: form.blacklist_flag ? form.blacklist_reason.trim() : null,
      };
      if (mode === "edit" && !exitId) throw new Error("The exit case reference is missing.");
      const response = mode === "edit" ? await api.put("/people-hub/exits/" + exitId, payload) : await api.post("/people-hub/exits", payload);
      if (response.data.success === false) throw response.data;
      await client.invalidateQueries({ queryKey: ["exits"] });
      setConfirmation(false);
      if (typeof response.data.data?.id !== "string") {
        setUncertain(true);
        setFailure("The exit was saved without a readable reference. Check exit history before creating another request.");
        return;
      }
      setSavedId(response.data.data.id);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["ess-exits"] }),
        client.invalidateQueries({ queryKey: ["ess-request-tracker"] }),
      ]);
      toast.success(mode === "create" ? "Exit case created." : "Exit case updated.");
    } catch (error) {
      setConfirmation(false);
      const parsed = parseApiError(error);
      if (parsed.status == null) setUncertain(true);
      setFailure(parsed.message + (parsed.requestId ? "\nRequest reference " + parsed.requestId : ""));
      setErrors(parsed.fieldErrors);
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  const title = mode === "create" ? "New exit case" : "Edit exit case";
  const labelledErrors = ["employee_id", "exit_type", "initiated_by", "exit_reason", "resignation_date", "last_working_date", "notice_period_days", "notice_waiver_reason", "exit_reason_detail", "blacklist_reason"];
  return <div className="min-w-0 space-y-4 py-2 font-sidebar [&_button:not([role=switch])]:rounded-none">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-brand-900">{title}</h1>
        <p className="text-sm text-muted-foreground">Record the employee’s exit details, notice period and rehire eligibility.</p>
      </div>
      <Button variant="outline" asChild className={listingButton}><Link href="/people-hub/exits"><ArrowLeft className="size-3.5" />Exit cases</Link></Button>
    </header>
    {mode === "create" && !permittedTypes.length && <p role="alert" className="border border-border p-4 text-sm">You do not have direct exit initiation permission. Submit your own resignation from <Link className="text-primary underline" href="/my-ess/exit">My Exit / Resignation</Link>.</p>}
    {uncertain && <p className="text-sm text-muted-foreground">Refresh exit history to confirm the current state before another submission.</p>}
    {failure && <p role="alert" className="whitespace-pre-line border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{failure}</p>}
    {Object.entries(errors).filter(([key]) => !labelledErrors.includes(key)).map(([key,messages]) => <p role="alert" key={key} className="text-sm text-destructive">{key.replaceAll("_"," ")} · {messages.join(" ")}</p>)}
    <form onSubmit={save} noValidate>
      <fieldset disabled={saving || Boolean(savedId) || uncertain || (mode === "create" && !permittedTypes.length)}>
        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-4">
            <Section title="Employee & exit">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="exit-employee">Employee <Required /></Label>
                  <SearchableSelect id="exit-employee" icon={UserRound} widthClass="w-full" allowAll={false} options={options}
                    value={form.employee_id} onChange={selectEmployee} placeholder="Search employee…" searchPlaceholder="Search name or employee code…"
                    disabled={employees.isPending} aria-invalid={Boolean(errors.employee_id)} />
                  {employees.isPending && <AppLoader variant="inline" label="Loading employees…" />}
                  {employees.error && <div role="alert" className="space-y-2 text-sm">
                    <p className="text-destructive">{parseApiError(employees.error).message}</p>
                    <Button type="button" variant="outline" className={listingButton} onClick={() => void employees.refetch()}>Retry employees</Button>
                  </div>}
                  {errorFor("employee_id")}
                </div>
                <Choice id="exit-type" label="Exit type" value={form.exit_type} options={mode === "create" ? permittedTypes : EXIT_TYPES} onChange={value => change("exit_type", value as ExitType)} error={errorFor("exit_type")} />
                <Choice id="exit-initiator" label="Initiated by" value={form.exit_initiated_by} options={EXIT_INITIATED_BY} onChange={value => change("exit_initiated_by", value as ExitInitiatedBy)} error={errorFor("initiated_by")} />
                <Choice id="exit-reason" label="Primary reason" value={form.exit_reason_primary} options={EXIT_REASONS} onChange={value => change("exit_reason_primary", value as ExitReason)} error={errorFor("exit_reason")} />
              </div>
              {form.employee_id && <dl className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-3">
                {[["Employee code",form.employee_code],["Department",form.department],["Designation",form.designation],["Location",form.location],["Reporting manager",form.manager]].map(([label,value]) =>
                  <div key={label} className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm font-medium">{value || "—"}</dd></div>)}
              </dl>}
            </Section>
            <Section title="Notice & dates">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5"><Label htmlFor="exit-date">Initiation / resignation date <Required /></Label>
                  <Input id="exit-date" type="date" className="h-9 rounded-none" value={form.resignation_date} aria-invalid={Boolean(errors.resignation_date)}
                    onChange={event => change("resignation_date",event.target.value)} />{errorFor("resignation_date")}
                </div>
                <div className="space-y-1.5"><Label htmlFor="exit-notice">Notice period (days)</Label>
                  <Input id="exit-notice" type="number" min="0" step="1" className="h-9 rounded-none" value={form.notice_period_days} disabled={immediate}
                    aria-invalid={Boolean(errors.notice_period_days)} onChange={event => change("notice_period_days",Number(event.target.value))} />{errorFor("notice_period_days")}
                </div>
                <div className="space-y-1.5"><Label htmlFor="exit-last-day">Last working date <Required /></Label>
                  <Input id="exit-last-day" type="date" className="h-9 rounded-none" value={form.last_working_date} min={form.resignation_date || undefined}
                    aria-invalid={Boolean(errors.last_working_date)} onChange={event => change("last_working_date",event.target.value)} />{errorFor("last_working_date")}
                </div>
              </div>
              <div className="mt-4 border-t border-border pt-4">
                <Toggle id="exit-waived" label="Waive notice period" note="Record the reason for waiving the notice period."
                  checked={form.notice_period_waived} onChange={value => change("notice_period_waived",value)} />
                {form.notice_period_waived && <div className="mt-3 space-y-1.5">
                  <Label htmlFor="exit-waiver-reason">Notice waiver reason <Required /></Label>
                  <Textarea id="exit-waiver-reason" className="rounded-none" rows={2} value={form.notice_waiver_reason}
                    aria-invalid={Boolean(errors.notice_waiver_reason)} onChange={event => change("notice_waiver_reason",event.target.value)} />{errorFor("notice_waiver_reason")}
                </div>}
              </div>
            </Section>
            <Section title="Reason & rehire eligibility">
              <div className="space-y-1.5">
                <Label htmlFor="exit-notes">Exit reason details <Required /></Label>
                <Textarea id="exit-notes" rows={3} className="rounded-none" value={form.notes} placeholder="Add the reason and relevant context…"
                  aria-invalid={Boolean(errors.exit_reason_detail)} onChange={event => change("notes",event.target.value)} />{errorFor("exit_reason_detail")}
              </div>
              <div className="mt-4 space-y-4 border-t border-border pt-4">
                <Toggle id="exit-rehire" label="Eligible for rehire" note="Allow future rehire for this employee." checked={form.rehire_eligible} onChange={value => change("rehire_eligible",value)} />
                <Toggle id="exit-blacklist" label="Blacklist employee" note="Flag the employee record for future hiring review." checked={form.blacklist_flag} onChange={value => change("blacklist_flag",value)} />
                {form.blacklist_flag && <div className="space-y-1.5"><Label htmlFor="exit-blacklist-reason">Blacklist reason <Required /></Label>
                  <Textarea id="exit-blacklist-reason" rows={2} className="rounded-none" value={form.blacklist_reason}
                    aria-invalid={Boolean(errors.blacklist_reason)} onChange={event => change("blacklist_reason",event.target.value)} />{errorFor("blacklist_reason")}
                </div>}
              </div>
            </Section>
          </div>
          <aside className="min-w-0 xl:sticky xl:top-20">
            <Section title="Exit summary">
              <dl className="space-y-3">
                {[["Employee",form.employee_name],["Exit type",form.exit_type],["Initiated by",form.exit_initiated_by],["Primary reason",form.exit_reason_primary],["Last working date",form.last_working_date]].map(([label,value]) =>
                  <div key={label} className="border-b border-border pb-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm font-medium text-primary">{value || "—"}</dd></div>)}
                <div className="border-l-2 border-brand-500 bg-brand-500/10 px-3 py-2"><dt className="text-xs text-muted-foreground">Notice period</dt>
                  <dd className="mt-1 text-sm font-medium">{form.notice_period_waived ? "Waived" : form.notice_period_days + " days"}</dd></div>
              </dl>
            </Section>
          </aside>
        </div>
        <footer className="mt-4 flex justify-end gap-2 border border-border bg-background px-4 py-3">
          <Button type="button" variant="outline" className={listingButton} onClick={() => router.push("/people-hub/exits")}>Cancel</Button>
          <Button type="submit" className={listingButton} disabled={saving || (!form.employee_id && employees.isPending)}>{saving ? "Saving…" : mode === "create" ? "Create exit case" : "Save changes"}</Button>
        </footer>
      </fieldset>
    </form>
    {confirmation && <Modal title="Initiate & finally approve separation" description="Direct exit initiation includes final separation approval in this action."
      busy={saving} onClose={() => setConfirmation(false)} footer={<>
        <Button variant="outline" disabled={saving} onClick={() => setConfirmation(false)}>Back</Button>
        <Button variant="destructive" disabled={saving} onClick={() => void performSave()}>{saving ? "Submitting…" : "Initiate & finally approve"}</Button>
      </>}>
      <p className="text-sm">Confirm direct separation for {form.employee_name || form.employee_code}, with a last working date of {form.last_working_date}. Clearance and final settlement will follow the applicable process.</p>
    </Modal>}
    {savedId && <Modal title="Exit case saved" description="Current server state and decision evidence." onClose={() => router.push("/people-hub/exits")}
      footer={<Button onClick={() => router.push("/people-hub/exits")}>Open exit history</Button>}>
      {evidence.isPending ? <AppLoader label="Loading decision evidence…" /> : evidence.error ? <div role="alert" className="space-y-3"><p className="text-sm text-destructive">{parseApiError(evidence.error).message}</p><Button variant="outline" onClick={() => void evidence.refetch()}>Retry history</Button></div> : evidence.data && <ExitEvidence record={evidence.data} />}
    </Modal>}
  </div>;
}

function Required() { return <span aria-hidden="true" className="text-destructive">*</span>; }
function Section({title,children}:{title:string;children:ReactNode}) {
  return <section className="min-w-0 border border-border bg-background"><h2 className="border-b border-border bg-muted/25 px-4 py-3 text-sm font-semibold text-primary">{title}</h2><div className="p-4">{children}</div></section>;
}
function Choice({id,label,value,options,onChange,error}:{id:string;label:string;value:string;options:readonly string[];onChange:(value:string)=>void;error:ReactNode}) {
  return <div className="space-y-1.5"><Label htmlFor={id}>{label} <Required /></Label><SearchableSelect id={id} widthClass="w-full" allowAll={false} value={value} options={options.map(item=>({value:item,label:item}))} onChange={onChange} aria-invalid={Boolean(error)} />{error}</div>;
}
function Toggle({id,label,note,checked,onChange}:{id:string;label:string;note:string;checked:boolean;onChange:(value:boolean)=>void}) {
  return <div className="flex items-center justify-between gap-4"><div className="min-w-0"><Label htmlFor={id}>{label}</Label><p className="mt-1 text-xs text-muted-foreground">{note}</p></div><Switch id={id} checked={checked} onCheckedChange={onChange} /></div>;
}
