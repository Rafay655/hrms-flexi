import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Dashboard from "./page";

const svc = vi.hoisted(() => ({ getDashboardSummary: vi.fn(), getDashboardAlerts: vi.fn(), getDashboardActivity: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { permissions: [] } }) }));

const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Dashboard /></QueryClientProvider>);
const empty = { count: 0, items: [] };
const one = { count: 1, items: [{ asset_uuid: "a1", asset_tag: "L-1", name: "Dell", category_name: null, metric: "x" }] };

describe("Dashboard links to the records behind each number", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    svc.getDashboardSummary.mockResolvedValue({ total_assets: 4, assigned: 1, available: 3, in_repair: 0, disposed: 0, total_asset_value: 4000, total_book_value: 3000, assets_excluded_from_book_value: 0,
      by_category: [{ uuid: "cat-1", name: "Laptops", count: 3 }, { name: "Old shape without uuid", count: 1 }] });
    svc.getDashboardAlerts.mockResolvedValue({ warranty_expiring: one, aging_outliers: one, near_end_of_life: empty,
      handover_unacknowledged: { count: 1, items: [{ note_uuid: "n1", employee_name: "Sara", note_type: "issue", metric: "5 days" }] },
      overdue_returns: one, license_expiring: { count: 1, items: [{ license_uuid: "l1", name: "Office", metric: "soon" }] } });
    svc.getDashboardActivity.mockResolvedValue([]);
  });

  it("every stat tile is a link to its filtered list or report", async () => {
    wrap();
    await screen.findAllByTestId("stat-tile");
    const href = (label: string) => screen.getByText(label).closest("a")?.getAttribute("href");
    expect(href("Total Assets")).toBe("/ams/assets");
    expect(href("Assigned")).toBe("/ams/assets?status=assigned");
    expect(href("Available")).toBe("/ams/assets?status=available");
    expect(href("In Repair")).toBe("/ams/assets?status=in_repair");
    expect(href("Disposed")).toBe("/ams/assets?status=disposed");
    expect(href("Total Value (PKR)")).toBe("/ams/reports/depreciation-by-category");
    expect(href("Current Book Value (PKR)")).toBe("/ams/reports/depreciation-by-category");
  });

  it("category rows open the register on that category, on the register (matching the number shown)", async () => {
    wrap();
    const links = await screen.findAllByTestId("category-link");
    expect(links).toHaveLength(1);                       // the row without a uuid is plain text, not a dead link
    expect(links[0]).toHaveAttribute("href", "/ams/assets?cat=cat-1&onreg=1");
    expect(screen.getByText("Old shape without uuid").closest("a")).toBeNull();
  });

  it("each alert with something in it offers a link to the full filtered list", async () => {
    wrap();
    await screen.findByTestId("overdue-returns-alert");
    expect(screen.getByRole("link", { name: /View these assets/ })).toHaveAttribute("href", "/ams/assets?warranty=expiring");
    expect(screen.getByRole("link", { name: /View overdue assignments/ })).toHaveAttribute("href", "/ams/assignments?tab=overdue");
    expect(screen.getByRole("link", { name: /View pending notes/ })).toHaveAttribute("href", "/ams/handover-notes?status=pending");
    expect(screen.getByRole("link", { name: /View licences/ })).toHaveAttribute("href", "/ams/licenses");
    expect(screen.getAllByRole("link", { name: /Open aging report/ })).toHaveLength(1);   // only Aging Outliers has items; Near End-of-Life is empty
  });

  it("an alert with nothing in it offers no link", async () => {
    svc.getDashboardAlerts.mockResolvedValue({ warranty_expiring: empty, aging_outliers: empty, near_end_of_life: empty, handover_unacknowledged: empty, overdue_returns: empty });
    wrap();
    await screen.findByTestId("overdue-returns-alert");
    expect(within(screen.getByTestId("overdue-returns-alert")).queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /View/ })).not.toBeInTheDocument();
  });
});
