# My ESS Leave — Backend API Handoff

Date: 12 December 2026  
Frontend route: `/my-ess/leave`  
API base: `{{base_url}}` already ends in `/api/v1`.

## Implementation status

The employee Leave view is built using existing Leave Ease services. It shows annual balances, a Monthly / Yearly / Custom request period, four request-count statistics, search/type/status filters, pagination, Apply for leave and own request details.

**Existing endpoints are connected through frontend code; live authenticated verification remains pending.** The proposed summary and date-overlap requirements below need backend confirmation/implementation. They are not claims about current production behaviour.

## Response format and dynamic leave types

All JSON APIs should use the project's standard envelope:

```json
{
  "success": true,
  "message": "A human-readable result message.",
  "data": {}
}
```

`data` follows the specific endpoint shape below: balances return an array; application options and period summary return an object; the existing request list returns an object containing `data` and `meta`. Keep those existing shapes consistent rather than adding/removing wrappers silently. HTTP errors retain the shared error envelope with `error.field_errors` / `errors`; do not return HTTP 200 for a validation failure.

**Leave types must come from the backend. Never hardcode Annual, Sick, Casual or their UUIDs in the frontend.** Balance tiles use each returned balance's `leave_type`. The filter and application form use the employee's backend options catalogue, including when the selected request period is empty. Names, codes, capabilities and eligibility are server-owned; current request rows are not a complete leave-type catalogue.

### Existing leave-type/options response

```http
GET {{base_url}}/leave-ease/my/request-options
```

```json
{
  "success": true,
  "message": "Employee leave request options retrieved successfully.",
  "data": {
    "employee": {
      "id": "877f0a7c-001a-4000-a000-000000000004",
      "name": "Example Employee"
    },
    "leave_types": [
      {
        "id": "877f0a7c-001a-4000-a000-000000000002",
        "uuid": "877f0a7c-001a-4000-a000-000000000002",
        "name": "Annual leave",
        "code": "AL",
        "is_paid": true,
        "request_unit": "days",
        "allow_half_day": true,
        "requires_attachment": false,
        "min_days_notice": 0
      }
    ],
    "reviewer": null,
    "half_day_sessions": ["morning", "afternoon"],
    "max_attachment_mb": 5,
    "can_nominate_approver": false
  }
}
```

This is an illustrative options example; IDs, types, limits and capabilities must reflect the authenticated employee's company/policy. Use UUID values consistently for selection and submission, not numeric database IDs. `leave_types:[]` is a valid empty catalogue. Minute-based types use `request_unit:"minutes"` and the existing `short_leave_policy` object where applicable; do not force day-based controls for them. Preserve any existing additional application options.

If employee request options intentionally exclude retired/ineligible leave types that still appear in history, keep those rows visible under All types. For filtering historical types explicitly, extend the endpoint with a separate documented filter catalogue, rather than making a retired type selectable for a new application.

The frontend now reads `/my/request-options` separately with user/company-scoped caching and AbortSignal. An options failure shows Retry leave types; it does not manufacture options from names or current request rows.

## Authentication and ownership

```http
Authorization: Bearer {{authToken}}
Accept: application/json
X-Company-ID: {{selected_company_uuid}}
```

JSON writes also use `Content-Type: application/json`. Multipart attachment uploads must retain the browser-generated boundary. Reuse the shared bearer client and existing Leave Ease employee permissions/workflow. Do not introduce a second approval or balance engine.

Resolve the linked employee from the session. ESS requests must never select another employee through a supplied employee/user/company ID. Deny mismatched company access and retain existing destination permissions. Use private/no-store responses for employee records. Support the shared unlinked employee state (`409 ESS_EMPLOYEE_NOT_LINKED`) where installed.

## Endpoints used

| Method | Relative endpoint | Purpose |
|---|---|---|
| GET | `/leave-ease/balances/my?year=2026` | Current screen's own annual balances |
| GET | `/leave-ease/my/requests?from_date=2026-12-01&to_date=2026-12-31&page=1&per_page=50` | Current personal request history |
| GET | `/leave-ease/my/request-options` | Existing application form options/capabilities |
| GET | `/leave-ease/leave-types/lookup?include_balance=true` | Existing application form balance lookup |
| POST | `/leave-ease/my/requests/preview` | Existing request preview / validation |
| POST | `/leave-ease/requests` | Existing create workflow |
| GET | `/leave-ease/requests/{uuid}` | Existing own request details; ownership must be enforced |
| GET | `/leave-ease/my/requests/{uuid}/attachment` | Existing owned attachment download |
| GET | `/leave-ease/my/requests/period-summary` | **Proposed** full-range request statistics |

