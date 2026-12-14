import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Aging from "./aging/page";
import Warranty from "./warranty-expiry/page";
import Utilization from "./utilization/page";
import Depreciation from "./depreciation-by-category/page";

const svc = vi.hoisted(() => ({
  getCategories: vi.fn(), getAgingReport: vi.fn(), getWarrantyExpiryReport: vi.fn(), getUtilizationReport: vi.fn(), getDepreciationByCategoryReport: vi.fn(), downloadReportCsv: vi.fn(),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("sonner", () => ({ toast }));

const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const aging = (n: number) => ({ asset_uuid: `a${n}`, asset_tag: `LAP-${n}`, name: `Laptop ${n}`, category_name: "Laptops", purchase_date: "2024-01-15", age_years: 2.9, pct_life_consumed: 80 });
const warranty = (n: number) => ({ asset_uuid: `a${n}`, asset_tag: `LAP-${n}`, name: `Laptop ${n}`, category_name: "Laptops", warranty_expiry: "2027-02-12", days_remaining: 70 });

const CASES: [string, () => React.ReactElement, keyof typeof svc][] = [
  ["Aging", () => <Aging />, "getAgingReport"],
  ["Warranty expiry", () => <Warranty />, "getWarrantyExpiryReport"],
  ["Utilization", () => <Utilization />, "getUtilizationReport"],
  ["Depreciation by category", () => <Depreciation />, "getDepreciationByCategoryReport"],
];

describe("Report load states", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    svc.getCategories.mockResolvedValue({ data: [] });
    svc.getAgingReport.mockResolvedValue({ rows: [aging(1), aging(2)], excluded_count: 0 });
    svc.getWarrantyExpiryReport.mockResolvedValue({ rows: [warranty(1), warranty(2), warranty(3)] });
    svc.getUtilizationReport.mockResolvedValue({ rows: [], totals: {} });
    svc.getDepreciationByCategoryReport.mockResolvedValue({ rows: [], totals: {} });
    svc.downloadReportCsv.mockResolvedValue(undefined);
  });

  it.each(CASES)("%s: a failed load says so and can be retried, instead of looking like an empty report", async (_n, ui, fn) => {
    svc[fn].mockRejectedValueOnce({ response: { status: 500 } });
    wrap(ui());
    expect(await screen.findByTestId("report-error")).toHaveTextContent("Could not load this report.");
    expect(screen.queryByTestId("report-empty")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(svc[fn]).toHaveBeenCalledTimes(2));
  });

  it.each(CASES)("%s: shows an explanatory empty state, not a bare 'No assets found'", async (_n, ui, fn) => {
    svc[fn].mockResolvedValue({ rows: [], totals: {}, excluded_count: 0 });
    wrap(ui());
    const empty = await screen.findByTestId("report-empty");
    expect(empty.textContent?.length).toBeGreaterThan(25);
    expect(empty).not.toHaveTextContent(/^No assets found\.$/);
  });

  it("Aging and Warranty number their rows and say how many assets are listed", async () => {
    wrap(<Aging />);
    await screen.findByText("LAP-1");
    expect(screen.getAllByTestId("serial-no").map((c) => c.textContent)).toEqual(["1", "2"]);
    expect(screen.getByText(/· 2 assets/)).toBeInTheDocument();
    expect(screen.getAllByText("15 Jan 2024")).toHaveLength(2);
  });

  it("Warranty lists three numbered rows with a total", async () => {
    wrap(<Warranty />);
    await screen.findByText("LAP-3");
    expect(screen.getAllByTestId("serial-no").map((c) => c.textContent)).toEqual(["1", "2", "3"]);
    expect(screen.getByText(/· 3 assets/)).toBeInTheDocument();
  });

  it("Depreciation shows plain money figures with PKR in the column headers", async () => {
    svc.getDepreciationByCategoryReport.mockResolvedValue({
      rows: [{ category_id: "c1", category_name: "Laptops", asset_count: 2, total_purchase_price: "180000", total_book_value: "156750", total_accumulated_depreciation: "23250", excluded_count: 0 }],
      totals: { asset_count: 2, total_purchase_price: "180000", total_book_value: "156750", total_accumulated_depreciation: "23250", excluded_count: 0 },
    });
    wrap(<Depreciation />);
    await screen.findByText("Laptops");
    expect(screen.getAllByText("180,000.00")).toHaveLength(2);
    expect(screen.getByText("Book Value (PKR)")).toBeInTheDocument();
  });

  it("the CSV button shows it is working and reports a failed export", async () => {
    let fail: (e: unknown) => void = () => {};
    svc.downloadReportCsv.mockReturnValue(new Promise((_r, rej) => { fail = rej; }));
    wrap(<Aging />);
    await screen.findByText("LAP-1");
    await userEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    expect(await screen.findByRole("button", { name: "Preparing…" })).toBeDisabled();
    fail(new Error("boom"));
    expect(await screen.findByRole("heading",{name:"Export failed"})).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button",{name:"Done"}));
    expect(await screen.findByRole("button", { name: "Download CSV" })).toBeEnabled();
  });
});
