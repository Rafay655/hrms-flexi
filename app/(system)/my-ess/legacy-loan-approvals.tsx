"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ListingTable, listingButton, type ListingColumn } from "@/components/shared/listing-ui";
import { AppLoader } from "@/components/ui/app-loader";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { parseApiError } from "@/lib/api-error";
import { applicationDate, applicationMoney } from "@/lib/loan-application-list";
import { applicationStatusMeta } from "@/lib/loan-hub";
import { loanHubService } from "@/services/loan-hub";
import type { LoanApplication } from "@/types/loan-hub";
import { Modal } from "../connect-central/access/permissions/permission-dialog";

const fields: ListingColumn<LoanApplication>[] = [
  { key: "reference", label: "Application", render: row => row.application_number || "—" },
  { key: "employee", label: "Employee", render: row => row.employee?.name || row.employee?.code || "—" },
  { key: "type", label: "Loan type", render: row => row.loan_type?.name || "—" },
  { key: "amount", label: "Requested amount", className: "text-right tabular-nums", render: row => applicationMoney(row.requested_amount) },
  { key: "term", label: "Term", render: row => row.requested_tenure_months == null ? "—" : row.requested_tenure_months + " months" },
  { key: "status", label: "Status", render: row => applicationStatusMeta(row.status).label },
  { key: "submitted", label: "Submitted", render: row => applicationDate(row.submitted_at) },
];
type Decision = "approve" | "reject";

export function LegacyLoanApprovals({ user, company }: { user?: string; company?: string }) {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [review, setReview] = useState<LoanApplication | null>(null);
  const [decision, setDecision] = useState<Decision>("approve");
  const [note, setNote] = useState("");
  const locked = useRef(false);
  const key = ["ess-legacy-loan-approvals", user, company];
  const inbox = useQuery({
    queryKey: [...key, page],
    queryFn: ({ signal }) => loanHubService.getPendingApprovalPage(page, signal),
    enabled: !!user && !!company,
    retry: false,
    gcTime: 0,
  });
  const rows = (inbox.data?.items ?? []).filter(row => row.approval_owner == null || row.approval_owner === "legacy");
  const hasNext = inbox.data?.hasNext ?? false;
  const refresh = () => client.invalidateQueries({ queryKey: key });
  const action = useMutation({
    mutationFn: ({ uuid, choice, text }: { uuid: string; choice: Decision; text: string }) =>
      choice === "approve" ? loanHubService.approve(uuid, text ? { comments: text } : {}) : loanHubService.reject(uuid, text),
    retry: false,
    onSuccess: async () => {
      setReview(null);
      await Promise.all([refresh(), client.invalidateQueries({ queryKey: ["ess-request-tracker", user, company] })]);
    },
    onError: async () => { await refresh(); },
    onSettled: () => { locked.current = false; },
  });

  return <section aria-labelledby="legacy-loan-approvals" className="border border-border bg-background">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
      <h2 id="legacy-loan-approvals" className="font-semibold text-primary">LoanHub legacy approvals</h2>
      <Button variant="outline" className={listingButton} disabled={inbox.isFetching || action.isPending} onClick={() => void inbox.refetch()}>Refresh loan approvals</Button>
    </header>
    {inbox.isError ? <div role="alert" className="space-y-2 p-4 text-sm">
      <p className="text-destructive">{parseApiError(inbox.error).status === 403 ? "You do not have access to legacy loan approvals." : parseApiError(inbox.error).message}</p>
      <Button variant="outline" className={listingButton} onClick={() => void inbox.refetch()}>Retry</Button>
    </div> : <ListingTable rows={rows} rowKey={row => row.uuid}
      loading={inbox.isPending ? <AppLoader label="Loading legacy loan approvals…" /> : undefined}
      empty="No legacy loan approvals on this page."
      columns={[...fields, { key: "review", label: "Action", render: row => <Button variant="outline" className={listingButton}
        disabled={inbox.isFetching || action.isPending}
        onClick={() => { action.reset(); setDecision("approve"); setNote(""); setReview(row); }}>Review</Button> }]} />}
    {(page > 1 || hasNext) && <nav aria-label="Legacy approval pages" className="flex items-center justify-end gap-2 border-t border-border p-3">
      <Button variant="outline" className={listingButton} disabled={page === 1 || inbox.isFetching} onClick={() => setPage(page - 1)}>Previous</Button>
      <span className="text-sm">Page {page}</span>
      <Button variant="outline" className={listingButton} disabled={!hasNext || inbox.isFetching} onClick={() => setPage(page + 1)}>Next</Button>
    </nav>}
    {review && <Modal title={review.application_number || "Review loan application"} description="An approval may advance the application to the next level."
      busy={action.isPending} onClose={() => setReview(null)} footer={<>
        <Button variant="outline" disabled={action.isPending} onClick={() => setReview(null)}>Close</Button>
        <Button type="submit" form="legacy-loan-decision" variant={decision === "reject" ? "destructive" : "default"}
          disabled={action.isPending || action.isError || (decision === "reject" && !note.trim())}>
          {action.isPending ? "Saving…" : decision === "approve" ? "Confirm approval" : "Confirm rejection"}
        </Button>
      </>}>
      <form id="legacy-loan-decision" className="space-y-4" onSubmit={event => {
        event.preventDefault();
        const text = note.trim();
        if (locked.current || action.isError || text.length > 1000 || (decision === "reject" && !text)) return;
        locked.current = true;
        action.mutate({ uuid: review.uuid, choice: decision, text });
      }}>
        <dl className="grid gap-3 sm:grid-cols-2">
          {fields.slice(0, 6).map(field => <div key={field.key} className="border-b border-border pb-2">
            <dt className="text-xs text-muted-foreground">{field.label}</dt><dd className="text-sm">{field.render(review, 0)}</dd>
          </div>)}
          {review.employee?.code && review.employee.name && <div><dt className="text-xs text-muted-foreground">Employee code</dt><dd>{review.employee.code}</dd></div>}
        </dl>
        <fieldset disabled={action.isPending || action.isError} className="space-y-2">
          <Label htmlFor="legacy-decision">Decision</Label>
          <select id="legacy-decision" className="w-full border border-border bg-background p-2 text-sm"
            value={decision} onChange={event => { setDecision(event.target.value === "reject" ? "reject" : "approve"); setNote(""); }}>
            <option value="approve">Approve</option><option value="reject">Reject</option>
          </select>
          <Label htmlFor="legacy-note">{decision === "reject" ? "Reason for rejection" : "Comments (optional)"}</Label>
          <Textarea id="legacy-note" value={note} onChange={event => setNote(event.target.value)} maxLength={1000} required={decision === "reject"} />
        </fieldset>
        {action.error && <div role="alert" className="space-y-1 whitespace-pre-line text-sm text-destructive">
          <p>{parseApiError(action.error).message}</p>
          <p>Close this dialog and review the refreshed queue before making another decision.</p>
        </div>}
      </form>
    </Modal>}
  </section>;
}
