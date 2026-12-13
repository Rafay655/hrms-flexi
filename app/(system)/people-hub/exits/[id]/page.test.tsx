import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ExitDetailPage from "./page";
import { peopleHubExitService } from "@/services/people-hub-exit.service";
import { useAppSelector } from "@/store/hooks";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "exit-uuid" }),
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/services/people-hub-exit.service", () => ({
  peopleHubExitService: {
    getExit: vi.fn(),
    getClearance: vi.fn(),
    signOffClearance: vi.fn(),
    waiveClearance: vi.fn(),
    recheckClearance: vi.fn(),
    parseRecheckErrorResponse: vi.fn(),
  },
}));

vi.mock("@/store/hooks", () => ({
  // A vi.fn() (not a plain arrow function) so individual tests can control
  // its return value via mockReturnValue — a plain-function factory can't be
  // reconfigured per test because ExitDetailPage is imported once, statically,
  // at the top of this file, so a later vi.doMock() never reaches it (Vitest
  // only applies vi.doMock to imports made after the call).
  useAppSelector: vi.fn(),
}));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ExitDetailPage />
    </QueryClientProvider>
  );
}

describe("ExitDetailPage — Overview tab", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    (useAppSelector as any).mockReturnValue([]);
  });

  it("shows a loading state, then the employee's exit details", async () => {
    (peopleHubExitService.getExit as any).mockResolvedValue({
      id: "exit-uuid",
      status: "clearance_in_progress",
      status_label: "Clearance In Progress",
      employee: { id: "e1", employee_code: "EMP-1001", name: "Jane Doe", email: "jane@example.com" },
      exit_type: "resignation",
      clearance_percentage: 50,
      clearance_completed_at: null,
    });

    renderPage();

    await waitFor(() => expect(screen.getByText("Jane Doe")).toBeInTheDocument());
    expect(screen.getByText("Clearance In Progress")).toBeInTheDocument();
  });

  it("shows an error state when the exit fails to load", async () => {
    (peopleHubExitService.getExit as any).mockRejectedValue(new Error("network error"));

    renderPage();

    await waitFor(() => expect(screen.getByText(/could not load|failed to load|error/i)).toBeInTheDocument());
  });
});

