"use client";

import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ListingColumn } from "@/components/shared/listing-ui";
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


export function LegacyLoanReview({ review, user, company, close }: {
  review: LoanApplication; user?: string; company?: string; close: () => void;
}) {
  const client = useQueryClient();
  const [decision, setDecision] = useState<Decision>("approve");
  const [note, setNote] = useState("");
  const locked = useRef(false);
  const action = useMutation({
    mutationFn: ({ uuid, choice, text }: { uuid: string; choice: Decision; text: string }) =>
      choice === "approve" ? loanHubService.approve(uuid, text ? { comments: text } : {}) : loanHubService.reject(uuid, text),
    retry: false,
    onSuccess: async () => {
      close();
      await Promise.all([
        client.invalidateQueries({ queryKey: ["ess-legacy-loan-approvals", user, company] }),
        client.invalidateQueries({ queryKey: ["ess-request-tracker", user, company] }),
      ]);
    },
    onError: async () => { await client.invalidateQueries({ queryKey: ["ess-legacy-loan-approvals", user, company] }); },
    onSettled: () => { locked.current = false; },
  });
  return (    <Modal title={review.application_number || "Review loan application"} description="An approval may advance the application to the next level."
      busy={action.isPending} onClose={() => close()} footer={<>
        <Button variant="outline" disabled={action.isPending} onClick={() => close()}>Close</Button>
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
    </Modal>);
}
