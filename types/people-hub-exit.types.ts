export type ExitClearanceItemStatus = "pending" | "cleared" | "waived";
export type AssetClearanceStatus = "clear" | "blocked" | "unavailable";
export type RecheckOutcome =
  | "pending_checklist"
  | "blocked_assets"
  | "cleared"
  | "already_cleared"
  | "asset_check_unavailable"
  | "blocked_tier3_handoff";

export interface OutstandingAsset {
  assignment_uuid: string;
  asset_tag: string | null;
  asset_name: string | null;
  assigned_date: string | null;
}

/** A software seat the employee still holds. Released by revoking it in AMS; the exit is then rechecked. */
export interface OutstandingSoftwareSeat {
  assignment_uuid: string;
  license_name: string | null;
  assigned_date: string | null;
}

export interface AssetClearanceResult {
  status: AssetClearanceStatus;
  // null means AMS could not establish the truth — never conflate with 0
  // (design spec §6). A component MUST branch on this being null vs 0
  // rather than treating a falsy outstanding_count as "no assets".
  outstanding_count: number | null;
  outstanding_assets: OutstandingAsset[];
  /** Held software seats (counted in outstanding_count). Optional: older API responses omit it. */
  outstanding_software_seats?: OutstandingSoftwareSeat[];
}

export interface ExitClearanceItem {
  id: string;
  status: ExitClearanceItemStatus;
  item: {
    id: number;
    name: string;
    description: string | null;
    responsible_role: "department_head" | "hr" | "it_admin" | "finance" | "admin";
    is_blocking: boolean;
    sort_order: number;
  } | null;
  cleared_by: { id: number; name: string } | null;
  cleared_at: string | null;
  remarks: string | null;
  waived_by: { id: number; name: string } | null;
  waive_reason: string | null;
}

export interface ClearanceReadResponse {
  clearance_percentage: number;
  all_blocking_resolved: boolean;
  asset_clearance: AssetClearanceResult;
  items: ExitClearanceItem[];
}

export interface EmployeeExit {
  approval_owner?: string | null;
  revision?: number;
  approved_by?: {id?:string|number|null;name?:string|null}|number|null;
  approved_at?: string|null;
  rejected_by?: {id?:string|number|null;name?:string|null}|number|null;
  rejected_at?: string|null;
  activity_logs?: import("@/services/ess-exit.service").ExitLog[];
  id: string;
  exit_type: string;
  initiated_by: string;
  status: string;
  status_label: string;
  employee: { id: string; employee_code: string; name: string | null; email: string | null } | null;
  resignation_date: string | null;
  notice_period_days: number;
  notice_period_waived: boolean;
  notice_waiver_reason: string | null;
  last_working_date: string | null;
  exit_reason: string | null;
  exit_reason_detail: string | null;
  exit_interview_scheduled: boolean;
  exit_interview_date: string | null;
  clearance_percentage: number;
  clearance_completed_at: string | null;
  blacklisted: boolean;
  blacklist_reason: string | null;
  rehire_eligible: boolean;
  created_by: { id: number; name: string } | null;
  created_at: string;
  updated_at: string;
}

export interface RecheckResponse {
  exit: EmployeeExit;
  outcome: RecheckOutcome;
  asset_clearance: AssetClearanceResult | null;
}

/** Shape of the `errors` payload on a 503 asset_check_unavailable response —
 * NOT the same envelope key as a success response (see service module docs). */
export interface RecheckErrorPayload {
  exit: EmployeeExit;
  outcome: RecheckOutcome;
  asset_clearance: AssetClearanceResult | null;
}
