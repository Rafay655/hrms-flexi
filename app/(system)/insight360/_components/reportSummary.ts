import type { Insight360Field, Insight360Preview } from "@/types/insight360";

export function catalogueFilters(fields: Insight360Field[], columns: string[], reportKey = "") {
  const byKey = new Map(fields.map((field) => [field.key, field]));
  return [...new Set(columns)]
    .filter((key) => key !== "report_key" && key !== "row_key")
    .map((key) => byKey.get(key))
    .filter((field): field is Insight360Field => !!field?.queryable && field.operators.length > 0)
    .map((field) => field.key === "label" && catalogueNames[reportKey] ? { ...field, label: catalogueNames[reportKey] } : field);
}

const catalogueNames: Record<string, string> = {
  graphs_employee_by_categories: "Category", graphs_employee_by_types: "Employee type",
  graphs_composition_of_employees_by_stations: "Station", graphs_employee_by_stations: "Station", graphs_employee_by_departments: "Department",
  graphs_composition_of_employees_by_departments: "Department", graphs_employee_by_designations: "Designation",
  graphs_employee_by_gender: "Gender", graphs_employee_by_nationalities: "Nationality",
};

const dimensions = ["period_label", "event_date", "attendance_date", "label", "status", "department", "employee_name", "employee_code"];
const amounts = ["net_amount", "gross_amount", "ctc_amount", "deductions_amount"];
const totals: Record<string, string> = {
  timesheet_hours: "Timesheet hours", overtime_minutes: "Overtime minutes", work_minutes: "Work minutes",
  leave_days: "Leave days", available_balance: "Available days", joiners: "Joiners", leavers: "Leavers",
};
const units: Record<string, string> = {
  employees: "Employees", percent: "Percentage (%)", years: "Years", years_service: "Years of service",
  risk_score_0_100: "Risk score (0–100)", current_step: "Approval step", emi_pkr: "Instalment (PKR)",
  recorded_days_excluding_week_off: "Recorded days excluding rest days", overtime_hours: "Overtime hours",
  payedge_lop_days: "Loss of pay (days)", approved_minutes: "Approved minutes",
  minutes_attendance_minus_timesheet: "Attendance minus timesheet (minutes)", decided_paid_minutes: "Paid minutes",
};
const additive = new Set([
  "employees", "hours", "days", "working_days", "overtime_hours", "recorded_days_excluding_week_off", "emi_pkr",
  "payedge_lop_days", "approved_minutes", "minutes_attendance_minus_timesheet", "decided_paid_minutes",
]);
const metricNames: Record<string, string> = {
  graphs_employees_joining_vs_exit: "Net change in employees",
  graphs_employee_promotion_graph: "Promotions",
  graphs_employee_transfer_graph: "Transfers",
  graphs_overtime_trend: "Overtime hours",
  hr_head_count_report: "Closing headcount",
  graphs_employee_yearly_joining: "Joiners",
  hr_employees_turnover: "Turnover (%)",
  hr_employees_retention: "Retention (%)",
};
const readable = (text: string) => text.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());

function numeric(value: unknown) {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  return Number.isFinite(Number(value)) ? Number(value) : null;
}

function measureFor({ rows, columns }: Insight360Preview) {
  const populated = (field: string) => columns.includes(field) && rows.some((row) => numeric(row[field]) !== null);
  const unique = (field: string) => new Set(rows.map((row) => String(row[field] ?? "").trim()));
  const currency = unique("currency_code");
  const unitSet = unique("metric_unit");
  const unit = [...unitSet][0];
  if (populated("metric_value") && unitSet.size === 1 && unit && currency.size === 1) {
    const name = units[unit] ?? readable(unit).replace(/^([a-z]{3}) net pay$/i, (_, code: string) => `Net pay (${code.toUpperCase()})`);
    return { field: "metric_value", name, average: !additive.has(unit) && !unit.endsWith("_net_pay") };
  }
  const amount = amounts.find(populated);
  if (amount && currency.size === 1 && !currency.has("")) {
    return { field: amount, name: `${readable(amount)} (${[...currency][0]})`, average: false };
  }
  const field = Object.keys(totals).find(populated);
  return field ? { field, name: totals[field], average: false } : null;
}

export function unavailableMetric(preview: Insight360Preview, reportKey: string) {
  if (!preview.rows.length || !preview.columns.includes("metric_value")) return;
  if (preview.rows.every((row) => numeric(row.metric_value) === null)) return metricNames[reportKey];
}

export function chartSummary(preview: Insight360Preview, fields: Insight360Field[], reportKey = "") {
  const { rows, columns } = preview;
  if (!rows.length || unavailableMetric(preview, reportKey)) return null;
  const measure = measureFor(preview);
  const dimension = [...dimensions, ...columns].find((key) =>
    columns.includes(key) && key !== measure?.field && !["row_key", "report_key", "metric_unit", "notes"].includes(key)
    && rows.some((row) => typeof row[key] === "string" && String(row[key]).trim()));
  if (!dimension) return null;

  const groups = new Map<string, { sum: number; count: number }>();
  let included = 0;
  for (const row of rows) {
    const value = measure ? numeric(row[measure.field]) : 1;
    if (value === null) continue;
    included++;
    const label = String(row[dimension] ?? "").trim() || "Not specified";
    const group = groups.get(label) ?? { sum: 0, count: 0 };
    group.sum += value;
    group.count++;
    groups.set(label, group);
  }
  if (!groups.size) return null;
  const bars = Array.from(groups, ([label, group]) => ({
    label, value: measure?.average ? group.sum / group.count : group.sum,
  })).sort((a, b) => b.value - a.value);
  const fallback: Record<string, string> = { label: "Name", period_label: "Period", employee_name: "Employee" };
  const groupName = (dimension === "label" && catalogueNames[reportKey]) || fields.find((field) => field.key === dimension)?.label || fallback[dimension] || readable(dimension);
  const mode = measure?.average ? "Mean" : "Total";
  const name = measure?.field === "metric_value" ? metricNames[reportKey] ?? measure.name : measure?.name;
  const title = name ? `${mode} · ${name}` : "Records";
  return { title: `${title} by ${groupName.toLowerCase()}`, included, groups: bars.length, bars: bars.slice(0, 12) };
}
