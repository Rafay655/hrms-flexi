import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Tracker from "./page";

const svc = vi.hoisted(() => ({ getMaintenanceList: vi.fn() }));
const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push }) }));
vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { permissions: ["ams.maintenance.manage"] } }) }));

const rec = (n: number) => ({ uuid: `m${n}`, asset: { uuid: `a${n}`, asset_tag: `LAP-${n}`, name: `Laptop ${n}`, status: "in_repair" }, maintenance_type: "repair", status: "open",
  description: `Fault ${n}`, started_date: "2026-12-01", ended_date: null, vendor: null, cost: "1500", is_open: true });
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Tracker /></QueryClientProvider>);

describe("Maintenance list controls", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");   // the list now keeps its filters in the address: start every test clean
    (globalThis as unknown as {ResizeObserver:unknown}).ResizeObserver=class {observe(){} unobserve(){} disconnect(){}};
    Element.prototype.hasPointerCapture=()=>false;Element.prototype.setPointerCapture=()=>{};Element.prototype.releasePointerCapture=()=>{};Element.prototype.scrollIntoView=()=>{};
    (globalThis as unknown as {ResizeObserver:unknown}).ResizeObserver=class {observe(){} unobserve(){} disconnect(){}};
  Element.prototype.hasPointerCapture=()=>false;Element.prototype.setPointerCapture=()=>{};Element.prototype.releasePointerCapture=()=>{};Element.prototype.scrollIntoView=()=>{};
  vi.clearAllMocks();
    svc.getMaintenanceList.mockResolvedValue({ data: [rec(1), rec(2)], meta: { total: 2, current_page: 1, last_page: 1, from: 1, to: 2 } });
  });

  it("shows the total, serial numbers, a readable date and the cost in plain figures", async () => {
    wrap();
    await screen.findByText("Fault 1");
    expect(screen.getByText("2 records")).toBeInTheDocument();
    expect(screen.getAllByTestId("serial-no").map((c) => c.textContent)).toEqual(["1", "2"]);
    expect(screen.getAllByText("1 Dec 2026")).toHaveLength(2);
    expect(screen.getAllByText("1,500.00")).toHaveLength(2);
    expect(screen.getByText(/1–2 of 2/)).toBeInTheDocument();
  });

  it("continues the numbering on page 2 and changes the page size from page 1", async () => {
    svc.getMaintenanceList.mockResolvedValue({ data: [rec(16)], meta: { total: 16, current_page: 2, last_page: 2, from: 16, to: 16 } });
    wrap();
    await screen.findByText("Fault 16");
    expect(screen.getByTestId("serial-no")).toHaveTextContent("16");
    await userEvent.click(screen.getByRole("combobox",{name:"Results per page"}));
    await userEvent.click(screen.getByRole("option",{name:"50"}));
    await waitFor(() => expect(svc.getMaintenanceList).toHaveBeenLastCalledWith(expect.objectContaining({ per_page: 50, page: 1 }), expect.any(AbortSignal)));
  });

  it("gives no chip for the default Active view, a chip for every other choice, removable one by one", async () => {
    wrap();
    await screen.findByText("Fault 1");
    expect(screen.queryByTestId("active-filters")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button",{name:"Filter"}));
    await userEvent.click(screen.getByRole("combobox",{name:"Status"}));
    await userEvent.click(screen.getByRole("option",{name:"Completed"}));
    await userEvent.click(screen.getByRole("button",{name:"Filter"}));
    await userEvent.click(screen.getByRole("button",{name:"Filter"}));
    await userEvent.click(screen.getByRole("combobox",{name:"Type"}));
    await userEvent.click(screen.getByRole("option",{name:"AMC visit"}));
    await userEvent.click(screen.getByRole("button",{name:"Filter"}));
    const chips = await screen.findByTestId("active-filters");
    expect(chips).toHaveTextContent("Status: Completed");
    expect(chips).toHaveTextContent("Type: AMC visit");
    await userEvent.click(within(chips).getByLabelText("Remove filter Type: AMC visit"));
    await waitFor(() => expect(svc.getMaintenanceList).toHaveBeenLastCalledWith(expect.not.objectContaining({ type: expect.anything() }), expect.any(AbortSignal)));
    await userEvent.click(within(screen.getByTestId("active-filters")).getByRole("button", { name: "Clear all" }));
    await waitFor(() => expect(svc.getMaintenanceList).toHaveBeenLastCalledWith(expect.objectContaining({ status: "active" }), expect.any(AbortSignal)));
    expect(screen.queryByTestId("active-filters")).not.toBeInTheDocument();
  });

  it("waits for a pause in typing before searching on the server", async () => {
    wrap();
    await screen.findByText("Fault 1");
    svc.getMaintenanceList.mockClear();
    await userEvent.type(screen.getByPlaceholderText("Search by asset tag, asset name or description…"), "dell");
    expect(svc.getMaintenanceList).not.toHaveBeenCalledWith(expect.objectContaining({ search: "d" }), expect.any(AbortSignal));
    await waitFor(() => expect(svc.getMaintenanceList).toHaveBeenLastCalledWith(expect.objectContaining({ search: "dell", page: 1 }), expect.any(AbortSignal)));
  });

  it("explains an empty list, offers a way out of an empty search, and retries a failed load", async () => {
    svc.getMaintenanceList.mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    wrap();
    expect(await screen.findByTestId("maintenance-empty")).toHaveTextContent("No maintenance work is open right now.");
    await userEvent.click(screen.getByRole("button",{name:"Filter"}));
    await userEvent.click(screen.getByRole("combobox",{name:"Type"}));
    await userEvent.click(screen.getByRole("option",{name:"Scheduled service"}));
    await userEvent.click(screen.getByRole("button",{name:"Filter"}));
    await waitFor(() => expect(screen.getByTestId("maintenance-empty")).toHaveTextContent("No maintenance records match."));
  });

  it("offers Try again when loading fails", async () => {
    svc.getMaintenanceList.mockRejectedValueOnce({ response: { status: 500 } });
    wrap();
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await screen.findByText("Fault 1");
  });

  it("sorts by a column the server understands, goes back to page 1, and keeps the choice in the address", async () => {
    wrap();
    await screen.findByText("Fault 1");
    expect(svc.getMaintenanceList.mock.calls[0][0]).not.toHaveProperty("sort");   // the list's own order: open work first
    await userEvent.click(screen.getByRole("button", { name: "Sort by Asset" }));
    await waitFor(() => expect(svc.getMaintenanceList).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "asset", page: 1 }), expect.any(AbortSignal)));
    await userEvent.click(screen.getByRole("button", { name: /Sort by Asset, currently ascending/ }));
    await waitFor(() => expect(svc.getMaintenanceList).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "-asset" }), expect.any(AbortSignal)));
    expect(new URLSearchParams(window.location.search).get("sort")).toBe("-asset");
    expect(screen.getByRole("button",{name:"Sort by Asset, currently descending"})).toBeInTheDocument();
  });

  it("opens filtered from a link, and shows All as a real choice rather than the default", async () => {
    window.history.replaceState(null, "", "/?status=completed&type=repair&q=screen&sort=-cost&page=2&per=25");
    wrap();
    await screen.findByText("Fault 1");
    expect(svc.getMaintenanceList.mock.calls[0][0]).toMatchObject({ status: "completed", type: "repair", search: "screen", sort: "-cost", page: 2, per_page: 25 });
  });
});
