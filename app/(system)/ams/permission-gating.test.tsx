import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Assignments from "./assignments/page";
import {AssignmentCreateForm as AssignNew} from "@/components/ams/AssignmentCreateForm";
import Categories from "./categories/page";
import Vendors from "./vendors/page";
import Register from "./assets/page";
import AssetDetail from "./assets/[uuid]/page";
import BundleApplication from "./bundle-applications/[uuid]/page";
import {MaintenanceCreateForm as MaintenanceNew} from "@/components/ams/MaintenanceCreateForm";

const svc = vi.hoisted(() => ({
  getAssignments: vi.fn(), getBundles: vi.fn(), getCategories: vi.fn(), getVendors: vi.fn(), getAssets: vi.fn(), getPlacementOptions: vi.fn(),
  getAsset: vi.fn(), getAssetMaintenance: vi.fn(), getAssetDocuments: vi.fn(), getAssetDepreciationSchedule: vi.fn(), getBundleApplication: vi.fn(),
}));
const auth = vi.hoisted(() => ({ permissions: [] as string[], roles: [] as string[] }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("@/services/employee.service", () => ({ employeeService: { getAll: vi.fn().mockResolvedValue([]) } }));
vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { permissions: auth.permissions, roles: auth.roles } }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }), useParams: () => ({ uuid: "u1" }), useSearchParams: () => new URLSearchParams() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/ams/AssetPhoto", () => ({ AssetPhoto: () => <div /> }));
vi.mock("@/components/ams/AssetPlacement", () => ({ AssetPlacement: () => <div /> }));

const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const meta = { total: 1, current_page: 1, last_page: 1, from: 1, to: 1 };
const asset = { uuid: "u1", asset_tag: "LAP-1", name: "Laptop", status: "available", has_image: false, category: { name: "IT" }, asset_type: { name: "Laptop" }, vendor: null, current_assignment: null,
  pending_disposal: false, purchase_price: "1000", book_value: "900", accumulated_depreciation: "100", depreciation_method: "straight_line", useful_life_years: 4, residual_value_pct: 10, valuation_status: "ok", location: null, department: null };

beforeEach(() => {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.hasPointerCapture = () => false; Element.prototype.setPointerCapture = () => {}; Element.prototype.releasePointerCapture = () => {}; Element.prototype.scrollIntoView = () => {};
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/");
  auth.permissions = []; auth.roles = [];
  svc.getBundles.mockResolvedValue({ data: [], meta });
  svc.getAssignments.mockResolvedValue({ data: [{ uuid: "a1", asset: { asset_tag: "LAP-1", name: "Laptop" }, assigned_date: "2026-12-01", assignment_type: "permanent", is_overdue: false, returned_date: null }], meta });
  svc.getCategories.mockResolvedValue({ data: [{ uuid: "c1", name: "Information Tech", code: "ITC", depreciation_method: "straight_line", useful_life_years: 3, requires_serial: true, is_active: true }], meta });
  svc.getVendors.mockResolvedValue({ data: [{ uuid: "v1", name: "Dell", contact_person: null, phone: null, email: null, vendor_type: null, is_active: true }], meta });
  svc.getAssets.mockResolvedValue({ data: [{ ...asset }], meta });
  svc.getPlacementOptions.mockResolvedValue({ branches: [], departments: [] });
  svc.getAsset.mockResolvedValue(asset);
  svc.getAssetMaintenance.mockResolvedValue({ data: [], meta });
  svc.getAssetDocuments.mockResolvedValue([]);
  svc.getBundleApplication.mockResolvedValue({ uuid: "u1", bundle_name_snapshot: "Kit", employee: { uuid: "e1", name: "Sara" }, status: "open", cancelled_at: null, cancellation_reason: null, created_at: null,
    items: [{ uuid: "i1", asset_type_name_snapshot: "Laptop", quantity_requested: 1, fulfilled: 0, outstanding: 1, eligible_assets: [] }] });
});

const absent = (...names: (string | RegExp)[]) => names.forEach((n) => expect(screen.queryByRole("button", { name: n })).not.toBeInTheDocument());

