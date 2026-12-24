import { describe, expect, it } from "vitest";
import type { Insight360Field } from "@/types/insight360";
import { filterError } from "./filterValidation";

const date: Insight360Field = {
  key: "joining_date", label: "Joining date", type: "date", kind: "dimension",
  sensitivity: "employee", operators: ["eq", "between", "in"], aggregations: [], queryable: true,
};
const check = (operator: string, value?: unknown) =>
  filterError({ field: date.key, operator, value }, [date]);

describe("report filter validation", () => {
  it.each(["not-a-date", "2026-02-29", "2026-04-31", "2024-2-29", "0000-01-01"])(
    "rejects %s", (value) => expect(check("eq", value)).toContain("YYYY-MM-DD"),
  );
  it("checks both bounds and permits a single day", () => {
    expect(check("between", "2026-01-01")).toContain("two");
    expect(check("between", "2026-12-31,2026-01-01")).toContain("end date");
    expect(check("between", "2024-02-29, 2024-02-29")).toBeUndefined();
    expect(check("between", ["2024-02-29", "2024-03-01"])).toBeUndefined();
  });
  it("validates every entry in a list", () => {
    expect(check("in", "2024-01-01,2024-09-31")).toContain("YYYY-MM-DD");
    expect(check("in", "2024-01-01,")).toContain("value");
    expect(check("in", Array(101).fill("2024-01-01"))).toContain("100");
  });
  it("allows valueless conditions and ordinary text", () => {
    expect(check("is_null")).toBeUndefined();
    expect(check("not_null")).toBeUndefined();
    expect(check("eq", " ")).toContain("value");
    expect(filterError({ field: "name", operator: "eq", value: "May" }, [])).toBeUndefined();
  });
});