The existing shared editor/details may call other supported workflow actions according to the latest backend policy. Preserve their contracts and guards. This screen does not introduce HR approval access.

There is also an existing `/leave-ease/my/balances` service returning `data.items`. The new ESS balance tiles currently use the already-connected `/balances/my` flat-array contract. If consolidating these endpoints, supply the canonical field mapping and coordinate a frontend change; do not silently change one envelope into the other.

## 1. Annual balances

```http
GET {{base_url}}/leave-ease/balances/my?year=2026
```

`year` is the selected **balance year**, independently of request dates. Preserve the current flat array:

```json
{
  "success": true,
  "message": "Your leave balances retrieved successfully.",
  "data": [
    {
      "id": "877f0a7c-001a-4000-a000-000000000001",
      "uuid": "877f0a7c-001a-4000-a000-000000000001",
      "leave_type": {
        "id": "877f0a7c-001a-4000-a000-000000000002",
        "uuid": "877f0a7c-001a-4000-a000-000000000002",
        "name": "Annual leave",
        "code": "AL",
        "is_paid": true
      },
      "year": 2026,
      "opening_balance": 14,
      "earned_balance": 0,
      "carried_forward": 0,
      "total_entitlement": 14,
      "used_balance": 2,
      "encashed_balance": 0,
      "available_balance": 12,
      "pending_deduction": 1,
      "projected_balance": 11,
      "locked": false,
      "locked_at": null
    }
  ]
}
```

Examples are illustrative. Return all employee-visible balance types for the year, stable UUIDs and numeric day values (including decimals). Missing figures are null, measured zero is 0, and no balances is `data:[]`.

The UI renders Available, Used, Pending and Projected values exactly as supplied. It does not reconstruct entitlement, subtract pending leave again, or guess accrual/carry-forward rules. Balances are annual snapshots, not monthly usage statistics. Preserve server policy, locks and reconciliation effects.

## 2. Personal request history

```http
GET {{base_url}}/leave-ease/my/requests?from_date=2026-12-01&to_date=2026-12-31&page=1&per_page=50
```

Existing client filters: `from_date`, `to_date`, `status`, `leave_type_id`, `search`, `page`, `per_page`.

- Current ESS loads every request page in the date range (50 per page), then applies status/type/search and visible-table pagination locally. Search covers leave type/code, dates and status, not the private reason.
- Maximum selected range in the UI is 366 inclusive days, matching the existing employee request screen. Monthly and yearly selections become explicit inclusive start/end dates.
- Stable ordering and correct pagination totals are required; prefer `created_at DESC, id DESC`.
- Keep the existing personal request envelope and fields. Do not reuse the cross-module ESS tracker endpoint for full leave details; tracker dates use creation date and only expose tracking metadata.

Expected existing collection shape:

```json
{
  "success": true,
  "message": "Your leave requests retrieved successfully.",
  "data": {
    "data": [
      {
        "id": "877f0a7c-001a-4000-a000-000000000003",
        "uuid": "877f0a7c-001a-4000-a000-000000000003",
        "leave_type": {
          "id": "877f0a7c-001a-4000-a000-000000000002",
          "uuid": "877f0a7c-001a-4000-a000-000000000002",
          "name": "Annual leave",
          "code": "AL",
          "is_paid": true
        },
        "from_date": "2026-12-15",
        "to_date": "2026-12-16",
        "request_unit": "days",
        "is_half_day": false,
        "half_day_session": null,
        "total_days": 2,
        "total_days_decimal": "2.00",
        "duration_minutes": null,
        "status": "pending",
        "created_at": "2026-12-12T10:00:00+05:00"
      }
    ],
    "meta": {
      "current_page": 1,
      "last_page": 1,
      "per_page": 50,
      "total": 1
    }
  }
}
```

This is a minimal list example, not a replacement for the existing richer request/details resource. Current client also supports `data.items` through its existing normalizer; retain the deployed contract consistently.

### Date semantics to verify

The desired leave-history period is a **leave-date overlap** window: `request.from_date <= selected.to_date AND request.to_date >= selected.from_date`. For minute-based leave, use its leave date. A request spanning a boundary must appear once, including when it starts before the selected period. Do not filter by creation date unless that is a separately named/documented filter.

