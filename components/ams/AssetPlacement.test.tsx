import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AssetPlacement } from "./AssetPlacement";
import type { AmsAsset } from "@/types/ams.types";

const svc = vi.hoisted(() => ({ updateAsset: vi.fn(), options: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: { updateAsset: svc.updateAsset, getPlacementOptions: svc.options } }));
vi.mock("sonner", () => ({ toast }));

const asset = (over: Partial<AmsAsset> = {}) => ({ uuid: "a1", location: { uuid: "b1", name: "Karachi" }, department: { id: 7, name: "IT" }, ...over }) as AmsAsset;
const wrap = (a: AmsAsset, canManage: boolean) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AssetPlacement asset={a} canManage={canManage} /></QueryClientProvider>);

describe("AssetPlacement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    svc.options.mockResolvedValue({ branches: [{ uuid: "b1", name: "Karachi" }, { uuid: "b2", name: "Lahore" }], departments: [{ id: 7, name: "IT" }, { id: 8, name: "HR" }] });
    svc.updateAsset.mockResolvedValue({});
  });

  it("shows the current location and department, with dashes when unset", () => {
    wrap(asset({ location: null, department: null }), false);
    expect(screen.getByTestId("asset-location")).toHaveTextContent("—");
    expect(screen.getByTestId("asset-department")).toHaveTextContent("—");
  });

  it("offers no change action to a user who cannot manage assets", () => {
    wrap(asset(), false);
    expect(screen.getByTestId("asset-location")).toHaveTextContent("Karachi");
    expect(screen.queryByText(/change location/i)).not.toBeInTheDocument();
  });

  it("saves only the two placement fields", async () => {
    wrap(asset(), true);
    await userEvent.click(screen.getByText(/change location/i));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByRole("option", { name: "Lahore" });
    await userEvent.selectOptions(within(dialog).getByLabelText(/location/i), "b2");
    await userEvent.selectOptions(within(dialog).getByLabelText(/department/i), "8");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(svc.updateAsset).toHaveBeenCalledWith("a1", { location_uuid: "b2", department_id: 8 }));
  });

  it("clears both with None", async () => {
    wrap(asset(), true);
    await userEvent.click(screen.getByText(/change location/i));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByRole("option", { name: "Lahore" });
    await userEvent.selectOptions(within(dialog).getByLabelText(/location/i), "");
    await userEvent.selectOptions(within(dialog).getByLabelText(/department/i), "");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(svc.updateAsset).toHaveBeenCalledWith("a1", { location_uuid: null, department_id: null }));
  });

  it("shows the server's reason when the save is rejected", async () => {
    svc.updateAsset.mockRejectedValue({ response: { data: { errors: { location_uuid: ["The selected location uuid is invalid."] } } } });
    wrap(asset(), true);
    await userEvent.click(screen.getByText(/change location/i));
    await userEvent.click(await within(await screen.findByRole("dialog")).findByRole("button", { name: "Save" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The selected location uuid is invalid."));
  });
});
