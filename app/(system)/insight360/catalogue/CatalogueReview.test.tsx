import userEvent from "@testing-library/user-event";
import { checkAccessibility } from "../checkAccessibility";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import Page from "./wave-4/page";

vi.mock("@/lib/api", () => ({ api: { get: vi.fn(), post: vi.fn() } }));

it("shows expired evidence without offering approval on either layout", async () => {
  const data = {
    summary: { total: 1, source_ready: 1, technically_passed: 1, sme_approved: 0 },
    permissions: { can_manage: true },
    reports: [{ key: "hr_notifications", name: "Notifications", readiness: "ready", technical_status: "passed",
      reconciliation: { status: "passed", is_current: false, data_as_of: "2026-12-20T08:00:00Z", review: null },
      signoff_status: "pending_sme", refresh_tier: "cached_15m", can_manage: true, can_signoff: true }],
  };
  vi.mocked(api.get).mockResolvedValue({ data: { data } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><Page /></QueryClientProvider>);
  expect(await screen.findAllByText("Refresh required")).toHaveLength(2);
  expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  expect(screen.getAllByRole("button", { name: "Check data" })).toHaveLength(2);
  fireEvent.click(screen.getByLabelText("Only reports awaiting my approval"));
  expect(screen.getByRole("status")).toHaveTextContent("No reports in this area are ready");
});

it("checks and approves an eligible Wave 4 report", async () => {
  const key = "payroll_payroll_matrix_report";
  const base = "/insight360/catalogue/wave-4/";
  const note = "Payroll totals reconciled";
  const data = {
    summary: { total: 1, source_ready: 1, technically_passed: 1, sme_approved: 0 },
    permissions: { can_manage: true },
    reports: [{ key, name: "Payroll matrix", readiness: "ready", technical_status: "passed",
      reconciliation: { status: "passed", reconciled_at: "2026-12-21T08:00:00Z", review: { uuid: "review-1", version: 2, source: { row_count: 3, metric_value: 0 }, report: { row_count: 3, metric_value: 0 } } },
      signoff_status: "pending_sme", refresh_tier: "nightly", can_manage: true, can_signoff: true }],
  };
  vi.mocked(api.get).mockResolvedValue({ data: { data } });
  vi.mocked(api.post).mockResolvedValue({ data: { data: {} } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><Page /></QueryClientProvider>);
  fireEvent.click((await screen.findAllByRole("button", { name: "Check data" }))[0]);
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(base + "refresh", { report_key: key }));
  fireEvent.click(screen.getByLabelText("Only reports awaiting my approval"));
  const keyboard = userEvent.setup();
  const open = screen.getAllByRole("button", { name: "Approve" })[0];
  open.focus();
  await keyboard.keyboard("{Enter}");
  await keyboard.tab();
  expect(document.activeElement).toHaveAttribute("aria-label", "Compare reconciliation totals");
  await keyboard.tab();
  expect(document.activeElement).toBe(screen.getByLabelText("Approval note"));
  await keyboard.tab();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
  await keyboard.keyboard("{Enter}");
  expect(document.activeElement).toBe(open);
  await keyboard.keyboard("{Enter}");
  expect(screen.getByRole("region", { name: "Compare reconciliation totals" })).toBeTruthy();
  expect(screen.getAllByRole("cell", { name: "0" })).toHaveLength(2);
  expect(document.activeElement).toHaveAttribute("aria-labelledby", "business-approval");
  await checkAccessibility();
  fireEvent.change(screen.getByLabelText("Approval note"), { target: { value: note } });
  fireEvent.click(screen.getByRole("button", { name: "Approve report" }));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(base + key + "/sign-off", { note, reconciliation_uuid: "review-1" }));
});