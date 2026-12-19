"use client";

import { LegacyLoanApprovals } from "./legacy-loan-approvals";
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { ListingPage, ListingTable, ListingToolbar, listingButton } from "@/components/shared/listing-ui";
import { AppLoader } from "@/components/ui/app-loader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import SearchableSelect from "@/components/ui/searchable-select";
import { parseApiError } from "@/lib/api-error";
import { essWorkflow, type EssTask, type TaskDecision } from "@/services/ess-workflow.service";
import { Modal } from "../connect-central/access/permissions/permission-dialog";

const modules: Record<string, string> = {
  leave_request: "LeaveEase", loan_application: "Loan Hub", expense_claim: "Expense Hub", attendance_regularization: "TimeSync",
};
const readable = (value: string) => value.replace(/[_-]+/g, " ").replace(/^./, first => first.toUpperCase());
const label = (task: EssTask) => task.redacted ? "Restricted" : modules[task.source?.type ?? ""] ?? readable(task.source?.type || "Workflow");
const title = (task: EssTask) => task.redacted ? "Restricted request" : task.source?.title || label(task);
function due(value?: string | null) {
  const date = new Date(value ?? "");
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

export function EssApprovals({ user, company }: { user?: string; company?: string }) {
  const [search, setSearch] = useState("");
  const [module, setModule] = useState("");
  const [selected, setSelected] = useState<number>();
  const client = useQueryClient();
  const keys = ["ess-approvals", user, company];
  const capabilities = useQuery({ queryKey: [...keys, "capabilities"], queryFn: ({ signal }) => essWorkflow.capabilities(signal), enabled: !!user && !!company, retry: false });
  const inbox = useQuery({ queryKey: [...keys, "inbox"], queryFn: ({ signal }) => essWorkflow.tasks(signal), enabled: capabilities.isSuccess, retry: false });
  const tasks = inbox.data ?? [];
  const options = [...new Set(tasks.map(label))].sort().map(value => ({ value, label: value }));
  const rows = tasks.filter(task => (!module || label(task) === module) &&
    [title(task), label(task), task.redacted ? "" : task.source?.employee_name].some(value => value?.toLowerCase().includes(search.trim().toLowerCase())));
  const error = capabilities.error ?? inbox.error;
  const refresh = () => capabilities.isSuccess ? void inbox.refetch() : void capabilities.refetch();

  return <ListingPage title="Approvals" search={search} onSearch={setSearch} searchPlaceholder="Search loaded tasks…">
    <section aria-label="SystemFlex workflow approvals" className="border border-border bg-background">
      <h2 className="border-b border-border px-4 py-3 font-semibold text-primary">SystemFlex workflow approvals</h2>
      <ListingToolbar filters={<>
        <SearchableSelect aria-label="Approval module" options={options} value={module} onChange={setModule} allLabel="All modules" />
        <Button variant="outline" size="icon" className={listingButton} aria-label="Refresh approvals"
          disabled={capabilities.isFetching || inbox.isFetching} onClick={refresh}><RefreshCw className="size-4" /></Button>
      </>} actions={<span className="text-xs text-muted-foreground">Filters apply to loaded tasks.</span>} />
      {error ? <div className="p-5"><ErrorNotice error={error} /><Button variant="outline" onClick={refresh}>Retry</Button></div> :
        <ListingTable rows={rows} rowKey={task => String(task.task_id)} empty={tasks.length ? "No loaded tasks match your filters." : "No workflow tasks are assigned to you."}
          loading={capabilities.isPending || inbox.isPending ? <AppLoader label="Loading approvals…" /> : undefined}
          columns={[
            { key: "title", label: "Request", render: title },
            { key: "module", label: "Module", render: label },
            { key: "employee", label: "Employee", render: task => task.redacted ? "—" : task.source?.employee_name ?? "—" },
            { key: "status", label: "Status", render: task => readable((task.redacted ? task.state : task.source?.status ?? task.state) || "Unknown") },
            { key: "due", label: "Due", render: task => due(task.due_at) },
            { key: "review", label: "Action", render: task => <Button variant="outline" className={listingButton} onClick={() => setSelected(task.task_id)}>Review</Button> },
          ]} />}
    </section>
    <LegacyLoanApprovals user={user} company={company} />
    {selected !== undefined && <Review key={selected} id={selected} keys={keys} close={() => setSelected(undefined)}
      saved={() => {
        setSelected(undefined);
        void client.invalidateQueries({ queryKey: keys });
        void client.invalidateQueries({ queryKey: ["ess-request-tracker", user, company] });
        void client.invalidateQueries({ queryKey: ["expense-hub", "claims"] });
        void client.invalidateQueries({ queryKey: ["expense-hub", "claim"] });
      }} />}
  </ListingPage>;
}

function ErrorNotice({ error }: { error: unknown }) {
  const parsed = parseApiError(error);
  const message = parsed.status === 403 ? "You do not have access to this workflow task or inbox."
    : parsed.status === 404 ? "The workflow task or endpoint is unavailable."
    : parsed.status === 409 || parsed.status === 428 ? "The task changed. Review the refreshed details before confirming again." : parsed.message;
  return <div role="alert" className="space-y-1 pb-3 text-sm text-destructive">
    <p>{message}</p>
    {Object.entries(parsed.fieldErrors).map(([field, messages]) => <p key={field}>{messages.join(" ")}</p>)}
    {parsed.requestId && <p className="text-xs">Request reference {parsed.requestId}</p>}
  </div>;
}

type Attempt = { etag: string; key: string; payload: TaskDecision };

function Review({ id, keys, close, saved }: { id: number; keys: unknown[]; close: () => void; saved: () => void }) {
  const detail = useQuery({ queryKey: [...keys, "task", id], queryFn: ({ signal }) => essWorkflow.detail(id, signal), retry: false, gcTime: 0, staleTime: 0 });
  const [decision, setDecision] = useState("");
  const [reason, setReason] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState<Attempt>();
  const locked = useRef(false);
  const task = detail.data;
  const fields = task?.needs_data?.find(entry => entry.decision === decision)?.fields ?? [];
  const save = useMutation({
    mutationFn: (value: Attempt) => essWorkflow.decide(id, value.etag, value.key, value.payload),
    retry: false,
    onSuccess: saved,
    onError: error => {
      const status = parseApiError(error).status;
      if (status) setAttempt(undefined);
      if (status === 409 || status === 428) {
        setDecision("");
        setReason("");
        setValues({});
        void detail.refetch();
      }
    },
    onSettled: () => { locked.current = false; },
  });
  const ready = !detail.isFetching && !detail.isError && !task?.redacted && !!task?.etag?.startsWith('"') &&
    Number.isSafeInteger(task?.source?.revision) && !!decision && task?.allowed_decisions.includes(decision);
  const reasonRequired = decision === "reject" || decision === "return";

  return <Modal title={task ? title(task) : "Review workflow task"} description="Review the current task before submitting a decision."
    busy={save.isPending} onClose={close} footer={<>
      <Button variant="outline" onClick={close} disabled={save.isPending}>Close</Button>
      <Button type="submit" form="ess-approval-decision" disabled={save.isPending || !ready}>{attempt ? "Retry decision" : "Confirm decision"}</Button>
    </>}>
    {detail.isFetching ? <AppLoader label="Loading task details…" /> : detail.error ? <><ErrorNotice error={detail.error} /><Button variant="outline" onClick={() => void detail.refetch()}>Retry</Button></> : task && (
      <form id="ess-approval-decision" className="space-y-4" onSubmit={event => {
        event.preventDefault();
        if (!ready || !task?.source || !task.etag || locked.current || (!attempt && reasonRequired && !reason.trim())) return;
        const data: NonNullable<TaskDecision["data"]> = {};
        for (const field of fields) {
          const value = values[field.field]?.trim();
          if (!value) continue;
          data[field.field] = ["integer", "number", "numeric", "decimal", "float"].includes(field.type) ? Number(value)
            : ["boolean", "bool"].includes(field.type) ? value === "true" : value;
        }
        const next = attempt ?? { key: crypto.randomUUID(), etag: task.etag, payload: {
          decision, expected_revision: task.source.revision, ...(reason.trim() ? { reason: reason.trim() } : {}),
          ...(Object.keys(data).length ? { data } : {}),
        } };
        locked.current = true;
        setAttempt(next);
        save.mutate(next);
      }}>
        {task.redacted ? <p className="text-sm text-muted-foreground">Request details are restricted.</p> : <>
          <dl className="grid gap-3 sm:grid-cols-2">
            {[{label:"Employee",value:task.source?.employee_name},{label:"Status",value:task.source?.status},{label:"Due",value:due(task.due_at)},...(task.source?.fields ?? [])].map((field, index) => (
              <div key={index} className="border-b border-border pb-2">
                <dt className="text-xs text-muted-foreground">{field.label}</dt>
                <dd className="break-words text-sm">{["string","number","boolean"].includes(typeof field.value) ? String(field.value) : "—"}</dd>
              </div>
            ))}
          </dl>
          {!task.allowed_decisions.length && <p className="text-sm text-muted-foreground">No decisions are available for this task.</p>}
          {!!task.allowed_decisions.length && <fieldset disabled={save.isPending || !!attempt} className="space-y-3">
            <Label htmlFor="ess-task-decision">Decision</Label>
            <select id="ess-task-decision" value={decision} required className="w-full border border-border bg-background p-2 text-sm"
              onChange={event => { setDecision(event.target.value); setValues({}); setReason(""); save.reset(); }}>
              <option value="">Select a decision</option>
              {task.allowed_decisions.map(value => <option key={value} value={value}>{readable(value)}</option>)}
            </select>
            {reasonRequired && <div className="space-y-1"><Label htmlFor="ess-task-reason">Reason</Label>
              <Textarea id="ess-task-reason" required value={reason} onChange={event => setReason(event.target.value)} /></div>}
            {fields.map(field => {
              const numeric = ["integer", "number", "numeric", "decimal", "float"].includes(field.type);
              const options = field.options ?? (["boolean", "bool"].includes(field.type) ? [{ value: "true", label: "Yes" }, { value: "false", label: "No" }] : undefined);
              return <div key={field.field} className="space-y-1">
                <Label htmlFor={"decision-" + field.field}>{field.label ?? readable(field.field)}{field.required ? " *" : ""}</Label>
                {options ? <select id={"decision-" + field.field} required={field.required} className="w-full border border-border bg-background p-2 text-sm"
                  value={values[field.field] ?? ""} onChange={event => setValues(previous => ({ ...previous, [field.field]: event.target.value }))}>
                  <option value="">Select…</option>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select> : <Input id={"decision-" + field.field} required={field.required} type={numeric ? "number" : field.type === "date" ? "date" : "text"}
                  step={numeric ? field.type === "integer" ? 1 : "any" : undefined} value={values[field.field] ?? ""}
                  onChange={event => setValues(previous => ({ ...previous, [field.field]: event.target.value }))} />}
              </div>;
            })}
          </fieldset>}
        </>}
        {save.error && <ErrorNotice error={save.error} />}
        {attempt && save.error && <p className="text-xs text-muted-foreground">Retry sends the same confirmed decision.</p>}
      </form>
    )}
  </Modal>;
}
