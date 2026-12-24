import { checkAccessibility } from "../checkAccessibility";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { formatWidgetValue } from "../_components/DashboardWidgetCard";
import type { Insight360WidgetData } from "@/types/insight360";
import Dashboard from "./page";
import { DemoReports } from "../_components/DemoReports";

vi.mock("@/lib/api", () => ({ api: { get: vi.fn() } }));
vi.mock("@/store/hooks", () => ({
  useAppSelector: (selector: (s: unknown) => unknown) => selector({ auth: { permissions: [], company: { name: "QA" } } }),
}));

const empty = { layout: { items: [] }, widgets: [], scope: { mode: "company" } };

function show(view = <Dashboard />) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}>{view}</QueryClientProvider>);
}

it("distinguishes an unassigned dashboard from zero operational counts", async () => {
  vi.mocked(api.get).mockResolvedValueOnce({ data: { data: empty } }).mockResolvedValue({ data: { data: [] } });
  show();
  expect(await screen.findByText(/No widgets are assigned/)).toBeTruthy();
  expect(screen.queryByText("Attendance exceptions")).toBeNull();
  expect(screen.queryByText("Dashboard coverage")).toBeNull();
});

it("offers retry and reports unavailable widgets separately", async () => {
  vi.mocked(api.get).mockRejectedValueOnce({ response: { status: 503 } })
    .mockResolvedValueOnce({ data: { data: { ...empty, layout: { items: [{ widget_key: "headcount_total", is_visible: true, order: 0 }] }, unavailable_widgets: ["headcount_total"] } } })
    .mockResolvedValue({ data: { data: [] } });
  show();
  expect(await screen.findByText(/HTTP 503/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByText(/Could not load Active Workforce/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Refresh data" })).toHaveAttribute("aria-label", "Refresh data");
  await checkAccessibility();
});

it("labels and switches synthetic previews without mixing rows", async () => {
  const data = ["Memos", "Polls"].map(name => ({ key: name, name, category: "Employee", dependency: "Source pending", rows: [{ Example: name + " sample" }] }));
  vi.mocked(api.get).mockResolvedValue({ data: { data } });
  show(<DemoReports />);
  fireEvent.click(screen.getByText(/Synthetic previews/));
  expect(await screen.findByText("Memos sample")).toBeTruthy();
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Polls" } });
  expect(screen.getByText("Polls sample")).toBeTruthy();
  expect(screen.queryByText("Memos sample")).toBeNull();
});

it("carries rounded minutes into the next hour", () => {
  const widget = { display_config: { format: "minutes" } } as Insight360WidgetData;
  expect(formatWidgetValue(479.8, widget)).toBe("8h 0m");
});
