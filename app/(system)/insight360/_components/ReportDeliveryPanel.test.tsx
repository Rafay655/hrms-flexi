import { checkAccessibility } from "../checkAccessibility";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { ReportDeliveryPanel } from "./ReportDeliveryPanel";
import { baseFilters, interactiveFilters } from "./workspace/params";

vi.mock("@/lib/api", () => ({ api: { get: vi.fn(), post: vi.fn() } }));

it.each([["Excel", "xlsx"], ["CSV", "csv"], ["PDF", "pdf"]])(
  "includes the table drill-down when exporting %s",
  async (label, format) => {
    vi.mocked(api.post).mockReset().mockResolvedValue({ data: { data: {} } });
    const applied = { from: "2026-11-01", to: "2026-11-30", department: "", statuses: ["present"], group: "none" as const, search: "" };
    const filters = interactiveFilters(applied, { day: "2026-11-03", group: null }, undefined);
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <ReportDeliveryPanel canExport reportUuid="attendance" filters={baseFilters(applied)} exportFilters={filters} />
      </QueryClientProvider>,
    );

    await checkAccessibility();
    fireEvent.click(screen.getByRole("button", { name: label }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      "/insight360/definitions/attendance/exports",
      { format, filters: [
        { field: "attendance_date", operator: "between", value: ["2026-11-01", "2026-11-30"] },
        { field: "status", operator: "in", value: ["present"] },
        { field: "attendance_date", operator: "eq", value: "2026-11-03" },
      ] },
    ));
  },
);

it("keeps saved views available without offering downloads or scheduling for view-only reports", async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ReportDeliveryPanel canExport={false} reportUuid="restricted" filters={[]} />
    </QueryClientProvider>,
  );
  expect(screen.getByText(/View only/)).toBeVisible();
  expect(screen.queryByRole("button", { name: /Excel|PDF|CSV/ })).toBeNull();
  expect(screen.queryByRole("link", { name: "Schedule" })).toBeNull();
  expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  await checkAccessibility();
});
