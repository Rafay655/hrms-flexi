import Link from "next/link";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {MaintenanceCreateForm} from "@/components/ams/MaintenanceCreateForm";
const NewForm=()=> <MaintenanceCreateForm preset={nav.asset||undefined}/>;

vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { roles: [], permissions: ["ams.asset.view", "ams.asset.manage", "ams.assignment.manage", "ams.maintenance.manage", "ams.category.manage", "ams.disposal.initiate", "ams.handovernote.sign"] } }) }));
const svc = vi.hoisted(() => ({ logMaintenance: vi.fn(), getAssets: vi.fn(), getVendors: vi.fn() }));
const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), asset: "" as string }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push, replace: nav.replace }), useSearchParams: () => ({ get: (k: string) => (k === "asset" ? nav.asset || null : null) }) }));
vi.mock("sonner", () => ({ toast }));

const asset = (n: number) => ({ uuid: `a${n}`, asset_tag: `LAP-${n}`, name: `Laptop ${n}`, status: "available" });
const wrap = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <Link href="/ams/maintenance">Back to list</Link>
    <NewForm />
  </QueryClientProvider>,
);

describe("Log maintenance form", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    nav.asset = "";
    svc.getVendors.mockResolvedValue({ data: [{ uuid: "v1", name: "FixCo" }] });
    svc.getAssets.mockResolvedValue({ data: [asset(1), asset(2)], meta: { total: 2, current_page: 1, last_page: 1 } });
    svc.logMaintenance.mockResolvedValue({ uuid: "m9" });
  });

  it("marks required and optional fields", async () => {
    wrap();
    await screen.findByRole("option", { name: /LAP-1/ });
    expect(screen.getByText("Required")).toBeInTheDocument();
    for (const l of ["Asset", "Type", "What needs doing", "Started"]) expect(screen.getByText(l).closest("label")).toHaveTextContent("(required)");
    for (const l of ["Estimated cost (PKR)", "Vendor", "Notes"]) expect(screen.getByText(l).closest("label")).toHaveTextContent("(optional)");
  });

  it("keeps the chosen asset visible while searching for another, and says when more exist", async () => {
    svc.getAssets.mockResolvedValue({ data: [asset(1), asset(2)], meta: { total: 40, current_page: 1, last_page: 2 } });
    wrap();
    await screen.findByRole("option", { name: /LAP-1/ });
    await waitFor(() => expect(screen.getByTestId("asset-picker-hint")).toHaveTextContent("Showing the first 2 of 40 assets. Type to narrow the list."));
    await userEvent.selectOptions(screen.getByLabelText("Matching assets"), "a2");
    expect(screen.getByTestId("picked-asset")).toHaveTextContent("Selected: LAP-2 — Laptop 2");
    svc.getAssets.mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    await userEvent.type(screen.getByLabelText(/^Asset/), "zzz");
    await waitFor(() => expect(screen.getByTestId("asset-picker-hint")).toHaveTextContent("No asset matches that search."));
    expect(screen.getByTestId("picked-asset")).toHaveTextContent("LAP-2");
  });

  it("puts a server complaint under its field and keeps what was typed", async () => {
    svc.logMaintenance.mockRejectedValue({ response: { status: 422, data: { message: "invalid", errors: { description: ["The description is too short."] } } } });
    wrap();
    await screen.findByRole("option", { name: /LAP-1/ });
    await userEvent.selectOptions(screen.getByLabelText("Matching assets"), "a1");
    await userEvent.type(screen.getByLabelText(/^What needs doing/), "x");
    await userEvent.click(screen.getByRole("button", { name: /^log maintenance$/i }));
    expect(await screen.findByText("The description is too short.")).toBeInTheDocument();
    expect(screen.getByLabelText(/^What needs doing/)).toHaveValue("x");
    expect(screen.getByLabelText(/^What needs doing/)).toHaveAttribute("aria-invalid", "true");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("rejects a negative cost before sending", async () => {
    wrap();
    await screen.findByRole("option", { name: /LAP-1/ });
    await userEvent.selectOptions(screen.getByLabelText("Matching assets"), "a1");
    await userEvent.type(screen.getByLabelText(/^What needs doing/), "Fan noise");
    await userEvent.type(screen.getByLabelText(/^Estimated cost/), "-5");
    await userEvent.click(screen.getByRole("button", { name: /^log maintenance$/i }));
    expect(await screen.findByText("The cost cannot be negative.")).toBeInTheDocument();
    expect(svc.logMaintenance).not.toHaveBeenCalled();
  });

  it("asks before leaving once something is typed, not before", async () => {
    wrap();
    await screen.findByRole("option", { name: /LAP-1/ });
    await userEvent.click(screen.getByText("Back to list"));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^What needs doing/), "half");
    await userEvent.click(screen.getByText("Back to list"));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Leave without saving" }));
    expect(nav.push).toHaveBeenCalledWith("/ams/maintenance");
  });

  it("has a Cancel link and no guard noise when the asset came from the asset page", async () => {
    nav.asset = "a1";
    wrap();
    expect(await screen.findByTestId("preset-asset")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute("href", "/ams/maintenance");
    await userEvent.click(screen.getByText("Back to list"));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
