import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Page from "./page";

const svc = vi.hoisted(() => ({ getBundles: vi.fn(), getCategories: vi.fn(), getAssetTypesForCategory: vi.fn(), createBundle: vi.fn(), updateBundle: vi.fn(), deactivateBundle: vi.fn() }));
const des = vi.hoisted(() => ({ getAll: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("@/services/designation.service", () => ({ designationService: des }));
vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { permissions: ["ams.bundle.manage"] } }) }));
vi.mock("sonner", () => ({ toast }));

const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);
const bundle = (over = {}) => ({ uuid: "b1", name: "Dev kit", description: null, active: true, items: [{ asset_type_uuid: "t1", asset_type_name: "Laptop", quantity: 1 }], designations: [{ id: 7, title: "Engineer" }], created_at: null, ...over });

beforeEach(() => {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  Element.prototype.scrollIntoView = () => {};
  vi.clearAllMocks();
  svc.getBundles.mockResolvedValue({ data: [bundle()], meta: { total: 1, current_page: 1, last_page: 1 } });
  svc.getCategories.mockResolvedValue({ data: [{ uuid: "c1", name: "IT" }] });
  svc.getAssetTypesForCategory.mockResolvedValue([{ uuid: "t1", name: "Laptop" }]);
  des.getAll.mockResolvedValue({ data: [{ id: 7, title: "Engineer", status: "active" }, { id: 8, title: "Analyst", status: "active" }, { id: 9, title: "Retired role", status: "inactive" }], meta: {} });
});

describe("Bundle designations (D-3)", () => {
  it("shows which designations a bundle is keyed to in the list", async () => {
    wrap();
    expect(await screen.findByTestId("bundle-designations")).toHaveTextContent("New hires: Engineer");
  });

  it("pre-ticks the linked designations when editing, offers only active ones, and sends the ticked list", async () => {
    svc.updateBundle.mockResolvedValue(bundle());
    wrap();
    await userEvent.click(await screen.findByRole("button", { name: "Actions for Dev kit" }));
    await userEvent.click(screen.getByRole("menuitem",{name:"Edit"}));
    const box = await screen.findByTestId("bundle-designations-field");
    expect(within(box).queryByText("Retired role")).not.toBeInTheDocument();
    await within(box).findByLabelText("Analyst");
    expect(within(box).getByLabelText("Engineer")).toBeChecked();
    expect(within(box).getByLabelText("Analyst")).not.toBeChecked();

    await userEvent.click(within(box).getByLabelText("Analyst"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(svc.updateBundle).toHaveBeenCalled());
    expect(svc.updateBundle.mock.calls[0][0]).toBe("b1");
    expect(svc.updateBundle.mock.calls[0][1].designation_ids.sort()).toEqual([7, 8]);
  });

  it("unticking everything sends an empty list so the links are removed", async () => {
    svc.updateBundle.mockResolvedValue(bundle({ designations: [] }));
    wrap();
    await userEvent.click(await screen.findByRole("button", { name: "Actions for Dev kit" }));
    await userEvent.click(screen.getByRole("menuitem",{name:"Edit"}));
    const box = await screen.findByTestId("bundle-designations-field");
    await userEvent.click(await within(box).findByLabelText("Engineer"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(svc.updateBundle).toHaveBeenCalled());
    expect(svc.updateBundle.mock.calls[0][1].designation_ids).toEqual([]);
  });

  it("shows the server's message when a designation already belongs to another bundle", async () => {
    svc.updateBundle.mockRejectedValue({ response: { data: { message: "The designation 'Analyst' is already linked to the bundle 'Kit A'. A designation can have only one bundle." } } });
    wrap();
    await userEvent.click(await screen.findByRole("button", { name: "Actions for Dev kit" }));
    await userEvent.click(screen.getByRole("menuitem",{name:"Edit"}));
    await userEvent.click(await screen.findByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already linked");
    expect(screen.getByRole("dialog")).toBeInTheDocument();   // the dialog stays open so nothing typed is lost
  });
});
