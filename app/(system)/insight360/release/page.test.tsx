import { checkAccessibility } from "../checkAccessibility";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import Page from "./page";

const access = vi.hoisted(() => ({ permissions: ["insight360.view", "insight360.release.view"] }));
vi.mock("@/store/hooks", () => ({ useAppSelector: () => access.permissions }));
vi.mock("@/lib/api", () => ({ api: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }));

const wave = "/insight360/catalogue/wave-3";
const report = {
  key: "graphs_employee_by_departments", name: "Departments", technical_status: "passed",
  reconciliation: { status: "passed", reconciled_at: "2026-12-21T08:00:00Z", review: { uuid: "review-1", version: 2, source: { row_count: 3, metric_value: 0 }, report: { row_count: 3, metric_value: 0 } } },
  signoff_status: "pending_sme", can_manage: true, can_signoff: true,
};

function openPage(graphAccess = false, unavailable = false, blockers = 8, manage = false) {
  if (graphAccess) access.permissions.push("insight360.catalogue.view");
  const responses: Record<string, unknown> = {
    "/insight360/release/inventory": { categories: [], reports: [], summary: { total: 185, closed: 185, executable_launch_reports: 153, launch_candidates: 153 } },
    "/insight360/release/readiness": { checks: manage ? [{ key: "recovery", revision: "decision-1", label: "Queue recovery", status: "pending", target: "Retry safely", verified_by: "Private reviewer", evidence: "Previous review" }] : [], permissions: { can_manage: manage }, summary: { passed: 8, total: 19, open_release_blockers: blockers, open_required_checks: 2, release_ready: false } },
    "/insight360/release/audits": { runs: [] },
    "/insight360/analytics/refresh-jobs": ["running", "failed", "success"].map((status, index) => ({
      uuid: "refresh-" + index, job_type: "catalogue", status, records_processed: index === 2 ? 0 : null,
      started_at: "2026-12-23T08:00:00Z", duration_ms: null, error_message: "Legacy private detail",
    })),
    [wave]: { reports: [report, { ...report, key: "graphs_employee_by_types", name: "Types" }] },
  };
  vi.mocked(api.get).mockImplementation(async (url) => {
    if (!(url in responses) || (url === wave && unavailable)) throw new Error("Forbidden");
    return { data: { data: responses[url] } };
  });
  vi.mocked(api.put).mockResolvedValue({ data: { data: {} } });
  vi.mocked(api.post).mockResolvedValue({ data: { data: {} } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><Page /></QueryClientProvider>);
  return client;
}

afterEach(() => {
  cleanup();
  access.permissions = ["insight360.view", "insight360.release.view"];
  vi.resetAllMocks();
});

it("loads the checklist without requesting restricted graphs for release viewers", async () => {
  openPage();
  expect(await screen.findByText("Checks complete")).toBeTruthy();
  expect(vi.mocked(api.get).mock.calls.map(([url]) => url)).not.toContain(wave);
  expect(screen.queryByText(/Report sign-off/)).toBeNull();
  expect(screen.queryByLabelText("Select a graph report")).toBeNull();
});

it("shows a safe reference for failed refreshes and distinguishes missing counts from zero", async () => {
  access.permissions.push("insight360.snapshot.manage");
  openPage();
  expect(await screen.findByText("refresh-1")).toBeTruthy();
  expect(screen.queryByText(/Legacy private detail/)).toBeNull();
  const history = screen.getByRole("table", { name: "Insight360 refresh job history" });
  const counts = [...history.querySelectorAll("tbody tr")].map(row => row.children[2].textContent);
  expect(counts).toEqual(["—", "—", "0"]);
  await checkAccessibility();
});

it("keeps the result visible without displaying manual notes or reviewer names for viewers", async () => {
  const client = openPage();
  await screen.findByText("Checks complete");
  client.setQueryData(["insight360", "release-readiness"], (data: object | undefined) => ({
    ...data, checks: [{ key: "recovery", status: "failed", label: "Queue recovery", is_automated: false,
      verified_at: "2026-12-23T08:00:00Z", verified_by: "Private reviewer", evidence: "Private note" }],
  }));
  await screen.findByText("Review notes are visible to release managers.");
  expect(screen.getByText("Queue recovery")).toBeTruthy();
  expect(screen.queryByText(/Private reviewer|Private note/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Record evidence for Queue recovery" })).toBeNull();
});

it("shows how to renew open worker evidence and hides the instructions once verified", async () => {
  const client = openPage();
  await screen.findByText("Checks complete");
  const update = (status: string) => client.setQueryData(["insight360", "release-readiness"], (data: object | undefined) => ({
    ...data, checks: ["large_reports", "observability"].map(key => ({ key, label: key, is_automated: true, status })),
  }));
  update("pending");
  await screen.findByText(/Run an export above the synchronous row limit/);
  expect(screen.getByText(/Run a manual preview and a manual export/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Record evidence for/ })).toBeNull();
  update("passed");
  await waitFor(() => expect(screen.queryByText(/Run an export above|Run a manual preview/)).toBeNull());
});

it("keeps the checklist available when graph retrieval fails", async () => {
  openPage(true, true);
  expect(await screen.findByText(/Graph reports could not be loaded/)).toBeTruthy();
  expect(screen.getByText("Checks complete")).toBeTruthy();
});

it("uses the selected graph for both actions and never carries notes between graphs", async () => {
  openPage(true);
  const select = await screen.findByLabelText("Select a graph report");
  const note = "Verified against employee categories";
  const input = () => screen.getByLabelText("Business approval note");
  fireEvent.change(input(), { target: { value: "Different evidence" } });
  fireEvent.change(select, { target: { value: "graphs_employee_by_types" } });
  expect((input() as HTMLTextAreaElement).value).toBe("");
  fireEvent.click(screen.getByRole("button", { name: "Check data" }));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(wave + "/refresh", { report_key: "graphs_employee_by_types" }));
  fireEvent.change(input(), { target: { value: note } });
  await waitFor(() => expect((screen.getByRole("button", { name: "Approve report" }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole("button", { name: "Approve report" }));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(wave + "/graphs_employee_by_types/sign-off", { note, reconciliation_uuid: "review-1" }));
});

it("removes approval and the draft note when a graph review expires", async () => {
  const client = openPage(true);
  const input = await screen.findByLabelText("Business approval note");
  fireEvent.change(input, { target: { value: "Draft for old totals" } });
  const key = ["insight360", "catalogue-wave-3"];
  client.setQueryData(key, { reports: [{ ...report, reconciliation: { ...report.reconciliation, is_current: false, review: null } }] });
  expect(await screen.findByText("Refresh required")).toBeTruthy();
  expect(screen.queryByLabelText("Business approval note")).toBeNull();
  expect(screen.queryByRole("button", { name: "Approve report" })).toBeNull();
  client.setQueryData(key, { reports: [report] });
  expect(await screen.findByLabelText("Business approval note")).toHaveValue("");
});

it("shows other required evidence even with no open release blockers", async () => {
  openPage(false, false, 0);
  expect(await screen.findByText("Required checks are still open.")).toBeTruthy();
  expect(screen.getByText("Other required checks open").parentElement?.textContent).toContain("2");
  expect(screen.getByText("Open blockers").parentElement?.textContent).toContain("0");
});

it("requires an explicit result and fresh evidence and returns focus on cancel", async () => {
  openPage(false, false, 7, true);
  const button = await screen.findByRole("button", { name: "Record evidence for Queue recovery" });
  fireEvent.click(button);
  const note = screen.getByLabelText("Supporting note") as HTMLTextAreaElement;
  expect(note.value).toBe("");
  expect(screen.getByRole("region", { name: "Insight360 report inventory" })).toHaveAttribute("tabindex", "0");
  expect(note.maxLength).toBe(4000);
  await checkAccessibility();
  fireEvent.change(note, { target: { value: "  Retry verified on QA  " } });
  const save = screen.getByRole("button", { name: "Save update" }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(document.activeElement).toBe(button);
  fireEvent.click(button);
  fireEvent.change(screen.getByLabelText("Result"), { target: { value: "failed" } });
  expect((screen.getByRole("button", { name: "Save update" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Supporting note"), { target: { value: "  Retry timed out on QA  " } });
  fireEvent.click(screen.getByRole("button", { name: "Save update" }));
  await waitFor(() => expect(api.put).toHaveBeenCalledWith("/insight360/release/checks/recovery", { revision: "decision-1", status: "failed", evidence: "Retry timed out on QA" }));
});

it("downloads a manager handover without reviewer identities or free text", async () => {
  openPage(false, false, 6, true);
  const button = await screen.findByRole("button", { name: "Download review checklist" });
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  try {
    fireEvent.click(button);
    const text = decodeURIComponent((click.mock.contexts[0] as HTMLAnchorElement).href);
    expect(text).toContain("Hold release");
    expect(text).toContain("[pending] Queue recovery");
    expect(text).toContain("lock expiry, retry timing");
    expect(text).not.toMatch(/Previous review|Private reviewer|decision-1/);
  } finally {
    click.mockRestore();
  }
});

it("stops editing an outdated review after a background refresh", async () => {
  const client = openPage(false, false, 6, true);
  fireEvent.click(await screen.findByRole("button", { name: "Record evidence for Queue recovery" }));
  fireEvent.change(screen.getByLabelText("Result"), { target: { value: "passed" } });
  fireEvent.change(screen.getByLabelText("Supporting note"), { target: { value: "Verified restart" } });
  client.setQueryData(["insight360", "release-readiness"], (data: { checks: Record<string, string>[] } | undefined) =>
    data && { ...data, checks: [{ ...data.checks[0], revision: "decision-2" }] });
  expect(await screen.findByText(/Another reviewer updated/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Save update" })).toBeDisabled();
  expect(api.put).not.toHaveBeenCalled();
});

it("allows a timed-out audit to restart but keeps a live audit locked", async () => {
  const client = openPage(false, false, 6, true);
  fireEvent.click(await screen.findByText("Technical system checks"));
  const run = { uuid: "qa-run", status: "running", created_at: "2026-12-21T06:00:00Z", sample_size: 5 };
  client.setQueryData(["insight360", "release-audits"], { runs: [{ ...run, is_stale: false }] });
  expect(await screen.findByRole("button", { name: "Test running" })).toBeDisabled();
  client.setQueryData(["insight360", "release-audits"], { runs: [{ ...run, is_stale: true }] });
  const restart = await screen.findByRole("button", { name: "Restart system test" });
  expect(restart).toBeEnabled();
  fireEvent.click(restart);
  await waitFor(() => expect(api.post).toHaveBeenCalledWith("/insight360/release/audits", { sample_size: 5 }));
});

it("keeps pending and failed reviews visible when filtering the release checklist", async () => {
  const client = openPage(false, false, 6, true);
  const filter = await screen.findByLabelText("Show open checks only");
  client.setQueryData(["insight360", "release-readiness"], (data: Record<string, unknown> | undefined) => ({
    ...data, checks: ["passed", "waived", "pending", "failed"].map(status => ({
      key: status, label: "Review " + status, status, severity: "release_blocker",
    })),
  }));
  expect(await screen.findByText("Review waived")).toBeTruthy();
  fireEvent.click(filter);
  expect(screen.queryByText("Review passed")).toBeNull();
  expect(screen.queryByText("Review waived")).toBeNull();
  expect(screen.getByText("Review failed")).toBeTruthy();
  expect(screen.getByText("Review pending")).toBeTruthy();
});

it("returns focus to the filter when a saved decision leaves the open list", async () => {
  openPage(false, false, 6, true);
  const filter = await screen.findByLabelText("Show open checks only");
  fireEvent.click(filter);
  fireEvent.click(screen.getByRole("button", { name: "Record evidence for Queue recovery" }));
  fireEvent.change(screen.getByLabelText("Result"), { target: { value: "passed" } });
  fireEvent.change(screen.getByLabelText("Supporting note"), { target: { value: "Verified retry on QA" } });
  vi.mocked(api.get).mockResolvedValueOnce({ data: { data: {
    checks: [{ key: "recovery", status: "passed", label: "Queue recovery" }],
    permissions: { can_manage: true }, summary: { passed: 19, total: 19, release_ready: true },
  } } });
  fireEvent.click(screen.getByRole("button", { name: "Save update" }));
  expect(await screen.findByText("No outstanding checks.")).toBeTruthy();
  await waitFor(() => expect(filter).toHaveFocus());
  expect(screen.getByText("Review saved.")).toBeTruthy();
});

it("counts manual checks and report decisions separately without counting waived checks", async () => {
  const client = openPage();
  await screen.findByText("Checks complete");
  client.setQueryData(["insight360", "release-readiness"], (data: object | undefined) => ({
    ...data,
    checks: [
      { key: "recovery", label: "Recovery", status: "pending", is_automated: false },
      { key: "uat_handover", label: "UAT", status: "waived", is_automated: false },
      { key: "formula_accuracy", label: "Formula accuracy", status: "pending", is_automated: true },
      { key: "observability", label: "Telemetry", status: "failed", is_automated: true },
    ],
    formula_reviews: [
      { wave: 1, total: 17, approved: 1, awaiting_review: 16, needs_reconciliation: 0 },
      { wave: 2, total: 20, approved: 0, awaiting_review: 19, needs_reconciliation: 1 },
    ],
  }));
  await screen.findByText(/1 manual review · 35 reports awaiting business approval · 1 report needs reconciliation first · 1 automated check open/);
});

it("separates formula review from outstanding reconciliation on screen and in the handover", async () => {
  const client = openPage(false, false, 6, true);
  const button = await screen.findByRole("button", { name: "Download review checklist" });
  client.setQueryData(["insight360", "release-readiness"], (data: Record<string, unknown> | undefined) => ({
    ...data, checks: [{ key: "formula_accuracy", label: "Formula accuracy", status: "pending", is_automated: true }],
    formula_reviews: [{ wave: 3, total: 11, approved: 2, awaiting_review: 8, needs_reconciliation: 1 }],
  }));
  expect(await screen.findByRole("list", { name: "Formula review by wave" })).toHaveTextContent("2 of 11 approved");
  expect(screen.getByText(/8 awaiting review/)).toHaveTextContent("1 awaiting reconciliation");
  await checkAccessibility();
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  try {
    fireEvent.click(button);
    expect(decodeURIComponent((click.mock.contexts[0] as HTMLAnchorElement).href)).toContain("8 reports awaiting business approval · 1 report needs reconciliation first");
    expect(decodeURIComponent((click.mock.contexts[0] as HTMLAnchorElement).href)).toContain("Wave 3 – 2 of 11 approved, 8 awaiting review, 1 awaiting reconciliation.");
  } finally {
    click.mockRestore();
  }
});
