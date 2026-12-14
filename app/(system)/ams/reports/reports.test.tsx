import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Hub from "./page";
import ReportPage from "./[slug]/page";
import { cleanParams, REGISTER_REPORTS } from "@/lib/ams-reports";

const svc = vi.hoisted(() => ({ getRegisterReport: vi.fn(), downloadRegisterReport: vi.fn(), getCategories: vi.fn(), getVendors: vi.fn(), getPlacementOptions: vi.fn() }));
const meta = vi.hoisted(() => ({ designations: vi.fn() }));
vi.mock("@/services/designation.service", () => ({ designationService: { getAll: meta.designations } }));
const nav = vi.hoisted(() => ({ slug: "movement" }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("next/navigation", () => ({ useParams: () => ({ slug: nav.slug }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const result = (over = {}) => ({ title: "Asset Movement Log", columns: { date: "Date", type: "Type" }, rows: [{ date: "2026-03-01", type: "issue" }], totals: null, total_rows: 1, preview_truncated: false, truncated: false, ...over });

describe("AMS reports hub", () => {
  it("lists the ten Bible reports plus the four existing report pages", () => {
    wrap(<Hub />);
    expect(REGISTER_REPORTS).toHaveLength(10);
    expect(screen.getAllByTestId(/^report-card-/)).toHaveLength(14);
  });
});

describe("AMS report page", () => {
  beforeEach(() => { (globalThis as unknown as {ResizeObserver:unknown}).ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};Element.prototype.hasPointerCapture=()=>false;Element.prototype.setPointerCapture=()=>{};Element.prototype.releasePointerCapture=()=>{};Element.prototype.scrollIntoView=()=>{}; vi.clearAllMocks(); nav.slug = "movement"; svc.getRegisterReport.mockResolvedValue(result()); });

  it("shows rows and a row count", async () => {
    wrap(<ReportPage />);
    expect(await screen.findByText("issue")).toBeInTheDocument();
    expect(screen.getByTestId("report-summary")).toHaveTextContent("1 row");
  });

  it("applies only the filters the user filled and downloads with those same filters", async () => {
    wrap(<ReportPage />);
    await screen.findByText("issue");
    await userEvent.click(screen.getByRole("button",{name:"Filter"}));
    await userEvent.type(screen.getByLabelText("From"), "2026-01-01");
    await userEvent.click(screen.getByRole("button", { name: /apply filters/i }));
    await waitFor(() => expect(svc.getRegisterReport).toHaveBeenLastCalledWith("movement", { from: "2026-01-01" }));
    await userEvent.click(screen.getByTestId("download-xlsx"));
    await waitFor(() => expect(svc.downloadRegisterReport).toHaveBeenCalledWith("movement", "xlsx", { from: "2026-01-01" }));
  });

  it("renders a totals row and explains a capped preview and an over-limit report", async () => {
    svc.getRegisterReport.mockResolvedValue(result({ totals: { type: "5" }, total_rows: 900, preview_truncated: true, truncated: true }));
    wrap(<ReportPage />);
    expect(await screen.findByTestId("report-totals")).toHaveTextContent("TOTAL");
    expect(screen.getByTestId("report-summary")).toHaveTextContent("downloads contain every row");
    expect(screen.getByText(/larger than the export limit/i)).toBeInTheDocument();
  });

  it("says so when no rows match instead of showing a blank table", async () => {
    svc.getRegisterReport.mockResolvedValue(result({ rows: [], total_rows: 0 }));
    wrap(<ReportPage />);
    expect(await screen.findByText(/no rows match/i)).toBeInTheDocument();
  });

  it("shows the server's reason when the report fails", async () => {
    svc.getRegisterReport.mockRejectedValue({ response: { data: { message: "You are not authorized to view AMS reports." } } });
    wrap(<ReportPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("not authorized");
  });

  it("offers category and vendor pickers by name and sends the chosen uuid", async () => {
    nav.slug = "maintenance-cost";
    svc.getCategories.mockResolvedValue({ data: [{ uuid: "c-1", name: "Laptops" }] });
    svc.getVendors.mockResolvedValue({ data: [{ uuid: "v-1", name: "Dell" }] });
    wrap(<ReportPage />);
    await screen.findByText("issue");
    await userEvent.click(screen.getByRole("button",{name:"Filter"}));
    await userEvent.click(screen.getByRole("combobox",{name:"Category"}));
    await userEvent.click(await screen.findByRole("option",{name:"Laptops"}));
    await userEvent.click(screen.getByRole("combobox",{name:"Vendor"}));
    await userEvent.click(await screen.findByRole("option",{name:"Dell"}));
    await userEvent.type(screen.getByLabelText("Asset tag"), "LAP-1");
    await userEvent.click(screen.getByRole("button", { name: /apply filters/i }));
    await waitFor(() => expect(svc.getRegisterReport).toHaveBeenLastCalledWith("maintenance-cost", { category_id: "c-1", vendor_id: "v-1", asset_tag: "LAP-1" }));
  });

  it("employee reports offer department, designation and branch pickers", async () => {
    nav.slug = "employee-assets";
    svc.getPlacementOptions.mockResolvedValue({ branches: [{ uuid: "b-uuid", name: "Karachi" }], departments: [{ id: 7, name: "IT" }] });
    meta.designations.mockResolvedValue({ data: [{ id: 3, title: "Engineer" }] });
    wrap(<ReportPage />);
    await screen.findByText("issue");
    await userEvent.click(screen.getByRole("button",{name:"Filter"}));
    await userEvent.click(screen.getByRole("combobox",{name:"Employee department"}));
    await userEvent.click(await screen.findByRole("option",{name:"IT"}));
    await userEvent.click(screen.getByRole("combobox",{name:"Employee designation"}));
    await userEvent.click(await screen.findByRole("option",{name:"Engineer"}));
    await userEvent.click(screen.getByRole("combobox",{name:"Employee branch"}));
    await userEvent.click(await screen.findByRole("option",{name:"Karachi"}));
    await userEvent.click(screen.getByRole("button", { name: /apply filters/i }));
    await waitFor(() => expect(svc.getRegisterReport).toHaveBeenLastCalledWith("employee-assets", { department_id: "7", designation_id: "3", branch_uuid: "b-uuid" }));
  });

  it("handles an unknown report slug without calling the API", () => {
    nav.slug = "nope";
    wrap(<ReportPage />);
    expect(screen.getByText(/unknown report/i)).toBeInTheDocument();
    expect(svc.getRegisterReport).not.toHaveBeenCalled();
  });
});

describe("cleanParams", () => {
  it("drops blank values", () => {
    expect(cleanParams({ a: "x", b: "", c: "  " })).toEqual({ a: "x" });
  });
});
