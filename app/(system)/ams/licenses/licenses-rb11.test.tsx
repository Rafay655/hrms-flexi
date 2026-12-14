import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import List from "./page";
import Detail from "./[uuid]/page";
import Disposals from "../disposals/page";

const svc = vi.hoisted(() => ({
  getLicenses: vi.fn(), createLicense: vi.fn(), getLicense: vi.fn(), getLicenseAssignments: vi.fn(), updateLicense: vi.fn(), revealLicenseKey: vi.fn(),
  assignLicense: vi.fn(), deleteLicense: vi.fn(), revokeLicenseAssignment: vi.fn(), getDisposalQueue: vi.fn(), approveDisposal: vi.fn(), rejectDisposal: vi.fn(),
}));
const auth = vi.hoisted(() => ({ permissions: ["ams.license.manage", "ams.license.view"] as string[] }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("@/services/employee.service", () => ({ employeeService: { getAll: vi.fn().mockResolvedValue([]) } }));
vi.mock("next/navigation", () => ({ useParams: () => ({ uuid: "l1" }), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { permissions: auth.permissions } }) }));
vi.mock("sonner", () => ({ toast }));

const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const lic = (over = {}) => ({ uuid: "l1", name: "Office", publisher_name: "MS", vendor: null, seats_purchased: 3, active_assignments: 1, available_seats: 2, cost_per_seat: "100.00", period_cost: "300.00", billing_term: "annual",
  purchase_date: null, expiry_date: "2027-01-01", expiry_state: "active", notes: null, license_type: "subscription", is_active: true, has_license_key: true, license_key_masked: "••••••••9876", created_at: null, ...over });

beforeEach(() => {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  vi.clearAllMocks();
  auth.permissions = ["ams.license.manage", "ams.license.view"];
  svc.getLicense.mockResolvedValue(lic());
  svc.getLicenseAssignments.mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
  svc.getLicenses.mockResolvedValue({ data: [], meta: { total: 0, current_page: 1, last_page: 1 } });
});

describe("Licence detail (R-B11)", () => {
  it("shows type and a masked key, never the key itself, and reveals it only on request", async () => {
    svc.revealLicenseKey.mockResolvedValue("ABCD-EFGH-IJKL-9876");
    wrap(<Detail />);
    const meta = await screen.findByTestId("license-meta");
    expect(meta).toHaveTextContent("Subscription");
    expect(screen.getByTestId("license-key")).toHaveTextContent("••••••••9876");
    expect(meta).not.toHaveTextContent("ABCD");

    await userEvent.click(screen.getByRole("button", { name: "Reveal" }));
    await waitFor(() => expect(screen.getByTestId("license-key")).toHaveTextContent("ABCD-EFGH-IJKL-9876"));
    await userEvent.click(screen.getByRole("button", { name: "Hide" }));
    expect(screen.getByTestId("license-key")).not.toHaveTextContent("ABCD");
  });

  it("view-only users see the masked key but get no Reveal button", async () => {
    auth.permissions = ["ams.license.view"];
    wrap(<Detail />);
    expect(await screen.findByTestId("license-key")).toHaveTextContent("••••••••9876");
    expect(screen.queryByRole("button", { name: "Reveal" })).not.toBeInTheDocument();
  });

  it("flags an inactive licence", async () => {
    svc.getLicense.mockResolvedValue(lic({ is_active: false }));
    wrap(<Detail />);
    expect(await screen.findByText("Inactive")).toBeInTheDocument();
  });

  it("editing without touching the key sends no license_key; a new key or the remove box does", async () => {
    svc.updateLicense.mockResolvedValue(lic());
    wrap(<Detail />);
    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(svc.updateLicense).toHaveBeenCalledTimes(1));
    expect(svc.updateLicense.mock.calls[0][1]).not.toHaveProperty("license_key");
    expect(svc.updateLicense.mock.calls[0][1]).toMatchObject({ license_type: "subscription", is_active: true });

    await userEvent.click(await screen.findByRole("button", { name: "Done" }));
    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    await userEvent.type(screen.getByLabelText(/New licence key/), "NEW-KEY-1");
    await userEvent.click(screen.getByRole("switch", { name: "Active" }));
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(svc.updateLicense).toHaveBeenCalledTimes(2));
    expect(svc.updateLicense.mock.calls[1][1]).toMatchObject({ license_key: "NEW-KEY-1", is_active: false });
  });
});

