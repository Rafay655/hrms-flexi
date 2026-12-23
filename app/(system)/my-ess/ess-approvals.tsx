"use client";

import { LegacyLoanReview } from "./legacy-loan-approvals";
import { usePermissions } from "@/hooks/use-permissions";
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, SlidersHorizontal, ChevronDown } from "lucide-react";
import { ListingPage, ListingTable, ListingToolbar, ListingPagination, listingButton } from "@/components/shared/listing-ui";
import { AppLoader } from "@/components/ui/app-loader";
import { Button } from "@/components/ui/button";
import { loanHubService } from "@/services/loan-hub";
import type { LoanApplication } from "@/types/loan-hub";
import { applicationStatusMeta } from "@/lib/loan-hub";
import { applicationMoney } from "@/lib/loan-application-list";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import SearchableSelect from "@/components/ui/searchable-select";
import { parseApiError } from "@/lib/api-error";
import { essWorkflow, type EssTask, type TaskDecision } from "@/services/ess-workflow.service";
import { Modal } from "../connect-central/access/permissions/permission-dialog";

const modules: Record<string, string> = {
  leave_request: "LeaveEase", loan_application: "Loan Hub", expense_claim: "Expense Hub", attendance_regularization: "TimeSync", employee_exit: "Exit Horizon", exit_clearance_item: "Exit Horizon",
};
const readable = (value: string) => value.replace(/[_-]+/g, " ").replace(/^./, first => first.toUpperCase());
const label = (task: EssTask) => task.redacted ? "Restricted" : modules[task.source?.type ?? ""] ?? readable(task.source?.type || "Workflow");
const title = (task: EssTask) => task.redacted ? "Restricted request" : task.source?.title || label(task);
function due(value?: string | null) {
  const date = new Date(value ?? "");
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

type ApprovalRow = { id: string; task?: EssTask; loan?: LoanApplication };

export function EssApprovals({ user, company, embedded = false, search: sharedSearch, onSearch }: {
  user?: string; company?: string; embedded?: boolean; search?: string; onSearch?: (value: string) => void;
}) {
  const { can } = usePermissions();
  const legacyAccess = can("loanhub.approval.l1") || can("loanhub.approval.l2");
  const [localSearch, setLocalSearch] = useState("");
  const search = sharedSearch ?? localSearch;
  const [module, setModule] = useState("");
  const [pageState, setPageState] = useState({ page: 1, size: 20, search: "", module: "" });
  const [selected, setSelected] = useState<number>();
  const [loanReview, setLoanReview] = useState<LoanApplication>();
  const [filterOpen, setFilterOpen] = useState(false);
  const client = useQueryClient();
  const keys = ["ess-approvals", user, company];
  const capabilities = useQuery({ queryKey: [...keys, "capabilities"], queryFn: ({ signal }) => essWorkflow.capabilities(signal), enabled: !!user && !!company, retry: false });
  const inbox = useQuery({ queryKey: [...keys, "inbox"], queryFn: ({ signal }) => essWorkflow.tasks(signal), enabled: capabilities.isSuccess, retry: false });
  const loans = useQuery({
    queryKey: ["ess-legacy-loan-approvals", user, company],
    queryFn: async ({ signal }) => {
      const records = new Map<string, LoanApplication>();
      let page = 1;
      for (;;) {
        const result = await loanHubService.getPendingApprovalPage(page, signal);
        for (const row of result.items) {
          if (row.approval_owner == null || row.approval_owner === "legacy") records.set(row.uuid, row);
        }
        if (result.hasNext === false) return [...records.values()];
        if (result.hasNext === null) throw new Error("The loan approval API must return pagination metadata to load the full inbox.");
        if (result.meta && result.meta.current_page !== page) throw new Error("The loan approval API returned an unexpected page.");
        page++;
      }
    },
    enabled: !!user && !!company && legacyAccess,
    retry: false,
    gcTime: 0,
  });
  const all: ApprovalRow[] = [
    ...(inbox.data ?? []).map(task => ({ id: "workflow:" + task.task_id, task })),
    ...(legacyAccess ? loans.data ?? [] : []).map(loan => ({ id: "legacy:" + loan.uuid, loan })),
  ];
  const rowModule = (row: ApprovalRow) => row.task ? label(row.task) : "Loan Hub";
  const options = [...new Set(all.map(rowModule))].sort().map(value => ({ value, label: value }));
  const filtered = all.filter(row => (!module || rowModule(row) === module) &&
    (row.task ? [title(row.task), label(row.task), row.task.redacted ? "" : row.task.source?.employee_name]
      : [row.loan?.application_number, row.loan?.employee?.name, row.loan?.employee?.code, row.loan?.loan_type?.name, "Loan Hub"])
      .some(value => value?.toLowerCase().includes(search.trim().toLowerCase())));
  const pages = Math.max(1, Math.ceil(filtered.length / pageState.size));
  const page = pageState.search === search && pageState.module === module ? Math.min(pageState.page, pages) : 1;
  const rows = filtered.slice((page - 1) * pageState.size, page * pageState.size);
  const fetching = capabilities.isFetching || inbox.isFetching || loans.isFetching;
  const loading = capabilities.isPending || (capabilities.isSuccess && inbox.isPending) || (legacyAccess && loans.isPending);
  const errors = [
    ...(capabilities.error || inbox.error ? [{ label: "Workflow approvals", error: capabilities.error ?? inbox.error }] : []),
    ...(legacyAccess && loans.error && parseApiError(loans.error).status !== 403 ? [{ label: "Loan approvals", error: loans.error }] : []),
  ];
  function refresh() {
    void capabilities.refetch();
    if (capabilities.isSuccess) void inbox.refetch();
    if (legacyAccess) void loans.refetch();
  }
  const content = <>
    <section aria-label="Assigned approvals" className="min-w-0 overflow-hidden border border-border bg-background">
      <ListingToolbar filters={<>
        <Popover open={filterOpen} onOpenChange={setFilterOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" className={listingButton + " border-accent bg-accent text-accent-foreground"}>
              <SlidersHorizontal className="size-3.5" />Filter{module ? " (active)" : ""}<ChevronDown className="size-3.5" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 space-y-4 rounded-none font-sidebar">
            <h2 className="text-sm font-semibold">Filter approvals</h2>
            <div className="space-y-2"><Label htmlFor="approval-module">Module</Label>
              <SearchableSelect id="approval-module" widthClass="w-full" allLabel="All modules" options={options} value={module} onChange={setModule} />
            </div>
            <Button variant="outline" className={listingButton} onClick={() => setModule("")}>Clear filters</Button>
          </PopoverContent>
        </Popover>
        <Button variant="ghost" size="icon" className={listingButton} aria-label="Refresh approvals" disabled={fetching} onClick={refresh}>
          <RefreshCw className="size-3.5" />
        </Button>
      </>} actions={<span className="text-xs text-muted-foreground">Assigned to you</span>} />
      {errors.length > 0 && <div role="alert" className="border-b border-border px-4 py-3 text-sm text-destructive">
        {all.length ? "Some approvals could not be loaded. Use Refresh to check again." :
          errors.every(source => parseApiError(source.error).status === 403)
            ? "Approval access is unavailable for this account."
            : "Could not load all approvals. Use Refresh to try again."}
      </div>}
      <ListingTable rows={rows} rowKey={row => row.id}
        empty={errors.length ? "No approvals loaded from the available sources." : search.trim() || module ? "No approvals match your search or filters." : "No approvals are assigned to you."}
        loading={loading && !all.length ? <AppLoader label="Loading approvals…" /> : undefined}
        columns={[
          { key: "sr", label: "Sr.", className: "w-14 tabular-nums", render: (_, index) => (page - 1) * pageState.size + index + 1 },
          { key: "request", label: "Request", render: row => {
            const text = row.task ? title(row.task) : row.loan?.application_number || "Loan application";
            return <div className="max-w-64"><p title={text} className="truncate font-medium">{text}</p>
              {row.loan && <p className="mt-1 truncate text-xs text-muted-foreground">{row.loan.loan_type?.name} · {applicationMoney(row.loan.requested_amount)}</p>}
            </div>;
          } },
          { key: "employee", label: "Employee", render: row => <div className="max-w-48 truncate">
            {row.task ? row.task.redacted ? "—" : row.task.source?.employee_name ?? "—" : row.loan?.employee?.name || row.loan?.employee?.code || "—"}
          </div> },
          { key: "module", label: "Module", className: "whitespace-nowrap", render: rowModule },
          { key: "status", label: "Status", className: "w-44", render: row => {
            const status = row.task ? readable((row.task.redacted ? row.task.state : row.task.source?.status ?? row.task.state) || "Unknown") : row.loan ? applicationStatusMeta(row.loan.status).label : "—";
            return <span title={status} className="inline-block max-w-40 truncate whitespace-nowrap border border-brand-500/40 bg-brand-500/20 px-2 py-1 align-middle text-xs text-brand-900">{status}</span>;
          } },
          { key: "source", label: "Approval flow", className: "whitespace-nowrap", render: row => row.task ? "Workflow" : "LoanHub legacy" },
          { key: "due", label: "Due", className: "whitespace-nowrap", render: row => row.task ? due(row.task.due_at) : "—" },
          { key: "review", label: "Action", className: "w-24 text-center", render: row => <Button variant="outline" className={listingButton}
            onClick={() => { if (row.task) setSelected(row.task.task_id); else if (row.loan) setLoanReview(row.loan); }}>Review</Button> },
        ]} />
      {!loading && <ListingPagination page={page} pages={pages} count={rows.length}
        total={errors.length ? undefined : filtered.length} size={pageState.size} disabled={fetching}
        onPage={value => setPageState(previous => ({ ...previous, page: value, search, module }))}
        onSize={size => setPageState({ size, page: 1, search, module })} />}
    </section>
    {selected !== undefined && <Review key={selected} id={selected} keys={keys} close={() => setSelected(undefined)}
      saved={() => {
        setSelected(undefined);
        void client.invalidateQueries({ queryKey: keys });
        void client.invalidateQueries({ queryKey: ["ess-request-tracker", user, company] });
        void client.invalidateQueries({ queryKey: ["expense-hub", "claims"] });
        void client.invalidateQueries({ queryKey: ["expense-hub", "claim"] });
      }} />}
    {loanReview && <LegacyLoanReview key={loanReview.uuid} review={loanReview} user={user} company={company} close={() => setLoanReview(undefined)} />}
  </>;
  return embedded ? <div className="min-w-0 [&_button:not([role=switch])]:rounded-none">{content}</div>
    : <ListingPage title="Approvals" search={search} onSearch={onSearch ?? setLocalSearch} searchPlaceholder="Search approvals…">{content}</ListingPage>;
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
  const exitTask = ["employee_exit","exit_clearance_item"].includes(task?.source?.type ?? "");

  return <Modal title={task ? title(task) : "Review workflow task"} description="Review the current task before submitting a decision."
    busy={save.isPending} onClose={close} footer={<>
      <Button variant="outline" onClick={close} disabled={save.isPending}>Close</Button>
      <Button type="submit" form="ess-approval-decision" disabled={save.isPending || !ready}>{attempt ? "Retry decision" : "Confirm decision"}</Button>
    </>}>
    {detail.isFetching ? <AppLoader label="Loading task details…" /> : detail.error ? <><ErrorNotice error={detail.error} /><Button variant="outline" onClick={() => void detail.refetch()}>Retry</Button></> : task && (
      <form id="ess-approval-decision" className="space-y-4" onSubmit={event => {
        event.preventDefault();
        if (!ready || !task?.source || !task.etag || locked.current || (!attempt && reasonRequired && (!reason.trim() || (exitTask && (reason.trim().length < 5 || reason.length > 1000))))) return;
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
              <Textarea id="ess-task-reason" required minLength={exitTask?5:undefined} maxLength={exitTask?1000:undefined} value={reason} onChange={event => setReason(event.target.value)} /></div>}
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
