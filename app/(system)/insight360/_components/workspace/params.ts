import type { Insight360Filter, Insight360Presentation } from "@/types/insight360";
import { monthStartIso, todayIso } from "./format";

export type GroupChoice = "none" | "employee" | "date" | "status" | "department";

/** The parameters a person chooses before running the report. */
export interface RegisterParams {
  from: string;
  to: string;
  department: string;
  statuses: string[];
  search: string;
  group: GroupChoice;
}

/** Filters added by clicking the chart or a status chip. They narrow the table but never change the base-result summary. */
export interface InteractiveFilters {
  day: string | null;
  group: string | null;
}

export function defaultParams(): RegisterParams {
  return { from: monthStartIso(), to: todayIso(), department: "", statuses: [], search: "", group: "none" };
}

export const NO_INTERACTIVE: InteractiveFilters = { day: null, group: null };

export function sameParams(a: RegisterParams, b: RegisterParams): boolean {
  return a.from === b.from && a.to === b.to && a.department === b.department && a.search === b.search && a.group === b.group
    && a.statuses.length === b.statuses.length && a.statuses.every((status) => b.statuses.includes(status));
}

export function baseFilters(params: RegisterParams): Insight360Filter[] {
  const filters: Insight360Filter[] = [];
  if (params.from && params.to) filters.push({ field: "attendance_date", operator: "between", value: [params.from, params.to] });
  if (params.department) filters.push({ field: "department", operator: "eq", value: params.department });
  if (params.statuses.length) filters.push({ field: "status", operator: "in", value: params.statuses });
  return filters;
}

export function interactiveFilters(params: RegisterParams, interactive: InteractiveFilters, presentation: Insight360Presentation | undefined): Insight360Filter[] {
  const filters = baseFilters(params);
  if (interactive.day) filters.push({ field: "attendance_date", operator: "eq", value: interactive.day });
  if (interactive.group && presentation) {
    const statuses = presentation.statuses.filter((status) => status.group === interactive.group).map((status) => status.key);
    if (statuses.length) filters.push({ field: "status", operator: "in", value: statuses });
  }
  return filters;
}

/** Re-read a saved view's filters into parameters (the inverse of baseFilters). Unknown filters are ignored. */
export function paramsFromFilters(filters: Insight360Filter[]): RegisterParams {
  const params = defaultParams();
  for (const filter of filters) {
    if (filter.field === "attendance_date" && filter.operator === "between" && Array.isArray(filter.value) && filter.value.length === 2) {
      params.from = String(filter.value[0]);
      params.to = String(filter.value[1]);
    } else if (filter.field === "department" && filter.operator === "eq") params.department = String(filter.value ?? "");
    else if (filter.field === "status" && filter.operator === "in" && Array.isArray(filter.value)) params.statuses = filter.value.map(String);
  }
  return params;
}
