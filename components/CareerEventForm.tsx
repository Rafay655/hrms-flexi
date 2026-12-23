"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { sameAssignment, verifyAssignment, type AssignmentRecord } from "@/lib/career-assignment";
import { parseApiError } from "@/lib/api-error";
import React, { useEffect, useMemo, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import Link from "next/link";
import { ArrowLeft, Building2, Briefcase, MapPin, UserRound, Users, Layers } from "lucide-react";
import { api } from "@/lib/api";
import SearchableSelect, { type Option } from "@/components/ui/searchable-select";
import { AppLoader } from "@/components/ui/app-loader";
import { listingButton } from "@/components/shared/listing-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/* -------------------------------------------------------------------------- */
/*  Types & Helpers                                                            */
/* -------------------------------------------------------------------------- */

// Re‑use the employee type from the probation endpoint (same as first component)
type ApiProbationEmployee = {
  id: number;
  uuid: string;
  employee_code: string;
  employment_status: string;
  name: string;
  avatar_initials: string;
  manager: {
    id: number;
    uuid: string;
    name: string;
    employee_code: string;
  } | null;
  department: {
    id: number;
    name: string;
  } | null;
  designation: {
    id: number;
    name: string;
  } | null;
  location: {
    id?: number | string;
    name?: string;
    title?: string;
  } | null;
  probation: unknown; // not needed
};

type MetaItem = {
  id: number | string;
  uuid?: string;
  name?: string;
  title?: string;
  code?: string;
};


type FormState = {
  employee_id: string;
  employee_name: string;
  employee_code: string;
  employment_status: string;
  manager: string;

  event_type: string; // new field

  requested_department_id: string;
  requested_designation_id: string;
  requested_branch_id: string;
  requested_grade_id: string;
  requested_manager_id: string;

  effective_date: string;
  reason: string;
  remarks: string;
};

const EVENT_TYPES = [
  { value: "promotion", label: "Promotion" },
  { value: "demotion", label: "Demotion" },
  { value: "transfer_branch", label: "Transfer (Branch)" },
  { value: "grade_change", label: "Grade change" },
  { value: "reporting_change", label: "Reporting change" },
  { value: "transfer_dept", label: "Transfer (Department)" },
  { value: "redesignation", label: "Redesignation" },
] as const;

const initialForm: FormState = {
  employee_id: "",
  employee_name: "",
  employee_code: "",
  employment_status: "",
  manager: "",
  event_type: "",
  requested_department_id: "",
  requested_designation_id: "",
  requested_branch_id: "",
  requested_grade_id: "",
  requested_manager_id: "",
  effective_date: new Date().toISOString().split("T")[0],
  reason: "",
  remarks: "",
};

function getList<T>(response: unknown): T[] {
  if (Array.isArray(response)) return response as T[];
  if (!response || typeof response !== "object") throw new Error("The lookup API returned an invalid response.");
  const body = response as { success?: boolean; data?: unknown; records?: unknown; items?: unknown };
  if (body.success === false) throw response;
  const result = body.data ?? body.records ?? body.items;
  if (Array.isArray(result)) return result as T[];
  if (result && typeof result === "object" && "data" in result && Array.isArray(result.data)) return result.data as T[];
  throw new Error("The lookup API did not return a supported list.");
}

function getEmployeeName(employee: ApiProbationEmployee) {
  return employee.name || `Employee #${employee.id}`;
}

function makeEmployeeOption(employee: ApiProbationEmployee): Option {
  return {
    value: employee.uuid, // use UUID because the first UI relied on uuid
    label: `${employee.employee_code} - ${getEmployeeName(employee)}`,
  };
}

function makeMetaOption(item: MetaItem): Option {
  const label = item.code
    ? `${item.code} - ${item.name ?? item.title ?? item.id}`
    : item.name ?? item.title ?? `#${item.id}`;

  return {
    value: String(item.id),
    label,
  };
}

function formatStatus(value?: string | null) {
  if (!value) return "—";
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}


/* -------------------------------------------------------------------------- */
/*  Component                                                                  */
/* -------------------------------------------------------------------------- */

export default function CareerEventForm() {
  const { scope } = useModuleScope();
  return <ScopedCareerEventForm key={scope} scope={scope} />;
}

function ScopedCareerEventForm({ scope }: { scope: string }) {
  const router = useRouter();
  const client = useQueryClient();

  const [form, setForm] = useState<FormState>(initialForm);
  const [employees, setEmployees] = useState<ApiProbationEmployee[]>([]);
  const [departments, setDepartments] = useState<MetaItem[]>([]);
  const [designations, setDesignations] = useState<MetaItem[]>([]);
  const [branches, setBranches] = useState<MetaItem[]>([]);
  const [grades, setGrades] = useState<MetaItem[]>([]);
  const submitting = useRef(false);
  const [uncertain, setUncertain] = useState(false);
  const [savedId, setSavedId] = useState<string>();
  const [submitError, setSubmitError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Derived: selected employee object
  const selectedEmployee = useMemo(
    () => employees.find((emp) => emp.uuid === form.employee_id),
    [employees, form.employee_id]
  );

  const employeeDetail = useQuery({
    queryKey: ["career-event-employee", scope, form.employee_id],
    queryFn: async ({ signal }) => {
      const { data } = await api.get("/people-hub/onboarding/" + encodeURIComponent(form.employee_id), { signal });
      if (data.success === false) throw data;
      return data.data as Record<string, unknown>;
    },
    enabled: Boolean(form.employee_id),
    retry: false,
    gcTime: 0,
  });
  const current: Record<string, { id: number | string; name: string }> = {};
  const raw = employeeDetail.data;
  const profile = raw?.profile as { steps?: { fields?: Record<string, { label?: string; value?: unknown }> }[] } | undefined;
  for (const step of profile?.steps ?? []) for (const [key, field] of Object.entries(step.fields ?? {})) {
    const name = ({field_dp1:"department",field_dsg:"designation",field_grade:"grade",field_branch:"branch"} as Record<string,string>)[key]
      ?? ({department:"department",designation:"designation",grade:"grade",branch:"branch"} as Record<string,string>)[field.label?.trim().toLowerCase() ?? ""];
    if (!name || !field.value || typeof field.value !== "object") continue;
    const value = field.value as {id?:unknown;name?:unknown;label?:unknown};
    if ((typeof value.id === "number" || typeof value.id === "string") && value.id !== "") {
      current[name] = {id:value.id,name:String(value.label ?? value.name ?? value.id)};
    }
  }
  for (const name of ["department","designation","branch","grade"]) {
    const value = raw?.[name] as {id?:unknown;name?:unknown} | undefined;
    if (value && (typeof value.id === "number" || typeof value.id === "string")) current[name] = {id:value.id,name:String(value.name ?? value.id)};
  }

  // Options for SearchableSelect
  const employeeOptions = useMemo(() => employees.map(makeEmployeeOption), [employees]);
  const departmentOptions = useMemo(() => departments.map(makeMetaOption), [departments]);
  const designationOptions = useMemo(() => designations.map(makeMetaOption), [designations]);
  const branchOptions = useMemo(() => branches.map(makeMetaOption), [branches]);
  const gradeOptions = useMemo(() => grades.map(makeMetaOption), [grades]);

  // Load dropdown data
  useEffect(() => {
    let ignore = false;

    async function loadData() {
      try {
        setIsLoading(true);

        const [
          empRes,
          deptRes,
          desigRes,
          branchRes,
          gradeRes,
        ] = await Promise.all([
          api.get("/probation/employees?per_page=100"),
          api.get("/flexi-meta/company/departments?per_page=100"),
          api.get("/flexi-meta/company/designations?per_page=100"),
          api.get("/flexi-meta/company/branches?per_page=100"),
          api.get("/flexi-meta/company/grade-bands?per_page=100"),
        ]);

        if (ignore) return;

        setEmployees(getList<ApiProbationEmployee>(empRes.data));
        setDepartments(getList<MetaItem>(deptRes.data));
        setDesignations(getList<MetaItem>(desigRes.data));
        setBranches(getList<MetaItem>(branchRes.data));
        setGrades(getList<MetaItem>(gradeRes.data));
      } catch (error) {
        if (ignore) return;
        setSubmitError(parseApiError(error).message);
      } finally {
        if (!ignore) setIsLoading(false);
      }
    }

    loadData();
    return () => {
      ignore = true;
    };
  }, []);

  // Handlers
  const handleEmployeeChange = (value: string) => {
    setForm((prev) => ({
      ...prev,
      employee_id: value,
      employee_name: employees.find(employee => employee.uuid === value)?.name ?? "",
      employee_code: employees.find(employee => employee.uuid === value)?.employee_code ?? "",
      employment_status: employees.find(employee => employee.uuid === value)?.employment_status ?? "",
      manager: employees.find(employee => employee.uuid === value)?.manager?.name ?? "—",
      requested_department_id: "", requested_designation_id: "", requested_branch_id: "", requested_grade_id: "", requested_manager_id: "",
    }));
  };

  const updateForm = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const resetForm = () => { setForm(initialForm); setFieldErrors({}); setSubmitError(undefined); };

  // Submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.employee_id) {
      toast.error("Employee required", { description: "Please select an employee." });
      return;
    }
    if (!form.event_type) {
      toast.error("Event type required", { description: "Please select an event type." });
      return;
    }
    if (savedId || uncertain || submitting.current || isSubmitting) return;
    if (employeeDetail.isPending || employeeDetail.isError) { setSubmitError("Load the current employee details before saving."); return; }
    setSubmitError(undefined);
    setFieldErrors({});
    const targets: Record<string, number | string> = {};
    const mappings = [
      ["new_department_id", form.requested_department_id, departments],
      ["new_designation_id", form.requested_designation_id, designations],
      ["new_branch_id", form.requested_branch_id, branches],
      ["new_grade_id", form.requested_grade_id, grades],
    ] as const;
    for (const [key, value, options] of mappings) {
      if (!value) continue;
      const option = options.find(item => sameAssignment(value, item, []));
      if (!option) { setSubmitError("Reload the assignment options and select a current value."); return; }
      const id = option.id;
      const name = key.replace(/^new_/, "").replace(/_id$/, "");
      if (!sameAssignment(id, current[name], options)) targets[key] = id;
    }
    if (form.requested_manager_id && !sameAssignment(form.requested_manager_id, selectedEmployee?.manager, employees)) targets.new_reporting_manager_id = form.requested_manager_id;
    const required = form.event_type === "promotion" || form.event_type === "demotion"
      ? Boolean(targets.new_designation_id || targets.new_grade_id)
      : Boolean(targets[{ transfer_dept: "new_department_id", transfer_branch: "new_branch_id",
          redesignation: "new_designation_id", grade_change: "new_grade_id", reporting_change: "new_reporting_manager_id" }[form.event_type] ?? ""]);
    if (!required) { setSubmitError("Choose the target assignment required for this event type."); return; }
    if (!form.effective_date || !form.reason.trim()) { setSubmitError("Enter the effective date and reason."); return; }

    try {
      submitting.current = true;
      setIsSubmitting(true);
      const response = await api.post("/career-events", {
        employee_id: form.employee_id, event_type: form.event_type, effective_date: form.effective_date,
        reason: form.reason.trim(), salary_impact: false, ...targets,
        ...Object.fromEntries(Object.entries(current).map(([name,value]) => ["current_" + name + "_id",value.id])),
      });
      if (response.data.success === false) throw response.data;
      setUncertain(true);
      const id = response.data.data?.id;
      if (typeof id !== "string" || !id) throw new Error("The server did not return the saved career event UUID. Check history before creating another request.");
      setSavedId(id);
      const detail = await api.get("/career-events/" + encodeURIComponent(id));
      if (detail.data.success === false) throw detail.data;
      const assignment = detail.data.data?.new_assignment;
      const lookups: Record<string, { records: readonly AssignmentRecord[]; path: string }> = {
        department: { records: departments, path: "/flexi-meta/company/departments" },
        designation: { records: designations, path: "/flexi-meta/company/designations" },
        branch: { records: branches, path: "/flexi-meta/company/branches" },
        grade: { records: grades, path: "/flexi-meta/company/grade-bands" },
        reporting_manager: { records: employees, path: "/people-hub/onboarding" },
      };
      for (const [key, target] of Object.entries(targets)) {
        const name = key.replace(/^new_/, "").replace(/_id$/, "");
        const stored = assignment?.[name];
        const lookup = lookups[name];
        const matched = await verifyAssignment(target, stored, lookup.records, async identifier => {
          const response = await api.get(lookup.path + "/" + encodeURIComponent(String(identifier)));
          if (response.data.success === false) throw response.data;
          const body = response.data.data ?? response.data;
          if (!body || typeof body !== "object") throw new Error("The assignment lookup returned an invalid record.");
          return body as AssignmentRecord;
        });
        if (!matched) throw new Error("The saved " + name.replaceAll("_", " ") + " could not be verified against your selection. Review the persisted event before proceeding.");
      }
      await client.invalidateQueries({ queryKey: ["career-events"] });
      toast.success("Career event saved and assignments verified.");
      router.push("/people-hub/transfer-promotion");
    } catch (error) {
      const failure = parseApiError(error);
      if (failure.status == null) setUncertain(true);
      setSubmitError(failure.message);
      setFieldErrors(failure.fieldErrors);
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  const locked = isSubmitting || Boolean(savedId) || uncertain;
  const targetFields = [
    { key: "requested_department_id", apiKey: "new_department_id", label: "Department", options: departmentOptions, current: current.department?.name, icon: Building2 },
    { key: "requested_designation_id", apiKey: "new_designation_id", label: "Designation", options: designationOptions, current: current.designation?.name, icon: Briefcase },
    { key: "requested_branch_id", apiKey: "new_branch_id", label: "Branch", options: branchOptions, current: current.branch?.name, icon: MapPin },
    { key: "requested_grade_id", apiKey: "new_grade_id", label: "Grade", options: gradeOptions, current: current.grade?.name, icon: Layers },
    { key: "requested_manager_id", apiKey: "new_reporting_manager_id", label: "Reporting manager", options: employeeOptions.filter(option => option.value !== form.employee_id), current: selectedEmployee?.manager?.name, icon: Users },
  ] as const;
  const proposed = targetFields.filter(field => form[field.key]).map(field => ({
    label: field.label,
    value: field.options.find(option => option.value === form[field.key])?.label ?? "—",
  }));
  const eventLabel = EVENT_TYPES.find(event => event.value === form.event_type)?.label;

  function errorsFor(key: string) {
    return fieldErrors[key]?.length ? <p id={"error-" + key} className="text-xs text-destructive">{fieldErrors[key].join(" ")}</p> : null;
  }

  return (
    <div className="min-w-0 space-y-4 py-2 font-sidebar [&_button:not([role=switch])]:rounded-none">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-brand-900">New career event</h1>
          <p className="text-sm text-muted-foreground">Select an employee and record their proposed assignment change.</p>
        </div>
        <Button asChild variant="outline" className={listingButton}>
          <Link href="/people-hub/transfer-promotion"><ArrowLeft className="size-3.5" />Career events</Link>
        </Button>
      </header>

      {submitError && <div role="alert" className="whitespace-pre-line border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
        {submitError}
        {savedId && <p className="mt-2">Saved event {savedId}. Review its assignments in history.</p>}
      </div>}
      {Object.entries(fieldErrors).filter(([key]) => !["employee_id","event_type","effective_date","reason",...targetFields.map(field => field.apiKey)].includes(key)).map(([key,messages]) => (
        <p key={key} role="alert" className="text-sm text-destructive">{key.replaceAll("_"," ")} · {messages.join(" ")}</p>
      ))}
      {uncertain && <div className="space-y-2 border border-border p-3 text-sm text-muted-foreground">
        <p>Check the saved event in history before attempting another creation.</p>
        <Link href="/people-hub/transfer-promotion" className="font-medium text-primary underline">Open career event history</Link>
      </div>}

      <form onSubmit={handleSubmit} className="min-w-0">
        <fieldset disabled={locked} className="min-w-0">
          {isLoading ? <div className="border border-border bg-background p-8"><AppLoader label="Loading career event options…" /></div> :
            <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
              <div className="min-w-0 space-y-4">
                <FormSection title="Employee & event">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="career-employee">Employee <Required /></Label>
                      <SearchableSelect id="career-employee" icon={UserRound} widthClass="w-full" allowAll={false}
                        value={form.employee_id} onChange={handleEmployeeChange} options={employeeOptions} placeholder="Select employee"
                        aria-invalid={Boolean(fieldErrors.employee_id)} aria-describedby={fieldErrors.employee_id ? "error-employee_id" : undefined} />
                      {errorsFor("employee_id")}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="career-type">Event type <Required /></Label>
                      <SearchableSelect id="career-type" widthClass="w-full" allowAll={false} icon={Briefcase}
                        value={form.event_type} onChange={value => updateForm("event_type", value)} options={[...EVENT_TYPES]}
                        placeholder="Select event type" aria-invalid={Boolean(fieldErrors.event_type)} />
                      {errorsFor("event_type")}
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="career-effective-date">Effective date <Required /></Label>
                      <Input id="career-effective-date" type="date" required value={form.effective_date}
                        className="h-9 rounded-none sm:max-w-xs" aria-invalid={Boolean(fieldErrors.effective_date)}
                        onChange={event => updateForm("effective_date", event.target.value)} />
                      {errorsFor("effective_date")}
                    </div>
                  </div>
                  {selectedEmployee && <dl className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-3">
                    {[
                      ["Employee code", form.employee_code],
                      ["Employment", formatStatus(form.employment_status)],
                      ["Reporting manager", form.manager],
                    ].map(([label,value]) => <div key={label} className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{label}</dt>
                      <dd className="mt-1 break-words text-sm font-medium">{value || "—"}</dd>
                    </div>)}
                  </dl>}
                </FormSection>

                <FormSection title="Assignment changes">
                  {!form.employee_id ? <p className="text-sm text-muted-foreground">Select an employee to review their current assignment.</p>
                    : employeeDetail.isPending ? <AppLoader variant="inline" label="Loading current assignment…" />
                    : employeeDetail.isError ? <div role="alert" className="space-y-2 text-sm">
                      <p className="text-destructive">{parseApiError(employeeDetail.error).message}</p>
                      <Button type="button" variant="outline" className={listingButton} onClick={() => void employeeDetail.refetch()}>Retry employee details</Button>
                    </div> : <div className="space-y-0">
                      <div className="hidden grid-cols-2 gap-4 border-b border-border pb-2 text-xs font-medium text-muted-foreground sm:grid">
                        <span>Current assignment</span><span>Proposed assignment</span>
                      </div>
                      {targetFields.map(field => <div key={field.key} className="grid gap-3 border-b border-border py-4 last:border-b-0 last:pb-0 sm:grid-cols-2 sm:gap-4">
                        <div className="min-w-0">
                          <p className="text-xs text-muted-foreground">{field.label}</p>
                          <p className="mt-1 break-words text-sm font-medium">{field.current || "—"}</p>
                        </div>
                        <div className="min-w-0 space-y-1.5">
                          <Label htmlFor={"career-" + field.key} className="sr-only">New {field.label.toLowerCase()}</Label>
                          <SearchableSelect id={"career-" + field.key} icon={field.icon} widthClass="w-full" allLabel="Unchanged"
                            value={form[field.key]} onChange={value => updateForm(field.key, value)} options={[...field.options]}
                            aria-invalid={Boolean(fieldErrors[field.apiKey])}
                            aria-describedby={fieldErrors[field.apiKey] ? "error-" + field.apiKey : undefined} />
                          {errorsFor(field.apiKey)}
                        </div>
                      </div>)}
                    </div>}
                </FormSection>

                <FormSection title="Reason">
                  <div className="space-y-1.5">
                    <Label htmlFor="career-reason">Reason / justification <Required /></Label>
                    <Textarea id="career-reason" required rows={3} value={form.reason}
                      onChange={event => updateForm("reason", event.target.value)}
                      placeholder="Explain the proposed change…" className="rounded-none"
                      aria-invalid={Boolean(fieldErrors.reason)} />
                    {errorsFor("reason")}
                  </div>
                </FormSection>
              </div>

              <aside className="min-w-0 xl:sticky xl:top-20">
                <FormSection title="Request summary">
                  <dl className="space-y-3">
                    {[
                      ["Employee", form.employee_name || "—"],
                      ["Event", eventLabel || "—"],
                      ["Effective date", form.effective_date || "—"],
                    ].map(([label,value]) => <div key={label} className="min-w-0 border-b border-border pb-3">
                      <dt className="text-xs text-muted-foreground">{label}</dt>
                      <dd className="mt-1 break-words text-sm font-medium text-primary">{value}</dd>
                    </div>)}
                    {proposed.map(field => <div key={field.label} className="border-l-2 border-brand-500 bg-brand-500/10 px-3 py-2">
                      <dt className="text-xs text-muted-foreground">New {field.label.toLowerCase()}</dt>
                      <dd className="mt-1 break-words text-sm font-medium">{field.value}</dd>
                    </div>)}
                  </dl>
                  {!proposed.length && <p className="mt-3 text-xs text-muted-foreground">Your selected changes will appear here.</p>}
                </FormSection>
              </aside>
            </div>}
          <footer className="mt-4 flex flex-wrap items-center justify-end gap-2 border border-border bg-background px-4 py-3">
            <Button type="button" variant="outline" className={listingButton} onClick={resetForm}>Reset</Button>
            <Button type="submit" className={listingButton}
              disabled={isLoading || !form.employee_id || employeeDetail.isPending || employeeDetail.isError || locked}>
              {isSubmitting ? "Saving…" : "Submit career event"}
            </Button>
          </footer>
        </fieldset>
      </form>
    </div>
  );
}

function Required() {
  return <span aria-hidden="true" className="text-destructive">*</span>;
}

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="min-w-0 border border-border bg-background">
    <h2 className="border-b border-border bg-muted/25 px-4 py-3 text-sm font-semibold text-primary">{title}</h2>
    <div className="p-4">{children}</div>
  </section>;
}
