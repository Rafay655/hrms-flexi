"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { matchesBrowserSession, type ApiSession } from "@/lib/api";
import { parseApiError } from "@/lib/api-error";
import { hasLearningWorkspaceAccess } from "@/lib/performpro-learning-access";
import { performProService } from "@/services/performpro";
import { useAppSelector } from "@/store/hooks";
import type {
  PerformProLearningAvailability,
  PerformProLearningCommand,
  PerformProLearningDecision,
  PerformProLearningEnrollment,
  PerformProLearningNomination,
  PerformProLearningReapplication,
  PerformProLearningScope,
  PerformProLearningWithdrawal,
} from "@/types/performpro";

const scopes: PerformProLearningScope[] = ["SELF", "TEAM", "COMPANY"];
const scopeLabels = { SELF: "My learning", TEAM: "My team", COMPANY: "Company" };
const fieldClass = "min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-ring";
const sectionClass = "min-w-0 rounded-xl border bg-card p-4 text-card-foreground sm:p-6";
const availabilityLabels: Record<PerformProLearningAvailability, string> = {
  AVAILABLE: "Available for nomination",
  NOT_OPEN: "Enrollment has not opened yet.",
  CLOSED: "Enrollment is closed.",
  FULL: "This offering is full.",
  UNSUPPORTED: "Enrollment is unavailable.",
};
type Write = (
  | { kind: "request"; input: PerformProLearningNomination }
  | { kind: "decide"; uuid: string; input: PerformProLearningDecision }
  | { kind: "withdraw"; uuid: string; input: PerformProLearningWithdrawal }
  | { kind: "reapply"; uuid: string; input: PerformProLearningReapplication }
) & { command: PerformProLearningCommand };
type DecisionChoice = PerformProLearningDecision["decision"] | "";
type EmployeeAction = { kind: "withdraw" | "reapply"; row: PerformProLearningEnrollment };

function enrollmentAvailability({ supported, enrollment_availability }: Pick<PerformProLearningEnrollment, "supported" | "enrollment_availability">): PerformProLearningAvailability {
  return supported ? enrollment_availability ?? "AVAILABLE" : "UNSUPPORTED";
}

function enrollmentActionAllowed(row: PerformProLearningEnrollment, kind: EmployeeAction["kind"]): boolean {
  return kind === "withdraw"
    ? row.status === "PENDING_APPROVAL" && row.can_withdraw === true
    : row.status === "WITHDRAWN" && row.can_reapply === true && enrollmentAvailability(row) === "AVAILABLE";
}

