

import { api } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

export type SecurityScore = {
  total: number;          // 0–100
  locked_penalty: number;
  mfa_penalty: number;
  suspicious_penalty: number;
};

export type SecurityOverview = {
  health_score: SecurityScore;
  locked_accounts: number;
  active_sessions: number;
  mfa_adoption_rate: number; // 0–1
  mfa_adoption_percent: number; // 0–100
  suspicious_sessions: number;
  total_users: number;
  active_oauth_configs: number;
  failed_logins_24h?: number; // cumulative unresolved failed-login counter
  failed_logins_unresolved?: number;
  generated_at: string; // ISO timestamp of when this snapshot was cached
  sessions_by_device: Partial<Record<"web" | "mobile" | "api" | "cli" | "other", number>>;
  timezone: string;
  reporting_date: string;
  kpi: {
    total_users: number;
    active_sessions: number;
    locked_accounts: number;
    failed_logins: number | null;
    two_factor_adoption: number | null;
    suspicious_sessions: number;
  };
  health: {
    score: number | null;
    method: string;
    checks: { key: string; name: string; percentage: number | null; note: string; available: boolean }[];
  };
  devices: { key: string; name: string; count: number }[];
  trend: { date: string; day: string; success: number; failed: number }[];
  trend_available: boolean;
  trend_note: string | null;
  attention: { key: string; label: string; count: number | null; note: string; href: string; available: boolean }[];
  activity: { id: string | number; name: string | null; email: string | null; event_key: string; event: string; device: string | null; created_at: string; status: "Success" | "Failed" | "Warning" }[];
};

export type SecurityEvent = {
  id: number;
  log_name: string;
  description: string | null;
  event: string | null;
  causer_type?: string;
  causer_id?: number;
  causer?: { name: string; email: string };
  properties?: Record<string, unknown>;
  created_at: string;
};

export type SecurityEventsResponse = {
  data: SecurityEvent[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
};

export type SecurityEventsParams = {
  page?: number;
  per_page?: number;
  event?: string;
};


export async function getSecurityOverview(signal?: AbortSignal): Promise<SecurityOverview> {
  const { data } = await api.get<{ success: boolean; data: SecurityOverview }>(
    "/connect-central/security-dashboard/overview",
    { signal }
  );
  if (data.success === false) throw data;
  if (!data.data) throw new Error("Security dashboard data is unavailable.");
  return data.data;
}


export async function getSecurityEvents(
  params: SecurityEventsParams = {},
  signal?: AbortSignal
): Promise<SecurityEventsResponse> {
  const { data } = await api.get<SecurityEventsResponse>(
    "/connect-central/security-dashboard/events",
    { params, signal }
  );
  return data;
}