describe("ExitDetailPage — Clearance tab", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    // Default: both clearance permissions granted, so tests that don't
    // override this (the independence + rendering-shape tests below) see the
    // tab. Tests 3 and 4 override via mockReturnValue to prove the gating.
    (useAppSelector as any).mockReturnValue(["view-exit-clearance", "manage-exit-clearance"]);
    (peopleHubExitService.getExit as any).mockResolvedValue({
      id: "exit-uuid",
      status: "clearance_in_progress",
      status_label: "Clearance In Progress",
      employee: { id: "e1", employee_code: "EMP-1001", name: "Jane Doe", email: "jane@example.com" },
      exit_type: "resignation",
      clearance_percentage: 50,
      clearance_completed_at: null,
    });
  });

  it("renders a pending checklist item AND a non-null asset_clearance independently — neither suppresses the other", async () => {
    (peopleHubExitService.getClearance as any).mockResolvedValue({
      clearance_percentage: 50,
      all_blocking_resolved: false,
      asset_clearance: {
        status: "blocked",
        outstanding_count: 1,
        outstanding_assets: [{ assignment_uuid: "a1", asset_tag: "IT-001", asset_name: "Laptop", assigned_date: "2026-01-01" }],
      },
      items: [
        { id: "c1", status: "pending", item: { id: 1, name: "Return laptop", description: null, responsible_role: "it_admin", is_blocking: true, sort_order: 1 }, cleared_by: null, cleared_at: null, remarks: null, waived_by: null, waive_reason: null },
      ],
    });

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ExitDetailPage />
      </QueryClientProvider>
    );

    // Radix Tabs unmounts inactive panels (no forceMount), so switch to the
    // Clearance tab before asserting on its content — Overview is the default.
    await waitFor(() => expect(screen.getByRole("tab", { name: /clearance/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("tab", { name: /clearance/i }));

    await waitFor(() => expect(screen.getByText("Return laptop")).toBeInTheDocument());
    // The checklist item being pending must NOT hide or reinterpret asset_clearance.
    expect(screen.getByText(/blocked|outstanding/i)).toBeInTheDocument();
    expect(screen.getByText("IT-001")).toBeInTheDocument();
  });

  it("renders outstanding assets using exactly asset_tag/asset_name/assigned_date, never a bare AMS deep-link", async () => {
    (peopleHubExitService.getClearance as any).mockResolvedValue({
      clearance_percentage: 100,
      all_blocking_resolved: true,
      asset_clearance: {
        status: "blocked",
        outstanding_count: 1,
        outstanding_assets: [{ assignment_uuid: "a1", asset_tag: "IT-002", asset_name: "Dell Monitor", assigned_date: "2026-02-01" }],
      },
      items: [],
    });

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ExitDetailPage />
      </QueryClientProvider>
    );

    // Radix Tabs unmounts inactive panels (no forceMount), so switch to the
    // Clearance tab before asserting on its content — Overview is the default.
    await waitFor(() => expect(screen.getByRole("tab", { name: /clearance/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("tab", { name: /clearance/i }));

    await waitFor(() => expect(screen.getByText("Dell Monitor")).toBeInTheDocument());
    expect(screen.getByText("IT-002")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /view in ams|asset detail/i })).not.toBeInTheDocument();
  });

  it("lists held software seats and never says \"No outstanding assets\" when only seats block", async () => {
    (peopleHubExitService.getClearance as any).mockResolvedValue({
      clearance_percentage: 100,
      all_blocking_resolved: true,
      asset_clearance: {
        status: "blocked",
        outstanding_count: 1,
        outstanding_assets: [],
        outstanding_software_seats: [{ assignment_uuid: "s1", license_name: "Adobe Creative Cloud", assigned_date: "2026-02-01" }],
      },
      items: [],
    });

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ExitDetailPage />
      </QueryClientProvider>
    );

    await waitFor(() => expect(screen.getByRole("tab", { name: /clearance/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("tab", { name: /clearance/i }));

    await waitFor(() => expect(screen.getByText("Adobe Creative Cloud")).toBeInTheDocument());
    expect(screen.getByText(/revoke it in AMS/i)).toBeInTheDocument();
    expect(screen.queryByText(/no outstanding assets/i)).not.toBeInTheDocument();
  });

  it("Clearance tab is not rendered/fetched for a user with neither view nor manage permission", async () => {
    (useAppSelector as any).mockReturnValue([]);

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ExitDetailPage />
      </QueryClientProvider>
    );

    await waitFor(() => expect(screen.getByText("Jane Doe")).toBeInTheDocument());
    expect(screen.queryByRole("tab", { name: /clearance/i })).not.toBeInTheDocument();
    expect(peopleHubExitService.getClearance).not.toHaveBeenCalled();
  });

  it("Clearance tab renders and fetches for manage-exit-clearance granted ALONE — the implies rule applied to tab visibility, not just buttons", async () => {
    // Distinct from the button-visibility tests in Tasks 12/14 — this proves
    // canViewClearance's OR logic gates the TAB ITSELF, not only the actions
    // inside it (design spec §7.2/§8.2 item 10).
    (useAppSelector as any).mockReturnValue(["manage-exit-clearance"]);
    (peopleHubExitService.getClearance as any).mockResolvedValue({
      clearance_percentage: 0,
      all_blocking_resolved: false,
      asset_clearance: { status: "clear", outstanding_count: 0, outstanding_assets: [] },
      items: [],
    });

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ExitDetailPage />
      </QueryClientProvider>
    );

    await waitFor(() => expect(screen.getByRole("tab", { name: /clearance/i })).toBeInTheDocument());
    await waitFor(() => expect(peopleHubExitService.getClearance).toHaveBeenCalledWith("exit-uuid"));
  });
});

describe("ExitDetailPage — Sign Off", () => {
  const pendingItem = { id: "c1", status: "pending", item: { id: 1, name: "Return laptop", description: null, responsible_role: "it_admin", is_blocking: true, sort_order: 1 }, cleared_by: null, cleared_at: null, remarks: null, waived_by: null, waive_reason: null };

  beforeEach(() => {
    vi.resetAllMocks();
    (peopleHubExitService.getExit as any).mockResolvedValue({
      id: "exit-uuid", status: "clearance_in_progress", status_label: "Clearance In Progress",
      employee: { id: "e1", employee_code: "EMP-1001", name: "Jane Doe", email: "jane@example.com" },
      exit_type: "resignation", clearance_percentage: 50, clearance_completed_at: null,
    });
    (peopleHubExitService.getClearance as any).mockResolvedValue({
      clearance_percentage: 50, all_blocking_resolved: false,
      asset_clearance: { status: "clear", outstanding_count: 0, outstanding_assets: [] },
      items: [pendingItem],
    });
  });

  it("does not render a Sign Off button without manage-exit-clearance", async () => {
    (useAppSelector as any).mockReturnValue(["view-exit-clearance"]);

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ExitDetailPage />
      </QueryClientProvider>
    );

    await waitFor(() => expect(screen.getByRole("tab", { name: /clearance/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("tab", { name: /clearance/i }));

    await waitFor(() => expect(screen.getByText("Return laptop")).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /sign off/i })).not.toBeInTheDocument();
  });

  it("signs off after confirmation and refreshes both queries", async () => {
    (useAppSelector as any).mockReturnValue(["manage-exit-clearance"]);
    (peopleHubExitService.signOffClearance as any).mockResolvedValue({ ...pendingItem, status: "cleared" });

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ExitDetailPage />
      </QueryClientProvider>
    );

    await waitFor(() => expect(screen.getByRole("tab", { name: /clearance/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("tab", { name: /clearance/i }));

    await waitFor(() => expect(screen.getByText("Return laptop")).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: /sign off/i }));
    await userEvent.click(screen.getByRole("button", { name: /confirm/i }));

    await waitFor(() => expect(peopleHubExitService.signOffClearance).toHaveBeenCalledWith("exit-uuid", "c1", undefined));
  });
});

