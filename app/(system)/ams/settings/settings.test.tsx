import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Page from "./page";

const svc = vi.hoisted(() => ({ getSettings: vi.fn(), updateSettings: vi.fn() }));
const auth = vi.hoisted(() => ({ permissions: ["ams.settings.manage"] as string[] }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/services/ams.service", () => ({ amsService: svc }));
vi.mock("@/store/hooks", () => ({ useAppSelector: (fn: (s: unknown) => unknown) => fn({ auth: { permissions: auth.permissions } }) }));
vi.mock("sonner", () => ({ toast }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const settings = (over = {}) => ({ asset_tag_format: null, asset_tag_seq_digits: 3, handover_terms: null, default_depreciation_method: null, default_useful_life_years: null, default_residual_value_pct: null, depreciation_locked_through: null,
  effective: { asset_tag_format: "{CAT}-{YEAR}-{SEQ}", handover_terms: "Standard terms text", default_depreciation_method: "straight_line", default_useful_life_years: 3, default_residual_value_pct: 10 }, example_tag: "IT-2026-001", ...over });
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);

beforeEach(() => { vi.clearAllMocks(); auth.permissions = ["ams.settings.manage"]; svc.getSettings.mockResolvedValue(settings()); });

describe("AMS settings (R-B7)", () => {
  it("shows the standard values as placeholders and a live example tag", async () => {
    wrap();
    expect(await screen.findByLabelText("Format")).toHaveAttribute("placeholder", "{CAT}-{YEAR}-{SEQ}");
    expect(screen.getByLabelText(/Terms and conditions/)).toHaveAttribute("placeholder", "Standard terms text");
    expect(screen.getByTestId("tag-example")).toHaveTextContent(`IT-${new Date().getFullYear()}-001`);
    fireEvent.change(screen.getByLabelText("Format"), { target: { value: "AST/{CAT}/{SEQ}" } });
    await userEvent.clear(screen.getByLabelText(/^Number digits/)); await userEvent.type(screen.getByLabelText(/^Number digits/), "5");
    expect(screen.getByTestId("tag-example")).toHaveTextContent("AST/IT/00001");
  });

  it("saves the form, sending blank values as null so the server falls back to its defaults", async () => {
    svc.updateSettings.mockResolvedValue(settings());
    wrap();
    await userEvent.type(await screen.findByLabelText(/Terms and conditions/), "Acme policy");
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() => expect(svc.updateSettings).toHaveBeenCalled());
    expect(svc.updateSettings.mock.calls[0][0]).toEqual({ asset_tag_format: null, asset_tag_seq_digits: 3, handover_terms: "Acme policy", default_depreciation_method: null, default_useful_life_years: null, default_residual_value_pct: null, depreciation_locked_through: null });
    expect(await screen.findByRole("heading",{name:"Settings saved"})).toBeInTheDocument();
  });

  it("pre-fills stored values and shows server validation errors", async () => {
    svc.getSettings.mockResolvedValue(settings({ asset_tag_format: "X-{SEQ}", default_depreciation_method: "wdv", default_useful_life_years: 5, default_residual_value_pct: 15 }));
    svc.updateSettings.mockRejectedValue({ response: { data: { errors: { asset_tag_format: ["The tag format must contain {SEQ} exactly once."] } } } });
    wrap();
    expect(await screen.findByLabelText("Format")).toHaveValue("X-{SEQ}");
    expect(screen.getByLabelText("Method")).toHaveValue("wdv");
    await userEvent.type(screen.getByLabelText(/Terms and conditions/), "x");   // nothing to save until something changes
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }));
    expect(await screen.findByText("The tag format must contain {SEQ} exactly once.")).toBeInTheDocument();
    expect(screen.getByText("The tag format must contain {SEQ} exactly once.", { selector: "p" })).toBeInTheDocument();   // and under the field
  });

  it("blocks a written-down-value default without a residual", async () => {
    wrap();
    await userEvent.selectOptions(await screen.findByLabelText("Method"), "wdv");
    expect(screen.getByRole("alert")).toHaveTextContent(/residual value above 0/i);
    expect(screen.getByRole("button", { name: "Save settings" })).toBeDisabled();
  });

  it("saves the depreciation lock date, warns when it is moved earlier, and sends null when cleared", async () => {
    svc.getSettings.mockResolvedValue(settings({ depreciation_locked_through: "2026-06-30" }));
    svc.updateSettings.mockResolvedValue(settings());
    wrap();
    const lock = await screen.findByLabelText("Depreciation locked through");
    expect(lock).toHaveValue("2026-06-30");
    expect(screen.queryByText(/reopens closed periods/)).not.toBeInTheDocument();
    fireEvent.change(lock, { target: { value: "2026-03-31" } });
    expect(screen.getByRole("alert", { name: "" })).toHaveTextContent(/reopens closed periods/);
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() => expect(svc.updateSettings).toHaveBeenCalledTimes(1));
    expect(svc.updateSettings.mock.calls[0][0]).toMatchObject({ depreciation_locked_through: "2026-03-31" });
    await userEvent.click(await screen.findByRole("button",{name:"Done"}));
    fireEvent.change(lock, { target: { value: "" } });
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() => expect(svc.updateSettings).toHaveBeenCalledTimes(2));
    expect(svc.updateSettings.mock.calls[1][0]).toMatchObject({ depreciation_locked_through: null });
  });

  it("is read-only without the manage permission", async () => {
    auth.permissions = ["ams.category.manage"];
    wrap();
    expect(await screen.findByLabelText("Format")).toBeDisabled();
    expect(screen.getByText(/view these settings but not change/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save settings" })).not.toBeInTheDocument();
  });

  it("explains a refused load", async () => {
    svc.getSettings.mockRejectedValue({ response: { status: 403 } });
    wrap();
    expect(await screen.findByText(/do not have access to the AMS settings/i)).toBeInTheDocument();
  });
});

