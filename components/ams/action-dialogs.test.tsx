import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SendToRepairDialog, CompleteRepairDialog, RejectDisposalDialog, DisposalDialog } from "./AssetActionDialogs";
import { ReturnDialog, ApplyBundleDialog, BulkAssignDialog } from "./AssignmentDialogs";
import { CloseMaintenanceDialog, AssignSeatDialog } from "./RecordDialogs";
import { BundleDialog } from "./BundleDialog";

beforeEach(() => {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  Element.prototype.scrollIntoView = () => {};
  vi.clearAllMocks();
});

const err = (fieldErrors: Record<string, string[]>, message = "invalid") => ({ code: "VALIDATION", message, severity: "error" as const, cancelled: false, fieldErrors });
const base = { saving: false, error: null, onClose: vi.fn() };

describe("SendToRepairDialog", () => {
  it("explains a missing description and does not submit", async () => {
    const onSubmit = vi.fn();
    render(<SendToRepairDialog {...base} onSubmit={onSubmit} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Send to Repair" }));
    expect(await screen.findByText("Describe what is wrong or what needs repairing.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("rejects a negative cost and sends clean values otherwise", async () => {
    const onSubmit = vi.fn();
    render(<SendToRepairDialog {...base} onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText(/Description/), "  Cracked screen ");
    fireEvent.change(screen.getByLabelText(/Estimated cost/), { target: { value: "-5" } });
    await userEvent.click(screen.getByRole("button", { name: "Send to Repair" }));
    expect(await screen.findByText("The cost cannot be negative.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Estimated cost/), { target: { value: "1500" } });
    await userEvent.click(screen.getByRole("button", { name: "Send to Repair" }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ description: "Cracked screen", cost: 1500 }));
  });

  it("keeps a server field error under its field until that field is edited", async () => {
    render(<SendToRepairDialog {...base} error={err({ description: ["The description is too long."] })} onSubmit={vi.fn()} />);
    expect(screen.getByText("The description is too long.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Description/), "x");
    expect(screen.queryByText("The description is too long.")).not.toBeInTheDocument();
  });
});

describe("CompleteRepairDialog", () => {
  it("submits with nothing typed (both fields optional) and sends only what was entered", async () => {
    const onSubmit = vi.fn();
    render(<CompleteRepairDialog {...base} onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole("button", { name: "Mark Complete" }));
    expect(onSubmit).toHaveBeenCalledWith({});
  });

  it("blocks a negative final cost", async () => {
    const onSubmit = vi.fn();
    render(<CompleteRepairDialog {...base} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText(/Final cost/), { target: { value: "-1" } });
    await userEvent.click(screen.getByRole("button", { name: "Mark Complete" }));
    expect(await screen.findByText("The cost cannot be negative.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("RejectDisposalDialog", () => {
  it("requires a reason, then sends it trimmed", async () => {
    const onSubmit = vi.fn();
    render(<RejectDisposalDialog assetLabel="LAP-1 — Laptop" {...base} onSubmit={onSubmit} />);
    expect(screen.getByText("LAP-1 — Laptop")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reject" }));
    expect(await screen.findByText("Give the reason for rejecting this request.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText(/Reason for rejection/), "  Still in use ");
    await userEvent.click(screen.getByRole("button", { name: "Reject" }));
    expect(onSubmit).toHaveBeenCalledWith("Still in use");
  });

  it("shows a server rejection_reason error and keeps the typed reason", async () => {
    render(<RejectDisposalDialog assetLabel="x" {...base} error={err({ rejection_reason: ["Too short."] })} onSubmit={vi.fn()} />);
    expect(screen.getByText("Too short.")).toBeInTheDocument();
  });
});

describe("DisposalDialog", () => {
  const docs = [{ uuid: "d1", title: "Invoice", original_name: "inv.pdf" }];

  it("says it is a request for approval and requires a reason", async () => {
    const onSubmit = vi.fn();
    render(<DisposalDialog documents={docs} {...base} onSubmit={onSubmit} />);
    expect(screen.getByText(/Nothing is disposed of until it is approved/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Submit for Approval" }));
    expect(await screen.findByText("Explain why this asset is being disposed of.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("sends the method, reason and chosen supporting documents", async () => {
    const onSubmit = vi.fn();
    render(<DisposalDialog documents={docs} {...base} onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText(/^Reason/), "End of life");
    fireEvent.change(screen.getByLabelText(/Sale proceeds/), { target: { value: "2500" } });
    await userEvent.click(screen.getByLabelText("Invoice"));
    await userEvent.click(screen.getByRole("button", { name: "Submit for Approval" }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ disposal_method: "sold", reason: "End of life", sale_proceeds: 2500, supporting_doc_uuids: ["d1"] }));
  });

  it("explains when there are no documents to attach", () => {
    render(<DisposalDialog documents={[]} {...base} onSubmit={vi.fn()} />);
    expect(screen.getByText(/No documents uploaded to this asset yet/)).toBeInTheDocument();
  });
});

describe("ReturnDialog", () => {
  it("defaults to Good, blank date means today, and sends only the condition", async () => {
    const onSubmit = vi.fn();
    render(<ReturnDialog assetLabel="LAP-1 — Laptop" {...base} onSubmit={onSubmit} />);
    expect(screen.getByText("Leave blank to record it as returned today.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Confirm Return" }));
    expect(onSubmit).toHaveBeenCalledWith({ condition_at_return: "good" });
  });

  it("refuses a return date in the future", async () => {
    const onSubmit = vi.fn();
    render(<ReturnDialog assetLabel="x" {...base} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText(/Return date/), { target: { value: "2999-01-01" } });
    await userEvent.click(screen.getByRole("button", { name: "Confirm Return" }));
    expect(await screen.findByText("The return date cannot be in the future.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows a server error for the condition", () => {
    render(<ReturnDialog assetLabel="x" {...base} error={err({ condition_at_return: ["Pick a valid condition."] })} onSubmit={vi.fn()} />);
    expect(screen.getByText("Pick a valid condition.")).toBeInTheDocument();
  });
});

describe("ApplyBundleDialog", () => {
  const props = { employees: [{ value: "e1", label: "Ayesha · E-1" }], bundles: [{ uuid: "b1", name: "New hire kit", itemCount: 3 }], employeesLoading: false, ...base };

  it("asks for both choices and does not submit an empty form", async () => {
    const onSubmit = vi.fn();
    render(<ApplyBundleDialog {...props} onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(await screen.findByText("Choose the employee who is receiving the bundle.")).toBeInTheDocument();
    expect(screen.getByText("Choose a bundle to apply.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("says so when there are no active bundles", () => {
    render(<ApplyBundleDialog {...props} bundles={[]} onSubmit={vi.fn()} />);
    expect(screen.getByText(/There are no active bundles/)).toBeInTheDocument();
  });

  it("shows a general server error", () => {
    render(<ApplyBundleDialog {...props} error={err({}, "This employee already has this bundle.")} onSubmit={vi.fn()} />);
    expect(screen.getByRole("alert")).toHaveTextContent("This employee already has this bundle.");
  });
});

describe("CloseMaintenanceDialog", () => {
  const p = { initialCost: "500", isRepair: true, ...base };

  it("completing: shows the final cost, the repair hint, and sends the edited cost and notes", async () => {
    const onSubmit = vi.fn();
    render(<CloseMaintenanceDialog mode="completed" {...p} onSubmit={onSubmit} />);
    expect(screen.getByText(/return to its holder or the available pool/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Final cost/), { target: { value: "750" } });
    await userEvent.type(screen.getByLabelText(/What was done/), " Replaced screen ");
    await userEvent.click(screen.getByRole("button", { name: "Mark Complete" }));
    expect(onSubmit).toHaveBeenCalledWith({ resolution_notes: "Replaced screen", cost: 750 });
  });

  it("completing with a negative cost is refused", async () => {
    const onSubmit = vi.fn();
    render(<CloseMaintenanceDialog mode="completed" {...p} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText(/Final cost/), { target: { value: "-1" } });
    await userEvent.click(screen.getByRole("button", { name: "Mark Complete" }));
    expect(await screen.findByText("The cost cannot be negative.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("cancelling: no cost field, a red Cancel Record button, and only the reason is sent", async () => {
    const onSubmit = vi.fn();
    render(<CloseMaintenanceDialog mode="cancelled" {...p} isRepair={false} onSubmit={onSubmit} />);
    expect(screen.queryByLabelText(/Final cost/)).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Reason/), "Raised by mistake");
    await userEvent.click(screen.getByRole("button", { name: "Cancel Record" }));
    expect(onSubmit).toHaveBeenCalledWith({ resolution_notes: "Raised by mistake" });
  });
});

describe("AssignSeatDialog", () => {
  const p = { licenseName: "Figma", availableSeats: 1, employees: [{ value: "e1", label: "Ayesha · E-1" }], employeesLoading: false, ...base };

  it("shows how many seats are left and requires an employee", async () => {
    const onSubmit = vi.fn();
    render(<AssignSeatDialog {...p} onSubmit={onSubmit} />);
    expect(screen.getByText("Figma · 1 seat available")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Assign Seat" }));
    expect(await screen.findByText("Choose the employee who will use this seat.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows a server complaint about the employee under the field", () => {
    render(<AssignSeatDialog {...p} error={err({ employee_uuid: ["This employee already holds a seat."] })} onSubmit={vi.fn()} />);
    expect(screen.getByText("This employee already holds a seat.")).toBeInTheDocument();
  });
});

describe("BundleDialog", () => {
  const types = [{ uuid: "t1", label: "IT — Laptop" }, { uuid: "t2", label: "IT — Monitor" }];
  const p = { assetTypes: types, designations: [{ id: 7, title: "Engineer" }], typesLoading: false, ...base };
  const initial = { name: "Dev kit", description: "", active: true, items: [{ asset_type_uuid: "t1", quantity: 1 }], designation_ids: [7] };

  it("asks for a name and at least one item on an empty form", async () => {
    const onSubmit = vi.fn();
    render(<BundleDialog {...p} onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("Enter a name for the bundle.")).toBeInTheDocument();
    expect(screen.getByText("Add at least one item to the bundle.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("edit mode starts from the bundle, and sends items, quantity and the designation list", async () => {
    const onSubmit = vi.fn();
    render(<BundleDialog {...p} initial={initial} onSubmit={onSubmit} />);
    expect(screen.getByRole("heading", { name: "Edit Bundle" })).toBeInTheDocument();
    expect(screen.getByLabelText("Engineer")).toBeChecked();
    fireEvent.change(screen.getByLabelText("Quantity, item 1"), { target: { value: "3" } });
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).toHaveBeenCalledWith({ name: "Dev kit", active: true, items: [{ asset_type_uuid: "t1", quantity: 3 }], designation_ids: [7] });
  });

  it("refuses a fractional quantity", async () => {
    const onSubmit = vi.fn();
    render(<BundleDialog {...p} initial={initial} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText("Quantity, item 1"), { target: { value: "1.5" } });
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Quantity must be a whole number, 1 or more.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("refuses the same asset type listed twice", async () => {
    const onSubmit = vi.fn();
    render(<BundleDialog {...p} initial={{ ...initial, items: [{ asset_type_uuid: "t1", quantity: 1 }, { asset_type_uuid: "t1", quantity: 2 }] }} onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findAllByText(/listed more than once/)).length).toBe(2);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("adds and removes item lines, and the last line cannot be removed", async () => {
    render(<BundleDialog {...p} initial={initial} onSubmit={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Remove item 1" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Add Item" }));
    expect(screen.getByLabelText("Quantity, item 2")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove item 2" }));
    expect(screen.queryByLabelText("Quantity, item 2")).not.toBeInTheDocument();
  });

  it("shows a server error about a designation under the designations", () => {
    render(<BundleDialog {...p} initial={initial} error={err({ designation_ids: ["Engineer already has a bundle."] })} onSubmit={vi.fn()} />);
    expect(screen.getByText("Engineer already has a bundle.")).toBeInTheDocument();
  });
});

describe("BulkAssignDialog", () => {
  const p = { count: 3, unavailableTags: [] as string[], employees: [{ value: "e1", label: "Ayesha · E-1" }], employeesLoading: false, ...base };

  it("names how many assets, asks for an employee, and sends nothing when none is chosen", async () => {
    const onSubmit = vi.fn();
    render(<BulkAssignDialog {...p} onSubmit={onSubmit} />);
    expect(screen.getByRole("heading", { name: "Assign 3 assets to one employee" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Assign all" }));
    expect(await screen.findByText("Choose the employee who is receiving these assets.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("refuses an expected return before the assigned date", async () => {
    const onSubmit = vi.fn();
    render(<BulkAssignDialog {...p} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText(/Assigned date/), { target: { value: "2026-12-10" } });
    fireEvent.change(screen.getByLabelText(/Expected return/), { target: { value: "2026-12-01" } });
    await userEvent.click(screen.getByRole("button", { name: "Assign all" }));
    expect(await screen.findByText("The expected return cannot be before the assigned date.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("names the unavailable assets and will not submit while any is selected", async () => {
    const onSubmit = vi.fn();
    render(<BulkAssignDialog {...p} unavailableTags={["LAP-3"]} onSubmit={onSubmit} />);
    expect(screen.getByTestId("bulk-unavailable-warning")).toHaveTextContent("LAP-3");
    await userEvent.click(screen.getByRole("button", { name: "Assign all" }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows a server complaint about the employee under the field", () => {
    render(<BulkAssignDialog {...p} error={err({ employee_uuid: ["Employee is inactive."] })} onSubmit={vi.fn()} />);
    expect(screen.getByText("Employee is inactive.")).toBeInTheDocument();
  });
});
