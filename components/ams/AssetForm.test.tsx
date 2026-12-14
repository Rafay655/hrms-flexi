import Link from "next/link";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AssetForm } from "./AssetForm";

const svc = vi.hoisted(() => ({ getCategories: vi.fn(), getAssetTypesForCategory: vi.fn(), getVendors: vi.fn(), getPlacementOptions: vi.fn(), previewDepreciation: vi.fn(), createAsset: vi.fn(), updateAsset: vi.fn() }));
const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push, replace: nav.replace }) }));
vi.mock("sonner", () => ({ toast }));

const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const asset = (over = {}) => ({ uuid: "a1", asset_tag: "LAP-1", name: "Dell", make: "Dell", model: "5440", serial_number: "SN1", color: "Grey", invoice_number: "INV-1", notes: "n",
  category: { uuid: "c1", name: "Laptops" }, asset_type: { uuid: "t1", name: "Notebook" }, vendor: { uuid: "v1", name: "Dell Pk" }, location: { uuid: "b1", name: "Karachi" }, department: { id: 7, name: "IT" },
  purchase_date: "2026-01-01", purchase_price: 100000, warranty_expiry: null, status: "assigned", condition: "good", qr_code: null, has_image: false,
  depreciation_method: "straight_line", useful_life_years: 4, residual_value_pct: 10, valuation_status: "available", book_value: "1", accumulated_depreciation: "1", current_assignment: null, pending_disposal: null, created_at: null, ...over });
const previewOk = { depreciation_method: "straight_line", useful_life_years: 4, residual_value_pct: 10, valuation_status: "available", book_value: "75000.00", accumulated_depreciation: "25000.00",
  schedule: [{ year: 2026, opening_value: "100000", depreciation_charge: "22500", accumulated_depreciation: "22500", closing_value: "77500", months_depreciated: 12 }] };

beforeEach(() => {
  vi.clearAllMocks();
  svc.getCategories.mockResolvedValue({ data: [{ uuid: "c1", name: "Laptops" }] });
  svc.getAssetTypesForCategory.mockResolvedValue([{ uuid: "t1", name: "Notebook" }]);
  svc.getVendors.mockResolvedValue({ data: [{ uuid: "v1", name: "Dell Pk" }] });
  svc.getPlacementOptions.mockResolvedValue({ branches: [{ uuid: "b1", name: "Karachi" }], departments: [{ id: 7, name: "IT" }] });
  svc.previewDepreciation.mockResolvedValue(previewOk);
});

