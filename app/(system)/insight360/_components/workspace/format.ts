import type { Insight360AttendanceMeasures, Insight360MinutesCoverage } from "@/types/insight360";

/** Presentation helpers only. Every number shown comes from the server; nothing here calculates a business value. */

export function formatDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || Number.isNaN(minutes)) return "";
  const total = Math.round(minutes);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** "2026-12-01" (or an ISO timestamp) -> "Tue, 01 Dec 2026". Dates are read as calendar dates, never shifted by time zone. */
export function formatDate(value: unknown): string {
  const text = typeof value === "string" ? value.slice(0, 10) : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return "";
  const [year, month, day] = text.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatShortDate(value: string): string {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
}

/** "2026-12-01 09:03:00" or ISO -> "09:03". */
export function formatTimeOfDay(value: unknown): string {
  if (typeof value !== "string") return "";
  const match = value.match(/[T ](\d{2}):(\d{2})/);
  return match ? `${match[1]}:${match[2]}` : "";
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "unknown";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "unknown" : new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
}

export function minutesText(coverage: Insight360MinutesCoverage | undefined, asDuration: boolean): string {
  if (!coverage || coverage.coverage === "unavailable" || coverage.sum === null) return "Not recorded";
  const text = asDuration ? formatDuration(coverage.sum) : String(coverage.sum);
  return coverage.coverage === "partial" ? `${text}*` : text;
}

export function rateText(measures: Insight360AttendanceMeasures): { value: string; note: string } {
  if (measures.attendance_rate === null || measures.attendance_rate_status === "unavailable") {
    return { value: "Not available", note: "No scheduled working days in this result." };
  }
  const value = `${measures.attendance_rate.toFixed(1)}%`;
  return measures.attendance_rate_status === "provisional"
    ? { value: `${value} or more`, note: `Provisional: ${measures.missing_punch_records} unresolved missing punch${measures.missing_punch_records === 1 ? "" : "es"}.` }
    : { value, note: "(Present + 0.5 × half days) ÷ (scheduled days − approved leave)." };
}

export interface GroupStyle {
  fill: string;
  chip: string;
}

/** Colour only; the label always travels with it, so status is never conveyed by colour alone. */
export const GROUP_STYLE: Record<string, GroupStyle> = {
  present: { fill: "#2f9e6b", chip: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  exception: { fill: "#d19a00", chip: "bg-amber-50 text-amber-900 border-amber-200" },
  half_day: { fill: "#8a63d2", chip: "bg-violet-50 text-violet-800 border-violet-200" },
  leave: { fill: "#4a82e8", chip: "bg-blue-50 text-blue-800 border-blue-200" },
  absent: { fill: "#d64533", chip: "bg-rose-50 text-rose-800 border-rose-200" },
  missing_punch: { fill: "#b98a2c", chip: "bg-white text-amber-900 border-dashed border-amber-400" },
  worked_rest_day: { fill: "#2a8f9e", chip: "bg-cyan-50 text-cyan-900 border-cyan-200" },
  worked_holiday: { fill: "#2a6f9e", chip: "bg-sky-50 text-sky-900 border-sky-200" },
  non_working: { fill: "#c3c5d0", chip: "bg-gray-100 text-gray-700 border-gray-200" },
};

export const GROUP_ORDER = ["present", "exception", "half_day", "leave", "absent", "missing_punch", "worked_rest_day", "worked_holiday", "non_working"];

export function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function monthStartIso(): string {
  return `${todayIso().slice(0, 8)}01`;
}

/** "53 present (6 late or early out) · 3 half day · …" from the server's group counts. */
export function breakdown(byGroup: Record<string, number>, labels: Record<string, string>): string {
  const parts: string[] = [];
  const present = (byGroup.present ?? 0) + (byGroup.exception ?? 0);
  if (present) parts.push(`${present} present${byGroup.exception ? ` (${byGroup.exception} late or early out)` : ""}`);
  for (const group of ["half_day", "leave", "absent", "missing_punch", "worked_rest_day", "worked_holiday", "non_working"]) {
    if ((byGroup[group] ?? 0) > 0) parts.push(`${byGroup[group]} ${(labels[group] ?? group).toLowerCase()}`);
  }
  return parts.join(" · ") || "no records";
}
