"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "../../../connect-central/access/permissions/permission-dialog";
import { ApprovalTimeline } from "@/components/loan-hub/ApprovalTimeline";
import { EligibilityCheckPanel } from "@/components/loan-hub/EligibilityCheckPanel";
import { LoanStatusBadge } from "@/components/loan-hub/LoanStatusBadge";
import { listingButton } from "@/components/shared/listing-ui";
import { AppLoader } from "@/components/ui/app-loader";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/hooks/use-permissions";
import { decideLoanApproval, findLoanApprovalTask } from "@/services/loan-workflow.service";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { parseApiError } from "@/lib/api-error";
import { applicationDate, applicationEmployeeLabel, applicationMoney } from "@/lib/loan-application-list";
import { INTEREST_TYPE_LABELS } from "@/lib/loan-hub";
import { loanHubService } from "@/services/loan-hub";

const actions = {
  submit: { label: "Submit for approval", success: "Application submitted.", run: loanHubService.submitApplication },
  approve: { label: "Approve application", success: "Application approved.", run: loanHubService.approve },
  reject: { label: "Reject application", success: "Application rejected.", run: loanHubService.reject },
  revise: { label: "Request revision", success: "Revision requested.", run: loanHubService.requestRevision },
  cancel: { label: "Cancel application", success: "Application cancelled.", run: loanHubService.cancelApplication },
};
type Action = keyof typeof actions;
const workflowDecisions = { approve: "approve", reject: "reject", revise: "return" } as const;

export default function LoanApplicationDetail() {
  const { uuid } = useParams<{ uuid: string }>();
  const { scope } = useModuleScope();
  return <ApplicationDetail key={JSON.stringify([scope, uuid])} uuid={uuid} scope={scope} />;
}