describe("AssetForm (R-B6)", () => {
  it("edit mode is pre-filled, saves a full update and never sends status", async () => {
    svc.updateAsset.mockResolvedValue(asset({ name: "Dell 2" }));
    wrap(<AssetForm mode="edit" asset={asset() as never} />);
    expect(screen.getByLabelText(/^Asset Name/)).toHaveValue("Dell");
    expect(screen.getByLabelText(/^Method/)).toHaveValue("straight_line");
    expect(screen.getByLabelText(/^Useful life/)).toHaveValue(4);
    const name = screen.getByLabelText(/^Asset Name/);
    await userEvent.clear(name); await userEvent.type(name, "Dell 2");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(svc.updateAsset).toHaveBeenCalled());
    const [uuid, payload] = svc.updateAsset.mock.calls[0];
    expect(uuid).toBe("a1");
    expect(payload).toMatchObject({ name: "Dell 2", depreciation_method: "straight_line", useful_life_years: 4, residual_value_pct: 10, purchase_price: 100000, vendor_uuid: "v1", department_id: 7 });
    expect(payload).not.toHaveProperty("status");
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/ams/assets/a1"));
  });

  it("clearing the vendor and location on edit sends explicit nulls so the server clears them", async () => {
    svc.updateAsset.mockResolvedValue(asset());
    wrap(<AssetForm mode="edit" asset={asset() as never} />);
    await userEvent.selectOptions(await screen.findByLabelText(/^Vendor/), "");
    await userEvent.selectOptions(screen.getByLabelText(/^Location/), "");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(svc.updateAsset).toHaveBeenCalled());
    expect(svc.updateAsset.mock.calls[0][1]).toMatchObject({ vendor_uuid: null, location_uuid: null });
  });

  it("shows the depreciation preview once category, date and price are known", async () => {
    wrap(<AssetForm mode="edit" asset={asset() as never} />);
    const panel = screen.getByTestId("depreciation-preview");
    expect(await screen.findByText(/Book value today/)).toBeInTheDocument();
    expect(panel).toHaveTextContent("75,000");
    expect(panel).toHaveTextContent("Straight line · 4 years · 10% residual");
    expect(svc.previewDepreciation).toHaveBeenCalledWith(expect.objectContaining({ category_uuid: "c1", purchase_price: 100000, depreciation_method: "straight_line" }));
  });

  it("create mode leaves blank depreciation fields out so the server applies the defaults, and omits blank optionals", async () => {
    svc.createAsset.mockResolvedValue(asset());
    wrap(<AssetForm mode="create" />);
    expect(screen.getByText(/Choose a category, purchase date and price/)).toBeInTheDocument();
    await screen.findByRole("option", { name: "Laptops" });
    await userEvent.selectOptions(screen.getByLabelText(/^Category/), "c1");
    await screen.findByRole("option", { name: "Notebook" });
    await userEvent.selectOptions(screen.getByLabelText(/^Asset Type/), "t1");
    await userEvent.type(screen.getByLabelText(/^Asset Name/), "New thing");
    await userEvent.click(screen.getByRole("button", { name: "Register Asset" }));
    await waitFor(() => expect(svc.createAsset).toHaveBeenCalled());
    const payload = svc.createAsset.mock.calls[0][0];
    expect(payload).toMatchObject({ category_uuid: "c1", asset_type_uuid: "t1", name: "New thing", condition: "new" });
    for (const k of ["depreciation_method", "useful_life_years", "residual_value_pct", "vendor_uuid", "make"]) expect(payload).not.toHaveProperty(k);
  });

  it("blocks saving a written-down-value config without a residual value", async () => {
    wrap(<AssetForm mode="edit" asset={asset({ depreciation_method: "straight_line" }) as never} />);
    await userEvent.selectOptions(screen.getByLabelText(/^Method/), "wdv");
    const residual = screen.getByLabelText(/^Residual value/);
    await userEvent.clear(residual);
    expect(screen.getByRole("alert")).toHaveTextContent(/residual value above 0/i);
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(svc.updateAsset).not.toHaveBeenCalled();   // pressing Save explains instead of sending
  });

  it("makes the price, date and depreciation fields read-only for an asset inside a closed period (D-1)", async () => {
    wrap(<AssetForm mode="edit" asset={asset({ financials_locked: true }) as never} />);
    expect(screen.getByTestId("financials-locked")).toHaveTextContent(/Depreciation is locked/);
    for (const label of ["Purchase Date", "Purchase Price (PKR)", "Method", "Useful life (years)", "Residual value (%)"]) expect(screen.getByLabelText(new RegExp("^" + label.replace(/[()]/g, "."))) ).toBeDisabled();
    expect(screen.getByLabelText(/^Asset Name/)).not.toBeDisabled();
    expect(screen.getByLabelText(/^Serial Number/)).not.toBeDisabled();
  });

  it("leaves those fields editable when the asset is not locked", async () => {
    wrap(<AssetForm mode="edit" asset={asset({ financials_locked: false }) as never} />);
    expect(screen.queryByTestId("financials-locked")).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Purchase Price/)).not.toBeDisabled();
  });

  it("warns on a disposed asset and shows server errors", async () => {
    svc.updateAsset.mockRejectedValue({ response: { data: { message: "x", errors: { serial_number: ["The serial number has already been taken."] } } } });
    wrap(<AssetForm mode="edit" asset={asset({ status: "disposed" }) as never} />);
    expect(screen.getByText(/This asset is disposed/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("The serial number has already been taken.")).toBeInTheDocument();   // under the Serial Number field
    expect(screen.getByLabelText(/^Serial Number/)).toHaveAttribute("aria-invalid", "true");
    expect(toast.error).not.toHaveBeenCalled();
    expect(nav.push).not.toHaveBeenCalled();
  });
});

