import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Page from "./page";

vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { roles: [], permissions: ["ams.asset.view", "ams.asset.manage", "ams.assignment.manage", "ams.maintenance.manage", "ams.category.manage", "ams.disposal.initiate", "ams.handovernote.sign"] } }) }));
const svc = vi.hoisted(() => ({ getVendors: vi.fn(), createVendor: vi.fn(), updateVendor: vi.fn(), deleteVendor: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const vendor = (n: number) => ({ uuid: `v${n}`, name: `Vendor ${n}`, contact_person: null, email: null, phone: null, address: null, is_active: true });
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);

describe("Vendors list states", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    svc.getVendors.mockResolvedValue({ data: [vendor(1), vendor(2)], meta: { total: 2, current_page: 1, last_page: 1 } });
  });

  it("offers Try again when loading fails instead of claiming there are no vendors", async () => {
    svc.getVendors.mockRejectedValueOnce({ response: { status: 500 } });
    wrap();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load vendors.");
    expect(screen.queryByTestId("vendors-empty")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Vendor 1");
  });

  it("explains what vendors are and offers to add the first one when none exist", async () => {
    svc.getVendors.mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    wrap();
    const empty = await screen.findByTestId("vendors-empty");
    expect(empty).toHaveTextContent("Vendors are the suppliers and service providers");
    expect(within(empty).getByRole("button", { name: "Add the first vendor" })).toBeInTheDocument();
  });

  it("shows a search as a removable chip and an honest empty state when nothing matches", async () => {
    wrap();
    await screen.findByText("Vendor 1");
    svc.getVendors.mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    await userEvent.type(screen.getByPlaceholderText(/search/i), "zzz");
    const chips = await screen.findByTestId("active-filters");
    expect(chips).toHaveTextContent("Search: “zzz”");
    await waitFor(() => expect(screen.getByTestId("vendors-empty")).toHaveTextContent("No vendors match."));
    await userEvent.click(within(chips).getByRole("button", { name: "Clear all" }));
    await waitFor(() => expect(screen.queryByTestId("active-filters")).not.toBeInTheDocument());
  });
});

describe("Vendors create/edit dialog (page wiring)", () => {
  beforeEach(() => {
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    vi.clearAllMocks();
    svc.getVendors.mockResolvedValue({ data: [vendor(1)], meta: { total: 1, current_page: 1, last_page: 1 } });
  });

  it("creates a vendor from the shared dialog and closes it", async () => {
    svc.createVendor.mockResolvedValue(vendor(2));
    wrap();
    await screen.findByText("Vendor 1");
    await userEvent.click(screen.getByRole("button", { name: /new vendor|add vendor/i }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/^Name/), "Acme");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() => expect(svc.createVendor).toHaveBeenCalledWith(expect.objectContaining({ name: "Acme", email: null, is_active: true })));
    expect(await screen.findByRole("heading", { name: "Changes saved" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("keeps the dialog open with the server's complaint under the field", async () => {
    svc.createVendor.mockRejectedValue({ response: { status: 422, data: { message: "invalid", errors: { email: ["The email is not accepted."] } } } });
    wrap();
    await screen.findByText("Vendor 1");
    await userEvent.click(screen.getByRole("button", { name: /new vendor|add vendor/i }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/^Name/), "Acme");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await within(dialog).findByText("The email is not accepted.")).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/^Name/)).toHaveValue("Acme");
  });
});