describe("AMS settings form behaviour", () => {
  it("says there is nothing to save until something changes, then offers Discard, and the page warns before leaving", async () => {
    wrap();
    const save = await screen.findByRole("button", { name: "Save settings" });
    expect(save).toBeDisabled();
    expect(screen.getByTestId("save-state")).toHaveTextContent("All changes saved.");
    await userEvent.type(screen.getByLabelText(/Terms and conditions/), "Acme");
    expect(save).toBeEnabled();
    expect(screen.getByTestId("save-state")).toHaveTextContent("You have unsaved changes.");
    await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(screen.getByLabelText(/Terms and conditions/)).toHaveValue("");
    expect(screen.getByTestId("save-state")).toHaveTextContent("All changes saved.");
  });

  it("marks Number digits as the one required field and explains a bad tag format under it before sending", async () => {
    wrap();
    expect((await screen.findByText("Number digits")).closest("label")).toHaveTextContent("(required)");
    fireEvent.change(screen.getByLabelText("Format"), { target: { value: "{CAT}-{YEAR}" } });
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }));
    expect(await screen.findByText("The tag format must contain {SEQ} exactly once.")).toBeInTheDocument();
    expect(screen.getByLabelText("Format")).toHaveAttribute("aria-invalid", "true");
    expect(svc.updateSettings).not.toHaveBeenCalled();
  });

  it("rejects digits and useful life outside the allowed range, and a future lock date, without calling the server", async () => {
    wrap();
    fireEvent.change(await screen.findByLabelText(/^Number digits/), { target: { value: "12" } });
    fireEvent.change(screen.getByLabelText("Useful life (years)"), { target: { value: "99" } });
    fireEvent.change(screen.getByLabelText("Depreciation locked through"), { target: { value: "2999-01-01" } });
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }));
    expect(await screen.findByText("Number of digits must be between 2 and 8.")).toBeInTheDocument();
    expect(screen.getByText("Useful life must be between 1 and 50.")).toBeInTheDocument();
    expect(screen.getByText("The lock date cannot be in the future.")).toBeInTheDocument();
    expect(svc.updateSettings).not.toHaveBeenCalled();
  });

  it("shows the written-down-value residual problem under the residual field itself", async () => {
    wrap();
    await userEvent.selectOptions(await screen.findByLabelText("Method"), "wdv");
    expect(screen.getByLabelText("Residual value (%)")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Written-down value needs a residual value above 0%.")).toBeInTheDocument();
  });
});
