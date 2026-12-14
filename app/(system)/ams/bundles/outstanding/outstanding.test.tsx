import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Page from "./page";

vi.mock("@/store/hooks",()=>({useAppSelector:(fn:(s:unknown)=>unknown)=>fn({auth:{}})}));
vi.mock("next/navigation",()=>({useRouter:()=>({push:vi.fn()})}));
const svc = vi.hoisted(() => ({ getBundleApplications: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));

const app = (n: number) => ({ uuid: `p${n}`, status: "open", bundle_name_snapshot: `Kit ${n}`, employee: { uuid: `e${n}-uuid-long`, name: `Employee ${n}` }, items: [{ outstanding: 2 }, { outstanding: 1 }] });
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);

describe("Outstanding bundle fulfilments", () => {
  beforeEach(() => {
    (globalThis as unknown as {ResizeObserver:unknown}).ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
    Element.prototype.hasPointerCapture=()=>false;Element.prototype.setPointerCapture=()=>{};Element.prototype.releasePointerCapture=()=>{};Element.prototype.scrollIntoView=()=>{};
    vi.clearAllMocks();
    svc.getBundleApplications.mockResolvedValue({ data: [app(1), app(2)], meta: { total: 2, current_page: 1, last_page: 1, from: 1, to: 2 } });
  });

  it("lists who is waiting for what, with the total, serial numbers and outstanding count", async () => {
    wrap();
    await screen.findByText("Employee 1");
    expect(screen.getByText(/2 outstanding/)).toBeInTheDocument();
    expect(screen.getAllByTestId("serial-no").map((c) => c.textContent)).toEqual(["1", "2"]);
    expect(screen.getAllByText("3")).toHaveLength(2);
    expect(screen.getByText(/1–2 of 2/)).toBeInTheDocument();
    expect(svc.getBundleApplications).toHaveBeenCalledWith(expect.objectContaining({ status: "open,partially_fulfilled", page: 1, per_page: 15 }), expect.any(AbortSignal));
  });

  it("pages and changes page size", async () => {
    svc.getBundleApplications.mockResolvedValue({ data: [app(16)], meta: { total: 16, current_page: 2, last_page: 2, from: 16, to: 16 } });
    wrap();
    await screen.findByText("Employee 16");
    expect(screen.getByTestId("serial-no")).toHaveTextContent("16");
    await userEvent.click(screen.getByRole("combobox",{name:"Results per page"}));
    await userEvent.click(screen.getByRole("option",{name:"50"}));
    await waitFor(() => expect(svc.getBundleApplications).toHaveBeenLastCalledWith(expect.objectContaining({ per_page: 50, page: 1 }), expect.any(AbortSignal)));
  });

  it("explains how applications get here when nothing is waiting", async () => {
    svc.getBundleApplications.mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    wrap();
    expect(await screen.findByTestId("outstanding-empty")).toHaveTextContent("when HR completes onboarding for a designation that has a bundle");
  });

  it("says a load failed and retries it", async () => {
    svc.getBundleApplications.mockRejectedValueOnce({ response: { status: 500 } });
    wrap();
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await screen.findByText("Employee 1");
  });
});
