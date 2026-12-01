"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, ClipboardCheck, FilePlus2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { matchesBrowserSession, type ApiSession } from "@/lib/api";
import { parseApiError } from "@/lib/api-error";
import { hasSkillWorkspaceAccess } from "@/lib/performpro-skill-access";
import { performProService } from "@/services/performpro";
import { useAppSelector } from "@/store/hooks";
import type {
  PerformProSkillClaim,
  PerformProSkillCommand,
  PerformProSkillDecision,
  PerformProSkillEvidenceSource,
  PerformProSkillScope,
  PerformProSkillWorkspace,
} from "@/types/performpro";

const scopes: PerformProSkillScope[] = ["SELF", "TEAM", "COMPANY"];
const scopeLabels = { SELF: "My skills", TEAM: "My team", COMPANY: "Company" };
const sources: Record<PerformProSkillEvidenceSource, string> = {
  CERTIFICATE: "Certificate",
  WORK_SAMPLE: "Work sample",
  ASSESSMENT: "Assessment",
  MANAGER_OBSERVATION: "Manager observation",
  PROJECT: "Project",
};
const fieldClass = "min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-ring";
const sectionClass = "min-w-0 rounded-xl border bg-card p-4 text-card-foreground sm:p-6";

type PendingEvidence = PerformProSkillWorkspace["verification_queue"][number];
type Write =
  | { kind: "claim"; input: PerformProSkillClaim; command: PerformProSkillCommand }
  | { kind: "verify"; evidenceUuid: string; input: PerformProSkillDecision; command: PerformProSkillCommand };

