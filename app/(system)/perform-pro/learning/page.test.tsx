import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { performProService } from "@/services/performpro";
import type { PerformProLearningEnrollment, PerformProLearningWorkspace } from "@/types/performpro";
import LearningPage from "./page";

const auth = vi.hoisted(() => ({ user: { id: "user" }, company: { id: "company" }, token: "test-token", permissions: ["performpro.learning.enroll-own"] }));
vi.mock("@/store/hooks", () => ({ useAppSelector: (select: (state: { auth: typeof auth }) => unknown) => select({ auth }) }));
vi.mock("@/services/performpro", () => ({ performProService: {
  learningWorkspace: vi.fn(), requestLearningEnrollment: vi.fn(), decideLearningEnrollment: vi.fn(),
  withdrawLearningEnrollment: vi.fn(), reapplyLearningEnrollment: vi.fn(),
  newLearningCommand: vi.fn(() => ({ command_uuid: "command", idempotencyKey: "same-key", occurred_at: "2026-11-05T06:00:00Z" })),
} }));

const employee = { uuid: "employee", name: "Ayesha" };
const enrollment = { uuid: "request", employee, offering: { uuid: "offering", name: "Reporting", code: "REPORT" }, source: "EMPLOYEE" as const, reason: "Improve reporting practice", status: "PENDING_APPROVAL" as const, lock_version: 1, supported: true, can_review: true, requested_by: 1, decision: null, legacy_decision: null, assignment: null };
const base: PerformProLearningWorkspace = {
  scope: "SELF", capabilities: { maximum_scope: "SELF", has_employee_identity: true, self_employee_uuid: "employee", can_enroll_own: true, can_enroll_team: false, can_approve: false },
  offerings: [{ uuid: "offering", name: "Reporting", category: "Operations", description: "Internal reporting workshop", status: "ACTIVE", supported: true }],
  employees: [employee], enrollments: [], approval_queue: [], assignments: [],
};
const reviewerWorkspace = {
  ...base, capabilities: { ...base.capabilities, can_approve: true }, enrollments: [enrollment], approval_queue: [enrollment],
};
const withdrawn = {
  ...enrollment, status: "WITHDRAWN", lock_version: 2, can_reapply: true,
  withdrawal: { uuid: "withdrawal", withdrawn_by: 1, resulting_version: 2, occurred_at: "2026-11-05T06:00:00Z" },
} satisfies PerformProLearningEnrollment;
function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const workspace = () => <QueryClientProvider client={client}><LearningPage /></QueryClientProvider>;
  const { rerender } = render(workspace());
  return { client, refreshAuth: () => rerender(workspace()) };
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(performProService.requestLearningEnrollment).mockReset();
  vi.mocked(performProService.decideLearningEnrollment).mockReset();
  vi.mocked(performProService.withdrawLearningEnrollment).mockReset();
  vi.mocked(performProService.reapplyLearningEnrollment).mockReset();
  auth.permissions = ["performpro.learning.enroll-own"];
  auth.token = "test-token";
  localStorage.setItem("accessToken", auth.token);
  localStorage.setItem("companyId", auth.company.id);
  vi.mocked(performProService.learningWorkspace).mockResolvedValue(base);
});

it.each(["CLOSED", "FULL"] as const)("confirms withdrawal of a pending self-nomination when the offering is %s", async (availability) => {
  const user = userEvent.setup();
  const row = { ...enrollment, enrollment_availability: availability, can_withdraw: true };
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...base, enrollments: [row] });
  vi.mocked(performProService.withdrawLearningEnrollment).mockResolvedValue({ ...withdrawn, can_reapply: false });
  open();

  const withdraw = await screen.findByRole("button", { name: "Withdraw nomination" });
  withdraw.focus();
  await user.keyboard("{Enter}");
  const confirmation = screen.getByRole("region", { name: "Withdraw nomination" });
  expect(within(confirmation).getByRole("heading")).toHaveFocus();
  expect(within(confirmation).queryByRole("textbox")).not.toBeInTheDocument();
  expect(performProService.withdrawLearningEnrollment).not.toHaveBeenCalled();
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...base, enrollments: [{ ...withdrawn, can_reapply: false }] });
  await user.tab();
  expect(within(confirmation).getByRole("button", { name: "Confirm withdrawal" })).toHaveFocus();
  await user.keyboard("{Enter}");

  expect(await screen.findByText("Nomination withdrawn.")).toHaveFocus();
  expect(performProService.withdrawLearningEnrollment).toHaveBeenCalledWith("request", { expected_version: 1 }, expect.anything(), { token: auth.token, companyId: auth.company.id });
  expect(await screen.findByText("Request request · WITHDRAWN")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Withdraw nomination" })).not.toBeInTheDocument();
});

