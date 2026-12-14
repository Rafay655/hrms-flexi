import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Dashboard from "./page";

const svc = vi.hoisted(() => ({ getDashboardSummary: vi.fn(), getDashboardAlerts: vi.fn(), getDashboardActivity: vi.fn() }));
const auth = vi.hoisted(() => ({ permissions: [] as string[] }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { permissions: auth.permissions } }) }));

const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Dashboard /></QueryClientProvider>);
const empty = { count: 0, items: [] };

beforeEach(() => {
  vi.clearAllMocks();
  auth.permissions = [];
  svc.getDashboardSummary.mockResolvedValue({ total_assets: 4, assigned: 1, available: 3, in_repair: 0, disposed: 0, total_asset_value: 4000, total_book_value: 3000, assets_excluded_from_book_value: 0,
    by_category: [{ name: "Laptops", count: 3 }, { name: "Phones", count: 1 }] });
  svc.getDashboardAlerts.mockResolvedValue({ warranty_expiring: empty, aging_outliers: empty, near_end_of_life: empty, handover_unacknowledged: empty,
    overdue_returns: { count: 2, items: [{ asset_uuid: "a1", asset_tag: "L-1", name: "Dell", category_name: null, metric: "Sara, 5 day(s) overdue" }] },
    license_expiring: { count: 1, items: [{ license_uuid: "l1", name: "Office 365", metric: "expires in 3 day(s)" }] } });
  svc.getDashboardActivity.mockResolvedValue([{ id: 2, label: "Asset assigned: L-1", by: "Hira", at: "2026-12-04T10:00:00+05:00" }, { id: 1, label: "Asset registered: L-1 Dell", by: null, at: null }]);
});

describe("AMS dashboard (R-B5)", () => {
  it("shows overdue returns and expiring licences with links", async () => {
    wrap();
    const overdue = await screen.findByTestId("overdue-returns-alert");
    expect(within(overdue).getByText("Dell")).toHaveAttribute("href", "/ams/assets/a1");
    expect(within(overdue).getByText(/5 day\(s\) overdue/)).toBeInTheDocument();
    const lic = screen.getByTestId("license-expiring-alert");
    expect(within(lic).getByText("Office 365")).toHaveAttribute("href", "/ams/licenses/l1");
  });

  it("hides the licence block when the API omits it (no licence permission)", async () => {
    svc.getDashboardAlerts.mockResolvedValue({ warranty_expiring: empty, aging_outliers: empty, near_end_of_life: empty, handover_unacknowledged: empty, overdue_returns: empty });
    wrap();
    await screen.findByTestId("overdue-returns-alert");
    expect(screen.queryByTestId("license-expiring-alert")).not.toBeInTheDocument();
  });

  it("shows the category breakdown and recent activity", async () => {
    wrap();
    const cats = await screen.findByTestId("category-breakdown");
    expect(await within(cats).findByText("Laptops")).toBeInTheDocument();
    expect(within(cats).getByText("3")).toBeInTheDocument();
    const act = await screen.findByTestId("recent-activity");
    expect(await within(act).findByText("Asset assigned: L-1")).toBeInTheDocument();
    expect(within(act).getByText(/Hira/)).toBeInTheDocument();
  });

  it("shows only the quick actions the user may perform", async () => {
    auth.permissions = ["ams.asset.manage", "ams.maintenance.manage"];
    wrap();
    const qa = await screen.findByTestId("quick-actions");
    expect(within(qa).getByText("Register asset")).toHaveAttribute("href", "/ams/assets?create=1");
    expect(within(qa).getByText("Log maintenance")).toHaveAttribute("href", "/ams/maintenance?create=1");
    expect(within(qa).queryByText("Assign asset")).not.toBeInTheDocument();
  });

  it("shows no quick-action strip without any manage permission and empty states without data", async () => {
    svc.getDashboardSummary.mockResolvedValue({ total_assets: 0, assigned: 0, available: 0, in_repair: 0, disposed: 0, total_asset_value: 0, total_book_value: 0, assets_excluded_from_book_value: 0, by_category: [] });
    svc.getDashboardActivity.mockResolvedValue([]);
    wrap();
    expect(await screen.findByText("No assets registered yet.")).toBeInTheDocument();
    expect(await screen.findByText("No activity yet.")).toBeInTheDocument();
    expect(screen.queryByTestId("quick-actions")).not.toBeInTheDocument();
  });
});

it("keeps excluded book value unavailable and explains truncated alerts", async () => {
 svc.getDashboardSummary.mockResolvedValue({total_assets:4,assigned:1,available:3,in_repair:0,disposed:0,total_asset_value:4000,total_book_value:null,assets_excluded_from_book_value:4,by_category:[]});
 svc.getDashboardAlerts.mockResolvedValue({warranty_expiring:empty,aging_outliers:empty,near_end_of_life:empty,overdue_returns:{count:12,items:[{asset_uuid:"a1",name:"Dell",metric:"5 days overdue"}]},handover_unacknowledged:empty});
 wrap();
 expect(await screen.findByText(/Book value is unavailable: all asset valuations were excluded/)).toBeInTheDocument();
 expect(await screen.findByText("Showing 1 of 12 matching items.")).toBeInTheDocument();
 expect(screen.getByText("Current Book Value (PKR)").closest("a")).toHaveTextContent("—");
});