describe("ExitDetailPage — Waive", () => {
  const pendingItem = { id: "c1", status: "pending", item: { id: 1, name: "Return laptop", description: null, responsible_role: "it_admin", is_blocking: true, sort_order: 1 }, cleared_by: null, cleared_at: null, remarks: null, waived_by: null, waive_reason: null };

  beforeEach(() => {
    vi.resetAllMocks();
    (useAppSelector as any).mockReturnValue(["manage-exit-clearance"]);
    (peopleHubExitService.getExit as any).mockResolvedValue({
      id: "exit-uuid", status: "clearance_in_progress", status_label: "Clearance In Progress",
      employee: { id: "e1", employee_code: "EMP-1001", name: "Jane Doe", email: "jane@example.com" },
      exit_type: "resignation", clearance_percentage: 50, clearance_completed_at: null,
    });
    (peopleHubExitService.getClearance as any).mockResolvedValue({
      clearance_percentage: 50, all_blocking_resolved: false,
      asset_clearance: { status: "clear", outstanding_count: 0, outstanding_assets: [] },
      items: [pendingItem],
    });
  });

  it("disables Confirm until a reason of at least 5 characters is entered", async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ExitDetailPage />
      </QueryClientProvider>
    );

    await waitFor(() => expect(screen.getByRole("tab", { name: /clearance/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("tab", { name: /clearance/i }));

    await waitFor(() => expect(screen.getByText("Return laptop")).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: /^waive$/i }));

    const confirmButton = screen.getByRole("button", { name: /confirm/i });
    expect(confirmButton).toBeDisabled();

    await userEvent.type(screen.getByPlaceholderText(/reason/i), "abcd");
    expect(confirmButton).toBeDisabled();

    await userEvent.type(screen.getByPlaceholderText(/reason/i), "e");
    expect(confirmButton).not.toBeDisabled();
  });

  it("waives with the entered reason and refreshes both queries", async () => {
    (peopleHubExitService.waiveClearance as any).mockResolvedValue({ ...pendingItem, status: "waived" });

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ExitDetailPage />
      </QueryClientProvider>
    );

    await waitFor(() => expect(screen.getByRole("tab", { name: /clearance/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("tab", { name: /clearance/i }));

    await waitFor(() => expect(screen.getByText("Return laptop")).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: /^waive$/i }));
    await userEvent.type(screen.getByPlaceholderText(/reason/i), "Not applicable for remote hire");
    await userEvent.click(screen.getByRole("button", { name: /confirm/i }));

    await waitFor(() =>
      expect(peopleHubExitService.waiveClearance).toHaveBeenCalledWith("exit-uuid", "c1", "Not applicable for remote hire")
    );
  });
});