it("reapplies from the withdrawn request and retries only the original command", async () => {
  const successor = { ...enrollment, uuid: "successor", predecessor_uuid: "request" };
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...base, enrollments: [withdrawn] });
  vi.mocked(performProService.reapplyLearningEnrollment).mockRejectedValueOnce(new Error("Connection lost")).mockResolvedValueOnce(successor);
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Reapply" }));
  fireEvent.change(screen.getByLabelText("Reapplication reason"), { target: { value: "Practice the revised reporting workflow" } });
  fireEvent.click(screen.getByRole("button", { name: "Submit reapplication" }));

  const retry = await screen.findByRole("button", { name: "Retry the same submission" });
  expect(screen.getByRole("button", { name: "Submit reapplication" })).toBeDisabled();
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...base, enrollments: [{ ...withdrawn, can_reapply: false, successor_uuid: "successor" }, successor] });
  fireEvent.click(retry);
  expect(await screen.findByText("Reapplication submitted for independent review.")).toHaveFocus();

  const calls = vi.mocked(performProService.reapplyLearningEnrollment).mock.calls;
  expect(calls).toHaveLength(2);
  expect(calls[0]).toEqual(["request", { reason: "Practice the revised reporting workflow" }, expect.anything(), { token: auth.token, companyId: auth.company.id }]);
  expect(calls[1]).toEqual(calls[0]);
  expect(await screen.findByText("Previous request · request")).toBeInTheDocument();
  expect(screen.getByText("Reapplication submitted · successor")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reapply" })).not.toBeInTheDocument();
});

it("shows closed or full reapplication guidance and only offers server-authorized actions", async () => {
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...base, enrollments: [
    { ...withdrawn, can_reapply: false, enrollment_availability: "CLOSED" },
    { ...withdrawn, uuid: "full", can_reapply: false, enrollment_availability: "FULL" },
    { ...enrollment, uuid: "manager", source: "MANAGER", can_withdraw: false },
    { ...withdrawn, uuid: "legacy", withdrawal: null, can_reapply: false },
    { ...enrollment, uuid: "approved", status: "APPROVED", can_withdraw: false },
  ] });
  open();
  const history = within(await screen.findByRole("region", { name: "My learning" }));
  expect(history.getByText("Enrollment is closed.")).toBeInTheDocument();
  expect(history.getByText("This offering is full.")).toBeInTheDocument();
  expect(history.queryByRole("button", { name: "Withdraw nomination" })).not.toBeInTheDocument();
  expect(history.queryByRole("button", { name: "Reapply" })).not.toBeInTheDocument();
});

it("refreshes the workspace after a stale withdrawal without announcing success", async () => {
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...reviewerWorkspace, enrollments: [{ ...enrollment, can_withdraw: true }] });
  vi.mocked(performProService.withdrawLearningEnrollment).mockRejectedValueOnce({
    response: { status: 409, data: { error: { code: "PP_STALE_AGGREGATE_VERSION", message: "This nomination was already decided." } } },
  });
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Withdraw nomination" }));
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...reviewerWorkspace, approval_queue: [], enrollments: [{ ...enrollment, status: "APPROVED", lock_version: 2 }] });
  fireEvent.click(screen.getByRole("button", { name: "Confirm withdrawal" }));

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Review the refreshed nomination before trying again.");
  expect(alert).toHaveFocus();
  expect(await screen.findByText("Request request · APPROVED")).toBeInTheDocument();
  expect(screen.queryByText("Nomination withdrawn.")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Retry the same submission" })).not.toBeInTheDocument();
});

it("requests learning for the authenticated employee and retries the same uncertain command", async () => {
  vi.mocked(performProService.requestLearningEnrollment).mockRejectedValueOnce(new Error("Connection lost")).mockResolvedValueOnce(enrollment);
  open();
  fireEvent.change(await screen.findByLabelText("Offering"), { target: { value: "offering" } });
  fireEvent.change(screen.getByLabelText("Nomination reason"), { target: { value: "Improve reporting practice" } });
  fireEvent.click(screen.getByRole("button", { name: "Submit nomination" }));
  fireEvent.click(await screen.findByRole("button", { name: "Retry the same submission" }));
  await screen.findByText("Nomination submitted for independent review.");
  const calls = vi.mocked(performProService.requestLearningEnrollment).mock.calls;
  expect(calls).toHaveLength(2);
  expect(calls[0][0]).toEqual({ employee_uuid: "employee", offering_uuid: "offering", source: "EMPLOYEE", reason: "Improve reporting practice" });
  expect(calls[1]).toEqual(calls[0]);
});

