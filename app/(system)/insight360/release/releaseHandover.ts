import type { Insight360ReleaseAuditRun, Insight360ReleaseReadiness } from "@/types/insight360";

export const evidenceHints: Record<string, string> = {
  large_reports: "Run an export above the synchronous row limit on the analytics queue. Confirm the file is available to the requester and matches the expected size before the evidence expires.",
  observability: "Run a manual preview and a manual export. Check recent runs for start and finish times, duration and row counts or failure details.",
  recovery: "Record worker failure, lock expiry, retry timing, duplicate delivery and alert results.",
  export_parity: "Compare the same filters, row counts and totals on screen and in CSV, Excel and PDF. Check print clipping and page breaks.",
  tenant_isolation: "Verify an allowed request first. Record denied cross-company detail, preview, export and download attempts.",
  pii_protection: "Verify masking and permission removal in previews, filters, custom reports, downloads and shared links.",
  accessibility: "Record keyboard, screen reader, contrast and zoom results for each core workflow.",
  uat_handover: "Reference the acceptance decision, support owner, outstanding exceptions and rollback procedure.",
  formula_accuracy: "Reconcile expired reports and compare the source and report totals with an independent business calculation before approval.",
};

export function remainingWork(data: Insight360ReleaseReadiness): string {
  const open = data.checks.filter(check => check.status !== "passed" && check.status !== "waived");
  const manual = open.filter(check => !check.is_automated).length;
  const parts: string[] = [];
  if (manual) parts.push(`${manual} manual ${manual === 1 ? "review" : "reviews"}`);
  const waves = data.formula_reviews;
  const showFormula = open.some(check => check.key === "formula_accuracy") && !!waves?.length;
  if (showFormula) {
    const ready = waves.reduce((sum, wave) => sum + wave.awaiting_review, 0);
    const stale = waves.reduce((sum, wave) => sum + wave.needs_reconciliation, 0);
    if (ready) parts.push(`${ready} ${ready === 1 ? "report" : "reports"} awaiting business approval`);
    if (stale) parts.push(`${stale} ${stale === 1 ? "report needs" : "reports need"} reconciliation first`);
  }
  const automated = open.length - manual - Number(showFormula);
  if (automated) parts.push(`${automated} automated ${automated === 1 ? "check" : "checks"} open`);
  return parts.join(" · ");
}

// Keep free-text notes, reviewer identities and raw report data inside the application.
export function releaseHandover(data: Insight360ReleaseReadiness, audit: Insight360ReleaseAuditRun | undefined, capturedAt: Date) {
  const { summary, checks } = data;
  const lines = [
    "Insight 360 release review",
    `Snapshot captured ${capturedAt.toISOString()}`,
    summary.release_ready ? "Checklist satisfied. Confirm business acceptance separately." : "Hold release. Outstanding decisions remain.",
    `${summary.passed} passed, ${summary.waived} waived, ${summary.failed} failed and ${summary.pending} pending.`,
    `${summary.open_release_blockers} open blockers and ${summary.open_required_checks} other required checks.`,
    "",
    ...(!summary.release_ready ? [remainingWork(data), ""] : []),
    audit ? `Latest audit ${audit.uuid} (${audit.is_stale ? "timed out" : audit.status})` : "No audit recorded.",
  ];
  if (audit?.status === "complete" && audit.metrics) {
    const { queue, integrity } = audit.metrics;
    lines.push(
      `Analytics queue – ${queue.failed_jobs} failed jobs and ${queue.stale_jobs} stale jobs.`,
      `Integrity – ${integrity.tenant_linkage_mismatches} cross-company mismatches and ${integrity.failed_latest_reconciliations} failed reconciliations.`,
    );
  }
  if (data.formula_reviews?.length) {
    lines.push("", "Formula review");
    for (const group of data.formula_reviews) {
      lines.push(`Wave ${group.wave} – ${group.approved} of ${group.total} approved, ${group.awaiting_review} awaiting review, ${group.needs_reconciliation} awaiting reconciliation.`);
    }
  }
  const closed = (status: string) => status === "passed" || status === "waived";
  for (const done of [false, true]) {
    lines.push("", done ? "Completed or waived" : "Open checks");
    for (const check of checks.filter(item => closed(item.status) === done)) {
      lines.push(`[${check.status}] ${check.label} (${check.severity === "required" ? "required" : "blocker"})`,
        check.target, check.verified_at ? `Last verified ${check.verified_at}` : "Unverified");
      if (!done && evidenceHints[check.key]) lines.push(evidenceHints[check.key]);
    }
  }
  lines.push("", "UAT handover", "Record the acceptance reference, support owner, exceptions and rollback decision in the release checklist.");
  return lines.join("\n");
}
