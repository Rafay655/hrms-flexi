import { api } from "@/lib/api";
import { workflowTaskService, type WorkflowDecision, type WorkflowTaskCard } from "@/services/workflow-task.service";

const endpoint = "/system-flex/workflow/tasks";
type TaskSummary = {
  task_id?: number;
  id?: number;
  source?: { uuid?: string; type?: string };
  workflow_key?: string;
  definition_key?: string;
};

export async function findLoanApprovalTask(uuid: string, signal?: AbortSignal) {
  let cursor: string | undefined;
  const seen = new Set<string>();
  do {
    const { data: envelope } = await api.get<{ success: boolean; data: { items: TaskSummary[]; next_cursor?: string | null } }>(
      endpoint, { params: { limit: 25, cursor }, signal },
    );
    if (!envelope.success) throw envelope;
    for (const row of envelope.data.items) {
      if (row.source?.uuid && row.source.uuid !== uuid) continue;
      const key = row.workflow_key ?? row.definition_key;
      if (key && key !== "loan.application.approval") continue;
      if (!key && row.source?.uuid !== uuid) continue;
      const id = row.task_id ?? row.id;
      if (id == null) continue;
      const card = await workflowTaskService.get(id, signal);
      if (!card.redacted && card.source.uuid === uuid && card.allowed_decisions.length) return card;
    }
    cursor = envelope.data.next_cursor ?? undefined;
    if (cursor && seen.has(cursor)) throw new Error("The workflow task list returned a repeated cursor.");
    if (cursor) seen.add(cursor);
  } while (cursor);
  return null;
}

export async function decideLoanApproval(card: WorkflowTaskCard, decision: WorkflowDecision, reason: string) {
  const { data } = await api.post(endpoint + "/" + card.task_id + "/decisions", {
    decision,
    expected_revision: card.source.revision,
    ...(reason ? { reason } : {}),
  }, {
    headers: { "If-Match": card.etag, "Idempotency-Key": crypto.randomUUID() },
  });
  if (data.success === false) throw data;
}