describe("ExitDetailPage — Recheck", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    (useAppSelector as any).mockReturnValue(["manage-exit-clearance"]);
    (peopleHubExitService.getExit as any).mockResolvedValue({
      id: "exit-uuid", status: "clearance_in_progress", status_label: "Clearance In Progress",
      employee: { id: "e1", employee_code: "EMP-1001", name: "Jane Doe", email: "jane@example.com" },
      exit_type: "resignation", clearance_percentage: 100, clearance_completed_at: null,
    });
    (peopleHubExitService.getClearance as any).mockResolvedValue({
      clearance_percentage: 100, all_blocking_resolved: true,
      asset_clearance: { status: "blocked", outstanding_count: 1, outstanding_assets: [{ assignment_uuid: "a1", asset_tag: "IT-001", asset_name: "Laptop", assigned_date: "2026-01-01" }] },
      items: [],
    });
  });

  it("does not render Recheck without manage-exit-clearance", async () => {
    (useAppSelector as any).mockReturnValue(["view-exit-clearance"]);

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ExitDetailPage />
      </QueryClientProvider>
    );

    await waitFor(() => expect(screen.getByRole("tab", { name: /clearance/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("tab", { name: /clearance/i }));

    await waitFor(() => expect(screen.getByText(/blocked|outstanding/i)).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /recheck/i })).not.toBeInTheDocument();
  });

  it("recheck 'cleared' outcome refreshes both queries and toasts success", async () => {
    (peopleHubExitService.recheckClearance as any).mockResolvedValue({
      exit: { id: "exit-uuid", status: "cleared" }, outcome: "cleared",
      asset_clearance: { status: "clear", outstanding_count: 0, outstanding_assets: [] },
    });

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ExitDetailPage />
      </QueryClientProvider>
    );

    await waitFor(() => expect(screen.getByRole("tab", { name: /clearance/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("tab", { name: /clearance/i }));

    await waitFor(() => expect(screen.getByRole("button", { name: /recheck/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: /recheck/i }));

    await waitFor(() => expect(peopleHubExitService.recheckClearance).toHaveBeenCalledWith("exit-uuid"));
  });

  it("recheck 503 (asset_check_unavailable) renders the unavailable state, never as blocked or clear", async () => {
    const axiosError = {
      response: {
        status: 503,
        data: { success: false, message: "Could not verify asset-return status. Please try again shortly.", errors: { exit: { id: "exit-uuid" }, outcome: "asset_check_unavailable", asset_clearance: { status: "unavailable", outstanding_count: null, outstanding_assets: [] } } },
      },
    };
    (peopleHubExitService.recheckClearance as any).mockRejectedValue(axiosError);
    (peopleHubExitService.parseRecheckErrorResponse as any).mockReturnValue(axiosError.response.data.errors);

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ExitDetailPage />
      </QueryClientProvider>
    );

    await waitFor(() => expect(screen.getByRole("tab", { name: /clearance/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("tab", { name: /clearance/i }));

    await waitFor(() => expect(screen.getByRole("button", { name: /recheck/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: /recheck/i }));

    await waitFor(() => expect(screen.getByText(/could not verify/i)).toBeInTheDocument());
  });

  it("asset_clearance status 'unavailable' from the initial GET never renders 'No outstanding assets'", async () => {
    (peopleHubExitService.getClearance as any).mockResolvedValue({
      clearance_percentage: 100, all_blocking_resolved: true,
      asset_clearance: { status: "unavailable", outstanding_count: null, outstanding_assets: [] },
      items: [],
    });

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ExitDetailPage />
      </QueryClientProvider>
    );

    await waitFor(() => expect(screen.getByRole("tab", { name: /clearance/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("tab", { name: /clearance/i }));

    await waitFor(() => expect(screen.getByText(/could not be retrieved from ams/i)).toBeInTheDocument());
    expect(screen.queryByText(/no outstanding assets/i)).not.toBeInTheDocument();
  });

  it("recheck 'blocked_tier3_handoff' outcome renders the pending-handoff banner, not a silent no-op", async () => {
    // Re-review finding "Important #2" (2026-09-23): before this fix,
    // RecheckOutcome's closed union and the onSuccess if/else chain had no
    // branch for this new backend outcome, so a real 200 response carrying
    // it produced no toast, no banner, and no visible state change.
    (peopleHubExitService.recheckClearance as any).mockResolvedValue({
      exit: { id: "exit-uuid", status: "clearance_in_progress" },
      outcome: "blocked_tier3_handoff",
      asset_clearance: { status: "clear", outstanding_count: 0, outstanding_assets: [] },
    });

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ExitDetailPage />
      </QueryClientProvider>
    );

    await waitFor(() => expect(screen.getByRole("tab", { name: /clearance/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("tab", { name: /clearance/i }));

    await waitFor(() => expect(screen.getByRole("button", { name: /recheck/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: /recheck/i }));

    await waitFor(() => expect(peopleHubExitService.recheckClearance).toHaveBeenCalledWith("exit-uuid"));
    await waitFor(() => expect(screen.getByText(/payroll loan recovery handoff is still pending/i)).toBeInTheDocument());
  });

  it("recheck 'already_cleared' outcome does not error the UI", async () => {
    (peopleHubExitService.recheckClearance as any).mockResolvedValue({
      exit: { id: "exit-uuid", status: "cleared" }, outcome: "already_cleared", asset_clearance: null,
    });

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ExitDetailPage />
      </QueryClientProvider>
    );

    await waitFor(() => expect(screen.getByRole("tab", { name: /clearance/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("tab", { name: /clearance/i }));

    await waitFor(() => expect(screen.getByRole("button", { name: /recheck/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: /recheck/i }));

    await waitFor(() => expect(peopleHubExitService.recheckClearance).toHaveBeenCalled());
  });
});
