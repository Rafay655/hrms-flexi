import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Page from "./page";

vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { roles: [], permissions: ["ams.asset.view", "ams.asset.manage", "ams.assignment.manage", "ams.maintenance.manage", "ams.category.manage", "ams.disposal.initiate", "ams.handovernote.sign"] } }) }));
const svc = vi.hoisted(() => ({ getCategories: vi.fn(), createCategory: vi.fn(), updateCategory: vi.fn(), deleteCategory: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const cat = (n: number) => ({ uuid: `c${n}`, code: `C${n}`, name: `Category ${n}`, depreciation_method: "straight_line", useful_life_years: 3, residual_value_pct: 10, requires_serial: false, active: true });
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);

describe("Categories list states", () => {
  beforeEach(() => {
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => {};
    Element.prototype.releasePointerCapture = () => {};
    Element.prototype.scrollIntoView = () => {};
    vi.clearAllMocks();
    svc.getCategories.mockResolvedValue({ data: [cat(1), cat(2)], meta: { total: 2, current_page: 1, last_page: 1 } });
  });

  it("offers Try again when loading fails instead of claiming there are no categories", async () => {
    svc.getCategories.mockRejectedValueOnce({ response: { status: 500 } });
    wrap();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load categories.");
    expect(screen.queryByTestId("categories-empty")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Category 1");
  });

  it("explains what a category is and offers to create the first one when none exist", async () => {
    svc.getCategories.mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    wrap();
    const empty = await screen.findByTestId("categories-empty");
    expect(empty).toHaveTextContent("A category sets the depreciation rules");
    expect(within(empty).getByRole("button", { name: "Create the first category" })).toBeInTheDocument();
  });

  it("shows a search as a removable chip and an honest empty state for a search with no match", async () => {
    wrap();
    await screen.findByText("Category 1");
    svc.getCategories.mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    await userEvent.type(screen.getByPlaceholderText(/search by code or name/i), "zzz");
    const chips = await screen.findByTestId("active-filters");
    expect(chips).toHaveTextContent("Search: “zzz”");
    await waitFor(() => expect(screen.getByTestId("categories-empty")).toHaveTextContent("No categories match."));
    await userEvent.click(within(chips).getByRole("button", { name: "Clear all" }));
    await waitFor(() => expect(screen.queryByTestId("active-filters")).not.toBeInTheDocument());
  });
});

describe("Categories create/edit dialog (page wiring)", () => {
  beforeEach(() => {
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    vi.clearAllMocks();
    svc.getCategories.mockResolvedValue({ data: [cat(1)], meta: { total: 1, current_page: 1, last_page: 1 } });
  });

  it("creates a category from the one shared dialog and closes it", async () => {
    svc.createCategory.mockResolvedValue(cat(2));
    wrap();
    await screen.findByText("Category 1");
    await userEvent.click(screen.getByRole("button", { name: /new category/i }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/^Code/), "PHN");
    await userEvent.type(within(dialog).getByLabelText(/^Name/), "Phones");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() => expect(svc.createCategory).toHaveBeenCalledWith(expect.objectContaining({ code: "PHN", name: "Phones", requires_serial: true })));
    expect(await screen.findByRole("dialog")).toHaveTextContent("Category created successfully.");
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("keeps the dialog open with the server's complaint under the field when the code is taken", async () => {
    svc.createCategory.mockRejectedValue({ response: { status: 422, data: { message: "invalid", errors: { code: ["The code has already been taken."] } } } });
    wrap();
    await screen.findByText("Category 1");
    await userEvent.click(screen.getByRole("button", { name: /new category/i }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/^Code/), "C1");
    await userEvent.type(within(dialog).getByLabelText(/^Name/), "Dupe");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await within(dialog).findByText("The code has already been taken.")).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/^Name/)).toHaveValue("Dupe");
  });

  it("asks before discarding a half-filled dialog", async () => {
    wrap();
    await screen.findByText("Category 1");
    await userEvent.click(screen.getByRole("button", { name: /new category/i }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/^Name/), "Half");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("Discard your changes?");
  });
});
