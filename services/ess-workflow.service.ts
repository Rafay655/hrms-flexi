import { api } from "@/lib/api";

const base = "/system-flex/workflow";
export type DecisionField = { field: string; label?: string; type: string; required: boolean; options?: { value: string; label: string }[] };
export type EssTask = {
  task_id: number;
  state: string;
  due_at?: string | null;
  etag?: string;
  redacted?: boolean;
  allowed_decisions: string[];
  needs_data?: { decision: string; fields: DecisionField[] }[];
  source?: { type: string; title?: string; employee_name?: string; status?: string; revision: number; fields?: { label: string; value: unknown }[] };
};
export type TaskDecision = { decision: string; expected_revision: number; reason?: string; data?: Record<string, string | number | boolean> };

export const essWorkflow = {
  async capabilities(signal?: AbortSignal) {
    const { data } = await api.get(base + "/capabilities", { signal });
    if (data.success === false) throw data;
    return data.data;
  },
  async tasks(signal?: AbortSignal) {
    const items = new Map<number, EssTask>();
    const visited = new Set<string>();
    let cursor: string | undefined;
    for (;;) {
      const { data } = await api.get(base + "/tasks", { params: { limit: 25, cursor }, signal });
      if (data.success === false) throw data;
      const page = data.data as { items: EssTask[]; has_more: boolean; next_cursor?: string };
      for (const item of page.items) if (Number.isSafeInteger(item.task_id)) items.set(item.task_id, item);
      if (!page.has_more) return [...items.values()];
      if (!page.next_cursor || visited.has(page.next_cursor)) throw new Error("The workflow inbox returned an invalid pagination cursor.");
      cursor = page.next_cursor;
      visited.add(cursor);
    }
  },
  async detail(id: number, signal?: AbortSignal): Promise<EssTask> {
    const response = await api.get(base + "/tasks/" + id, { signal });
    if (response.data.success === false) throw response.data;
    return { ...response.data.data, etag: response.headers.etag ?? response.data.data.etag };
  },
  async decide(id: number, etag: string, key: string, payload: TaskDecision) {
    const { data } = await api.post(base + "/tasks/" + id + "/decisions", payload, {
      headers: { "If-Match": etag, "Idempotency-Key": key },
    });
    if (data.success === false) throw data;
  },
};
