import { api } from "@/lib/api";

export type ExitActor = { id?: string | number | null; name?: string | null };
export type ExitLog = { id?: string | number; action?: string; description?: string | null; created_at?: string; actor?: ExitActor | null; user?: ExitActor | null; performed_by?: ExitActor | null };
export type EmployeeExit = {
  id: string;
  exit_type: string;
  initiated_by: string;
  status: string;
  status_label?: string;
  approval_owner?: string | null;
  revision?: number;
  employee?: { id: string; employee_code?: string; name?: string } | null;
  resignation_date?: string | null;
  notice_period_days: number;
  last_working_date?: string | null;
  notice_period_waived?: boolean;
  exit_reason?: string | null;
  exit_reason_detail?: string | null;
  clearance_percentage?: number | null;
  approved_by?: ExitActor | number | null;
  approved_at?: string | null;
  rejected_by?: ExitActor | number | null;
  rejected_at?: string | null;
  activity_logs?: ExitLog[];
  created_at?: string;
};
export type ExitPagination = { current_page: number; last_page: number; per_page: number; total: number };
export type ExitClearance = {
  clearance_percentage: number | null;
  all_blocking_resolved: boolean;
  items: {
    id: string;
    status: string;
    item?: { name: string; description?: string | null; is_blocking?: boolean } | null;
    cleared_by?: ExitActor | null;
    cleared_at?: string | null;
    remarks?: string | null;
    waive_reason?: string | null;
  }[];
  asset_clearance?: unknown;
};
export type OwnSettlement = {
  id: string; employee_id: string; last_working_date?: string | null; settlement_date?: string | null;
  total_earnings: string | null; total_deductions: string | null; net_settlement: string | null;
  gratuity_amount?: string | null; leave_encashment_amount?: string | null; notice_period_recovery?: string | null;
  pending_loan_balance?: string | null; pending_expense_claims?: string | null; pro_rata_salary?: string | null;
  final_tax_deduction?: string | null; status: string; paid_at?: string | null;
};
export type ResignationPayload = {
  employee_id: string; exit_type: "resignation"; initiated_by: "employee"; resignation_date: string;
  notice_period_days: number; last_working_date: string; exit_reason: string; exit_reason_detail: string;
};
export function exitLabel(value?: string | null) {
  return value ? value.replaceAll("_", " ").replace(/\b\w/g, character => character.toUpperCase()) : "—";
}
export function exitDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? value + "T00:00:00" : value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
function checked<T>(body: { success?: boolean; data: T }): T {
  if (body.success === false) throw body;
  return body.data;
}
export const essExitService = {
  async list(page: number, perPage: number, signal?: AbortSignal) {
    const { data } = await api.get("/people-hub/exits", { params: { scope: "mine", page, per_page: perPage }, signal });
    const result = checked(data) as { items: EmployeeExit[]; pagination: ExitPagination };
    if (!Array.isArray(result?.items) || !result.pagination) throw new Error("The exit list response is unavailable.");
    return result;
  },
  async detail(uuid: string, signal?: AbortSignal) {
    const { data } = await api.get("/people-hub/exits/" + encodeURIComponent(uuid), { signal });
    const result = checked(data) as EmployeeExit;
    if (!result?.id) throw new Error("The exit detail response is unavailable.");
    return result;
  },
  async create(payload: ResignationPayload) {
    const { data } = await api.post("/people-hub/exits", payload);
    const result = checked(data) as EmployeeExit;
    if (!result?.id) throw new Error("The server did not return the exit reference. Refresh your requests before submitting again.");
    return result;
  },
  async cancel(uuid: string, reason: string) {
    const { data } = await api.post("/people-hub/exits/" + encodeURIComponent(uuid) + "/cancel", reason.trim() ? { reason: reason.trim() } : {});
    checked(data);
  },
  async clearance(uuid: string, signal?: AbortSignal) {
    const { data } = await api.get("/people-hub/exits/" + encodeURIComponent(uuid) + "/clearance", { signal });
    const result = checked(data) as ExitClearance;
    if (!Array.isArray(result?.items)) throw new Error("The clearance response is unavailable.");
    return result;
  },
  async settlements(signal?: AbortSignal) {
    const { data } = await api.get("/pay-edge/fnf-settlements/my-fnf", { signal });
    const result = checked(data) as OwnSettlement[];
    if (!Array.isArray(result)) throw new Error("The own-settlement endpoint returned an unsupported response.");
    return result;
  },
};