describe("AssetForm: validation, required markers and leaving (forms pass)", () => {
  it("marks what is required and what is optional, and explains each missing required field when Register is pressed", async () => {
    wrap(<AssetForm mode="create" />);
    await screen.findByRole("option", { name: "Laptops" });
    expect(screen.getByText("Required")).toBeInTheDocument();
    for (const l of ["Category", "Asset Type", "Asset Name", "Condition"]) expect(screen.getByText(l).closest("label")).toHaveTextContent("(required)");
    for (const l of ["Make", "Model", "Vendor", "Notes", "Purchase Date"]) expect(screen.getByText(l).closest("label")).toHaveTextContent("(optional)");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Register Asset" }));
    expect(await screen.findByText("Choose a category.")).toBeInTheDocument();
    expect(screen.getByText("Choose a category first, then its asset type.")).toBeInTheDocument();
    expect(screen.getByText("Enter a name for the asset.")).toBeInTheDocument();
    expect(svc.createAsset).not.toHaveBeenCalled();
  });

  it("makes the serial number required when the chosen category requires one, and says why", async () => {
    svc.getCategories.mockResolvedValue({ data: [{ uuid: "c1", name: "Laptops", requires_serial: true }] });
    svc.createAsset.mockResolvedValue(asset());
    wrap(<AssetForm mode="create" />);
    await screen.findByRole("option", { name: "Laptops" });
    expect(screen.getByText("Serial Number").closest("label")).toHaveTextContent("(optional)");
    await userEvent.selectOptions(screen.getByLabelText(/^Category/), "c1");
    await screen.findByRole("option", { name: "Notebook" });
    await userEvent.selectOptions(screen.getByLabelText(/^Asset Type/), "t1");
    await userEvent.type(screen.getByLabelText(/^Asset Name/), "Thing");
    expect(screen.getByText("Serial Number").closest("label")).toHaveTextContent("(required)");
    expect(screen.getByText("The selected category requires a serial number.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Register Asset" }));
    expect(await screen.findByText("This category requires a serial number.")).toBeInTheDocument();
    expect(svc.createAsset).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText(/^Serial Number/), "SN-9");
    await userEvent.click(screen.getByRole("button", { name: "Register Asset" }));
    await waitFor(() => expect(svc.createAsset).toHaveBeenCalled());
  });

  it("rejects a warranty that ends before the purchase and a negative price, before sending", async () => {
    wrap(<AssetForm mode="edit" asset={asset({ purchase_date: "2026-06-01" }) as never} />);
    fireEvent.change(screen.getByLabelText(/^Warranty Expiry/), { target: { value: "2026-01-01" } });
    fireEvent.change(screen.getByLabelText(/^Purchase Price/), { target: { value: "-5" } });
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("The warranty cannot expire before the purchase date.")).toBeInTheDocument();
    expect(screen.getByText("The price cannot be negative.")).toBeInTheDocument();
    expect(svc.updateAsset).not.toHaveBeenCalled();
  });

  it("keeps everything typed when the server refuses, and Cancel is a link covered by the unsaved-changes warning", async () => {
    svc.createAsset.mockRejectedValue({ response: { status: 422, data: { message: "invalid", errors: { name: ["That name is not allowed."] } } } });
    wrap(<><Link href="/ams/assets">Assets menu</Link><AssetForm mode="create" /></>);
    await screen.findByRole("option", { name: "Laptops" });
    await userEvent.selectOptions(screen.getByLabelText(/^Category/), "c1");
    await screen.findByRole("option", { name: "Notebook" });
    await userEvent.selectOptions(screen.getByLabelText(/^Asset Type/), "t1");
    await userEvent.type(screen.getByLabelText(/^Asset Name/), "Bad name");
    await userEvent.click(screen.getByRole("button", { name: "Register Asset" }));
    expect(await screen.findByText("That name is not allowed.")).toBeInTheDocument();
    expect(screen.getByLabelText(/^Asset Name/)).toHaveValue("Bad name");
    expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute("href", "/ams/assets");
    await userEvent.click(screen.getByText("Assets menu"));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("Leave without saving?");
  });

  it("an untouched edit form does not warn about leaving", async () => {
    wrap(<><Link href="/ams/assets">Assets menu</Link><AssetForm mode="edit" asset={asset() as never} /></>);
    await userEvent.click(screen.getByText("Assets menu"));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});

describe("Asset registration modal",()=>{
 it("saves through the callback without navigating away",async()=>{
  const complete=vi.fn();svc.createAsset.mockResolvedValue(asset());
  wrap(<AssetForm mode="create" onComplete={complete} onCancel={vi.fn()}/>);
  expect(screen.getByRole("dialog")).toBeInTheDocument();await screen.findByRole("option",{name:"Laptops"});
  await userEvent.selectOptions(screen.getByLabelText(/^Category/),"c1");await screen.findByRole("option",{name:"Notebook"});
  await userEvent.selectOptions(screen.getByLabelText(/^Asset Type/),"t1");await userEvent.type(screen.getByLabelText(/^Asset Name/),"Modal asset");
  await userEvent.click(screen.getByRole("button",{name:"Register Asset"}));await waitFor(()=>expect(complete).toHaveBeenCalled());expect(nav.replace).not.toHaveBeenCalled();
 });
 it("asks before discarding a dirty modal",async()=>{
  const cancel=vi.fn();wrap(<AssetForm mode="create" onComplete={vi.fn()} onCancel={cancel}/>);
  await userEvent.type(screen.getByLabelText(/^Asset Name/),"Unsaved asset");await userEvent.click(screen.getByRole("button",{name:"Cancel"}));
  expect(await screen.findByRole("alertdialog")).toBeInTheDocument();expect(cancel).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button",{name:"Discard changes"}));expect(cancel).toHaveBeenCalledTimes(1);
 });
});