function subscribeToSession(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function LearningWorkspace({ identity, session }: { identity: string; session: ApiSession }) {
  const client = useQueryClient();
  const [scope, setScope] = useState<PerformProLearningScope>();
  const [review, setReview] = useState<{ row: PerformProLearningEnrollment; version: number } | null>(null);
  const [employeeAction, setEmployeeAction] = useState<EmployeeAction | null>(null);
  const [decision, setDecision] = useState<DecisionChoice>("");
  const [notice, setNotice] = useState("");
  const [conflict, setConflict] = useState("");
  const [formVersion, setFormVersion] = useState(0);
  const [employeeChoice, setEmployeeChoice] = useState("");
  const [offeringChoice, setOfferingChoice] = useState("");
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const actionHeading = useRef<HTMLHeadingElement>(null);
  const actionTrigger = useRef<HTMLButtonElement>(null);
  const actionNotice = useRef<HTMLParagraphElement>(null);
  const conflictMessage = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (review) reviewHeading.current?.focus(); }, [review]);
  useEffect(() => { if (employeeAction) actionHeading.current?.focus(); }, [employeeAction]);
  useEffect(() => { if (notice) actionNotice.current?.focus(); }, [notice]);
  useEffect(() => { if (conflict) conflictMessage.current?.focus(); }, [conflict]);
  const prefix = ["perform-pro", "learning", identity] as const;
  const query = useQuery({ queryKey: [...prefix, scope], queryFn: ({ signal }) => performProService.learningWorkspace(session, scope, signal), gcTime: 0, retry: false, meta: { silentError: true } });
  const save = useMutation({
    mutationFn: (write: Write) => {
      switch (write.kind) {
        case "request": return performProService.requestLearningEnrollment(write.input, write.command, session);
        case "decide": return performProService.decideLearningEnrollment(write.uuid, write.input, write.command, session);
        case "withdraw": return performProService.withdrawLearningEnrollment(write.uuid, write.input, write.command, session);
        case "reapply": return performProService.reapplyLearningEnrollment(write.uuid, write.input, write.command, session);
      }
    },
    retry: false, gcTime: 0, meta: { silentError: true },
    onSuccess: async (result, write) => {
      setReview(null);
      setEmployeeAction(null);
      switch (write.kind) {
        case "request":
          setNotice("Nomination submitted for independent review.");
          setFormVersion((version) => version + 1);
          setEmployeeChoice("");
          setOfferingChoice("");
          break;
        case "decide":
          setNotice(result.assignment ? `Decision recorded. Assignment confirmed · ${result.assignment.uuid}` : "Rejection recorded. No assignment created.");
          break;
        case "withdraw":
          setNotice("Nomination withdrawn.");
          break;
        case "reapply":
          setNotice("Reapplication submitted for independent review.");
          break;
      }
      await client.invalidateQueries({ queryKey: prefix });
    },
    onError: async (error, write) => {
      const { status, code, message } = parseApiError(error);
      if (status !== 409 && code !== "PP_INVALID_TRANSITION") return;
      const nextStep = write.kind === "decide"
        ? "Reopen the nomination and review its refreshed state before submitting again."
        : write.kind === "request" ? "Review the refreshed catalog before submitting again."
          : "Review the refreshed nomination before trying again.";
      setConflict(status === 409 && write.kind === "decide" ? nextStep : `${message} ${nextStep}`);
      setReview(null);
      setEmployeeAction(null);
      if (write.kind === "request") setOfferingChoice("");
      await client.invalidateQueries({ queryKey: prefix });
    },
  });
  const error = save.error ? parseApiError(save.error) : null;
  const mayRetry = error !== null && !error.cancelled && (error.status === undefined || error.status >= 500 || error.status === 408 || error.status === 429);
  const locked = save.isPending || mayRetry;
  if (query.isPending) return <p role="status" className="p-6">Loading learning…</p>;
  if (query.isError) return <div className="space-y-3 p-6"><p role="alert">{parseApiError(query.error).message}</p><Button onClick={() => void query.refetch()} disabled={query.isFetching}>Reload learning</Button></div>;
  const data = query.data;
  const selfEmployeeUuid = data.capabilities.self_employee_uuid;
  const employees = data.employees.filter((employee) => employee.uuid === selfEmployeeUuid ? data.capabilities.can_enroll_own : data.capabilities.can_enroll_team);
  const selectedEmployee = employees.find((employee) => employee.uuid === employeeChoice) ?? employees[0];
  const canNominateSelf = employees.some((employee) => employee.uuid === selfEmployeeUuid);
  const availableOfferings = data.offerings.filter((offering) => enrollmentAvailability(offering) === "AVAILABLE" && (!offering.paid_pilot || canNominateSelf));
  const eligibleOfferings = availableOfferings.filter((offering) => !offering.paid_pilot || selectedEmployee?.uuid === selfEmployeeUuid);
  const selectedOffering = eligibleOfferings.find((offering) => offering.uuid === offeringChoice);
  const allowedScopes = scopes.slice(0, scopes.indexOf(data.capabilities.maximum_scope) + 1).filter((item) => item === "COMPANY" || data.capabilities.has_employee_identity);
  const currentReview = review && data.approval_queue.find((row) => row.uuid === review.row.uuid);
  const reviewAvailability = currentReview ? enrollmentAvailability(currentReview) : "UNSUPPORTED";
  const canReview = data.capabilities.can_approve && currentReview?.supported === true && currentReview.can_review === true;
  const canApprove = canReview && reviewAvailability === "AVAILABLE";
  const selectedDecision = !canReview || (decision === "APPROVED" && !canApprove) ? "" : decision;
  const reviewGuidance = !canReview ? "This nomination is no longer available for review."
    : canApprove ? "" : `${availabilityLabels[reviewAvailability]} You can record a rejection.`;
  const actionRow = employeeAction && data.enrollments.find((row) => row.uuid === employeeAction.row.uuid);
  const canSubmitAction = !!(actionRow && employeeAction && enrollmentActionAllowed(actionRow, employeeAction.kind));

  function nominate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked || !selectedOffering || !selectedEmployee) return;
    const form = new FormData(event.currentTarget);
    setConflict(""); setNotice("");
    save.mutate({ kind: "request", command: performProService.newLearningCommand(), input: { employee_uuid: selectedEmployee.uuid, offering_uuid: selectedOffering.uuid, source: selectedEmployee.uuid === selfEmployeeUuid ? "EMPLOYEE" : "MANAGER", reason: String(form.get("reason")).trim() } });
  }
  function decide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!review || locked || !selectedDecision) return;
    const form = new FormData(event.currentTarget);
    setNotice("");
    save.mutate({ kind: "decide", uuid: review.row.uuid, command: performProService.newLearningCommand(), input: { decision: selectedDecision, expected_version: review.version, reason: String(form.get("reason")).trim() } });
  }
  function beginReview(row: PerformProLearningEnrollment) {
    if (locked || !row.supported || !row.can_review) return;
    save.reset(); setNotice(""); setConflict("");
    setEmployeeAction(null);
    setDecision(enrollmentAvailability(row) === "AVAILABLE" ? "APPROVED" : "");
    setReview({ row, version: row.lock_version });
  }

  function beginEmployeeAction(kind: EmployeeAction["kind"], row: PerformProLearningEnrollment, trigger: HTMLButtonElement) {
    if (locked || !enrollmentActionAllowed(row, kind)) return;
    save.reset(); setNotice(""); setConflict("");
    setReview(null);
    actionTrigger.current = trigger;
    setEmployeeAction({ kind, row });
  }

  function submitEmployeeAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!employeeAction || locked || !canSubmitAction) return;
    const { kind, row } = employeeAction;
    const command = performProService.newLearningCommand();
    setNotice("");
    if (kind === "withdraw") {
      save.mutate({ kind, uuid: row.uuid, command, input: { expected_version: row.lock_version } });
      return;
    }
    const form = new FormData(event.currentTarget);
    save.mutate({ kind, uuid: row.uuid, command, input: { reason: String(form.get("reason")).trim() } });
  }

  return <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-muted-foreground">PerformPro</p><h1 className="text-2xl font-semibold">Learning enrollment</h1><p className="mt-2 text-muted-foreground">Request internal learning and track its decision and assignment.</p></div>
      <label className="grid gap-1 text-sm">View<select aria-label="View" className={fieldClass} value={data.scope} disabled={locked || !!review || !!employeeAction} onChange={(event) => { setScope(event.target.value as PerformProLearningScope); setNotice(""); setConflict(""); setEmployeeChoice(""); setOfferingChoice(""); save.reset(); }}>{allowedScopes.map((item) => <option key={item} value={item}>{scopeLabels[item]}</option>)}</select></label>
    </header>
    {notice && <p role="status" ref={save.variables?.kind === "withdraw" || save.variables?.kind === "reapply" ? actionNotice : undefined} tabIndex={-1} className="rounded-lg border p-4">{notice}</p>}
    {conflict && <p ref={conflictMessage} tabIndex={-1} role="alert" className="rounded-lg border p-4">{conflict}</p>}
    {error && !conflict && <div role="alert" className="space-y-3 rounded-lg border p-4"><p>{error.message}</p>{mayRetry && save.variables && <Button type="button" onClick={() => save.mutate(save.variables!)} disabled={save.isPending}>Retry the same submission</Button>}</div>}
    <section className={sectionClass} aria-labelledby="catalog-heading"><h2 id="catalog-heading" className="text-lg font-semibold">Catalog</h2><p className="mt-2 text-sm text-muted-foreground">Internal learning nominations require independent approval.</p>
      {data.offerings.length === 0 && <p className="mt-3">No active offerings in this view.</p>}
      <ul className="mt-3 divide-y">{data.offerings.map((offering) => <li key={offering.uuid} className="space-y-1 py-3">
        <p className="font-medium">{offering.name} · {offering.category}</p>
        <p className="text-sm text-muted-foreground">{offering.description}</p>
        {offering.paid_pilot && offering.cost != null && offering.currency_code && <p className="text-sm">Course fee · {offering.currency_code} {offering.cost}</p>}
        <p className="text-sm">{availabilityLabels[enrollmentAvailability(offering)]}</p>
      </li>)}</ul>
    </section>
    {employees.length > 0 && <section hidden={availableOfferings.length === 0} className={sectionClass} aria-labelledby="nominate-heading"><h2 id="nominate-heading" className="text-lg font-semibold">Nominate for learning</h2>
      <form key={`${data.scope}-${formVersion}`} onSubmit={nominate} className="mt-4 grid gap-4 sm:grid-cols-2"><fieldset disabled={locked} className="contents">
        <label className="grid gap-1">Employee<select name="employee" className={fieldClass} required value={selectedEmployee?.uuid ?? ""} onChange={(event) => {
          const employeeUuid = event.target.value;
          setEmployeeChoice(employeeUuid);
          if (selectedOffering?.paid_pilot && employeeUuid !== selfEmployeeUuid) setOfferingChoice("");
        }}>{employees.map((employee) => <option key={employee.uuid} value={employee.uuid}>{employee.name ?? employee.employee_code ?? employee.uuid}</option>)}</select></label>
        <label className="grid gap-1">Offering<select name="offering" className={fieldClass} required value={selectedOffering?.uuid ?? ""} onChange={(event) => setOfferingChoice(event.target.value)}><option value="" disabled>Select an offering</option>{eligibleOfferings.map((offering) => <option key={offering.uuid} value={offering.uuid}>{offering.name}</option>)}</select></label>
        {selectedOffering?.paid_pilot && selectedOffering.cost != null && selectedOffering.currency_code &&
          <p className="text-sm sm:col-span-2">Course fee · {selectedOffering.currency_code} {selectedOffering.cost}</p>}
        <label className="grid gap-1 sm:col-span-2">Nomination reason<textarea name="reason" className={fieldClass} minLength={10} maxLength={2000} required rows={3} /></label>
        <Button type="submit" className="w-fit">Submit nomination</Button>
      </fieldset></form>
    </section>}
    {data.capabilities.can_approve && <section className={sectionClass} aria-labelledby="queue-heading"><h2 id="queue-heading" className="text-lg font-semibold">Approval queue</h2>
      {data.approval_queue.length === 0 && <p className="mt-3">No pending nominations in this view.</p>}
      <ul className="mt-3 divide-y">{data.approval_queue.map((row) => {
        const availability = enrollmentAvailability(row);
        return <li key={row.uuid} className="space-y-2 py-3">
          <p className="font-medium">{row.offering.name} · {row.employee.name ?? row.employee.employee_code ?? row.employee.uuid}</p>
          <p className="whitespace-pre-wrap text-sm">{row.reason}</p>
          {row.supported && availability !== "AVAILABLE" && <p className="text-sm">{availabilityLabels[availability]}</p>}
          {!row.supported ? <p className="text-sm">This request needs a later approved learning policy before it can be decided.</p> : row.can_review ? <Button variant="outline" disabled={locked} onClick={() => beginReview(row)}>Review nomination</Button> : <p className="text-sm">An independent authorized approver must decide this request.</p>}
        </li>;
      })}</ul>
    </section>}
    {review && <section className={sectionClass} aria-labelledby="review-heading"><h2 id="review-heading" tabIndex={-1} ref={reviewHeading} className="text-lg font-semibold">Review nomination</h2><p className="mt-2">{review.row.offering.name} · {review.row.employee.name ?? review.row.employee.uuid}</p><p className="mt-2 whitespace-pre-wrap text-sm">{review.row.reason}</p>
      <p id="review-guidance" aria-live="polite" className="text-sm">{reviewGuidance}</p>
      {review.row.paid_terms && <p className="mt-2 text-sm">Reviewed fee · {review.row.paid_terms.currency_code} {review.row.paid_terms.amount}</p>}
      <form key={review.row.uuid} onSubmit={decide} className="mt-4 space-y-4">
        <fieldset disabled={locked} className="space-y-4">
          <label className="grid gap-1">Decision
            <select className={fieldClass} aria-describedby="review-guidance" value={selectedDecision} disabled={!canReview} required onChange={(event) => setDecision(event.target.value as DecisionChoice)}>
              <option value="" disabled>Select a decision</option>
              <option value="APPROVED" disabled={!canApprove}>Approve</option>
              <option value="REJECTED">Reject</option>
            </select>
          </label>
          <label className="grid gap-1">Decision reason<textarea name="reason" className={fieldClass} minLength={10} maxLength={2000} rows={3} required disabled={!canReview} /></label>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={!selectedDecision}>Record decision</Button>
            <Button type="button" variant="outline" onClick={() => { setReview(null); save.reset(); }}>Cancel review</Button>
          </div>
        </fieldset>
      </form>
    </section>}
    <section className={sectionClass} aria-labelledby="my-learning-heading"><h2 id="my-learning-heading" className="text-lg font-semibold">My learning</h2>{data.enrollments.length === 0 && <p className="mt-3">No nominations in this view.</p>}
      <ul className="mt-3 divide-y">{data.enrollments.map((row) => {
        const availability = enrollmentAvailability(row);
        return <li key={row.uuid} className="space-y-1 py-3">
          <p className="font-medium">{row.offering.name} · {row.employee.name ?? row.employee.uuid}</p>
          <p className="text-sm">Request {row.uuid} · {row.status}</p>
          {row.paid_terms && <p className="text-sm">Reviewed fee · {row.paid_terms.currency_code} {row.paid_terms.amount}</p>}
          {row.predecessor_uuid && <p className="text-sm">Previous request · {row.predecessor_uuid}</p>}
          {row.successor_uuid && <p className="text-sm">Reapplication submitted · {row.successor_uuid}</p>}
          {!row.successor_uuid && (row.status === "PENDING_APPROVAL" || (row.status === "WITHDRAWN" && row.withdrawal)) && availability !== "AVAILABLE" && <p className="text-sm">{availabilityLabels[availability]}</p>}
          <p className="whitespace-pre-wrap text-sm text-muted-foreground">{row.reason}</p>
          {row.decision && <p className="whitespace-pre-wrap text-sm">{row.decision.reason}</p>}
          {row.legacy_decision && <p className="text-sm">Historical decision · {row.legacy_decision.reason}</p>}
          <p className="text-sm">{row.assignment ? `Assignment confirmed · ${row.assignment.uuid}` : row.status === "REJECTED" ? "Rejected · No assignment created" : "No linked assignment confirmation available."}</p>
          {enrollmentActionAllowed(row, "withdraw") && <Button type="button" variant="outline" disabled={locked} onClick={(event) => beginEmployeeAction("withdraw", row, event.currentTarget)}>Withdraw nomination</Button>}
          {enrollmentActionAllowed(row, "reapply") && <Button type="button" variant="outline" disabled={locked} onClick={(event) => beginEmployeeAction("reapply", row, event.currentTarget)}>Reapply</Button>}
        </li>;
      })}</ul>
    </section>
    {employeeAction && <section className={sectionClass} aria-labelledby="employee-action-heading">
      <h2 id="employee-action-heading" tabIndex={-1} ref={actionHeading} className="text-lg font-semibold">{employeeAction.kind === "withdraw" ? "Withdraw nomination" : "Reapply for learning"}</h2>
      <p className="mt-2">{employeeAction.row.offering.name} · Request {employeeAction.row.uuid}</p>
      <p className="mt-2 text-sm">{employeeAction.kind === "withdraw" ? "This will remove your pending nomination from review." : "This will submit a new request for independent review."}</p>
      {!canSubmitAction && <p role="status" className="mt-2 text-sm">This action is no longer available for the nomination.</p>}
      <form key={`${employeeAction.kind}-${employeeAction.row.uuid}`} onSubmit={submitEmployeeAction} className="mt-4">
        <fieldset disabled={locked} className="space-y-4">
          {employeeAction.kind === "reapply" && <label className="grid gap-1">Reapplication reason<textarea name="reason" className={fieldClass} minLength={10} maxLength={2000} required rows={3} disabled={!canSubmitAction} /></label>}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={!canSubmitAction}>{employeeAction.kind === "withdraw" ? "Confirm withdrawal" : "Submit reapplication"}</Button>
            <Button type="button" variant="outline" onClick={() => { setEmployeeAction(null); save.reset(); actionTrigger.current?.focus(); }}>Cancel</Button>
          </div>
        </fieldset>
      </form>
    </section>}
    <section className={sectionClass} aria-labelledby="assignments-heading"><h2 id="assignments-heading" className="text-lg font-semibold">Assignments</h2>{data.assignments.length === 0 && <p className="mt-3">No assignments in this view.</p>}<ul className="mt-3 divide-y">{data.assignments.map((assignment) => <li key={assignment.uuid} className="space-y-1 py-3"><p>{assignment.offering.name} · {assignment.employee.name ?? assignment.employee.uuid}</p><p className="text-sm">{assignment.uuid} · {assignment.status}</p></li>)}</ul></section>
  </div>;
}

export default function LearningPage() {
  const { user, company, permissions, token } = useAppSelector((state) => state.auth);
  const [sessionKey, setSessionKey] = useState({ token, revision: 0 });
  const session = token && company ? { token, companyId: String(company.id) } : null;
  const sessionMatches = useSyncExternalStore(subscribeToSession, () => session !== null && matchesBrowserSession(session), () => false);
  // Start a fresh workspace without putting credentials in React or query keys.
  if (sessionKey.token !== token) setSessionKey({ token, revision: sessionKey.revision + 1 });
  if (!user || !company || !token || !hasLearningWorkspaceAccess(permissions)) return <p className="p-6">Learning workspace access is required.</p>;
  if (!session || !sessionMatches) return <p role="alert" className="p-6">The browser session changed. Reload this page to continue.</p>;
  const identity = JSON.stringify([company.id, user.id, [...permissions].sort(), sessionKey.revision]);
  return <LearningWorkspace key={identity} identity={identity} session={session} />;
}