function subscribeToBrowserSession(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function SkillWorkspace({ identity, session }: { identity: string; session: ApiSession }) {
  const client = useQueryClient();
  const [scope, setScope] = useState<PerformProSkillScope>();
  const [review, setReview] = useState<{ evidence: PendingEvidence; version: number } | null>(null);
  const [decision, setDecision] = useState<PerformProSkillDecision["decision"]>("VERIFIED");
  const [claimFormVersion, setClaimFormVersion] = useState(0);
  const [notice, setNotice] = useState("");
  const [conflict, setConflict] = useState<Write["kind"]>();
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (review) reviewHeading.current?.focus();
  }, [review]);
  const queryPrefix = ["perform-pro", "skills", identity] as const;
  const workspace = useQuery({
    queryKey: [...queryPrefix, scope],
    queryFn: ({ signal }) => performProService.skillWorkspace(session, scope, signal),
    gcTime: 0,
    retry: false,
    meta: { silentError: true },
  });
  const save = useMutation({
    mutationFn: (write: Write) => write.kind === "claim"
      ? performProService.claimSkillEvidence(write.input, write.command, session)
      : performProService.verifySkillEvidence(write.evidenceUuid, write.input, write.command, session),
    retry: false,
    gcTime: 0,
    meta: { silentError: true },
    onSuccess: async (_, write) => {
      setNotice(write.kind === "claim" ? "Evidence submitted for review." : "Decision recorded.");
      if (write.kind === "claim") setClaimFormVersion((version) => version + 1);
      setReview(null);
      await client.invalidateQueries({ queryKey: queryPrefix });
    },
    onError: async (error, write) => {
      if (parseApiError(error).status === 409) {
        setConflict(write.kind);
        setReview(null);
        await client.invalidateQueries({ queryKey: queryPrefix });
      }
    },
  });
  const writeError = save.error ? parseApiError(save.error) : null;
  const mayRetry = writeError !== null && !writeError.cancelled && (
    writeError.status === undefined || writeError.status >= 500 || writeError.status === 408 || writeError.status === 429
  );
  const locked = save.isPending || mayRetry;
  const retryWrite = save.variables;

  if (workspace.isPending) return <p role="status" className="p-6">Loading skills evidence…</p>;
  if (workspace.isError) {
    return (
      <div className="space-y-3 p-6">
        <p role="alert">{parseApiError(workspace.error).message}</p>
        <Button type="button" variant="outline" onClick={() => void workspace.refetch()} disabled={workspace.isFetching}>
          Reload skills
        </Button>
      </div>
    );
  }

  const data = workspace.data;
  const employee = data.scope === "SELF" ? data.employees[0] : undefined;
  const activeSkills = data.catalog.filter((skill) => skill.status === "ACTIVE");
  const allowedScopes = scopes.slice(0, scopes.indexOf(data.capabilities.maximum_scope) + 1)
    .filter((item) => item === "COMPANY" || data.capabilities.has_employee_identity);

  function beginReview(evidence: PendingEvidence) {
    const profile = data.profiles.find((item) => item.uuid === evidence.profile_uuid);
    if (!profile || !evidence.can_review || locked) return;
    save.reset();
    setNotice("");
    setConflict(undefined);
    setDecision("VERIFIED");
    setReview({ evidence, version: profile.lock_version });
  }

  function claim(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!employee?.uuid || !data.capabilities.can_claim || locked) return;
    const form = new FormData(event.currentTarget);
    const skillUuid = String(form.get("skill"));
    const profile = data.profiles.find((item) => item.employee.uuid === employee.uuid && item.skill.uuid === skillUuid);
    setConflict(undefined);
    setNotice("");
    save.mutate({
      kind: "claim",
      command: performProService.newSkillCommand(),
      input: {
        employee_uuid: employee.uuid,
        skill_uuid: skillUuid,
        source_type: String(form.get("source")) as PerformProSkillEvidenceSource,
        title: String(form.get("title")).trim(),
        details: String(form.get("details")).trim(),
        claimed_level: Number(form.get("level")),
        expected_profile_version: profile?.lock_version,
      },
    });
  }

  function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!review || locked) return;
    const form = new FormData(event.currentTarget);
    setNotice("");
    save.mutate({
      kind: "verify",
      command: performProService.newSkillCommand(),
      evidenceUuid: review.evidence.uuid,
      input: {
        decision,
        reason: String(form.get("reason")).trim(),
        verified_level: decision === "VERIFIED" ? Number(form.get("level")) : undefined,
        expected_profile_version: review.version,
      },
    });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted-foreground">PerformPro</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Skills evidence</h1>
          <p className="mt-1 text-sm text-muted-foreground">Submit evidence and track how it was reviewed.</p>
        </div>
        <label className="space-y-1 text-sm font-medium">
          <span className="block">View</span>
          <select className={fieldClass} value={data.scope} disabled={locked} onChange={(event) => {
            setReview(null);
            setNotice("");
            setConflict(undefined);
            save.reset();
            setScope(event.target.value as PerformProSkillScope);
          }}>
            {allowedScopes.map((item) => <option key={item} value={item}>{scopeLabels[item]}</option>)}
          </select>
        </label>
      </header>

      {notice && <p role="status" className="rounded-lg border bg-muted/40 px-4 py-3">{notice}</p>}
      {writeError && (
        <div role="alert" className="space-y-2 rounded-lg border border-destructive/40 px-4 py-3">
          <p>{writeError.message}</p>
          {conflict === "verify" && <p>Reopen the evidence and review the refreshed profile before submitting again.</p>}
          {conflict === "claim" && <p>Review the refreshed profile before submitting your evidence again.</p>}
          {mayRetry && retryWrite && (
            <Button type="button" variant="outline" onClick={() => save.mutate(retryWrite)} disabled={save.isPending}>
              Retry the same submission
            </Button>
          )}
        </div>
      )}

      {employee?.uuid && data.capabilities.can_claim && (
        <section className={sectionClass} aria-labelledby="claim-heading">
          <h2 id="claim-heading" className="flex items-center gap-2 text-lg font-semibold">
            <FilePlus2 aria-hidden="true" className="size-5" /> Submit evidence
          </h2>
          {activeSkills.length === 0 ? <p className="mt-3 text-muted-foreground">The skills catalogue has no active entries.</p> : (
            <form key={claimFormVersion} onSubmit={claim} className="mt-4">
              <fieldset disabled={locked} className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1 text-sm font-medium">
                  <span>Skill</span>
                  <select name="skill" required defaultValue="" className={fieldClass}>
                    <option value="" disabled>Select a skill</option>
                    {activeSkills.map((skill) => <option key={skill.uuid} value={skill.uuid}>{skill.name} · {skill.category}</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-sm font-medium">
                  <span>Evidence type</span>
                  <select name="source" className={fieldClass}>
                    {Object.entries(sources).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-sm font-medium">
                  <span>Title</span>
                  <input name="title" className={fieldClass} required minLength={3} maxLength={180} />
                </label>
                <label className="space-y-1 text-sm font-medium">
                  <span>Claimed level</span>
                  <select name="level" className={fieldClass} required defaultValue="">
                    <option value="" disabled>Select a level</option>
                    {[1, 2, 3, 4, 5].map((level) => <option key={level} value={level}>Level {level}</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-sm font-medium sm:col-span-2">
                  <span>Evidence details</span>
                  <textarea name="details" className={fieldClass} rows={3} required minLength={10} maxLength={4000} />
                </label>
                <Button type="submit" className="min-h-11 w-fit">Submit evidence</Button>
              </fieldset>
            </form>
          )}
        </section>
      )}

      {data.capabilities.can_verify && (
        <section className={sectionClass} aria-labelledby="queue-heading">
          <h2 id="queue-heading" className="flex items-center gap-2 text-lg font-semibold">
            <ClipboardCheck aria-hidden="true" className="size-5" /> Verification queue
          </h2>
          {data.verification_queue.length === 0 && <p className="mt-3 text-muted-foreground">No pending evidence in this view.</p>}
          <ul className="mt-4 divide-y">
            {data.verification_queue.map((item) => (
              <li key={item.uuid} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 wrap-break-word">
                  <p className="font-medium">{item.title}</p>
                  <p className="text-sm text-muted-foreground">{item.employee.name} · {item.skill.name} · Claimed level {item.claimed_level}</p>
                  {!item.is_latest_claim && <p className="text-sm text-muted-foreground">Older claim · Decision kept in history</p>}
                  {!item.can_review && <p className="text-sm text-muted-foreground">Requires another verifier</p>}
                </div>
                {item.can_review && (
                  <Button type="button" variant="outline" className="min-h-11" disabled={locked}
                    aria-expanded={review?.evidence.uuid === item.uuid} onClick={() => beginReview(item)}>
                    Review evidence
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {review && (
            <form key={review.evidence.uuid} onSubmit={verify} className="mt-4 space-y-4 rounded-lg border p-4">
              <h3 ref={reviewHeading} tabIndex={-1} className="font-semibold">{review.evidence.title}</h3>
              <p className="whitespace-pre-wrap wrap-break-word">{review.evidence.details}</p>
              {review.evidence.source_reference && <p className="wrap-break-word text-sm text-muted-foreground">{review.evidence.source_reference}</p>}
              <p className="text-sm text-muted-foreground">
                {review.evidence.is_latest_claim
                  ? "This decision updates the current skill profile."
                  : "This decision is recorded in history. The current proficiency stays as shown."}
              </p>
              <fieldset disabled={locked} className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1 text-sm font-medium">
                  <span>Decision</span>
                  <select value={decision} className={fieldClass} onChange={(event) => setDecision(event.target.value as typeof decision)}>
                    <option value="VERIFIED">Verify</option>
                    <option value="REJECTED">Reject</option>
                  </select>
                </label>
                {decision === "VERIFIED" && (
                  <label className="space-y-1 text-sm font-medium">
                    <span>Verified level</span>
                    <select name="level" defaultValue={review.evidence.claimed_level} className={fieldClass}>
                      {[1, 2, 3, 4, 5].map((level) => <option key={level} value={level}>Level {level}</option>)}
                    </select>
                  </label>
                )}
                <label className="space-y-1 text-sm font-medium sm:col-span-2">
                  <span>Reason</span>
                  <textarea name="reason" rows={3} className={fieldClass} required minLength={10} maxLength={2000} />
                </label>
                <div className="flex flex-wrap gap-2 sm:col-span-2">
                  <Button type="submit" className="min-h-11">Record decision</Button>
                  <Button type="button" variant="outline" className="min-h-11" onClick={() => setReview(null)}>Cancel</Button>
                </div>
              </fieldset>
            </form>
          )}
        </section>
      )}

      <section className={sectionClass} aria-labelledby="profiles-heading">
        <h2 id="profiles-heading" className="flex items-center gap-2 text-lg font-semibold">
          <BadgeCheck aria-hidden="true" className="size-5" /> Skill profiles
        </h2>
        {data.profiles.length === 0 && <p className="mt-3 text-muted-foreground">No skills evidence in this view.</p>}
        <ul className="mt-4 divide-y">
          {data.profiles.map((profile) => (
            <li key={profile.uuid} className="space-y-2 py-3">
              <p className="font-medium">{profile.skill.name} · {profile.employee.name}</p>
              <p className="text-sm text-muted-foreground">
                Claimed level {profile.self_level} · Current verified level {profile.verified_level ?? "—"} · {profile.status === "CLAIMED" ? "Pending review" : profile.status === "VERIFIED" ? "Verified" : "Rejected"}
              </p>
              {profile.evidence.length > 0 && (
                <details>
                  <summary className="min-h-11 w-fit cursor-pointer py-2 text-sm font-medium">Evidence history</summary>
                  <ul className="space-y-3 border-l pl-4">
                    {profile.evidence.map((item) => (
                      <li key={item.uuid} className="space-y-1 wrap-break-word text-sm">
                        <p className="font-medium">{item.title} · Claimed level {item.claimed_level}</p>
                        <p className="whitespace-pre-wrap text-muted-foreground">{item.details}</p>
                        <p>{item.verification
                          ? item.verification.decision === "VERIFIED" ? `Verified at level ${item.verification.verified_level}` : "Rejected"
                          : "Awaiting review"}</p>
                        {item.verification && <p className="whitespace-pre-wrap text-muted-foreground">{item.verification.reason}</p>}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function SkillEvidencePage() {
  const { user, company, permissions, token } = useAppSelector((state) => state.auth);
  const session = token && company ? { token, companyId: String(company.id) } : null;
  const sessionMatches = useSyncExternalStore(
    subscribeToBrowserSession,
    () => session !== null && matchesBrowserSession(session),
    () => false,
  );
  if (!token || !user || !company || !hasSkillWorkspaceAccess(permissions)) {
    return <p className="p-6">Skills evidence access is required.</p>;
  }
  if (!session || !sessionMatches) {
    return <p role="alert" className="p-6">The browser session changed. Reload this page to continue.</p>;
  }
  const identity = JSON.stringify([company.id, user.id, [...permissions].sort()]);
  return <SkillWorkspace key={identity} identity={identity} session={session} />;
}
