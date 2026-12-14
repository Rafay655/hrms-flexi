import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Tracker from "./page";
import {MaintenanceCreateForm} from "@/components/ams/MaintenanceCreateForm";
const NewForm=()=> <MaintenanceCreateForm preset={nav.asset||undefined}/>;
import Detail from "./[uuid]/page";

const svc = vi.hoisted(() => ({ getMaintenanceList: vi.fn(), getMaintenanceRecord: vi.fn(), logMaintenance: vi.fn(), updateMaintenance: vi.fn(), getAssets: vi.fn(), getVendors: vi.fn() }));
const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), uuid: "m1", asset: "" as string }));
const auth = vi.hoisted(() => ({ permissions: ["ams.maintenance.manage"] as string[] }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push, replace: nav.replace }), useParams: () => ({ uuid: nav.uuid }), useSearchParams: () => ({ get: (k: string) => (k === "asset" ? nav.asset || null : null) }) }));
vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { permissions: auth.permissions } }) }));
vi.mock("sonner", () => ({ toast }));

const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const rec = (over = {}) => ({ uuid: "m1", asset: { uuid: "a1", asset_tag: "LAP-1", name: "Dell", status: "in_repair" }, maintenance_type: "repair", status: "open", reported_by: { name: "Sara" }, resolution_notes: null, vendor: null,
  description: "Screen cracked", started_date: "2026-12-01", ended_date: null, outcome: null, cost: null, notes: null, is_open: true, ...over });

beforeEach(() => {
  (globalThis as unknown as {ResizeObserver:unknown}).ResizeObserver=class {observe(){} unobserve(){} disconnect(){}};
  Element.prototype.hasPointerCapture=()=>false;Element.prototype.setPointerCapture=()=>{};Element.prototype.releasePointerCapture=()=>{};Element.prototype.scrollIntoView=()=>{};
  vi.clearAllMocks();
  nav.asset = ""; nav.uuid = "m1"; auth.permissions = ["ams.maintenance.manage"];
  svc.getVendors.mockResolvedValue({ data: [{ uuid: "v1", name: "FixCo" }] });
  svc.getAssets.mockResolvedValue({ data: [{ uuid: "a1", asset_tag: "LAP-1", name: "Dell", status: "available" }, { uuid: "a2", asset_tag: "LAP-2", name: "Old", status: "disposed" }] });
});

