import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Page from "./page";

const svc = vi.hoisted(() => ({ getDisposalQueue: vi.fn(), approveDisposal: vi.fn(), rejectDisposal: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { permissions: ["ams.disposal.approve"] } }) }));

const d = (n: number) => ({ uuid: `d${n}`, status: "pending_approval", disposal_method: "sold", disposed_at: "2026-12-04", asset: { asset_tag: `LAP-${n}`, name: `Laptop ${n}` } });
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);

describe("Disposal approval queue", () => {
  beforeEach(() => {
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => {};
    Element.prototype.releasePointerCapture = () => {};
    Element.prototype.scrollIntoView = () => {};
    window.history.replaceState({},"","/");
    vi.clearAllMocks();
    svc.getDisposalQueue.mockResolvedValue({ data: [d(1)], meta: { total: 1, current_page: 1, last_page: 1, from: 1, to: 1 } });
  });

  it("requests a page and shows the total with a serial number", async () => {
    wrap();
    await screen.findByText(/LAP-1/);
    expect(svc.getDisposalQueue).toHaveBeenCalledWith(expect.objectContaining({ status: "pending_approval", page: 1, per_page: 15 }), expect.any(AbortSignal));
    expect(screen.getByTestId("serial-no")).toHaveTextContent("1");
    expect(screen.getByText(/1–1 of 1/)).toBeInTheDocument();
  });

  it("lets an approver reach requests past the first page", async () => {
    svc.getDisposalQueue.mockImplementation(async (p: { page: number }) => p.page === 2
      ? { data: [d(16)], meta: { total: 16, current_page: 2, last_page: 2, from: 16, to: 16 } }
      : { data: [d(1)], meta: { total: 16, current_page: 1, last_page: 2, from: 1, to: 1 } });
    wrap();
    await screen.findByText(/LAP-1 —/);
    await userEvent.click(screen.getByLabelText("Next page"));
    await screen.findByText(/LAP-16/);
    expect(screen.getByTestId("serial-no")).toHaveTextContent("16");
  });

  it("says plainly when nothing is waiting, and retries a failed load", async () => {
    svc.getDisposalQueue.mockResolvedValueOnce({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    wrap();
    expect(await screen.findByTestId("queue-empty")).toHaveTextContent("No disposal requests are waiting for approval.");
  });

  it("offers Try again when the queue fails to load", async () => {
    svc.getDisposalQueue.mockRejectedValueOnce({ response: { status: 500 } });
    wrap();
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByText(/LAP-1/)).toBeInTheDocument());
  });

  it("still explains a 403 as an approvers-only screen", async () => {
    svc.getDisposalQueue.mockRejectedValue({ response: { status: 403 } });
    wrap();
    expect(await screen.findByTestId("queue-error")).toHaveTextContent("for HR approvers");
  });
});

describe("Disposal queue: reject dialog", () => {
  beforeEach(() => {
    window.history.replaceState({},"","/");
    vi.clearAllMocks();
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    Element.prototype.hasPointerCapture = () => false; Element.prototype.setPointerCapture = () => {}; Element.prototype.releasePointerCapture = () => {}; Element.prototype.scrollIntoView = () => {};
    svc.getDisposalQueue.mockResolvedValue({ data: [d(1)], meta: { total: 1, current_page: 1, last_page: 1, from: 1, to: 1 } });
  });

  it("names the asset, requires a reason, then rejects that disposal", async () => {
    svc.rejectDisposal.mockResolvedValue({});
    wrap();
    await screen.findByText(/LAP-1/);
    await userEvent.click(screen.getByRole("button", { name: "Actions for LAP-1" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Reject" }));
    await screen.findByRole("dialog");
    await userEvent.click(screen.getAllByRole("button", { name: "Reject" }).at(-1)!);
    expect(await screen.findByText("Give the reason for rejecting this request.")).toBeInTheDocument();
    expect(svc.rejectDisposal).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText(/Reason for rejection/), "Still in use");
    await userEvent.click(screen.getAllByRole("button", { name: "Reject" }).at(-1)!);
    await waitFor(() => expect(svc.rejectDisposal).toHaveBeenCalledWith("d1", "Still in use"));
  });

  it("keeps the typed reason and shows the server complaint when rejecting fails", async () => {
    svc.rejectDisposal.mockRejectedValue({ response: { status: 422, data: { message: "invalid", errors: { rejection_reason: ["Too short."] } } } });
    wrap();
    await screen.findByText(/LAP-1/);
    await userEvent.click(screen.getByRole("button", { name: "Actions for LAP-1" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Reject" }));
    await userEvent.type(await screen.findByLabelText(/Reason for rejection/), "no");
    await userEvent.click(screen.getAllByRole("button", { name: "Reject" }).at(-1)!);
    expect(await screen.findByText("Too short.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Reason for rejection/)).toHaveValue("no");
  });
});

describe("Disposal approval confirmation",()=>{
 beforeEach(()=>{window.history.replaceState({},"","/");vi.clearAllMocks();svc.getDisposalQueue.mockResolvedValue({data:[d(1)],meta:{total:1,current_page:1,last_page:1}});});
 it("waits for confirmation before applying approval",async()=>{
  svc.approveDisposal.mockResolvedValue({});wrap();await screen.findByText(/LAP-1/);
  await userEvent.click(screen.getByRole("button",{name:"Actions for LAP-1"}));await userEvent.click(screen.getByRole("menuitem",{name:"Approve"}));
  const modal=await screen.findByRole("dialog");expect(svc.approveDisposal).not.toHaveBeenCalled();
  await userEvent.click(within(modal).getByRole("button",{name:"Approve disposal"}));
  await waitFor(()=>expect(svc.approveDisposal).toHaveBeenCalledWith("d1"));expect(await screen.findByRole("heading",{name:"Decision recorded"})).toBeInTheDocument();
 });
 it("keeps an approval failure in the confirmation dialog",async()=>{
  svc.approveDisposal.mockRejectedValue({response:{status:409,data:{message:"This request was already decided."}}});wrap();await screen.findByText(/LAP-1/);
  await userEvent.click(screen.getByRole("button",{name:"Actions for LAP-1"}));await userEvent.click(screen.getByRole("menuitem",{name:"Approve"}));
  const modal=await screen.findByRole("dialog");await userEvent.click(within(modal).getByRole("button",{name:"Approve disposal"}));
  expect(await within(modal).findByRole("alert")).toHaveTextContent("already decided");
 });
});