function ApplicationDetail({ uuid, scope }: { uuid: string; scope: string }) {
  const client = useQueryClient();
  const { can } = usePermissions();
  const [decision, setDecision] = useState<Action | null>(null);
  const [reason, setReason] = useState("");
  const query = useQuery({
    queryKey: ["loan-hub", "application", uuid, scope],
    queryFn: () => loanHubService.getApplication(uuid),
    retry: false,
  });
  const app = query.data;
  const managed = app?.approval_owner === "system_flex";
  const pending = app?.status === "pending_l1" || app?.status === "pending_l2";
  const task = useQuery({
    queryKey: ["loan-hub", "workflow-task", uuid, scope],
    queryFn: ({ signal }) => findLoanApprovalTask(uuid, signal),
    enabled: managed && (pending || app?.status === "submitted"),
    retry: false,
  });
  const [reviewedTask, setReviewedTask] = useState<typeof task.data>(null);
  const act = useMutation({
    mutationFn: async ({ action, note }: { action: Action; note: string }): Promise<unknown> => {
      if (managed && action in workflowDecisions) {
        const decision = workflowDecisions[action as keyof typeof workflowDecisions];
        if (!reviewedTask?.etag || !reviewedTask.allowed_decisions.includes(decision)) throw new Error("This workflow decision is unavailable.");
        return decideLoanApproval(reviewedTask, decision, note);
      }
      if (action === "reject" || action === "revise") return actions[action].run(uuid, note);
      return actions[action].run(uuid);
    },
    retry: false,
    onSuccess: async (_, { action }) => {
      toast.success(actions[action].success);
      setDecision(null);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["loan-hub", "application", uuid] }),
        client.invalidateQueries({ queryKey: ["loan-hub", "applications"] }),
        client.invalidateQueries({ queryKey: ["loan-hub", "approvals"] }),
        client.invalidateQueries({ queryKey: ["loan-hub", "my"] }),
        client.invalidateQueries({ queryKey: ["loan-hub", "workflow-task", uuid] }),
      ]);
    },
    onError: error => {
      if (parseApiError(error).status === 409) {
        setReviewedTask(null);
        void query.refetch();
        if (managed) void task.refetch();
      }
    },
  });
  const available: Action[] = [];
  if (app?.status === "draft" || app?.status === "revision_requested") available.push("submit");
  if (!managed && pending && can(app?.status === "pending_l1" ? "loanhub.approval.l1" : "loanhub.approval.l2")) available.push("approve", "revise", "reject");
  if (managed && task.data?.etag) {
    for (const action of ["approve", "revise", "reject"] as const) {
      const decision = workflowDecisions[action];
      if (task.data.allowed_decisions.includes(decision) && !task.data.needs_data?.some(input => input.decision === decision && input.fields.some(field => field.required))) available.push(action);
    }
  }
  if (app && ["draft", "submitted", "pending_l1", "pending_l2", "approved"].includes(app.status)) available.push("cancel");
  const workflowConflict = managed && !!act.error && parseApiError(act.error).status === 409;
  const noteRequired = decision === "reject" || decision === "revise";

  return (
    <div className="min-w-0 space-y-4 py-2 font-sidebar">
      <Link href="/loan-hub/applications" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="size-4" /> Loan applications
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="break-words text-2xl font-semibold tracking-tight text-brand-900">{app?.application_number ?? (app ? "Draft application" : "Loan application")}</h1>
            {app && <LoanStatusBadge status={app.status} kind="application" />}
          </div>
          {app && <p className="mt-1 text-sm text-muted-foreground">{[applicationEmployeeLabel(app), app.loan_type?.name].filter(Boolean).join(" · ")}</p>}
        </div>
        <Button variant="outline" className={listingButton} disabled={query.isFetching || act.isPending} onClick={() => void query.refetch()}>
          <RefreshCw className="size-3.5" /> Refresh
        </Button>
      </header>

      {query.isPending ? <Panel title="Application details"><AppLoader label="Loading loan application…" /></Panel>
        : query.isError || !app ? <Panel title="Application details">
          <div role="alert" className="space-y-3 text-sm">
            <p className="text-destructive">{query.error ? parseApiError(query.error).message : "Could not load the loan application."}</p>
            <Button variant="outline" className={listingButton} disabled={query.isFetching} onClick={() => void query.refetch()}>Retry</Button>
          </div>
        </Panel> : <>
          <dl className="grid gap-3 sm:grid-cols-3">
            <Metric label="Requested amount" value={applicationMoney(app.requested_amount)} />
            <Metric label="Approved amount" value={applicationMoney(app.approved_amount)} />
            <Metric label="Requested tenure" value={app.requested_tenure_months == null ? "—" : `${app.requested_tenure_months} months`} />
          </dl>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-4">
              <Panel title="Application details">
                <dl className="grid gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Info label="Employee" value={applicationEmployeeLabel(app)} />
                  <Info label="Loan type" value={app.loan_type?.name} />
                  <Info label="Interest type" value={INTEREST_TYPE_LABELS[app.interest_type] ?? app.interest_type} />
                  <Info label="Approved tenure" value={app.approved_tenure_months == null ? "—" : `${app.approved_tenure_months} months`} />
                  <Info label="Deduction priority" value={app.deduction_priority} />
                  <Info label="Created" value={applicationDate(app.created_at)} />
                  <Info label="Submitted" value={applicationDate(app.submitted_at)} />
                </dl>
                <div className="mt-4 space-y-3 border-t border-border pt-4">
                  <h3 className="text-sm font-semibold text-primary">Purpose</h3>
                  <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{[app.purpose, app.purpose_detail].filter(Boolean).join("\n") || "—"}</p>
                  {app.rejection_reason && <p className="whitespace-pre-wrap break-words border-l-2 border-destructive bg-destructive/5 p-3 text-sm"><strong>Rejection reason</strong><br />{app.rejection_reason}</p>}
                  {app.revision_notes && <p className="whitespace-pre-wrap break-words border-l-2 border-brand-500 bg-brand-500/10 p-3 text-sm"><strong>Revision notes</strong><br />{app.revision_notes}</p>}
                </div>
              </Panel>
              {(available.length > 0 || app.loan) && <Panel title="Actions">
                <div className="flex flex-wrap gap-2">
                  {available.map(action => <Button key={action} type="button" className={listingButton}
                    variant={action === "submit" || action === "approve" ? "default" : "outline"}
                    disabled={act.isPending || query.isFetching} onClick={() => { act.reset(); setReason(""); setReviewedTask(task.data); setDecision(action); }}>
                    {actions[action].label}
                  </Button>)}
                  {app.loan && <Button asChild variant="outline" className={listingButton}>
                    <Link href={`/loan-hub/${app.loan.uuid}`}>{app.loan.loan_number || "Open loan account"} <ArrowRight className="size-3.5" /></Link>
                  </Button>}
                </div>
              </Panel>}
            </div>
            <div className="min-w-0 space-y-4">
              <Panel title="Approval timeline">
                <ApprovalTimeline approvals={app.approvals ?? []} />
                {managed && task.isFetching && <AppLoader variant="inline" label="Checking assigned workflow actions…" />}
                {managed && task.isError && <Button variant="outline" className={listingButton} onClick={() => void task.refetch()}>Retry workflow lookup</Button>}
                {managed && task.data?.needs_data?.some(input => input.fields.some(field => field.required)) &&
                  <p className="mt-3 text-xs text-muted-foreground">Some decisions require additional workflow inputs.</p>}
              </Panel>
              {app.eligibility_snapshot && <EligibilityCheckPanel result={app.eligibility_snapshot} />}
            </div>
          </div>
        </>}

      {decision && <Modal title={actions[decision].label} description={app?.application_number ?? "Loan application"}
        busy={act.isPending} onClose={() => setDecision(null)}
        footer={<>
          <Button variant="outline" disabled={act.isPending} onClick={() => setDecision(null)}>Close</Button>
          <Button variant={decision === "cancel" || decision === "reject" ? "destructive" : "default"}
            type="submit" form="loan-application-decision" disabled={act.isPending || workflowConflict || (noteRequired && !reason.trim())}>
            {act.isPending ? "Saving…" : actions[decision].label}
          </Button>
        </>}>
        <form id="loan-application-decision" className="space-y-3" onSubmit={event => {
          event.preventDefault();
          if (!act.isPending && !workflowConflict && (!noteRequired || reason.trim())) act.mutate({ action: decision, note: reason.trim() });
        }}>
          {noteRequired ? <div className="space-y-2">
            <Label htmlFor="loan-action-note">{decision === "reject" ? "Reason for rejection" : "Revision notes"}</Label>
            <Textarea id="loan-action-note" required value={reason} onChange={event => setReason(event.target.value)} disabled={act.isPending} />
          </div> : <p className="text-sm text-muted-foreground">Confirm that you want to {actions[decision].label.toLowerCase()}.</p>}
          {act.isError && <p role="alert" className="whitespace-pre-line text-sm text-destructive">{parseApiError(act.error).message}{workflowConflict && " Close this dialog and review the refreshed task before confirming again."}</p>}
        </form>
      </Modal>}
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="min-w-0 border border-border bg-background">
    <h2 className="border-b border-border bg-muted/25 px-4 py-3 text-sm font-semibold text-primary">{title}</h2>
    <div className="p-4">{children}</div>
  </section>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 border border-border border-t-2 border-t-brand-500 bg-background p-4">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-2 break-words text-xl font-semibold tabular-nums text-primary">{value}</dd>
  </div>;
}

function Info({ label, value }: { label: string; value?: string | number | null }) {
  return <div className="min-w-0">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-1 break-words text-sm font-medium text-foreground">{value ?? "—"}</dd>
  </div>;
}
