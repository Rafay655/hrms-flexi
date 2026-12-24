import type { Insight360Field, Insight360Filter } from "@/types/insight360";

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function filterError(filter: Insight360Filter, fields: Insight360Field[]): string | undefined {
  if (["is_null", "not_null"].includes(filter.operator)) return;
  const range = filter.operator === "between";
  const list = ["in", "not_in"].includes(filter.operator);
  const raw = String(filter.value ?? "");
  const values = list || range ? raw.split(",").map((item) => item.trim()) : [raw];
  if (range && values.length !== 2) return "Enter two values separated by a comma.";
  if (list && values.length > 100) return "Enter at most 100 values.";
  if (values.some((item) => !item.trim())) return "Enter a value or remove this filter.";
  if (fields.find((field) => field.key === filter.field)?.type === "date") {
    if (!values.every(validDate)) return "Enter a valid date in YYYY-MM-DD format.";
    if (range && values[0] > values[1]) return "The end date must be on or after the start date.";
  }
}
