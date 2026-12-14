import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Page from "./page";

const svc = vi.hoisted(() => ({ getAssets: vi.fn(), getCategories: vi.fn(), getVendors: vi.fn(), getPlacementOptions: vi.fn(), downloadAssetRegister: vi.fn(), downloadQrLabels: vi.fn(), bulkAssign: vi.fn() }));
const emp = vi.hoisted(() => ({ getAll: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("@/services/employee.service", () => ({ employeeService: emp }));
const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push }) }));
vi.mock("sonner", () => ({ toast }));
const auth = vi.hoisted(() => ({ permissions: ["ams.asset.view", "ams.asset.manage"] as string[] }));
vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (st: unknown) => unknown) => fn({ auth: { permissions: auth.permissions } }) }));

const asset = (n: number, status = "available") => ({ uuid: `u${n}`, asset_tag: `LAP-${n}`, name: `Laptop ${n}`, status, category: { name: "Laptops" }, serial_number: null, current_assignment: null });
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);

describe("Asset register bulk actions", () => {
  beforeEach(() => {
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    // Radix Select needs these in jsdom
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => {};
    Element.prototype.releasePointerCapture = () => {};
    Element.prototype.scrollIntoView = () => {};
    vi.clearAllMocks();
    window.history.replaceState({}, "", "/");   // the page keeps its filters in the URL; start every test clean
    auth.permissions = ["ams.asset.view", "ams.asset.manage", "ams.assignment.manage"];
    svc.getAssets.mockResolvedValue({ data: [asset(1), asset(2), asset(3, "in_repair")], meta: { total: 3, current_page: 1, last_page: 1 } });
    svc.getCategories.mockResolvedValue({ data: [{ uuid: "c1", name: "Laptops" }] });
    svc.getVendors.mockResolvedValue({ data: [{ uuid: "v1", name: "Dell" }] });
    svc.getPlacementOptions.mockResolvedValue({ branches: [{ uuid: "b-uuid-1", name: "Karachi" }], departments: [{ id: 7, name: "IT" }] });
    emp.getAll.mockResolvedValue([{ uuid: "e1", name: "Sara Khan", employee_code: "E001" }]);
    svc.downloadAssetRegister.mockResolvedValue(undefined);
    svc.downloadQrLabels.mockResolvedValue(undefined);
    svc.bulkAssign.mockResolvedValue([{}, {}]);
  });

  it("shows no selection bar until something is ticked, then counts the selection", async () => {
    wrap();
    await screen.findByText("LAP-1");
    expect(screen.queryByTestId("selection-bar")).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("Select LAP-1"));
    await userEvent.click(screen.getByLabelText("Select LAP-2"));
    expect(screen.getByTestId("selection-bar")).toHaveTextContent("2 selected");
  });

  it("select-all on the page ticks every row and can be undone", async () => {
    wrap();
    await screen.findByText("LAP-1");
    await userEvent.click(screen.getByLabelText("Select all on this page"));
    expect(screen.getByTestId("selection-bar")).toHaveTextContent("3 selected");
    await userEvent.click(screen.getByLabelText("Select all on this page"));
    expect(screen.queryByTestId("selection-bar")).not.toBeInTheDocument();
  });

  it("exports exactly the ticked assets and prints QR labels for them", async () => {
    wrap();
    await screen.findByText("LAP-1");
    await userEvent.click(screen.getByLabelText("Select LAP-2"));
    await userEvent.click(screen.getByRole("button", { name: /export selected \(excel\)/i }));
    await waitFor(() => expect(svc.downloadAssetRegister).toHaveBeenCalledWith("xlsx", { asset_ids: ["u2"] }));
    await userEvent.click(screen.getByRole("button", { name: /print qr codes/i }));
    await waitFor(() => expect(svc.downloadQrLabels).toHaveBeenCalledWith(["u2"]));
  });

  it("bulk assign sends every selected asset to the chosen employee in one call", async () => {
    wrap();
    await screen.findByText("LAP-1");
    await userEvent.click(screen.getByLabelText("Select LAP-1"));
    await userEvent.click(screen.getByLabelText("Select LAP-2"));
    await userEvent.click(screen.getByRole("button", { name: /^bulk assign$/i }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /assign all/i }));           // no employee yet: it says why instead of sitting dead
    expect(await within(dialog).findByText("Choose the employee who is receiving these assets.")).toBeInTheDocument();
    expect(svc.bulkAssign).not.toHaveBeenCalled();
    await userEvent.click(await within(dialog).findByRole("combobox", { name: /employee/i }));
    await userEvent.click(await screen.findByText(/Sara Khan/));
    await userEvent.click(within(dialog).getByRole("button", { name: /assign all/i }));
    await waitFor(() => expect(svc.bulkAssign).toHaveBeenCalledTimes(1));
    expect(svc.bulkAssign.mock.calls[0][0]).toMatchObject({ employee_uuid: "e1", asset_uuids: ["u1", "u2"], condition_at_issue: "good" });
    await waitFor(() => expect(screen.queryByTestId("selection-bar")).not.toBeInTheDocument());
  });

  it("blocks bulk assign and names the culprit when a selected asset is not available", async () => {
    wrap();
    await screen.findByText("LAP-3");
    await userEvent.click(screen.getByLabelText("Select LAP-1"));
    await userEvent.click(screen.getByLabelText("Select LAP-3"));
    await userEvent.click(screen.getByRole("button", { name: /^bulk assign$/i }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByTestId("bulk-unavailable-warning")).toHaveTextContent("LAP-3");
    await userEvent.click(within(dialog).getByRole("button", { name: /assign all/i }));
    expect(svc.bulkAssign).not.toHaveBeenCalled();
    expect(within(dialog).getByTestId("bulk-unavailable-warning")).toBeInTheDocument();   // still showing why
  });

  it("reports a failed list load instead of claiming there are no assets", async () => {
    svc.getAssets.mockRejectedValue({ response: { status: 500 } });
    wrap();
    expect(await screen.findByText(/could not load assets/i)).toBeInTheDocument();
    expect(screen.queryByText(/no assets found/i)).not.toBeInTheDocument();
  });

  it("filters by several categories at once", async () => {
    svc.getCategories.mockResolvedValue({ data: [{ uuid: "c1", name: "Laptops" }, { uuid: "c2", name: "Phones" }] });
    wrap();
    await screen.findByText("LAP-1");
    await userEvent.click(screen.getByRole("button", { name: /^Filter$/ }));
    await userEvent.click(screen.getByText("All categories"));
    await userEvent.click(await screen.findByLabelText("Laptops"));
    await userEvent.click(screen.getByLabelText("Phones"));
    await waitFor(() => expect(svc.getAssets).toHaveBeenLastCalledWith(expect.objectContaining({ category_ids: ["c1", "c2"], page: 1 }), expect.any(AbortSignal)));
    expect(screen.getByTestId("category-filter")).toHaveTextContent("2 categories");
  });

  it("shows each asset's location and offers location and department filters", async () => {
    svc.getAssets.mockResolvedValue({ data: [{ ...asset(1), location: { uuid: "b-uuid-1", name: "Karachi" } }], meta: { total: 1, current_page: 1, last_page: 1 } });
    wrap();
    expect(await screen.findByText("Karachi")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^Filter$/ }));
    expect(screen.getByLabelText("Location")).toBeInTheDocument();
    expect(screen.getByLabelText("Department")).toBeInTheDocument();
  });

  it("passes the new filters to the list call", async () => {
    wrap();
    await screen.findByText("LAP-1");
    if (!screen.queryByLabelText("Purchased from")) await userEvent.click(screen.getByRole("button", { name: /^Filter$/ }));
    await userEvent.type(screen.getByLabelText("Purchased from"), "2026-01-01");
    await waitFor(() => expect(svc.getAssets).toHaveBeenLastCalledWith(expect.objectContaining({ from: "2026-01-01", page: 1 }), expect.any(AbortSignal)));
  });

  it("numbers rows continuously across pages and shows the total", async () => {
    svc.getAssets.mockResolvedValue({ data: [asset(16), asset(17)], meta: { total: 32, current_page: 2, last_page: 3, from: 16, to: 17 } });
    wrap();
    await screen.findByText("LAP-16");
    expect(screen.getAllByTestId("serial-no").map((c) => c.textContent)).toEqual(["16", "17"]);
    expect(screen.getByText(/16–17 of 32/)).toBeInTheDocument();
  });

  it("changes the page size and goes back to page 1", async () => {
    wrap();
    await screen.findByText("LAP-1");
    await userEvent.click(screen.getByRole("combobox", { name: "Results per page" }));
    await userEvent.click(screen.getByRole("option", { name: "50" }));
    await waitFor(() => expect(svc.getAssets).toHaveBeenLastCalledWith(expect.objectContaining({ per_page: 50, page: 1 }), expect.any(AbortSignal)));
  });

  it("shows each active filter as a chip that can be removed alone, plus Clear all", async () => {
    wrap();
    await screen.findByText("LAP-1");
    expect(screen.queryByTestId("active-filters")).not.toBeInTheDocument();
    if (!screen.queryByLabelText("Purchased from")) await userEvent.click(screen.getByRole("button", { name: /^Filter$/ }));
    await userEvent.type(screen.getByLabelText("Purchased from"), "2026-01-01");
    await userEvent.type(screen.getByLabelText("Purchased to"), "2026-06-30");
    const chips = await screen.findByTestId("active-filters");
    expect(chips).toHaveTextContent("Purchased from 2026-01-01");
    await userEvent.click(within(chips).getByLabelText("Remove filter Purchased from 2026-01-01"));
    await waitFor(() => expect(svc.getAssets).toHaveBeenLastCalledWith(expect.not.objectContaining({ from: expect.anything() }), expect.any(AbortSignal)));
    expect(screen.getByTestId("active-filters")).toHaveTextContent("Purchased to 2026-06-30");
    await userEvent.click(within(screen.getByTestId("active-filters")).getByRole("button", { name: "Clear all" }));
    expect(screen.queryByTestId("active-filters")).not.toBeInTheDocument();
  });

  it("restores search, filters, page and page size from the URL, so coming back from an asset keeps them", async () => {
    window.history.replaceState({}, "", "/?q=dell&status=assigned&page=2&per=25");
    wrap();
    await screen.findByText("LAP-1");
    expect(svc.getAssets).toHaveBeenCalledWith(expect.objectContaining({ search: "dell", status: "assigned", page: 2, per_page: 25 }), expect.any(AbortSignal));
    expect(screen.getByTestId("active-filters")).toHaveTextContent("Status: Assigned");
    expect(screen.getByRole("combobox", { name: "Results per page" })).toHaveTextContent("25");
  });

  it("lands filtered when opened from the dashboard: category + on the register, shown as chips and used by the list and the export", async () => {
    svc.getCategories.mockResolvedValue({ data: [{ uuid: "c1", name: "Laptops" }] });
    window.history.replaceState({}, "", "/?cat=c1&onreg=1");
    wrap();
    await screen.findByText("LAP-1");
    expect(svc.getAssets).toHaveBeenCalledWith(expect.objectContaining({ category_ids: ["c1"], on_register: "1" }), expect.any(AbortSignal));
    const chips = screen.getByTestId("active-filters");
    expect(chips).toHaveTextContent("On the register (not disposed or lost)");
    await userEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    await waitFor(() => expect(svc.downloadAssetRegister).toHaveBeenCalledWith("csv", expect.objectContaining({ on_register: "1", category_ids: ["c1"] })));
    await userEvent.click(within(chips).getByLabelText("Remove filter On the register (not disposed or lost)"));
    await waitFor(() => expect(svc.getAssets).toHaveBeenLastCalledWith(expect.not.objectContaining({ on_register: expect.anything() }), expect.any(AbortSignal)));
  });

  it("a column header asks the server for that order: ascending, then descending, then the default, and the URL keeps it", async () => {
    wrap();
    await screen.findByText("LAP-1");
    expect(svc.getAssets.mock.calls.at(-1)![0]).not.toHaveProperty("sort");
    await userEvent.click(screen.getByRole("button", { name: "Sort by Name" }));
    await waitFor(() => expect(svc.getAssets.mock.calls.at(-1)![0]).toMatchObject({ sort: "name", page: 1 }));
    expect(window.location.search).toContain("sort=name");
    expect(screen.getByRole("button", { name: "Sort by Name, currently ascending" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Sort by Name, currently ascending/ }));
    await waitFor(() => expect(svc.getAssets.mock.calls.at(-1)![0]).toMatchObject({ sort: "-name" }));
    await userEvent.click(screen.getByRole("button", { name: /Sort by Name, currently descending/ }));
    await waitFor(() => expect(svc.getAssets.mock.calls.at(-1)![0]).not.toHaveProperty("sort"));
    expect(window.location.search).not.toContain("sort=");
  });

  it("opens already sorted from a link, and sorting goes back to page 1", async () => {
    window.history.replaceState(null, "", "/?sort=-tag&page=2");
    wrap();
    await screen.findByText("LAP-1");
    expect(svc.getAssets.mock.calls[0][0]).toMatchObject({ sort: "-tag", page: 2 });
    await userEvent.click(screen.getByRole("button", { name: "Sort by Serial #" }));
    await waitFor(() => expect(svc.getAssets.mock.calls.at(-1)![0]).toMatchObject({ sort: "serial", page: 1 }));
  });

  it("moves a stale page number back to the last real page instead of reporting no results", async () => {
    window.history.replaceState({}, "", "/?page=9");
    svc.getAssets.mockImplementation(async (p: { page: number }) => p.page > 2
      ? { data: [], meta: { total: 20, current_page: p.page, last_page: 2 } }
      : { data: [asset(16)], meta: { total: 20, current_page: p.page, last_page: 2 } });
    wrap();
    await screen.findByText("LAP-16");
    expect(svc.getAssets).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }), expect.any(AbortSignal));
  });

  it("says why the list is empty and offers the way out", async () => {
    svc.getAssets.mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    wrap();
    expect(await screen.findByTestId("register-empty")).toHaveTextContent("Register the first asset");
    if (!screen.queryByLabelText("Purchased from")) await userEvent.click(screen.getByRole("button", { name: /^Filter$/ }));
    await userEvent.type(screen.getByLabelText("Purchased from"), "2026-01-01");
    await waitFor(() => expect(screen.getByTestId("register-empty")).toHaveTextContent("No assets match these filters"));
  });

  it("a department head gets a read-only list: a banner, no export, import, registration, selection or row links (D-5)", async () => {
    auth.permissions = ["ams.department.view"];
    wrap();
    expect(await screen.findByText("LAP-1")).toBeInTheDocument();
    expect(screen.getByTestId("department-banner")).toHaveTextContent("department(s) you head");
    for (const name of ["Export CSV", "Export Excel", "Bulk import", "Register Asset"]) expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Select all on this page")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Select LAP-1")).not.toBeInTheDocument();
    await userEvent.click(screen.getByText("LAP-1"));
    expect(nav.push).not.toHaveBeenCalled();
  });

  it("someone with asset access keeps everything, even if they also hold the department permission", async () => {
    auth.permissions = ["ams.department.view", "ams.asset.view"];
    wrap();
    await screen.findByText("LAP-1");
    expect(screen.queryByTestId("department-banner")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeInTheDocument();
    expect(screen.getByLabelText("Select LAP-1")).toBeInTheDocument();
    // The whole row still opens the asset for a mouse user...
    await userEvent.click(screen.getByText("Laptop 1"));
    expect(nav.push).toHaveBeenCalledWith("/ams/assets/u1");
    // ...and the tag is a real link, so a keyboard or screen-reader user (or a new tab) can open it too.
    expect(screen.getByRole("link", { name: "LAP-1" })).toHaveAttribute("href", "/ams/assets/u1");
  });
});
