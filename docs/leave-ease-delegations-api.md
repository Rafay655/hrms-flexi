# LeaveEase Delegations — connected frontend handoff

Route: `/leave-ease/delegations`.

The frontend now calls the supplied management APIs. Sample employees, local records and Delete have been removed from the live page. Authenticated QA/production verification and backend installation remain pending; no backend deployment was performed here.

## Authentication and authorization

Use the shared bearer client, Accept: application/json and selected X-Company-ID. Writes use JSON. Backend derives the delegator from the session and forbids owner fields. Management requires an active linked manager, leave-request.approve and an active linked direct report. The delegate must be an active linked direct report. No new permissions or role grants are required.

The UI uses list capabilities.can_create and record capabilities.can_view/can_edit/can_revoke. Backend remains authoritative on every read and write. All successful reads are private/no-store.

## Endpoints (relative to /api/v1)

| Method | Path | Contract |
| --- | --- | --- |
| GET | /leave-ease/delegations | Manual coverage history, server pagination/filter options |
| GET | /leave-ease/delegations/eligible-delegates | Paginated eligible employee picker |
| GET | /leave-ease/delegations/{uuid} | Fresh owned record and revision |
| POST | /leave-ease/delegations | Create; HTTP 201 |
| PATCH | /leave-ease/delegations/{uuid} | Edit scheduled coverage; HTTP 200 |
| POST | /leave-ease/delegations/{uuid}/revoke | Revoke scheduled/active coverage; HTTP 200 |

List query supports page, per_page (default 20, maximum 100), literal name/code search, status and overlapping date_from/date_to boundaries. Dates are inclusive company-local strings. Empty and past-end pages must retain accurate matching totals. Picker accepts page/per_page/search; optional date filters do not preflight overlap. Writes validate conflicts.

## List response shape

```json
{
  "success": true,
  "message": "Delegations retrieved successfully.",
  "data": [],
  "meta": {"current_page":1,"last_page":1,"per_page":20,"total":0,"from":null,"to":null},
  "filters": {"statuses":[{"value":"scheduled","label":"Scheduled"},{"value":"active","label":"Active"},{"value":"ended","label":"Ended"},{"value":"revoked","label":"Revoked"}]},
  "capabilities": {"can_create":true}
}
```

Each record contains uuid, delegator, delegate, from_date, to_date, status, status_label, module, origin, reason, revision, timezone, created_at, updated_at, revoked_at, revocation_reason and capabilities. Employee objects contain uuid/name/employee_code. Detail and writes return the record under data. Server owns lifecycle status; the browser does not infer activation.

Picker returns `{success,message,data:[{uuid,name,employee_code}],meta:{current_page,last_page,per_page,total,from,to}}`.

## Writes

Create:

```json
{
  "delegate_employee_uuid":"EMPLOYEE_UUID",
  "from_date":"2027-01-10",
  "to_date":"2027-01-12",
  "reason":"Approval coverage during planned leave."
}
```

Scheduled edit sends changed fields plus the current revision and audit reason:

```json
{
  "expected_revision":3,
  "to_date":"2027-01-13",
  "reason":"Coverage extended for the revised leave period."
}
```

Revoke retains history and prior decisions:

```json
{
  "expected_revision":4,
  "reason":"Manager returned early; coverage is no longer required."
}
```

Audit reasons are 10–500 characters. The service allowlists payload fields, sends public UUIDs and never submits owner/company overrides. Edit compares against fresh detail, not the list row, and sends only changed assignment/date fields. Duplicate writes and automatic retries are disabled.

## Frontend lifecycle

- Query keys include user/company, filters and pagination. List, detail and eligible picker use separate keys and forward AbortSignal. Company/user switch remounts the page and closes dialogs.
- Search debounces 350 ms. Filter/search/page-size changes reset list page. Only one server list page is loaded.
- Eligible delegate search is remote with paginated Load more. Selected UUID and employee label persist independently of the current search pages.
- Edit/revoke opens a fresh detail read. Forms render only after it completes; capabilities and revision are checked from that record.
- On 409, refresh list/detail and show the backend message. The operator must choose Review updated record, re-enter the audit reason and explicitly confirm the new revision. No decision/write is automatically retried.
- Revoke requires an explicit confirmation. Successful writes invalidate management queries and existing leave-requests/capabilities and leave-requests/delegated task queries.
- 422 preserves inputs and shows field errors. AppLoader, empty states, inline errors and Retry are used. 404 refreshes the listing; standard 401/403 handling remains shared.

## Existing workflow integration

The original manager retains authority. Manual coverage applies to eligible non-parallel SystemFlex leave line-manager tasks. Existing nomination routing wins when it replaces the manager. Conflicting manual windows, chains and known overlapping leave-derived/generic SystemFlex coverage are rejected by backend writes. Task decisions continue through the existing workflow with manager/actor evidence.

The existing `/leave-ease/approval-delegation`, `/approval-delegation/nominees` and `/approval-delegation/tasks` contracts remain unchanged. Automatic nomination records stay in their existing screens. This management page introduces no new approval interface.

## Deployment and QA

Backend package: HRPSP-LeaveEase-Delegations.zip, patch leaveease-delegations.patch. Existing installation handoff requires migration `2027_01_01_000001_create_leave_ease_manual_delegations.php`, route cache and verification of the six routes. Run the supplied backend procedure on QA first; frontend work does not deploy it.

Verify manager/delegate company and direct-report scopes, scheduled edits, stale revisions, concurrent overlap/chain denial, active inbox visibility, self/unrelated approval denial, and authority loss after revoke. Confirm prior decisions/history survive revocation and existing automatic/generic delegation flows still work. Test picker page two, literal searches, empty lists, past-end totals, null revocation fields and 422 input preservation. Measure list/runtime query counts at production scale before rollout.
