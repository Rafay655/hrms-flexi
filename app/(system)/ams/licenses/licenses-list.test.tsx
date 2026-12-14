import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import List from "./page";

const svc = vi.hoisted(() => ({ getLicenses: vi.fn(), createLicense: vi.fn() }));
const auth = vi.hoisted(() => ({ permissions: ["ams.license.manage", "ams.license.view"] as string[] }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { permissions: auth.permissions } }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const lic = (n: number, over = {}) => ({ uuid: `l${n}`, name: `Licence ${n}`, publisher_name: "MS", billing_term: "annual", seats_purchased: 3, available_seats: 2, expiry_date: "2027-06-22", expiry_state: "active", ...over });
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><List /></QueryClientProvider>);

describe("Licences list controls", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");   // the list keeps its filters in the address: start every test clean
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => {};
    Element.prototype.releasePointerCapture = () => {};
    Element.prototype.scrollIntoView = () => {};
    vi.clearAllMocks();
    auth.permissions = ["ams.license.manage", "ams.license.view"];
    svc.getLicenses.mockResolvedValue({ data: [lic(1), lic(2, { billing_term: "perpetual", expiry_date: null })], meta: { total: 2, current_page: 1, last_page: 1, from: 1, to: 2 } });
  });

  it("shows the total, serial numbers and a readable expiry date (or Perpetual)", async () => {
    wrap();
    await screen.findByText("Licence 1");
    expect(screen.getByText("2 licenses")).toBeInTheDocument();
    expect(screen.getAllByTestId("serial-no").map((c) => c.textContent)).toEqual(["1", "2"]);
    expect(screen.getByText("22 Jun 2027")).toBeInTheDocument();
    expect(screen.getByText("Perpetual")).toBeInTheDocument();
    expect(screen.getByText(/1–2 of 2/)).toBeInTheDocument();
  });

  it("continues numbering across pages and changes page size from page 1", async () => {
    svc.getLicenses.mockResolvedValue({ data: [lic(16)], meta: { total: 16, current_page: 2, last_page: 2, from: 16, to: 16 } });
    wrap();
    await screen.findByText("Licence 16");
    expect(screen.getByTestId("serial-no")).toHaveTextContent("16");
    await userEvent.click(screen.getByRole("combobox",{name:"Results per page"}));
    await userEvent.click(screen.getByRole("option",{name:"50"}));
    await waitFor(() => expect(svc.getLicenses).toHaveBeenLastCalledWith(expect.objectContaining({ per_page: 50, page: 1 }), expect.any(AbortSignal)));
  });

  it("searches on the server after a pause in typing and shows the search as a removable chip", async () => {
    wrap();
    await screen.findByText("Licence 1");
    svc.getLicenses.mockClear();
    await userEvent.type(screen.getByPlaceholderText("Search by name or publisher…"), "figma");
    expect(svc.getLicenses).not.toHaveBeenCalledWith(expect.objectContaining({ search: "f" }), expect.any(AbortSignal));
    await waitFor(() => expect(svc.getLicenses).toHaveBeenLastCalledWith(expect.objectContaining({ search: "figma", page: 1 }), expect.any(AbortSignal)));
    const chips = await screen.findByTestId("active-filters");
    expect(chips).toHaveTextContent("Search: “figma”");
    await userEvent.click(within(chips).getByRole("button", { name: "Clear all" }));
    await waitFor(() => expect(svc.getLicenses).toHaveBeenLastCalledWith(expect.not.objectContaining({ search: expect.anything() }), expect.any(AbortSignal)));
    expect(screen.queryByTestId("active-filters")).not.toBeInTheDocument();
  });

  it("explains an empty register with a next step for managers only", async () => {
    svc.getLicenses.mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    wrap();
    const empty = await screen.findByTestId("licenses-empty");
    expect(empty).toHaveTextContent("No software licenses yet.");
    expect(within(empty).getByRole("button", { name: "Add the first license" })).toBeInTheDocument();
  });

  it("does not offer to add a licence to someone who cannot", async () => {
    auth.permissions = ["ams.license.view"];
    svc.getLicenses.mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    wrap();
    const empty = await screen.findByTestId("licenses-empty");
    expect(within(empty).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add License" })).not.toBeInTheDocument();
  });

  it("offers Try again when loading fails", async () => {
    svc.getLicenses.mockRejectedValueOnce({ response: { status: 500 } });
    wrap();
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await screen.findByText("Licence 1");
  });

  it("opens already filtered, sorted and paged from a link, and writes changes back to the address", async () => {
    window.history.replaceState(null, "", "/?q=Office&expiry=expired&seats=yes&sort=-seats&page=2&per=25");
    wrap();
    await screen.findByText("Licence 1");
    expect(svc.getLicenses.mock.calls[0][0]).toMatchObject({ search: "Office", expiry_state: "expired", has_available_seats: true, sort: "-seats", page: 2, per_page: 25 });
    expect(new URLSearchParams(window.location.search).get("q")).toBe("Office");
    expect(new URLSearchParams(window.location.search).get("sort")).toBe("-seats");
  });

  it("ignores a page size or sort it does not offer instead of breaking", async () => {
    window.history.replaceState(null, "", "/?per=37&sort=password&page=-3");
    wrap();
    await screen.findByText("Licence 1");
    const first = svc.getLicenses.mock.calls[0][0];
    expect(first.per_page).toBe(15);
    expect(first.page).toBe(1);
    expect(first).not.toHaveProperty("sort", "password");
  });
});
