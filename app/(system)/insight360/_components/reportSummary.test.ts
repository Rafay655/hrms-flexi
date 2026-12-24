import { expect, it } from "vitest";
import type { Insight360Field, Insight360Preview } from "@/types/insight360";
import { catalogueFilters, chartSummary, unavailableMetric } from "./reportSummary";

function preview(rows: Insight360Preview["rows"]): Insight360Preview {
  return {
    columns: Object.keys(rows[0] ?? {}), rows,
    meta: { current_page: 1, last_page: 2, total: 50, per_page: 25 },
    run: { uuid: "test", status: "complete", duration_ms: 1, data_as_of: "2026-01-01" },
  };
}

const field = (key: string): Insight360Field => ({
  key, label: key === "label" ? "Name" : key, type: "string", kind: "dimension",
  sensitivity: "internal", operators: ["eq"], aggregations: [], queryable: true,
});

it("keeps configured filter order and excludes internal, unavailable and restricted fields", () => {
  const fields = ["report_key", "row_key", "status", "notes", "label"].map(field);
  fields.push({ ...field("amount"), queryable: false });
  expect(catalogueFilters(fields, ["row_key", "label", "report_key", "status", "amount", "missing", "label"])
    .map((item) => item.key)).toEqual(["label", "status"]);
});

it("uses the field label and sums counts, excluding missing values", () => {
  const data = preview(["2", null, 0, 3].map((metric_value) => ({ label: "HR", metric_value, metric_unit: "employees" })));
  expect(chartSummary(data, [field("label")])).toMatchObject({
    title: "Total · Employees by name", included: 3, bars: [{ label: "HR", value: 5 }],
  });
});

it("averages scores within a group", () => {
  const data = preview([30, 80].map((metric_value) => ({ status: "Open", metric_value, metric_unit: "risk_score_0_100" })));
  expect(chartSummary(data, [])?.bars[0].value).toBe(55);
});

it("counts records when units or currencies differ", () => {
  const rows = ["USD", "PKR"].map((currency_code) => ({ status: "Paid", currency_code, net_amount: 300 }));
  expect(chartSummary(preview(rows), [])?.title).toBe("Records by status");
  expect(chartSummary(preview(rows.slice(1)), [])?.title).toContain("PKR");
  const mixed = ["days", "hours"].map((metric_unit) => ({ label: "Work", metric_unit, metric_value: 2 }));
  expect(chartSummary(preview(mixed), [])?.bars[0].value).toBe(2);
});

it("reports the group count before limiting the list and handles empty results", () => {
  const data = preview(Array.from({ length: 15 }, (_, i) => ({ label: String(i) })));
  const summary = chartSummary(data, []);
  expect(summary?.groups).toBe(15);
  expect(summary?.bars).toHaveLength(12);
  expect(chartSummary(preview([]), [])).toBeNull();
});

it("uses catalogue group names before provider metadata arrives", () => {
  const data = preview([{ label: "Central", metric_value: 3, metric_unit: "employees" }]);
  const key = "graphs_composition_of_employees_by_stations";
  expect(chartSummary(data, [], key)?.title).toBe("Total · Employees by station");
  const fields = [field("label")];
  expect(catalogueFilters(fields, ["label"], key)[0].label).toBe("Station");
  expect(fields[0].label).toBe("Name");
});

it("distinguishes event counts and signed headcount change", () => {
  const data = preview([{ period_label: "2026-11", metric_value: -3, metric_unit: "employees" }]);
  const summary = chartSummary(data, [], "graphs_employees_joining_vs_exit");
  expect(summary?.title).toContain("Net change in employees by period");
  expect(summary?.bars[0].value).toBe(-3);
  expect(chartSummary(data, [], "graphs_employee_promotion_graph")?.title).toContain("Promotions");
});

it("does not substitute joiners when retention is unavailable", () => {
  const data = preview([{ period_label: "2026-11", metric_value: null, metric_unit: "percent", joiners: 3 }]);
  expect(chartSummary(data, [], "hr_employees_retention")).toBeNull();
  expect(unavailableMetric(data, "hr_employees_retention")).toBe("Retention (%)");
});
