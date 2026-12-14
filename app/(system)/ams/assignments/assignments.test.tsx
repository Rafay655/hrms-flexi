import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Page from "./page";

vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { roles: [], permissions: ["ams.asset.view", "ams.asset.manage", "ams.assignment.manage", "ams.maintenance.manage", "ams.category.manage", "ams.disposal.initiate", "ams.handovernote.sign"] } }) }));
const svc = vi.hoisted(() => ({ getAssets:vi.fn().mockResolvedValue({data:[],meta:{total:0}}),getAssignments: vi.fn(), getBundles: vi.fn(), returnAssignment: vi.fn(), applyBundle: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("@/services/employee.service", () => ({ employeeService: { getAll: vi.fn().mockResolvedValue([]) } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const row = (n: number, returned = false) => ({ uuid: `a${n}`, asset: { asset_tag: `LAP-${n}`, name: `Laptop ${n}` }, assigned_date: "2026-12-04", assignment_type: "permanent", is_overdue: false, returned_date: returned ? "2026-12-05" : null });
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);

describe("Assignments list", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");   // the list now keeps its filters in the address: start every test clean
    vi.clearAllMocks();
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    Element.prototype.hasPointerCapture = () => false; Element.prototype.setPointerCapture = () => {}; Element.prototype.releasePointerCapture = () => {}; Element.prototype.scrollIntoView = () => {};
    svc.getBundles.mockResolvedValue({ data: [] });
    svc.getAssignments.mockResolvedValue({ data: [row(1), row(2)], meta: { total: 2, current_page: 1, last_page: 1, from: 1, to: 2 } });
  });

  it("asks the server for the first page and shows the total", async () => {
    wrap();
    await screen.findByText(/LAP-1/);
    expect(svc.getAssignments).toHaveBeenCalledWith(expect.objectContaining({ active_only: true, page: 1, per_page: 15 }), expect.any(AbortSignal));
    expect(screen.getByText(/1–2 of 2/)).toBeInTheDocument();
  });

  it("reaches rows past the first 15 by paging, and numbers them continuously", async () => {
    svc.getAssignments.mockImplementation(async (p: { page: number }) => p.page === 2
      ? { data: [row(16)], meta: { total: 16, current_page: 2, last_page: 2, from: 16, to: 16 } }
      : { data: [row(1)], meta: { total: 16, current_page: 1, last_page: 2, from: 1, to: 1 } });
    wrap();
    await screen.findByText(/LAP-1 —/);
    await userEvent.click(screen.getByLabelText("Next page"));
    await screen.findByText(/LAP-16/);
    expect(svc.getAssignments).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }), expect.any(AbortSignal));
    expect(screen.getAllByTestId("serial-no").map((c) => c.textContent)).toEqual(["16"]);
  });

  it("the Returned tab asks the server for returned rows instead of filtering one page in the browser", async () => {
    wrap();
    await screen.findByText(/LAP-1/);
    await userEvent.click(screen.getByRole("tab", { name: "Returned" }));
    await waitFor(() => expect(svc.getAssignments).toHaveBeenLastCalledWith(expect.objectContaining({ returned_only: true, page: 1 }), expect.any(AbortSignal)));
    expect(svc.getAssignments).toHaveBeenLastCalledWith(expect.not.objectContaining({ active_only: true }), expect.any(AbortSignal));
  });

  it("changing the page size goes back to page 1", async () => {
    wrap();
    await screen.findByText(/LAP-1/);
    await userEvent.click(screen.getByRole("combobox", { name: "Results per page" }));
    await userEvent.click(screen.getByRole("option", { name: "50" }));
    await waitFor(() => expect(svc.getAssignments).toHaveBeenLastCalledWith(expect.objectContaining({ per_page: 50, page: 1 }), expect.any(AbortSignal)));
  });

  it("opens assignment creation in a modal without leaving the listing",async()=>{
    wrap();await screen.findByText(/LAP-1/);await userEvent.click(screen.getByRole("button",{name:"Assign Asset"}));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();expect(screen.getByRole("button",{name:"Assign & Generate Handover Note"})).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button",{name:"Cancel"}));expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("offers the next step when nothing is assigned and a retry when loading fails", async () => {
    svc.getAssignments.mockResolvedValueOnce({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    wrap();
    expect(await screen.findByTestId("assignments-empty")).toHaveTextContent("Assign an asset");
  });

  it("says the load failed and can try again", async () => {
    svc.getAssignments.mockRejectedValueOnce({ response: { status: 500 } });
    wrap();
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await screen.findByText(/LAP-1/);
  });
});

describe("Assignments opened from a link", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    Element.prototype.hasPointerCapture = () => false; Element.prototype.setPointerCapture = () => {}; Element.prototype.releasePointerCapture = () => {}; Element.prototype.scrollIntoView = () => {};
    svc.getBundles.mockResolvedValue({ data: [] });
    svc.getAssignments.mockResolvedValue({ data: [row(1)], meta: { total: 1, current_page: 1, last_page: 1, from: 1, to: 1 } });
  });

  it("opens on the Overdue tab for ?tab=overdue, and ignores a tab it does not know", async () => {
    window.history.replaceState({}, "", "/?tab=overdue");
    wrap();
    await screen.findByText(/LAP-1/);
    expect(svc.getAssignments).toHaveBeenCalledWith(expect.objectContaining({ overdue_only: true }), expect.any(AbortSignal));
    expect(svc.getAssignments).not.toHaveBeenCalledWith(expect.objectContaining({ active_only: true }), expect.any(AbortSignal));
  });

  it("falls back to Active for an unknown tab", async () => {
    window.history.replaceState({}, "", "/?tab=nonsense");
    wrap();
    await screen.findByText(/LAP-1/);
    expect(svc.getAssignments).toHaveBeenCalledWith(expect.objectContaining({ active_only: true }), expect.any(AbortSignal));
    window.history.replaceState({}, "", "/");
  });
});

describe("Assignments: record return dialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    Element.prototype.hasPointerCapture = () => false; Element.prototype.setPointerCapture = () => {}; Element.prototype.releasePointerCapture = () => {}; Element.prototype.scrollIntoView = () => {};
    svc.getBundles.mockResolvedValue({ data: [] });
    svc.getAssignments.mockResolvedValue({ data: [row(1)], meta: { total: 1, current_page: 1, last_page: 1, from: 1, to: 1 } });
  });

  it("names the asset, records the return for that assignment and closes", async () => {
    svc.returnAssignment.mockResolvedValue({ maintenance_opened: false });
    wrap();
    await screen.findByText(/LAP-1/);
    await userEvent.click(screen.getByRole("button", { name: "Actions for LAP-1" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Record Return" }));
    expect(await screen.findByText("LAP-1 — Laptop 1", { selector: "p" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Confirm Return" }));
    await waitFor(() => expect(svc.returnAssignment).toHaveBeenCalledWith("a1", { condition_at_return: "good" }));
    expect(await screen.findByRole("heading", { name: "Changes saved" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("keeps the dialog open and shows the server message when the return fails", async () => {
    svc.returnAssignment.mockRejectedValue({ response: { status: 422, data: { message: "This asset was already returned." } } });
    wrap();
    await screen.findByText(/LAP-1/);
    await userEvent.click(screen.getByRole("button", { name: "Actions for LAP-1" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Record Return" }));
    await userEvent.click(await screen.findByRole("button", { name: "Confirm Return" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This asset was already returned.");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
