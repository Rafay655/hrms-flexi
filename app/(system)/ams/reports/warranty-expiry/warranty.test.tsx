import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Page from "./page";

const svc = vi.hoisted(() => ({ getCategories: vi.fn(), getWarrantyExpiryReport: vi.fn(), downloadReportCsv: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));

const row = { asset_uuid: "a1", asset_tag: "LAP-1", name: "Dell", category_name: "Laptops", warranty_expiry: "2027-01-10", days_remaining: 20 };
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);

beforeEach(() => {
  vi.clearAllMocks();
  svc.getCategories.mockResolvedValue({ data: [] });
  svc.getWarrantyExpiryReport.mockResolvedValue({ rows: [row], excluded_count: 0 });
});

describe("Warranty tracker days-ahead filter (R-B9)", () => {
  it("loads every warranty first, then narrows the report and the CSV to the chosen window", async () => {
    wrap();
    expect(await screen.findByText("Dell")).toBeInTheDocument();
    expect(svc.getWarrantyExpiryReport).toHaveBeenLastCalledWith(undefined, undefined);

    await userEvent.click(screen.getByRole("button",{name:"Filter"}));
    await userEvent.selectOptions(screen.getByLabelText("Expiring within"), "60");
    await waitFor(() => expect(svc.getWarrantyExpiryReport).toHaveBeenLastCalledWith(undefined, 60));
    expect(screen.getByText(/expiring in the next 60 days/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Download CSV/ }));
    expect(svc.downloadReportCsv).toHaveBeenCalledWith("warranty-expiry", undefined, 60);
  });

  it("says nothing expires in the window instead of claiming no warranties exist", async () => {
    svc.getWarrantyExpiryReport.mockResolvedValue({ rows: [], excluded_count: 0 });
    wrap();
    await userEvent.click(await screen.findByRole("button",{name:"Filter"}));
    await userEvent.selectOptions(await screen.findByLabelText("Expiring within"), "30");
    expect(await screen.findByText("No warranties expire in the next 30 days.")).toBeInTheDocument();
  });
});
