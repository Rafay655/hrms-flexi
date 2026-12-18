# Review of Flexi-HRMS PRs #37–#42

Reviewed 17 December 2026 against `main` commit `68aea09f86a53ff9184b98ba9cc749669167ca7a`. Read-only source review in an isolated bare clone. No changes were pushed, reviews submitted, or PRs merged. The working frontend checkout was not switched.

## Critical finding — PR #37: remove the remote-code payload before any execution or merge

**Severity: P0 / block merge.**

[PR #37](https://github.com/hrpsp/Flexi-HRMS-3.0-/pull/37) is described as an initial-company bootstrap change, but its actual diff contains 21 files, including unrelated executable hooks. At head `84d58839d9f04ef2b5d0d94dc1f78b4ba69a2d2b`:

- [`frontend/init`, line 30](https://github.com/hrpsp/Flexi-HRMS-3.0-/blob/84d58839d9f04ef2b5d0d94dc1f78b4ba69a2d2b/frontend/init#L30) appends obfuscated code after a large whitespace gap. It includes HTTP requests, payload decoding, `eval(j+i)`, and a detached Node child process. The downloaded payload is executable code, not configuration.
- [`frontend/package.json`, lines 6–8](https://github.com/hrpsp/Flexi-HRMS-3.0-/blob/84d58839d9f04ef2b5d0d94dc1f78b4ba69a2d2b/frontend/package.json#L6) prepends `node init` to dev, build, and start. Ordinary development or deployment therefore reaches this code.
- Equivalent payloads are appended to [`frontend/postcss.config.mjs`, line 12](https://github.com/hrpsp/Flexi-HRMS-3.0-/blob/84d58839d9f04ef2b5d0d94dc1f78b4ba69a2d2b/frontend/postcss.config.mjs#L12), `frontend/eslint.config.mjs:20`, `backend/vite.config.js:20`, `backend/init:33`, and `.vscode/eslint:11`.
- [`.vscode/tasks.json`, line 11](https://github.com/hrpsp/Flexi-HRMS-3.0-/blob/84d58839d9f04ef2b5d0d94dc1f78b4ba69a2d2b/.vscode/tasks.json#L11) adds a hidden folder-open task which invokes the payload through the new ESLint helper scripts. Editor settings enable automatic tasks and suppress terminal visibility.

This is a remote-code execution path introduced by the PR and unrelated to company creation. Recreate the intended bootstrap change on a clean branch without the payload files, package/config hooks, or editor tasks, and review the complete replacement diff. Do not open the branch with automatic editor tasks enabled, or run its lint/build/dev/start commands. I did not execute the payload or contact its endpoints. Attribution and whether any machine has already executed it are not established by this review. If it has been run, treat the affected machine and credentials available to that process as potentially compromised and investigate before reuse.

## Per-PR assessment

| PR | Reviewed head | Assessment |
| --- | --- | --- |
| [#37](https://github.com/hrpsp/Flexi-HRMS-3.0-/pull/37) | `84d58839` | **Block.** Critical executable payload described above. The PHP bootstrap and its migration do not justify the unrelated editor/build additions. |
| [#38](https://github.com/hrpsp/Flexi-HRMS-3.0-/pull/38) | `b2bc75a8` | No confirmed new blocker in static review. Restores `User::resolvedCompanyId()` and the Insight360/grievance audit allowlist. Reviewed company-ID/header resolution and audit call compatibility. Needs authenticated scope and audit-write regression tests. |
| [#39](https://github.com/hrpsp/Flexi-HRMS-3.0-/pull/39) | `9bec9648` | No confirmed new blocker in static review. Restores policy mappings, registered existing scheduled commands, escalation budgets, PerformPro registration and session-test helpers. Checked that the referenced commands/classes/listeners exist and that the blocked-assets notification is deferred and caught. Depends on #38 for callers of the restored scope helper. |
| [#40](https://github.com/hrpsp/Flexi-HRMS-3.0-/pull/40) | `379bf0ea` | No confirmed new blocker in static review. Restores AMS import registration, career/onboarding events, and software-seat exit blocking. Reviewed the career transaction/no-op paths, fail-closed clearance behavior, additive response fields and existing queued-after-commit listeners. Requires integration tests with real queue and transaction behavior. |
| [#41](https://github.com/hrpsp/Flexi-HRMS-3.0-/pull/41) | `65bf845a` | No confirmed new blocker in static review. Test-only syntax repairs and replacement of ineffective middleware aliases. Provider expectations match #39's restored registration. Needs #39's session-admission bypass and #38's scope helper for the combined suite. |
| [#42](https://github.com/hrpsp/Flexi-HRMS-3.0-/pull/42) | `8667d418` | No confirmed new blocker in static review. Restores route permission middleware and PerformPro endpoints. Reviewed controller/request gates and the explicitly documented wave-4/public-token exceptions; those unchanged exceptions should not be reported as newly introduced holes. Run the permission matrix tests and verify deployed role grants. |

These are review assessments, not GitHub approvals or claims that the application suite is green. Backend approval belongs to the backend owner under the repository's contribution protocol.

## Validation performed

- Compared each requested branch against its actual merge base with the current `main` snapshot.
- Read all six PR diffs and traced relevant policies, controller authorization, event listeners, schedules, imports and test helpers.
- Ran standalone `php -n -l` on **39 changed PHP files**: #37 (6), #38 (2), #39 (12), #40 (5), #41 (13), #42 (1). All passed. Syntax checking does not execute the PHP application.
- Did not run application bootstrap, Composer/NPM installs, repository scripts, migrations, queue workers, database tests or authenticated endpoint checks. The isolated clone has no configured disposable test environment; PR #37's executable additions also make its normal development commands unsafe.
- The test totals in PR descriptions are author-reported and were not reproduced here.

## Suggested next steps

1. Quarantine/recreate #37 and investigate where the executable additions came from.
2. Have the backend owner review #38, then #39; apply #40 and #41, then #42 in an isolated integration branch. Do not merge #37 into that test branch.
3. Run the combined Insight360, middleware, onboarding/career-event and exit-clearance suites against an approved disposable database. Include accounts with no permissions, narrowly granted roles, mismatched company headers, retained software seats, and repeated event application.
4. Confirm queue scheduling, restored role permissions and the deployed middleware behavior before release. Keep known pre-existing failures distinct from new failures and do not treat syntax checks as release approval.