The current ESS simply forwards `from_date` / `to_date` to the existing API; its production overlap behaviour has not been verified. Please confirm and supply a boundary example. Coordinate any semantic change with other employee callers.

Whole-request `total_days` remains unchanged in list rows. Do not prorate it in the frontend. A separate period-days metric requires a backend calculation using working days, holidays, half days and minute-leave policy.

## 3. Period statistics — proposed endpoint

```http
GET {{base_url}}/leave-ease/my/requests/period-summary?from_date=2026-01-01&to_date=2026-12-31
```

```json
{
  "success": true,
  "message": "Leave request period summary retrieved successfully.",
  "data": {
    "from_date": "2026-01-01",
    "to_date": "2026-12-31",
    "date_basis": "leave_date_overlap",
    "timezone": "Asia/Karachi",
    "total_requests": 7,
    "pending_requests": 2,
    "approved_requests": 3,
    "rejected_requests": 1,
    "draft_requests": 1,
    "returned_requests": 0,
    "cancelled_requests": 0,
    "revoked_requests": 0
  }
}
```

Current four UI statistics: **Requests**, **Awaiting approval**, **Approved**, **Rejected**. They count distinct requests returned for the whole period; pending is exact `pending`, approved exact `approved`, rejected exact `rejected`. Total includes every returned status, so the three status cards do not necessarily sum to total. Half-day and minute requests each count as one request. Cancelled/revoked are not approved.

No counts are calculated from the visible page only. Table search/status/type must not change the period statistics. All empty counts are 0. Failure/unavailable is not zero.

This summary is proposed and not called by the frontend yet. After deployment, switch ESS from downloading every request page to server-pagination plus this independent summary. Keep balance-year data separate. Do not label request counts as used days or subtract them from balances.

## 4. Apply and details: preserve the existing workflow

The ESS screen opens the existing `LeaveRequestEditor` with `item="new"` and existing `LeaveDetailsModal` with own scope. It does not duplicate backend validation, nominee logic, attachment processing, short-leave rules or approval decisions.

- Form options determine available leave types, request units, half-day sessions, attachment requirements and nomination capabilities.
- Keep preview validation and the current create payload from `services/leave-request.service.ts` / `types/leave-request.ts`.
- Ownership and action availability must be checked again server-side. A role does not grant access to another employee's request through this ESS path.
- Retain existing optimistic concurrency/idempotency requirements and policy validation on mutations.
- After successful changes, refresh own leave requests, balances, ESS dashboard and request tracker. Do not credit/deduct balances optimistically in the browser.
- Render 422 field errors; stale/conflicting edits stay open for reconciliation. Permission, overlap/blackout, insufficient balance and file validation remain existing backend rules.

## Errors and scope

Use existing shared handling for 401. Show restricted access for 403, employee-link state for `ESS_EMPLOYEE_NOT_LINKED`, field errors for 422 and Retry for temporary failures. A range exceeding 366 days or reversed dates must fail clearly, never silently truncate.

Balance and request reads are independent: failure in one must not replace the other with sample data. Requests, query keys and cancellation are scoped by signed-in user and selected company. Changing date filters resets the list to page 1. Cross-company reads must be denied.

## Files

- `app/(system)/my-ess/leave-page.tsx` — new ESS Leave view.
- `services/ess-leave.service.ts` — own balances and complete-period request retrieval.
- `services/leave-request.service.ts` — existing application/details/actions contracts.
- `app/(system)/leave-ease/my-requests/components/request-editor.tsx` — reused application form.
- `app/(system)/leave-ease/my-requests/components/request-modals.tsx` — reused detail workflow.

## Acceptance / backend verification

1. Two employee logins return only their own balances and requests; deny a foreign company or another employee's request UUID/attachment.
2. Verify balance year switching, fractional balances, zero, null, locked balances and an empty year.
3. Verify month/year/custom ranges, leap year, inclusive end date, a request spanning two periods and a request created outside the selected leave period.
4. Compare every request page and total with full-period summary counts. Confirm draft/returned/cancelled/revoked rules.
5. Test a half day, short leave in minutes and a multi-day request without mixing their units in request counts or balance values.
6. Verify search/type/status pagination and that period statistics stay unchanged.
7. Re-test application preview, create, nominee/attachment requirements, own details and allowed state transitions using existing workflows.
8. Share redacted balance, personal request and proposed summary responses after deployment; identify canonical balance endpoint and date-overlap semantics before frontend optimization.

No backend patch is included here. Existing endpoints reuse current schema and routes; register the proposed summary route through the normal backend deployment process after implementation.
