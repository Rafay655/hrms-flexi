import { expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Overview from "./page";

vi.mock("@/store/hooks", () => ({
  useAppSelector: (select: (state: unknown) => unknown) => select({ auth: { permissions: [] } }),
}));
vi.mock("../useExportHistory", () => ({ useExportHistory: () => ({ items: [] }) }));
vi.mock("@/services/insight360", () => {
  const report = { uuid: "one", name: "Employee List", category: "people", primary_provider: "peoplehub" };
  return {
    insight360Service: {
      definitions: async () => ({ meta: { total: 2 }, items: [report, { ...report, uuid: "two", name: "Leaves Planner" }] }),
      savedViews: async () => ({ items: [{ uuid: "view", name: "London team", report, created_at: "2026-12-01" }] }),
      schedules: async () => ({ items: [] }),
    },
  };
});

it("identifies each report in a screen reader link list and separates the saved table from its section", async () => {
  render(<QueryClientProvider client={new QueryClient()}><Overview /></QueryClientProvider>);
  const results = within(await screen.findByRole("region", { name: "Report search results" }));
  expect(results.getByRole("link", { name: "Open report Employee List" })).toHaveAttribute("href", "/insight360/definitions/one");
  expect(results.getByRole("link", { name: "Open report Leaves Planner" })).toHaveAttribute("href", "/insight360/definitions/two");
  const section = screen.getByRole("region", { name: "Continue Working" });
  const saved = within(section).getByRole("region", { name: "Saved reports" });
  expect(await within(saved).findByRole("link", { name: "Continue London team" })).toHaveAttribute("href", "/insight360/definitions/one");
});
