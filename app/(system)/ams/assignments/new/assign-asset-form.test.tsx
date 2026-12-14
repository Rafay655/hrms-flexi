import Link from "next/link";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {AssignmentCreateForm as Page} from "@/components/ams/AssignmentCreateForm";

vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { roles: [], permissions: ["ams.asset.view", "ams.asset.manage", "ams.assignment.manage", "ams.maintenance.manage", "ams.category.manage", "ams.disposal.initiate", "ams.handovernote.sign"] } }) }));
const svc = vi.hoisted(() => ({ getAssets: vi.fn(), createAssignment: vi.fn() }));
const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("@/services/employee.service", () => ({ employeeService: { getAll: vi.fn().mockResolvedValue([{ uuid: "e1", name: "Sara Khan", employee_code: "E001" }, { uuid: "e2", name: "Omar Ali", employee_code: "E002" }]) } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push, replace: nav.replace }) }));
vi.mock("sonner", () => ({ toast }));

const asset = (n: number) => ({ uuid: `u${n}`, asset_tag: `LAP-${n}`, name: `Laptop ${n}`, status: "available" });
const wrap = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <Link href="/ams/assets">Assets menu</Link>
    <Page />
  </QueryClientProvider>,
);

async function pickEmployee(name = /Sara Khan/) {
  await userEvent.click(screen.getByRole("combobox", { name: /^Employee/ }));
  await userEvent.click(await screen.findByText(name));
}
async function pickAsset() {
  await screen.findByRole("option", { name: /LAP-1/ });
  await userEvent.selectOptions(screen.getByLabelText("Available assets"), "u1");
}

describe("Assign Asset form", () => {
  beforeEach(() => {
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => {};
    Element.prototype.releasePointerCapture = () => {};
    Element.prototype.scrollIntoView = () => {};
    vi.clearAllMocks();
    svc.getAssets.mockResolvedValue({ data: [asset(1), asset(2)], meta: { total: 2, current_page: 1, last_page: 1 } });
    svc.createAssignment.mockResolvedValue({ uuid: "a1" });
  });

  it("marks what is required and what is optional", async () => {
    wrap();
    await screen.findByRole("option", { name: /LAP-1/ });
    expect(screen.getByText("Required")).toBeInTheDocument();
    for (const name of [/^Employee/, /^Asset/, /^Assigned date/, /^Condition at issue/]) expect(screen.getByLabelText(name)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Remarks/)).toBeInTheDocument();
    expect(screen.getByText("Remarks").closest("label")).toHaveTextContent("(optional)");
    expect(screen.getByText("Employee").closest("label")).toHaveTextContent("(required)");
  });

  it("does not shout before anything is tried, then explains each missing field under it when Assign is pressed", async () => {
    wrap();
    await screen.findByRole("option", { name: /LAP-1/ });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Assign & Generate Handover Note/ }));
    expect(await screen.findByText("Choose the employee who is receiving the asset.")).toBeInTheDocument();
    expect(screen.getByText("Choose an available asset to hand over.")).toBeInTheDocument();
    expect(svc.createAssignment).not.toHaveBeenCalled();
    expect(screen.getByRole("combobox", { name: /^Employee/ })).toHaveAttribute("aria-invalid", "true");
  });

  it("sends the assignment with the optional remarks and goes back to the list", async () => {
    wrap();
    await pickEmployee();
    await pickAsset();
    await userEvent.type(screen.getByLabelText(/^Remarks/), "Charger included");
    await userEvent.click(screen.getByRole("button", { name: /Assign & Generate Handover Note/ }));
    await waitFor(() => expect(svc.createAssignment).toHaveBeenCalledTimes(1));
    expect(svc.createAssignment.mock.calls[0][0]).toMatchObject({ employee_uuid: "e1", asset_uuid: "u1", remarks: "Charger included", condition_at_issue: "new", assignment_type: "permanent" });
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/ams/assignments"));   // replace, so the guard's extra history entry is consumed
  });

  it("puts a server complaint under its field and keeps everything that was typed", async () => {
    svc.createAssignment.mockRejectedValue({ response: { status: 422, data: { message: "The given data was invalid.", errors: { asset_uuid: ["This asset is no longer available."] } } } });
    wrap();
    await pickEmployee();
    await pickAsset();
    await userEvent.type(screen.getByLabelText(/^Remarks/), "keep me");
    await userEvent.click(screen.getByRole("button", { name: /Assign & Generate Handover Note/ }));
    expect(await screen.findByText("This asset is no longer available.")).toBeInTheDocument();
    expect(screen.getByLabelText(/^Remarks/)).toHaveValue("keep me");
    expect(screen.getByTestId("picked-asset")).toHaveTextContent("LAP-1");
    expect(nav.push).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();           // a field problem is shown at the field, not as a vague toast
  });

  it("shows a message for a failure that belongs to no field", async () => {
    svc.createAssignment.mockRejectedValue({ response: { status: 500, data: {} } });
    wrap();
    await pickEmployee();
    await pickAsset();
    await userEvent.click(screen.getByRole("button", { name: /Assign & Generate Handover Note/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
  });

  it("only offers a return date for temporary or project assignments, and it must come after the handover date", async () => {
    wrap();
    await screen.findByRole("option", { name: /LAP-1/ });
    expect(screen.queryByLabelText(/^Expected return date/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("combobox", { name: /^Assignment type/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Temporary" }));
    const ret = screen.getByLabelText(/^Expected return date/);
    expect(ret.closest("div")).toHaveTextContent("(optional)");
    fireEvent.change(screen.getByLabelText(/^Assigned date/), { target: { value: "2026-12-10" } });
    fireEvent.change(ret, { target: { value: "2026-12-05" } });
    await userEvent.click(screen.getByRole("button", { name: /Assign & Generate Handover Note/ }));
    expect(await screen.findByText("The return date must be after the handover date.")).toBeInTheDocument();
  });

  it("asks before leaving by an in-app link once something has been entered, and not before", async () => {
    wrap();
    await screen.findByRole("option", { name: /LAP-1/ });
    await userEvent.click(screen.getByText("Assets menu"));                       // nothing entered yet: no dialog
    expect(screen.queryByText("Leave without saving?")).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/^Remarks/), "half written");
    await userEvent.click(screen.getByText("Assets menu"));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Leave without saving?")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(nav.push).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/^Remarks/)).toHaveValue("half written");

    await userEvent.click(screen.getByText("Assets menu"));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Leave without saving" }));
    expect(nav.push).toHaveBeenCalledWith("/ams/assets");
  });

  it("Cancel is a link, so it is covered by the same warning", async () => {
    wrap();
    await screen.findByRole("option", { name: /LAP-1/ });
    expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute("href", "/ams/assignments");
  });
});
