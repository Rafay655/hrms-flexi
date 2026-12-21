"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { parseApiError } from "@/lib/api-error";
import React, { useEffect, useMemo, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  GitBranch,
  ArrowRightLeft,
  TrendingUp,
  Briefcase,
  Users,
  Target,
  CheckCircle2,
  Clock3,
  ShieldCheck,
  Loader2,
  Building2,
  MapPin,
  UserRound,
} from "lucide-react";

import { api } from "@/lib/api";
import SearchableSelect, { type Option } from "@/components/ui/searchable-select";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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

  // Change summary for the right panel
  const changeSummary = useMemo(() => {
    if (!selectedEmployee) return [];

    const changes: string[] = [];

    const currentDept = selectedEmployee.department?.name;
    const reqDept = departments.find((d) => String(d.id) === form.requested_department_id)?.name;
    if (reqDept && currentDept !== reqDept) {
      changes.push(`Department: ${currentDept || "—"} → ${reqDept}`);
    }

    const currentDesig = selectedEmployee.designation?.name;
    const reqDesig = designations.find((d) => String(d.id) === form.requested_designation_id)?.name;
    if (reqDesig && currentDesig !== reqDesig) {
      changes.push(`Designation: ${currentDesig || "—"} → ${reqDesig}`);
    }

    return changes;
  }, [selectedEmployee, departments, designations, form]);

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

  const resetForm = () => setForm(initialForm);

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
    const targets: Record<string, number | string> = {};
    const mappings = [
      ["new_department_id", form.requested_department_id],
      ["new_designation_id", form.requested_designation_id],
      ["new_branch_id", form.requested_branch_id],
      ["new_grade_id", form.requested_grade_id],
    ] as const;
    for (const [key, value] of mappings) {
      if (!value) continue;
      const id = Number(value);
      if (!Number.isSafeInteger(id) || id <= 0) { setSubmitError("Select a valid numeric assignment ID."); return; }
      const name = key.replace(/^new_/, "").replace(/_id$/, "");
      if (String(current[name]?.id) !== String(id)) targets[key] = id;
    }
    if (form.requested_manager_id && form.requested_manager_id !== selectedEmployee?.manager?.uuid) targets.new_reporting_manager_id = form.requested_manager_id;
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
        ...Object.fromEntries(Object.entries(current).filter(([,value]) => Number.isSafeInteger(Number(value.id)) && Number(value.id)>0).map(([name,value]) => ["current_" + name + "_id",Number(value.id)])),
      });
      if (response.data.success === false) throw response.data;
      setUncertain(true);
      const id = response.data.data?.id;
      if (typeof id !== "string" || !id) throw new Error("The server did not return the saved career event UUID. Check history before creating another request.");
      setSavedId(id);
      const detail = await api.get("/career-events/" + encodeURIComponent(id));
      if (detail.data.success === false) throw detail.data;
      const assignment = detail.data.data?.new_assignment;
      for (const [key, target] of Object.entries(targets)) {
        const name = key.replace(/^new_/, "").replace(/_id$/, "");
        const actual = name === "reporting_manager" ? assignment?.[name]?.uuid ?? assignment?.[name]?.id : assignment?.[name]?.id;
        if (String(actual) !== String(target)) throw new Error("The saved " + name.replaceAll("_", " ") + " differs from your selection. Review this event in history before proceeding.");
      }
      await client.invalidateQueries({ queryKey: ["career-events"] });
      toast.success("Career event saved and assignments verified.");
      router.push("/people-hub/transfer-promotion");
    } catch (error) {
      const failure = parseApiError(error);
      if (failure.status == null) setUncertain(true);
      setSubmitError(failure.message + (Object.keys(failure.fieldErrors).length ? "\n" + Object.values(failure.fieldErrors).flat().join("\n") : ""));
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-white p-3">
      <form onSubmit={handleSubmit}>
        {submitError && <div role="alert" className="mb-4 whitespace-pre-line border border-destructive/30 p-3 text-sm text-destructive">{submitError}{savedId && <p className="mt-2">Saved event {savedId}. Review its persisted targets before creating another request.</p>}</div>}
        {uncertain && <div className="mb-4 space-y-2 text-sm text-muted-foreground"><p>Check the saved event in history before attempting another creation.</p><a href="/people-hub/transfer-promotion" className="font-medium text-primary underline">Open career event history</a></div>}
        <fieldset disabled={isSubmitting || Boolean(savedId) || uncertain}>
        <div className="space-y-4">
          {/* Hero Card */}
          <Card className="overflow-hidden border border-gray-200 bg-gradient-to-r from-brand-900 via-[#3D355D] to-[#8379ad] shadow-sm">
            <div className="p-6">
              <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 backdrop-blur-sm">
                    <ArrowRightLeft className="h-6 w-6 text-white" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h1 className="text-2xl font-bold text-white">
                        Transfer / Promotion
                      </h1>
                      <Badge className="border-white/20 bg-white/10 text-white hover:bg-white/10">
                        PeopleHub
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-white/80">
                      Select an employee and define the requested assignment.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="gap-2 border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                    onClick={() => router.push("/people-hub/transfer-promotion")}
                  >
                    Cancel
                  </Button>

                  <Button
                    type="submit"
                    className="gap-2 bg-white text-brand-900 hover:bg-white/90 disabled:opacity-70"
                    disabled={isSubmitting || isLoading}
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Submitting...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="mr-2 h-4 w-4" />
                        Submit
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </Card>

          {/* Main Content Grid */}
          <div className="grid gap-4 xl:grid-cols-[1fr_350px]">
            {/* Left Column */}
            <div className="space-y-4">
              {/* Employee Card */}
              <Card className="border border-gray-200 shadow-sm">
                <CardHeader className="border-b border-gray-200">
                  <CardTitle className="text-xl font-bold text-brand-900">
                    Employee Information
                  </CardTitle>
                  <CardDescription className="text-brand-700">
                    Search and select an employee. Current details will be shown below.
                  </CardDescription>
                </CardHeader>

                <CardContent className="grid gap-4 p-6 md:grid-cols-2">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-brand-800">Employee</label>
                    <SearchableSelect
                      options={employeeOptions}
                      value={form.employee_id}
                      onChange={handleEmployeeChange}
                      placeholder="Select employee"
                      searchPlaceholder="Search employee..."
                      emptyText="No employee found."
                      groupLabel="Employees"
                      allowAll={false}
                      icon={UserRound}
                      widthClass="w-full"
                      isLoading={isLoading}
                    />
                  </div>

                  {/* Event Type Dropdown (new) */}
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-brand-800">
                      Event Type <span className="text-red-500">*</span>
                    </label>
                    <Select
                      value={form.event_type}
                      onValueChange={(value) => updateForm("event_type", value)}
                    >
                      <SelectTrigger className="w-full border-gray-200 text-brand-800">
                        <SelectValue placeholder="Select event type" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        {EVENT_TYPES.map((type) => (
                          <SelectItem key={type.value} value={type.value}>
                            {type.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-brand-800">Employee Code</label>
                    <Input
                      value={form.employee_code}
                      readOnly
                      placeholder="Auto‑filled"
                      className="border-gray-200 bg-brand-100/50 text-brand-900"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-brand-800">Employment Status</label>
                    <Input
                      value={formatStatus(form.employment_status)}
                      readOnly
                      placeholder="Auto‑filled"
                      className="border-gray-200 bg-brand-100/50 text-brand-900"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-brand-800">Reporting Manager</label>
                    <Input
                      value={form.manager}
                      readOnly
                      placeholder="Auto‑filled"
                      className="border-gray-200 bg-brand-100/50 text-brand-900"
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Current & Requested Assignment cards side by side */}
              <div className="grid gap-4 lg:grid-cols-2">
                {employeeDetail.isPending && form.employee_id && <p className="text-sm text-muted-foreground">Loading current assignment…</p>}
                {employeeDetail.isError && <div role="alert" className="text-sm text-destructive">{parseApiError(employeeDetail.error).message}<Button type="button" onClick={() => void employeeDetail.refetch()}>Retry employee details</Button></div>}
                {/* Current Assignment */}
                <Card className="border border-gray-200 shadow-sm">
                  <CardHeader className="border-b border-gray-200">
                    <CardTitle className="flex items-center gap-2 text-lg font-bold text-brand-900">
                      <Briefcase className="h-4 w-4 text-brand-800" />
                      Current Assignment
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4 p-6">
                    <ReadOnlyField
                      label="Department"
                      value={current.department?.name ?? selectedEmployee?.department?.name}
                      icon={Building2}
                    />
                    <ReadOnlyField
                      label="Designation"
                      value={current.designation?.name ?? selectedEmployee?.designation?.name}
                      icon={Briefcase}
                    />
                    <ReadOnlyField
                      label="Branch"
                      value={current.branch?.name}
                      icon={MapPin}
                    />
                  </CardContent>
                </Card>

                {/* Requested Assignment */}
                <Card className="border border-gray-200 shadow-sm">
                  <CardHeader className="border-b border-gray-200">
                    <CardTitle className="flex items-center gap-2 text-lg font-bold text-brand-900">
                      <Target className="h-4 w-4 text-brand-800" />
                      Requested Assignment
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4 p-6">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-brand-800">
                        Requested Department
                      </label>
                      <SearchableSelect
                        options={departmentOptions}
                        value={form.requested_department_id}
                        onChange={(v) => updateForm("requested_department_id", v)}
                        placeholder="Select department"
                        searchPlaceholder="Search department..."
                        emptyText="No department found."
                        groupLabel="Departments"
                        allowAll={false}
                        icon={Building2}
                        widthClass="w-full"
                        isLoading={isLoading}
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium text-brand-800">
                        Requested Designation
                      </label>
                      <SearchableSelect
                        options={designationOptions}
                        value={form.requested_designation_id}
                        onChange={(v) => updateForm("requested_designation_id", v)}
                        placeholder="Select designation"
                        searchPlaceholder="Search designation..."
                        emptyText="No designation found."
                        groupLabel="Designations"
                        allowAll={false}
                        icon={Briefcase}
                        widthClass="w-full"
                        isLoading={isLoading}
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium text-brand-800">
                        Requested Branch
                      </label>
                      <SearchableSelect
                        options={branchOptions}
                        value={form.requested_branch_id}
                        onChange={(v) => updateForm("requested_branch_id", v)}
                        placeholder="Select branch"
                        searchPlaceholder="Search branch..."
                        emptyText="No branch found."
                        groupLabel="Branches"
                        allowAll={false}
                        icon={MapPin}
                        widthClass="w-full"
                        isLoading={isLoading}
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>

              <Card><CardHeader><CardTitle>Additional assignment</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2"><label>New grade</label><SearchableSelect widthClass="w-full" options={gradeOptions} value={form.requested_grade_id} onChange={value => updateForm("requested_grade_id", value)} allLabel="Unchanged" /></div>
                <div className="space-y-2"><label>New reporting manager</label><SearchableSelect widthClass="w-full" options={employeeOptions.filter(option => option.value !== form.employee_id)} value={form.requested_manager_id} onChange={value => updateForm("requested_manager_id", value)} allLabel="Unchanged" /></div>
              </CardContent></Card>

              {/* Reason & Date Card */}
              <Card className="border border-gray-200 shadow-sm">
                <CardHeader className="border-b border-gray-200">
                  <CardTitle className="text-lg font-bold text-brand-900">
                    Details
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 p-6">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-brand-800">
                        Effective Date
                      </label>
                      <Input
                        type="date"
                        value={form.effective_date}
                        onChange={(e) => updateForm("effective_date", e.target.value)}
                        className="border-gray-200 text-brand-900"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-brand-800">
                      Reason / Justification
                    </label>
                    <textarea
                      value={form.reason}
                      onChange={(e) => updateForm("reason", e.target.value)}
                      rows={4}
                      placeholder="Write the business reason for this transfer / promotion..."
                      className="w-full rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-brand-900 outline-none transition-colors placeholder:text-brand-500 focus:border-brand-800"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-brand-800">
                      Remarks (optional)
                    </label>
                    <textarea
                      value={form.remarks}
                      onChange={(e) => updateForm("remarks", e.target.value)}
                      rows={3}
                      placeholder="Any additional notes..."
                      className="w-full rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-brand-900 outline-none transition-colors placeholder:text-brand-500 focus:border-brand-800"
                    />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Right Column – Summary & Actions */}
            <div className="space-y-4">
              {/* Live Summary */}
              <Card className="border border-gray-200 shadow-sm">
                <CardHeader className="border-b border-gray-200">
                  <CardTitle className="text-lg font-bold text-brand-900">
                    Live Summary
                  </CardTitle>
                  <CardDescription className="text-brand-700">
                    Preview of the request being created.
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4 p-6">
                  <div className="flex flex-wrap gap-2">
                    <Badge className="bg-brand-800 text-white border-transparent hover:bg-brand-800">
                      {EVENT_TYPES.find(e => e.value === form.event_type)?.label || "Event"}
                    </Badge>
                    <Badge className="border-gray-200 bg-brand-100 text-brand-800 hover:bg-brand-100">
                      Pending Approval
                    </Badge>
                  </div>

                  <div className="space-y-2 rounded-xl bg-brand-100/50 p-4">
                    <div className="text-xs text-brand-700">Employee</div>
                    <div className="font-semibold text-brand-900">
                      {form.employee_name || "No employee selected"}
                    </div>
                    {form.employee_code && (
                      <div className="text-[11px] text-brand-700">
                        {form.employee_code}
                      </div>
                    )}
                    {form.employment_status && (
                      <div className="text-[11px] text-brand-700">
                        Status: {formatStatus(form.employment_status)}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="text-sm font-medium text-brand-900">
                      Change Summary
                    </div>
                    {changeSummary.length > 0 ? (
                      <div className="space-y-2">
                        {changeSummary.map((item) => (
                          <div
                            key={item}
                            className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-brand-800"
                          >
                            {item}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-lg border border-dashed border-gray-200 px-3 py-4 text-sm text-brand-700">
                        No change detected yet.
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Approval Chain Preview (static) */}
              <Card className="border border-gray-200 shadow-sm">
                <CardHeader className="border-b border-gray-200">
                  <CardTitle className="text-lg font-bold text-brand-900">
                    Approval Chain Preview
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 p-6">
                  {[
                    { label: "Reporting Manager", icon: Users },
                    { label: "HR Manager", icon: ShieldCheck },
                    { label: "GM / Director", icon: CheckCircle2 },
                  ].map(({ label, icon: Icon }, index) => (
                    <div
                      key={label}
                      className="flex items-center justify-between rounded-xl border border-gray-200 p-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="rounded-lg bg-brand-100 p-2">
                          <Icon className="h-4 w-4 text-brand-800" />
                        </div>
                        <div>
                          <div className="text-sm font-medium text-brand-900">
                            {label}
                          </div>
                          <div className="text-[11px] text-brand-700">
                            Step {index + 1}
                          </div>
                        </div>
                      </div>
                      <Badge className="border-gray-200 bg-brand-100 text-brand-800 hover:bg-brand-100">
                        Pending
                      </Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* Action Card */}
              <Card className="overflow-hidden border border-gray-200 shadow-sm">
                <div className="bg-gradient-to-br from-brand-800 via-[#4D446E] to-brand-900 p-5 text-white">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
                      {form.event_type === "promotion" ? (
                        <TrendingUp className="h-5 w-5 text-white" />
                      ) : form.event_type === "redesignation" ? (
                        <GitBranch className="h-5 w-5 text-white" />
                      ) : (
                        <ArrowRightLeft className="h-5 w-5 text-white" />
                      )}
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold">Ready to Submit?</h3>
                      <p className="mt-1 text-sm text-white/80">
                        Review the change summary and submit the request for approval.
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 space-y-2">
                    <Button
                      type="submit"
                      className="w-full bg-white text-brand-900 hover:bg-white/90 disabled:opacity-70"
                      disabled={isSubmitting || isLoading}
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Submitting...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="mr-2 h-4 w-4" />
                          Submit Event
                        </>
                      )}
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      className="w-full border-white/20 bg-white/10 text-white hover:bg-white/20 disabled:opacity-70"
                      onClick={resetForm}
                      disabled={isSubmitting}
                    >
                      <Clock3 className="mr-2 h-4 w-4" />
                      Reset Form
                    </Button>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </div>
      </fieldset>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Read‑only Field Helper                                                     */
/* -------------------------------------------------------------------------- */
type ReadOnlyFieldProps = {
  label: string;
  value?: string | null;
  icon: React.ComponentType<{ className?: string }>;
};

function ReadOnlyField({ label, value, icon: Icon }: ReadOnlyFieldProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-700">
        <Icon className="h-4 w-4" />
        {label}
      </div>
      <div className="rounded-md border border-gray-200 bg-brand-100/50 px-3 py-2 text-sm font-medium text-brand-900">
        {value || "—"}
      </div>
    </div>
  );
}