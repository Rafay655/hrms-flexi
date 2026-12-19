"use client";

import { useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { parseApiError } from "@/lib/api-error";
import { expenseHubService } from "@/services/expense-hub";
import { CLAIM_STATUS_LABEL } from "@/lib/expense-hub";
import { Modal } from "../../connect-central/access/permissions/permission-dialog";

function policyViolations(error: unknown): string[] {
  if (!error || typeof error !== "object") return [];
  const failure = error as {
    response?: { data?: { error?: { context?: { violations?: unknown } } } };
    error?: { context?: { violations?: unknown } };
  };
  const rows = (failure.response?.data?.error ?? failure.error)?.context?.violations;
  if (!Array.isArray(rows)) return [];
  return rows.flatMap(row => {
    if (!row || typeof row !== "object" || typeof row.message !== "string" || !row.message.trim()) return [];
    const position = Number.isInteger(row.line_index) && row.line_index >= 0 ? row.line_index + 1 : row.line_number;
    return [Number.isInteger(position) && position > 0 ? "Line " + position + " · " + row.message : row.message];
  });
}

export function SubmitClaimDialog({ uuid, label, close }: { uuid: string; label: string; close: () => void }) {
  const client = useQueryClient();
  const lock = useRef(false);
  const refresh = () => Promise.all([
    client.invalidateQueries({ queryKey: ["expense-hub", "claims"] }),
    client.invalidateQueries({ queryKey: ["expense-hub", "claim"] }),
    client.invalidateQueries({ queryKey: ["ess-request-tracker"] }),
    client.invalidateQueries({ queryKey: ["ess-approvals"] }),
  ]);
  const submit = useMutation({
    mutationFn: () => expenseHubService.submitClaim(uuid),
    retry: false,
    onSettled: async () => { await refresh(); lock.current = false; },
  });
  const error = submit.error ? parseApiError(submit.error) : null;
  const violations = error?.code === "EXPENSEHUB_POLICY_VIOLATION" && (error.status ?? 422) < 500
    ? policyViolations(submit.error) : [];
  return <Modal title="Submit expense claim" description={label} busy={submit.isPending} onClose={close}
    footer={<>
      <Button variant="outline" onClick={close} disabled={submit.isPending}>{submit.isSuccess ? "Done" : "Close"}</Button>
      {!submit.isSuccess && <Button disabled={submit.isPending || !!error} onClick={() => {
        if (lock.current || error) return;
        lock.current = true;
        submit.mutate();
      }}>{submit.isPending ? "Submitting…" : "Confirm submission"}</Button>}
    </>}>
    {error ? <div role="alert" className="space-y-2 text-sm">
      <p className="whitespace-pre-line text-destructive">{violations.length ? error.message.split("\n")[0] : error.message}</p>
      {violations.length > 0 && <ul className="list-disc space-y-1 pl-5 text-destructive">
        {violations.map((message, index) => <li key={index}>{message}</li>)}
      </ul>}
      {Object.entries(error.fieldErrors).map(([key, messages]) => {
        const line = /^line_items\.(\d+)/.exec(key);
        return <p key={key} className="text-destructive">{line ? "Line " + (Number(line[1]) + 1) + " · " : ""}{messages.join(" ")}</p>;
      })}
      {error.requestId && <p className="text-muted-foreground">Request reference {error.requestId}</p>}
      <p>Review the refreshed claim before submitting again.</p>
    </div> : <p className="text-sm">{submit.isSuccess
      ? "Current status · " + (submit.data.approval_owner === "system_flex" && submit.data.status === "under_review" ? "Pending approval" : CLAIM_STATUS_LABEL[submit.data.status] ?? submit.data.status)
      : "The server will validate this claim and determine the next step."}</p>}
  </Modal>;
}