describe("Maintenance tracker", () => {
  it("lists records with type and status, defaults to active work, and links to the log form", async () => {
    svc.getMaintenanceList.mockResolvedValue({ data: [rec(), rec({ uuid: "m2", maintenance_type: "inspection", status: "in_progress", description: "Annual check" })], meta: { total: 2, current_page: 1, last_page: 1 } });
    wrap(<Tracker />);
    expect(await screen.findByText("Screen cracked")).toBeInTheDocument();
    const rows = screen.getAllByRole("row").slice(1);
    expect(within(rows[1]).getByText("In progress")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Inspection")).toBeInTheDocument();
    expect(svc.getMaintenanceList).toHaveBeenCalledWith(expect.objectContaining({ status: "active", page: 1 }), expect.any(AbortSignal));
    await userEvent.click(screen.getByRole("button", { name: /log maintenance/i }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(nav.push).not.toHaveBeenCalled();
  });

  it("passes the chosen filters through", async () => {
    svc.getMaintenanceList.mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
    wrap(<Tracker />);
    await screen.findByText(/no maintenance work is open right now/i);
    await userEvent.click(screen.getByRole("button",{name:"Filter"}));
    await userEvent.click(screen.getByRole("combobox",{name:"Status"}));
    await userEvent.click(screen.getByRole("option",{name:"Completed"}));
    await userEvent.click(screen.getByRole("button",{name:"Filter"}));
    await userEvent.click(screen.getByRole("button",{name:"Filter"}));
    await userEvent.click(screen.getByRole("combobox",{name:"Type"}));
    await userEvent.click(screen.getByRole("option",{name:"AMC visit"}));
    await userEvent.click(screen.getByRole("button",{name:"Filter"}));
    await waitFor(() => expect(svc.getMaintenanceList).toHaveBeenLastCalledWith(expect.objectContaining({ status: "completed", type: "amc" }), expect.any(AbortSignal)));
  });

  it("hides the log button from users without the manage permission and reports load failures", async () => {
    auth.permissions = ["ams.asset.view"];
    svc.getMaintenanceList.mockRejectedValue({ response: { status: 500 } });
    wrap(<Tracker />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not load/i);
    expect(screen.queryByRole("button", { name: /log maintenance/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/no maintenance records match/i)).not.toBeInTheDocument();
  });
});

describe("Log maintenance form", () => {
  it("excludes lost and disposed assets, explains the type, and submits the chosen asset and type", async () => {
    svc.logMaintenance.mockResolvedValue({ uuid: "m9" });
    wrap(<NewForm />);
    const assetSelect = await screen.findByRole("listbox", { name: "Matching assets" });
    await waitFor(() => expect(within(assetSelect).getAllByRole("option")).toHaveLength(1));
    expect(within(assetSelect).queryByText(/LAP-2/)).not.toBeInTheDocument();
    expect(screen.getByText(/takes the asset out of circulation/i)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(/^Type/), "inspection");
    expect(screen.getByText(/asset stays in use/i)).toBeInTheDocument();
    await userEvent.selectOptions(assetSelect, "a1");
    await userEvent.type(screen.getByLabelText(/what needs doing/i), "Quarterly check");
    await userEvent.click(screen.getByRole("button", { name: /^log maintenance$/i }));
    await waitFor(() => expect(svc.logMaintenance).toHaveBeenCalledWith(expect.objectContaining({ asset_uuid: "a1", maintenance_type: "inspection", description: "Quarterly check" })));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/ams/maintenance/m9"));
  });

  it("explains what is missing when Log maintenance is pressed too early, and shows a business-rule error as a message", async () => {
    svc.logMaintenance.mockRejectedValue({ response: { data: { message: "This asset already has an open maintenance record of this type." } } });
    wrap(<NewForm />);
    const submit = await screen.findByRole("button", { name: /^log maintenance$/i });
    expect(submit).toBeEnabled();   // never a dead button: pressing it says what is missing
    await userEvent.click(submit);
    expect(await screen.findByText("Choose the asset this work is for.")).toBeInTheDocument();
    expect(screen.getByText("Describe what needs doing.")).toBeInTheDocument();
    expect(svc.logMaintenance).not.toHaveBeenCalled();
    await waitFor(() => expect(within(screen.getByRole("listbox", { name: "Matching assets" })).getAllByRole("option")).toHaveLength(1));
    await userEvent.selectOptions(screen.getByRole("listbox", { name: "Matching assets" }), "a1");
    await userEvent.type(screen.getByLabelText(/what needs doing/i), "x");
    await userEvent.click(submit);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("This asset already has an open maintenance record of this type."));
  });

  it("uses the asset passed from the asset page and does not show a picker", async () => {
    nav.asset = "a1";
    wrap(<NewForm />);
    expect(await screen.findByTestId("preset-asset")).toBeInTheDocument();
    expect(screen.queryByRole("listbox", { name: "Matching assets" })).not.toBeInTheDocument();
  });
});

describe("Maintenance detail", () => {
  it("lets a manager edit an open record, start work and complete it with a resolution", async () => {
    svc.getMaintenanceRecord.mockResolvedValue(rec());
    svc.updateMaintenance.mockResolvedValue(rec({ status: "in_progress" }));
    wrap(<Detail />);
    expect(await screen.findByDisplayValue("Screen cracked")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /start work/i }));
    await waitFor(() => expect(svc.updateMaintenance).toHaveBeenCalledWith("m1", { status: "in_progress" }));

    await userEvent.click(screen.getByRole("button", { name: /mark complete/i }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/what was done/i), "Replaced screen");
    await userEvent.click(within(dialog).getByRole("button", { name: /mark complete/i }));
    await waitFor(() => expect(svc.updateMaintenance).toHaveBeenLastCalledWith("m1", expect.objectContaining({ status: "completed", resolution_notes: "Replaced screen" })));
  });

  it("saves edits to the description, vendor and cost only", async () => {
    svc.getMaintenanceRecord.mockResolvedValue(rec());
    svc.updateMaintenance.mockResolvedValue(rec());
    wrap(<Detail />);
    const desc = await screen.findByLabelText(/description/i);
    await userEvent.clear(desc);
    await userEvent.type(desc, "Battery and screen");
    await userEvent.type(screen.getByLabelText(/cost/i), "4500");
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }));
    await waitFor(() => expect(svc.updateMaintenance).toHaveBeenCalledWith("m1", { description: "Battery and screen", vendor_uuid: null, cost: 4500, notes: null }));
  });

  it("shows a closed record read-only with its resolution and no action buttons", async () => {
    svc.getMaintenanceRecord.mockResolvedValue(rec({ status: "completed", is_open: false, ended_date: "2026-12-03", resolution_notes: "Replaced screen", cost: "3000.00" }));
    wrap(<Detail />);
    expect(await screen.findByTestId("resolution")).toHaveTextContent("Replaced screen");
    expect(screen.getByText(/closed and can no longer be changed/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save changes|mark complete|start work/i })).not.toBeInTheDocument();
  });

  it("is read-only for a user without the manage permission", async () => {
    auth.permissions = ["ams.asset.view"];
    svc.getMaintenanceRecord.mockResolvedValue(rec());
    wrap(<Detail />);
    expect(await screen.findByTestId("description")).toHaveTextContent("Screen cracked");
    expect(screen.queryByRole("button", { name: /save changes|mark complete|start work/i })).not.toBeInTheDocument();
  });

  it("shows server refusals and a not-found state", async () => {
    svc.getMaintenanceRecord.mockResolvedValue(rec());
    svc.updateMaintenance.mockRejectedValue({ response: { data: { message: "This maintenance record is already closed and can no longer be changed." } } });
    wrap(<Detail />);
    await userEvent.click(await screen.findByRole("button", { name: /start work/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("This maintenance record is already closed and can no longer be changed."));
  });

  it("explains a record that cannot be loaded", async () => {
    svc.getMaintenanceRecord.mockRejectedValue({ response: { status: 404 } });
    wrap(<Detail />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not load/i);
  });
});