it("offers paid learning only for self-nomination and keeps free team nominations available", async () => {
  const user = userEvent.setup();
  const paid = { ...base.offerings[0], uuid: "paid-offering", name: "Advanced reporting", paid_pilot: true, cost: "125.50", currency_code: "PKR" };
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({
    ...base,
    capabilities: { ...base.capabilities, can_enroll_team: true },
    offerings: [...base.offerings, paid],
    employees: [...base.employees, { uuid: "teammate", name: "Sana" }],
  });
  vi.mocked(performProService.requestLearningEnrollment).mockResolvedValue(enrollment);
  open();

  const catalog = within(await screen.findByRole("region", { name: "Catalog" }));
  expect(catalog.getByText("Course fee · PKR 125.50")).toBeInTheDocument();
  const employeeField = screen.getByLabelText("Employee");
  const offeringField = screen.getByLabelText("Offering");
  await user.selectOptions(offeringField, "paid-offering");
  await user.selectOptions(employeeField, "teammate");
  expect(offeringField).toHaveValue("");
  expect(within(offeringField).queryByRole("option", { name: "Advanced reporting" })).not.toBeInTheDocument();

  await user.selectOptions(offeringField, "offering");
  await user.type(screen.getByLabelText("Nomination reason"), "Improve reporting practices");
  await user.click(screen.getByRole("button", { name: "Submit nomination" }));
  expect(performProService.requestLearningEnrollment).toHaveBeenCalledWith(
    { employee_uuid: "teammate", offering_uuid: "offering", source: "MANAGER", reason: "Improve reporting practices" },
    expect.anything(),
    { token: auth.token, companyId: auth.company.id },
  );

  await screen.findByText("Nomination submitted for independent review.");
  await user.selectOptions(screen.getByLabelText("Employee"), "employee");
  await user.selectOptions(screen.getByLabelText("Offering"), "paid-offering");
  const nomination = within(screen.getByRole("region", { name: "Nominate for learning" }));
  expect(nomination.getByText("Course fee · PKR 125.50")).toBeInTheDocument();
  await user.type(nomination.getByLabelText("Nomination reason"), "Improve my reporting practices");
  await user.click(nomination.getByRole("button", { name: "Submit nomination" }));
  expect(performProService.requestLearningEnrollment).toHaveBeenLastCalledWith(
    { employee_uuid: "employee", offering_uuid: "paid-offering", source: "EMPLOYEE", reason: "Improve my reporting practices" },
    expect.anything(),
    { token: auth.token, companyId: auth.company.id },
  );
});

