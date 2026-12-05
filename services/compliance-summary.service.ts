import {unwrapDashboard,type DashboardSnapshot} from "@/types/module-dashboard";
import { api } from "@/lib/api";

export interface ComplianceSummary {
  compliance_seal: number|null;
  metrics: {
    pending_remittances: number;
    min_wage_violations: number|null;
    missing_profiles: number;
    certificates_pending: number;
  };
  active_tax_year: { label: string; closes_on: string } | null;
  pending_by_fund: Record<string, number>;
  upcoming_deadlines: { name: string; date: string; status: string }[];
  area_status: { area: string; status: string; pending: number; amount: number; updated: string | null }[];
}

export async function getComplianceSummary(signal?: AbortSignal, month?: string): Promise<ComplianceSummary & DashboardSnapshot> {
  const { data } = await api.get<{ success: boolean; message: string; data: ComplianceSummary & DashboardSnapshot }>(
    "/compliance/dashboard/summary",
    { signal, ...(month ? {params:{month}} : {}) },
  );
  return unwrapDashboard(data);
}