describe("Assignments", () => {
  it("a viewer sees the list and a plain note, but none of the change buttons", async () => {
    auth.permissions = ["ams.assignment.view"];
    wrap(<Assignments />);
    await screen.findByText(/LAP-1/);
    absent("Apply Bundle", "Assign Asset", "Record Return");
    // The bundle list only fills the Apply Bundle dialog; a viewer asking for it got a 403 and an "unauthorized" toast on every load.
    expect(svc.getBundles).not.toHaveBeenCalled();
    expect(screen.getByTestId("read-only-note")).toHaveTextContent("You can view assignments but not change them.");
  });

  it("someone who manages assignments gets Assign Asset and Record Return, and Apply Bundle needs asset management", async () => {
    auth.permissions = ["ams.assignment.manage"];
    wrap(<Assignments />);
    await screen.findByText(/LAP-1/);
    expect(screen.getByRole("button", { name: "Assign Asset" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button",{name:"Actions for LAP-1"}));
    expect(screen.getByRole("menuitem",{name:"Record Return"})).toBeInTheDocument();
    absent("Apply Bundle");
    expect(svc.getBundles).not.toHaveBeenCalled();   // Apply Bundle needs asset.manage, not assignment.manage
    expect(screen.queryByTestId("read-only-note")).not.toBeInTheDocument();
  });

  it("super_admin has everything", async () => {
    auth.roles = ["super_admin"];
    wrap(<Assignments />);
    await screen.findByText(/LAP-1/);
    await userEvent.click(screen.getByRole("button",{name:"Apply Bundle"}));
    await waitFor(() => expect(svc.getBundles).toHaveBeenCalled());
    await userEvent.click(screen.getByRole("button",{name:"Cancel"}));
    expect(screen.getByRole("button", { name: "Apply Bundle" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Assign Asset" })).toBeInTheDocument();
  });
});

describe("Categories and vendors", () => {
  it("a viewer cannot add, edit or delete categories", async () => {
    auth.permissions = ["ams.asset.view"];
    wrap(<Categories />);
    await screen.findByText("Information Tech");
    absent(/new category/i);
    await userEvent.click(screen.getByRole("button",{name:/Actions for/}));
    expect(screen.queryByRole("menuitem",{name:"Edit"})).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem",{name:"Delete"})).not.toBeInTheDocument();
    expect(screen.getByTestId("read-only-note")).toHaveTextContent("You can view categories but not change them.");
  });

  it("someone with category.manage can", async () => {
    auth.permissions = ["ams.category.manage"];
    const { container } = wrap(<Categories />);
    await screen.findByText("Information Tech");
    expect(screen.getByRole("button", { name: /new category/i })).toBeInTheDocument();
    expect(container.querySelectorAll('button[aria-haspopup="menu"]').length).toBe(1);
    // The row menu is an icon-only button: a screen reader needs to hear whose actions it opens.
    expect(screen.getByRole("button", { name: "Actions for Information Tech" })).toBeInTheDocument();
  });

  it("vendors follow the same rule", async () => {
    auth.permissions = ["ams.asset.view"];
    const { unmount } = wrap(<Vendors />);
    await screen.findByText("Dell");
    absent(/new vendor/i);
    await userEvent.click(screen.getByRole("button",{name:/Actions for/}));
    expect(screen.queryByRole("menuitem",{name:"Edit"})).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem",{name:"Delete"})).not.toBeInTheDocument();
    unmount();
    auth.permissions = ["ams.category.manage"];
    wrap(<Vendors />);
    await screen.findByText("Dell");
    expect(screen.getByRole("button", { name: /new vendor/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Actions for Dell" })).toBeInTheDocument();
  });
});

describe("Register", () => {
  it("a viewer can export but not register or import assets", async () => {
    auth.permissions = ["ams.asset.view"];
    wrap(<Register />);
    await screen.findByText("LAP-1");
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeInTheDocument();
    absent("Register Asset", "Bulk import");
  });

  it("someone who manages assets sees both", async () => {
    auth.permissions = ["ams.asset.view", "ams.asset.manage"];
    wrap(<Register />);
    await screen.findByText("LAP-1");
    expect(screen.getByRole("button", { name: "Register Asset" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bulk import" })).toBeInTheDocument();
  });
});

describe("Asset detail", () => {
  it("a viewer is not offered Initiate Disposal or Send to Repair", async () => {
    auth.permissions = ["ams.asset.view"];
    wrap(<AssetDetail />);
    await screen.findByText("LAP-1", { exact: false });
    absent("Initiate Disposal");
    await userEvent.click(await screen.findByRole("tab", { name: /maintenance/i }));
    await screen.findByText(/No maintenance history/i);
    absent("Send to Repair");
  });

  it("the right permissions bring them back", async () => {
    auth.permissions = ["ams.asset.view", "ams.disposal.initiate", "ams.maintenance.manage"];
    wrap(<AssetDetail />);
    expect(await screen.findByRole("button", { name: "Initiate Disposal" })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("tab", { name: /maintenance/i }));
    expect(await screen.findByRole("button", { name: "Send to Repair" })).toBeInTheDocument();
  });
});

describe("Bundle application", () => {
  it("without asset management it says IT will issue it, and offers no cancel", async () => {
    auth.permissions = ["ams.assignment.view"];
    wrap(<BundleApplication />);
    expect(await screen.findByTestId("awaiting-it")).toHaveTextContent("Waiting to be issued by IT");
    absent(/cancel remaining/i, "Confirm");
  });

  it("with asset management the fulfilment controls and cancel are there", async () => {
    auth.permissions = ["ams.asset.manage"];
    wrap(<BundleApplication />);
    expect(await screen.findByRole("button", { name: "Confirm" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /cancel remaining/i })).toBeInTheDocument();
    expect(screen.queryByTestId("awaiting-it")).not.toBeInTheDocument();
  });
});

describe("Create pages", () => {
  it("Assign Asset explains instead of showing a form that cannot be saved", async () => {
    auth.permissions = ["ams.assignment.view"];
    wrap(<AssignNew />);
    expect(await screen.findByTestId("no-access")).toHaveTextContent("Your role does not allow you to assign assets");
    expect(screen.getByRole("link", { name: "Back to assignments" })).toHaveAttribute("href", "/ams/assignments");
  });

  it("Log maintenance does the same, and opens normally for someone who can", async () => {
    auth.permissions = ["ams.asset.view"];
    const { unmount } = wrap(<MaintenanceNew />);
    expect(await screen.findByTestId("no-access")).toHaveTextContent("log maintenance");
    unmount();
    auth.permissions = ["ams.maintenance.manage", "ams.asset.view"];
    wrap(<MaintenanceNew />);
    await waitFor(() => expect(screen.queryByTestId("no-access")).not.toBeInTheDocument());
  });
});