it("shows the reviewed fee and refreshes a failed budget reservation without confirming approval", async () => {
  const paidEnrollment = {
    ...enrollment,
    paid_terms: { amount: "125.50", currency_code: "PKR", department_id: 42, budget_period_start: "2026-11-01", budget_period_end: "2026-11-30" },
  };
  auth.permissions = ["performpro.learning.approve"];
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({
    ...reviewerWorkspace, enrollments: [paidEnrollment], approval_queue: [paidEnrollment],
  });
  vi.mocked(performProService.decideLearningEnrollment).mockRejectedValueOnce({
    response: { status: 422, data: { error: { code: "PP_INVALID_TRANSITION", message: "The training budget has insufficient funds." } } },
  });
  open();

  const history = within(await screen.findByRole("region", { name: "My learning" }));
  expect(history.getByText("Reviewed fee · PKR 125.50")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Review nomination" }));
  const review = within(screen.getByRole("region", { name: "Review nomination" }));
  expect(review.getByText("Reviewed fee · PKR 125.50")).toBeInTheDocument();
  fireEvent.change(review.getByLabelText("Decision reason"), { target: { value: "Supports development goals" } });
  fireEvent.click(review.getByRole("button", { name: "Record decision" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("The training budget has insufficient funds.");
  await waitFor(() => expect(performProService.learningWorkspace).toHaveBeenCalledTimes(2));
  expect(history.getByText("Request request · PENDING_APPROVAL")).toBeInTheDocument();
  expect(screen.queryByText(/Decision recorded/)).not.toBeInTheDocument();
});

it("freezes the opened review version and requires reopening after conflict", async () => {
  auth.permissions = ["performpro.learning.approve"];
  const data = { ...base, scope: "TEAM" as const, capabilities: { ...base.capabilities, maximum_scope: "TEAM" as const, can_approve: true }, enrollments: [enrollment], approval_queue: [enrollment] };
  vi.mocked(performProService.learningWorkspace).mockResolvedValue(data);
  vi.mocked(performProService.decideLearningEnrollment).mockRejectedValueOnce({ response: { status: 409, data: { message: "Changed" } } });
  const { client } = open();
  fireEvent.click(await screen.findByRole("button", { name: "Review nomination" }));
  expect(screen.getByRole("heading", { name: "Review nomination" })).toHaveFocus();
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...data, approval_queue: [{ ...enrollment, lock_version: 2 }] });
  await act(async () => { await client.invalidateQueries({ queryKey: ["perform-pro", "learning"] }); });
  fireEvent.change(screen.getByLabelText("Decision reason"), { target: { value: "Reviewed independently" } });
  fireEvent.click(screen.getByRole("button", { name: "Record decision" }));
  await screen.findByText("Reopen the nomination and review its refreshed state before submitting again.");
  expect(performProService.decideLearningEnrollment).toHaveBeenCalledWith("request", expect.objectContaining({ expected_version: 1 }), expect.anything(), { token: auth.token, companyId: auth.company.id });
  await waitFor(() => expect(screen.queryByRole("button", { name: "Record decision" })).not.toBeInTheDocument());
});

it("shows a committed assignment separately from approval", async () => {
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...base, enrollments: [{ ...enrollment, status: "APPROVED", assignment: { uuid: "assignment-receipt", status: "ASSIGNED" }, decision: { uuid: "decision", decision: "APPROVED", reason: "Independent approval" } }] });
  open();
  expect(await screen.findByText("Assignment confirmed · assignment-receipt")).toBeInTheDocument();
  expect(screen.getByText("Independent approval")).toBeInTheDocument();
});

it("clears the decision reason when switching to another nomination", async () => {
  auth.permissions = ["performpro.learning.approve"];
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...base, capabilities: { ...base.capabilities, can_approve: true }, approval_queue: [enrollment, { ...enrollment, uuid: "second-request", offering: { ...enrollment.offering, name: "Second workshop" } }] });
  open();
  const buttons = await screen.findAllByRole("button", { name: "Review nomination" });
  fireEvent.click(buttons[0]);
  fireEvent.change(screen.getByLabelText("Decision reason"), { target: { value: "This reason belongs to the first request" } });
  fireEvent.click(buttons[1]);
  expect(screen.getByLabelText("Decision reason")).toHaveValue("");
});

it("keeps unsupported pending requests visible without a decision action", async () => {
  auth.permissions = ["performpro.learning.approve"];
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...base, capabilities: { ...base.capabilities, can_approve: true }, offerings: [{ ...base.offerings[0], supported: false }], approval_queue: [{ ...enrollment, supported: false, can_review: false }] });
  open();
  expect(await screen.findByText("This request needs a later approved learning policy before it can be decided.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Review nomination" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Submit nomination" })).not.toBeInTheDocument();
});

it("shows each catalog availability and offers only open nominations", async () => {
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...base, offerings: [
    { ...base.offerings[0], enrollment_availability: "AVAILABLE" },
    { ...base.offerings[0], uuid: "future", name: "Future workshop", enrollment_availability: "NOT_OPEN" },
    { ...base.offerings[0], uuid: "past", name: "Past workshop", enrollment_availability: "CLOSED" },
    { ...base.offerings[0], uuid: "full", name: "Full workshop", enrollment_availability: "FULL" },
    { ...base.offerings[0], uuid: "undetermined", name: "Undetermined workshop", enrollment_availability: "UNSUPPORTED" },
  ] });
  open();
  const offerings = within(await screen.findByLabelText("Offering"));
  expect(offerings.getAllByRole("option").map((option) => option.textContent)).toEqual(["Select an offering", "Reporting"]);

  const catalog = within(screen.getByRole("region", { name: "Catalog" }));
  expect(catalog.getByText("Available for nomination")).toBeInTheDocument();
  expect(catalog.getByText("Enrollment has not opened yet.")).toBeInTheDocument();
  expect(catalog.getByText("Enrollment is closed.")).toBeInTheDocument();
  expect(catalog.getByText("This offering is full.")).toBeInTheDocument();
  expect(catalog.getByText("Enrollment is unavailable.")).toBeInTheDocument();
});

