import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Page from "./page";

const svc = vi.hoisted(() => ({ getBundles: vi.fn(), getCategories: vi.fn(), getAssetTypesForCategory: vi.fn() }));
const auth = vi.hoisted(() => ({ permissions: ["ams.bundle.manage"] as string[] }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("@/services/designation.service", () => ({ designationService: { getAll: vi.fn().mockResolvedValue({ data: [], meta: {} }) } }));
vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { permissions: auth.permissions } }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const bundle = (n: number) => ({ uuid: `b${n}`, name: `Kit ${n}`, description: null, active: true, items: [{ asset_type_uuid: "t1", asset_type_name: "Laptop", quantity: 1 }], designations: [], created_at: null });
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);

describe("Bundles list states", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.permissions = ["ams.bundle.manage"];
    svc.getCategories.mockResolvedValue({ data: [] });
    svc.getAssetTypesForCategory.mockResolvedValue([]);
    svc.getBundles.mockResolvedValue({ data: [bundle(1), bundle(2)], meta: { total: 2, current_page: 1, last_page: 1 } });
  });

  it("numbers the rows and shows the real total", async () => {
    wrap();
    await screen.findByText("Kit 1");
    expect(screen.getAllByTestId("serial-no").map((c) => c.textContent)).toEqual(["1", "2"]);
    expect(screen.getByText(/2 bundles/)).toBeInTheDocument();
  });

  it("says when the list is capped instead of silently hiding bundles", async () => {
    svc.getBundles.mockResolvedValue({ data: [bundle(1)], meta: { total: 130, current_page: 1, last_page: 2 } });
    wrap();
    expect(await screen.findByText(/130 bundles \(showing the first 1\)/)).toBeInTheDocument();
  });

  it("explains what a bundle is when there are none, with a way to create one for managers", async () => {
    svc.getBundles.mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    wrap();
    const empty = await screen.findByTestId("bundles-empty");
    expect(empty).toHaveTextContent("A bundle is a kit of asset types");
    expect(empty).toHaveTextContent("Create the first bundle");
  });

  it("does not offer to create a bundle to someone who cannot", async () => {
    auth.permissions = [];
    svc.getBundles.mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    wrap();
    expect(await screen.findByTestId("bundles-empty")).not.toHaveTextContent("Create the first bundle");
  });

  it("offers Try again when loading fails", async () => {
    svc.getBundles.mockRejectedValueOnce({ response: { status: 500 } });
    wrap();
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await screen.findByText("Kit 1");
  });
});
