"use client";

import type { EmployeeExit, ExitActor } from "@/services/ess-exit.service";
import { exitDate, exitLabel } from "@/services/ess-exit.service";

function actorName(actor?: ExitActor | number | null) {
  return typeof actor === "number" ? String(actor) : actor?.name || (actor?.id != null ? String(actor.id) : "—");
}
export function ExitEvidence({ record }: { record: Pick<EmployeeExit, "status" | "status_label" | "approval_owner" | "approved_by" | "approved_at" | "rejected_by" | "rejected_at" | "activity_logs"> }) {
  const direct = record.activity_logs?.some(log => log.action === "direct_separation_approved");
  return <div className="space-y-4">
    <dl className="grid gap-3 sm:grid-cols-2">
      {[
        ["Status", record.status_label || exitLabel(record.status)],
        ["Approval track", direct ? "Direct approval" : exitLabel(record.approval_owner)],
        ["Approved by", actorName(record.approved_by)],
        ["Approved at", exitDate(record.approved_at)],
        ...(record.rejected_at ? [["Rejected by",actorName(record.rejected_by)],["Rejected at",exitDate(record.rejected_at)]] : []),
      ].map(([label,value]) => <div key={label} className="border-b border-border pb-2">
        <dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm">{value}</dd>
      </div>)}
    </dl>
    <div>
      <h3 className="mb-3 text-sm font-semibold text-primary">Activity history</h3>
      {record.activity_logs?.length ? <ol className="divide-y divide-border border border-border">
        {record.activity_logs.map((log,index) => <li key={log.id ?? index} className="space-y-1 px-3 py-3">
          <p className="text-sm font-medium">{exitLabel(log.action)}</p>
          {log.description && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{log.description}</p>}
          <p className="text-xs text-muted-foreground">{actorName(log.actor ?? log.user ?? log.performed_by)} · {exitDate(log.created_at)}</p>
        </li>)}
      </ol> : <p className="text-sm text-muted-foreground">No activity history was returned.</p>}
    </div>
  </div>;
}