it.each([
  ["NOT_OPEN", "Enrollment has not opened yet."],
  ["CLOSED", "Enrollment is closed."],
  ["FULL", "This offering is full."],
  ["UNSUPPORTED", "Enrollment is unavailable."],
] as const)("permits independent rejection by keyboard when availability is %s", async (availability, message) => {
  const user = userEvent.setup();
  auth.permissions = ["performpro.learning.approve"];
  const row = { ...enrollment, enrollment_availability: availability };
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...reviewerWorkspace, enrollments: [row], approval_queue: [row] });
  vi.mocked(performProService.decideLearningEnrollment).mockResolvedValueOnce({ ...row, status: "REJECTED" });
  open();
  (await screen.findByRole("button", { name: "Review nomination" })).focus();
  await user.keyboard("{Enter}");
  expect(screen.getByRole("heading", { name: "Review nomination" })).toHaveFocus();
  expect(within(screen.getByRole("region", { name: "My learning" })).getByText(message)).toBeInTheDocument();

  await user.tab();
  const decisionField = screen.getByRole("combobox", { name: "Decision" });
  expect(decisionField).toHaveFocus();
  expect(within(decisionField).getByRole("option", { name: "Approve" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Record decision" })).toBeDisabled();
  await user.selectOptions(decisionField, "REJECTED");
  await user.tab();
  expect(screen.getByLabelText("Decision reason")).toHaveFocus();
  await user.keyboard("Reviewed independently");
  await user.tab();
  expect(screen.getByRole("button", { name: "Record decision" })).toHaveFocus();
  await user.keyboard("{Enter}");

  await screen.findByText("Rejection recorded. No assignment created.");
  expect(performProService.decideLearningEnrollment).toHaveBeenCalledWith("request", {
    decision: "REJECTED", expected_version: 1, reason: "Reviewed independently",
  }, expect.anything(), { token: auth.token, companyId: auth.company.id });
});

it("disables a selected approval when a refresh reports closure during review", async () => {
  auth.permissions = ["performpro.learning.approve"];
  vi.mocked(performProService.learningWorkspace).mockResolvedValue(reviewerWorkspace);
  const { client } = open();
  fireEvent.click(await screen.findByRole("button", { name: "Review nomination" }));
  const decisionField = screen.getByRole("combobox", { name: "Decision" });
  expect(decisionField).toHaveValue("APPROVED");
  fireEvent.change(screen.getByLabelText("Decision reason"), { target: { value: "Reviewed independently" } });

  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...reviewerWorkspace, approval_queue: [{ ...enrollment, enrollment_availability: "CLOSED" }] });
  await act(async () => { await client.invalidateQueries({ queryKey: ["perform-pro", "learning"] }); });
  await waitFor(() => expect(within(decisionField).getByRole("option", { name: "Approve" })).toBeDisabled());
  expect(decisionField).toHaveValue("");
  expect(screen.getByRole("button", { name: "Record decision" })).toBeDisabled();
  expect(performProService.decideLearningEnrollment).not.toHaveBeenCalled();
});

it("refreshes a final-seat conflict without announcing an applied decision", async () => {
  auth.permissions = ["performpro.learning.approve"];
  vi.mocked(performProService.learningWorkspace).mockResolvedValue(reviewerWorkspace);
  vi.mocked(performProService.decideLearningEnrollment).mockRejectedValueOnce({
    response: { status: 422, data: { error: { code: "PP_INVALID_TRANSITION", message: "This learning offering has no seats available." } } },
  });
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Review nomination" }));
  fireEvent.change(screen.getByLabelText("Decision reason"), { target: { value: "Reviewed independently" } });
  const full = { ...enrollment, enrollment_availability: "FULL" as const };
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...reviewerWorkspace, enrollments: [full], approval_queue: [full] });
  fireEvent.click(screen.getByRole("button", { name: "Record decision" }));

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("This learning offering has no seats available.");
  expect(alert).toHaveFocus();
  expect(screen.queryByText(/Decision recorded|Assignment confirmed/)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Retry the same submission" })).not.toBeInTheDocument();
  const history = within(screen.getByRole("region", { name: "My learning" }));
  expect(await history.findByText("This offering is full.")).toBeInTheDocument();
  expect(history.getByText("Request request · PENDING_APPROVAL")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Review nomination" }));
  expect(screen.getByRole("option", { name: "Approve" })).toBeDisabled();
});