describe("Licence list create (R-B11)", () => {
  it("sends the chosen type and key", async () => {
    svc.createLicense.mockResolvedValue(lic());
    wrap(<List />);
    await userEvent.click(await screen.findByRole("button", { name: /add license/i }));
    await userEvent.type(screen.getByLabelText(/^Licence key/), "KEY-123456789");
    await userEvent.selectOptions(screen.getByLabelText(/^Licence type/), "volume");
    const nameInput = within(screen.getByRole("dialog")).getByLabelText(/^Name/);
    await userEvent.type(nameInput, "Visio");
    fireEvent.change(within(screen.getByRole("dialog")).getByLabelText(/^Expiry date/), { target: { value: "2027-06-30" } });   // annual licences need one
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add License" }));
    await waitFor(() => expect(svc.createLicense).toHaveBeenCalled());
    expect(svc.createLicense.mock.calls[0][0]).toMatchObject({ name: "Visio", license_type: "volume", license_key: "KEY-123456789" });
  });
});

describe("Disposal approval queue (R-B11)", () => {
  it("shows the FIR number, remarks and supporting document count to the approver", async () => {
    svc.getDisposalQueue.mockResolvedValue({ data: [{ uuid: "d1", asset: { uuid: "a", asset_tag: "LAP-1", name: "Dell" }, disposal_method: "lost", reason: "x", disposed_at: "2026-12-01", status: "pending_approval",
      fir_number: "FIR-42", remarks: "Stolen from car", supporting_docs: [{ uuid: "x", title: "FIR copy", doc_type: "other" }] }], meta: {} });
    wrap(<Disposals />);
    expect(await screen.findByTestId("disposal-fir")).toHaveTextContent("FIR: FIR-42");
    expect(screen.getByText("1 supporting document(s)")).toBeInTheDocument();
    expect(screen.getByText("Stolen from car")).toBeInTheDocument();
  });
});

describe("Disposal approval queue access (D-2)", () => {
  it("explains that the queue is for HR approvers when the server refuses (403)", async () => {
    svc.getDisposalQueue.mockRejectedValue({ response: { status: 403 } });
    wrap(<Disposals />);
    expect(await screen.findByTestId("queue-error")).toHaveTextContent("for HR approvers");
    expect(screen.queryByText("No disposals.")).not.toBeInTheDocument();
  });

  it("reports any other failure as a load problem, not as an empty queue", async () => {
    svc.getDisposalQueue.mockRejectedValue({ response: { status: 500 } });
    wrap(<Disposals />);
    expect(await screen.findByTestId("queue-error")).toHaveTextContent("Could not load the disposal queue");
  });
});

describe("Licence seats", () => {
  it("names the employee on the roster (name, else code, never a bare id)", async () => {
    svc.getLicenseAssignments.mockResolvedValue({ data: [
      { uuid: "s1", employee: { uuid: "e1a2b3c4-0000", name: "Ayesha Khan", employee_code: "E-1" }, asset: null, assigned_date: "2026-12-01", revoked_date: null },
      { uuid: "s2", employee: { uuid: "f9e8d7c6-0000", name: "", employee_code: "E-2" }, asset: null, assigned_date: "2026-12-01", revoked_date: null },
    ], meta: { total: 2, current_page: 1, last_page: 1 } });
    wrap(<Detail />);
    expect(await screen.findByText("Ayesha Khan")).toBeInTheDocument();
    expect(screen.getByText("E-2")).toBeInTheDocument();
    expect(screen.queryByText(/Employee e1a2b3c4/)).not.toBeInTheDocument();
  });

  it("opens Assign Seat with the seats left and asks for an employee before submitting", async () => {
    (await import("@/services/employee.service")).employeeService.getAll = vi.fn().mockResolvedValue([{ uuid: "e1", name: "Ayesha Khan", employee_code: "E-1" }]);
    wrap(<Detail />);
    await userEvent.click(await screen.findByRole("button", { name: "Assign Seat" }));
    const dlg = await screen.findByRole("dialog");
    expect(within(dlg).getByText("Office · 2 seats available")).toBeInTheDocument();
    await userEvent.click(within(dlg).getByRole("button", { name: "Assign Seat" }));
    expect(await within(dlg).findByText("Choose the employee who will use this seat.")).toBeInTheDocument();
    expect(svc.assignLicense).not.toHaveBeenCalled();
  });
});
