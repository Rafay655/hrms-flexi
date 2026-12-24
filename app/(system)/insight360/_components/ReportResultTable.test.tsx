import { checkAccessibility } from "../checkAccessibility";
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { Insight360Preview } from "@/types/insight360";
import { ReportResultTable } from "./ReportResultTable";

const note = "A long explanation of the recorded attendance rate. ".repeat(5);
const preview: Insight360Preview = {
  run: { uuid: "test", status: "complete", duration_ms: 10, data_as_of: "2026-01-01" },
  columns: ["employee_code", "note"],
  rows: [{ employee_code: "E001", note }],
  meta: { current_page: 1, last_page: 1, per_page: 25, total: 1 },
};

function Table() {
  const [hidden, setHidden] = useState<string[]>([]);
  return <ReportResultTable preview={preview} hidden={hidden} onHiddenChange={setHidden} onPage={vi.fn()} />;
}

it("keeps a visible column and restores the full text after showing hidden columns", async () => {
  const original = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  try {
    render(<Table />);
    fireEvent.click(screen.getByText(/^Columns/));
    fireEvent.click(screen.getByRole("checkbox", { name: "Note" }));
    expect(screen.getByRole("checkbox", { name: "Employee Code" })).toBeDisabled();
    expect(screen.getAllByRole("columnheader")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Show all" }));
    expect(screen.getAllByRole("columnheader")).toHaveLength(2);
    const summary = screen.getByText(/^A long explanation/, { selector: "summary" });
    expect(summary.closest("details")).not.toHaveAttribute("open");
    fireEvent.click(summary);
    expect(summary.closest("details")).toHaveAttribute("open");
    expect(screen.getByText(note.trim())).toBeVisible();
    await checkAccessibility();
  } finally {
    globalThis.ResizeObserver = original;
  }
});