it("clears an unavailable nomination choice without switching to another offering", async () => {
  const alternative = { ...base.offerings[0], uuid: "another", name: "Another workshop" };
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...base, offerings: [...base.offerings, alternative] });
  vi.mocked(performProService.requestLearningEnrollment).mockRejectedValueOnce({
    response: { status: 422, data: { error: { code: "PP_INVALID_TRANSITION", message: "This learning offering has no seats available." } } },
  });
  open();
  const offeringField = await screen.findByLabelText("Offering");
  fireEvent.change(offeringField, { target: { value: "offering" } });
  fireEvent.change(screen.getByLabelText("Nomination reason"), { target: { value: "Improve reporting practice" } });
  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...base, offerings: [
    { ...base.offerings[0], enrollment_availability: "FULL" }, alternative,
  ] });
  fireEvent.click(screen.getByRole("button", { name: "Submit nomination" }));

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("This learning offering has no seats available.");
  await waitFor(() => expect(within(offeringField).queryByRole("option", { name: "Reporting" })).not.toBeInTheDocument());
  expect(offeringField).toHaveValue("");
  expect(screen.getByLabelText("Nomination reason")).toHaveValue("Improve reporting practice");
  expect(screen.queryByText("Nomination submitted for independent review.")).not.toBeInTheDocument();
});

it("preserves a nomination draft when the last eligible offering becomes full", async () => {
  const { client } = open();
  const reason = "Improve reporting practice";
  fireEvent.change(await screen.findByLabelText("Offering"), { target: { value: "offering" } });
  fireEvent.change(screen.getByLabelText("Nomination reason"), { target: { value: reason } });

  vi.mocked(performProService.learningWorkspace).mockResolvedValue({ ...base, offerings: [
    { ...base.offerings[0], enrollment_availability: "FULL" },
  ] });
  await act(async () => { await client.invalidateQueries({ queryKey: ["perform-pro", "learning"] }); });
  await screen.findByText("This offering is full.");
  expect(screen.queryByRole("button", { name: "Submit nomination" })).not.toBeInTheDocument();

  vi.mocked(performProService.learningWorkspace).mockResolvedValue(base);
  await act(async () => { await client.invalidateQueries({ queryKey: ["perform-pro", "learning"] }); });
  await screen.findByRole("button", { name: "Submit nomination" });
  expect(screen.getByLabelText("Nomination reason")).toHaveValue(reason);
});

it("hides an uncertain submission retry when another tab replaces its session", async () => {
  vi.mocked(performProService.requestLearningEnrollment).mockRejectedValueOnce(new Error("Connection lost"));
  open();
  fireEvent.change(await screen.findByLabelText("Offering"), { target: { value: "offering" } });
  fireEvent.change(screen.getByLabelText("Nomination reason"), { target: { value: "Improve reporting practice" } });
  fireEvent.click(screen.getByRole("button", { name: "Submit nomination" }));
  await screen.findByRole("button", { name: "Retry the same submission" });

  act(() => { localStorage.setItem("accessToken", "replacement"); window.dispatchEvent(new StorageEvent("storage", { key: "accessToken", newValue: "replacement" })); });
  expect(screen.queryByRole("button", { name: "Retry the same submission" })).not.toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("The browser session changed");
});

it("discards an uncertain command when Redux and browser storage rotate to a new token for the same user", async () => {
  vi.mocked(performProService.requestLearningEnrollment).mockRejectedValueOnce(new Error("Connection lost"));
  const { refreshAuth } = open();
  fireEvent.change(await screen.findByLabelText("Offering"), { target: { value: "offering" } });
  fireEvent.change(screen.getByLabelText("Nomination reason"), { target: { value: "Improve reporting practice" } });
  fireEvent.click(screen.getByRole("button", { name: "Submit nomination" }));
  await screen.findByRole("button", { name: "Retry the same submission" });

  auth.token = "replacement";
  localStorage.setItem("accessToken", auth.token);
  refreshAuth();

  await screen.findByRole("heading", { name: "Learning enrollment" });
  expect(screen.queryByRole("button", { name: "Retry the same submission" })).not.toBeInTheDocument();
  expect(screen.getByLabelText("Nomination reason")).toHaveValue("");
  expect(performProService.learningWorkspace).toHaveBeenCalledWith({ token: "replacement", companyId: auth.company.id }, undefined, expect.anything());
  expect(performProService.requestLearningEnrollment).toHaveBeenCalledTimes(1);
});
