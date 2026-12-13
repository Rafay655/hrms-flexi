import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FormDialog } from "./FormDialog";
import { CategoryDialog } from "./CategoryDialog";
import { VendorDialog } from "./VendorDialog";
import { LicenseDialog } from "./LicenseDialog";

beforeEach(() => {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  Element.prototype.scrollIntoView = () => {};
  vi.clearAllMocks();
});

const cat = { uuid: "c1", name: "Laptops", code: "LAP", icon: null, depreciation_method: "straight_line" as const, useful_life_years: 4, residual_value_pct: 10, requires_serial: true, is_active: true, created_at: null };
const ven = { uuid: "v1", name: "Dell", contact_person: null, phone: null, email: null, address: null, ntn_number: null, vendor_type: null, is_active: true };
const err = (fieldErrors: Record<string, string[]>, message = "invalid") => ({ code: "VALIDATION", message, severity: "error" as const, cancelled: false, fieldErrors });

describe("FormDialog", () => {
  const dlg = (dirty: boolean, onClose = vi.fn(), onSubmit = vi.fn()) => render(
    <FormDialog open title="Edit thing" dirty={dirty} saving={false} submitLabel="Save" savingLabel="Saving…" onSubmit={onSubmit} onClose={onClose}><p>body</p></FormDialog>,
  );

  it("closes straight away when nothing was typed", async () => {
    const onClose = vi.fn(); dlg(false, onClose);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("asks before discarding typed input (Cancel or Esc), and keeps editing on request", async () => {
    const onClose = vi.fn(); dlg(true, onClose);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    const confirm = await screen.findByRole("alertdialog");
    expect(confirm).toHaveTextContent("Discard your changes?");
    await userEvent.click(within(confirm).getByRole("button", { name: "Keep editing" }));
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Discard changes" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("submits on Enter and cannot be closed or double-submitted while saving", async () => {
    const onSubmit = vi.fn(), onClose = vi.fn();
    const { rerender } = render(<FormDialog open title="T" dirty saving={false} submitLabel="Save" savingLabel="Saving…" onSubmit={onSubmit} onClose={onClose}><input aria-label="x" /></FormDialog>);
    await userEvent.type(screen.getByLabelText("x"), "a{Enter}");
    expect(onSubmit).toHaveBeenCalledTimes(1);
    rerender(<FormDialog open title="T" dirty saving submitLabel="Save" savingLabel="Saving…" onSubmit={onSubmit} onClose={onClose}><input aria-label="x" /></FormDialog>);
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });
});

describe("FormDialog focus", () => {
  it("returns focus to the button that opened it once it is gone, so a keyboard user does not land back at the top of the page", async () => {
    const { rerender } = render(<button type="button">Open it</button>);
    const trigger = screen.getByRole("button", { name: "Open it" });
    trigger.focus();
    rerender(<><button type="button">Open it</button><FormDialog open title="T" dirty={false} saving={false} submitLabel="Save" savingLabel="Saving…" onSubmit={vi.fn()} onClose={vi.fn()}><p>body</p></FormDialog></>);
    await screen.findByRole("dialog");
    expect(trigger).not.toHaveFocus();   // focus moved into the dialog
    rerender(<button type="button">Open it</button>);   // the page closes it by unmounting, as every AMS page does
    await waitFor(() => expect(screen.getByRole("button", { name: "Open it" })).toHaveFocus());
  });
});

describe("CategoryDialog", () => {
  it("marks required fields and explains what is missing when Create is pressed on an empty form", async () => {
    const onSubmit = vi.fn();
    render(<CategoryDialog saving={false} error={null} onSubmit={onSubmit} onClose={vi.fn()} />);
    expect(screen.getByText("Required")).toBeInTheDocument();
    expect(screen.getByText("Code").closest("label")).toHaveTextContent("(required)");
    expect(screen.getByText("Icon").closest("label")).toHaveTextContent("(optional)");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("Enter a short code, for example LAPTOP.")).toBeInTheDocument();
    expect(screen.getByText("Enter the category name.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("sends clean values (trimmed, blank icon as null)", async () => {
    const onSubmit = vi.fn();
    render(<CategoryDialog saving={false} error={null} onSubmit={onSubmit} onClose={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(/^Code/), "  PHN ");
    await userEvent.type(screen.getByLabelText(/^Name/), "Phones");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(onSubmit).toHaveBeenCalledWith({ code: "PHN", name: "Phones", icon: null, depreciation_method: "straight_line", useful_life_years: 3, residual_value_pct: 10, requires_serial: true, is_active: true });
  });

  it("pre-fills when editing, and does not warn about leaving until something changes", async () => {
    const onClose = vi.fn();
    render(<CategoryDialog category={cat} saving={false} error={null} onSubmit={vi.fn()} onClose={onClose} />);
    expect(screen.getByLabelText(/^Code/)).toHaveValue("LAP");
    expect(screen.getByLabelText(/^Useful life/)).toHaveValue(4);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("rejects a written-down-value category without a residual, and out-of-range life, before sending", async () => {
    const onSubmit = vi.fn();
    render(<CategoryDialog category={cat} saving={false} error={null} onSubmit={onSubmit} onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("combobox", { name: /^Depreciation method/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Written Down Value" }));
    await userEvent.clear(screen.getByLabelText(/^Residual value/));
    expect(screen.getByText("Written-down value needs a residual value above 0%.")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText(/^Useful life/));
    await userEvent.type(screen.getByLabelText(/^Useful life/), "99");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Useful life must be between 1 and 50.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows a server complaint (for example a duplicate code) under its field until that field is edited", async () => {
    render(<CategoryDialog category={cat} saving={false} error={err({ code: ["The code has already been taken."] })} onSubmit={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText("The code has already been taken.")).toBeInTheDocument();
    expect(screen.getByLabelText(/^Code/)).toHaveAttribute("aria-invalid", "true");
    await userEvent.type(screen.getByLabelText(/^Code/), "2");
    expect(screen.queryByText("The code has already been taken.")).not.toBeInTheDocument();
  });

  it("shows a failure that belongs to no field as a message at the top", () => {
    render(<CategoryDialog category={cat} saving={false} error={err({}, "Something went wrong on the server.")} onSubmit={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong on the server.");
  });
});

describe("VendorDialog", () => {
  it("requires only the name, and explains a bad email and over-long values", async () => {
    const onSubmit = vi.fn();
    render(<VendorDialog saving={false} error={null} onSubmit={onSubmit} onClose={vi.fn()} />);
    expect(screen.getByText("Name").closest("label")).toHaveTextContent("(required)");
    for (const l of ["Contact person", "Phone", "Email", "Address", "NTN number", "Vendor type"]) expect(screen.getByText(l).closest("label")).toHaveTextContent("(optional)");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("Enter the vendor name.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Name/), "Dell");
    await userEvent.type(screen.getByLabelText(/^Email/), "not-an-email");
    await userEvent.type(screen.getByLabelText(/^Phone/), "1".repeat(21));
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("Enter a valid email address, for example name@company.com.")).toBeInTheDocument();
    expect(screen.getByText("The phone number can be at most 20 characters.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("sends blanks as null and keeps what was typed when the server refuses", async () => {
    const onSubmit = vi.fn();
    const { rerender } = render(<VendorDialog saving={false} error={null} onSubmit={onSubmit} onClose={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(/^Name/), "Acme");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(onSubmit).toHaveBeenCalledWith({ name: "Acme", contact_person: null, phone: null, email: null, address: null, ntn_number: null, vendor_type: null, is_active: true });
    rerender(<VendorDialog saving={false} error={err({ name: ["That vendor already exists."] })} onSubmit={onSubmit} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("That vendor already exists.")).toBeInTheDocument());
    expect(screen.getByLabelText(/^Name/)).toHaveValue("Acme");
  });

  it("pre-fills on edit", () => {
    render(<VendorDialog vendor={{ ...ven, email: "a@b.co" }} saving={false} error={null} onSubmit={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByLabelText(/^Name/)).toHaveValue("Dell");
    expect(screen.getByLabelText(/^Email/)).toHaveValue("a@b.co");
    expect(screen.getByRole("heading", { name: "Edit Vendor" })).toBeInTheDocument();
  });
});

const lic = { uuid: "l1", name: "Office", publisher_name: "MS", vendor: null, seats_purchased: 5, active_assignments: 1, available_seats: 4, cost_per_seat: "100.00", period_cost: "500.00", billing_term: "annual" as const,
  purchase_date: "2026-01-01", expiry_date: "2027-01-01", expiry_state: "active" as const, notes: null, license_type: "subscription" as const, is_active: true, has_license_key: true, license_key_masked: "••••1234", created_at: null };

describe("LicenseDialog", () => {
  it("requires an expiry date for monthly and annual licences (as the server does), and says so", async () => {
    const onSubmit = vi.fn();
    render(<LicenseDialog saving={false} error={null} onSubmit={onSubmit} onClose={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(/^Name/), "Visio");
    expect(screen.getByText("Expiry date").closest("label")).toHaveTextContent("(required)");
    await userEvent.click(screen.getByRole("button", { name: "Add License" }));
    expect(await screen.findByText("A monthly or annual licence needs an expiry date.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/^Expiry date/), { target: { value: "2027-06-30" } });
    await userEvent.click(screen.getByRole("button", { name: "Add License" }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: "Visio", billing_term: "annual", expiry_date: "2027-06-30", seats_purchased: 1 }));
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty("license_key");   // no key typed: nothing sent
  });

  it("hides the expiry date for a perpetual licence and sends none", async () => {
    const onSubmit = vi.fn();
    render(<LicenseDialog saving={false} error={null} onSubmit={onSubmit} onClose={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(/^Name/), "Figma");
    await userEvent.click(screen.getByRole("combobox", { name: /^Billing term/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Perpetual" }));
    expect(screen.queryByLabelText(/^Expiry date/)).not.toBeInTheDocument();
    expect(screen.getByText("A perpetual licence does not expire.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add License" }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ billing_term: "perpetual", expiry_date: null }));
  });

  it("rejects an expiry before the purchase, zero seats and a negative cost before sending", async () => {
    const onSubmit = vi.fn();
    render(<LicenseDialog saving={false} error={null} onSubmit={onSubmit} onClose={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(/^Name/), "X");
    fireEvent.change(screen.getByLabelText(/^Seats purchased/), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText(/^Cost per seat/), { target: { value: "-1" } });
    fireEvent.change(screen.getByLabelText(/^Purchase date/), { target: { value: "2026-06-01" } });
    fireEvent.change(screen.getByLabelText(/^Expiry date/), { target: { value: "2026-01-01" } });
    await userEvent.click(screen.getByRole("button", { name: "Add License" }));
    expect(await screen.findByText("Seats purchased must be between 1 and 1000000.")).toBeInTheDocument();
    expect(screen.getByText("The cost per seat cannot be negative.")).toBeInTheDocument();
    expect(screen.getByText("The expiry date cannot be before the purchase date.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("edit: leaves the stored key alone unless a new one is typed or Remove is ticked, and offers the Active switch", async () => {
    const onSubmit = vi.fn();
    render(<LicenseDialog license={lic} saving={false} error={null} onSubmit={onSubmit} onClose={vi.fn()} />);
    expect(screen.getByLabelText(/^Name/)).toHaveValue("Office");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty("license_key");
    await userEvent.click(screen.getByLabelText("Remove the stored key"));
    expect(screen.getByLabelText(/^New licence key/)).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSubmit.mock.calls[1][0]).toMatchObject({ license_key: null });
    await userEvent.click(screen.getByRole("switch", { name: "Active" }));
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSubmit.mock.calls[2][0]).toMatchObject({ is_active: false });
  });

  it("shows a server refusal (such as shrinking below the seats in use) under its field and keeps the input", async () => {
    render(<LicenseDialog license={lic} saving={false} error={err({ seats_purchased: ["Cannot reduce below the 3 seats in use."] })} onSubmit={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText("Cannot reduce below the 3 seats in use.")).toBeInTheDocument();
    expect(screen.getByLabelText(/^Seats purchased/)).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText(/^Seats purchased/)).toHaveValue(5);
  });

  it("add: no Active switch (a new licence starts active), and a half-filled form asks before closing", async () => {
    render(<LicenseDialog saving={false} error={null} onSubmit={vi.fn()} onClose={vi.fn()} />);
    expect(screen.queryByRole("switch", { name: "Active" })).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Name/), "half");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("Discard your changes?");
  });
});
