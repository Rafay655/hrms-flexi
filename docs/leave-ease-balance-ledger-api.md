# LeaveEase — Balance Ledger API handoff

Frontend route: `/leave-ease/balance-ledger`

Status: frontend connected to the supplied list/detail contract. Production authenticated verification remains pending. No sample rows or fallback history are used by this page.

## Purpose

Show the signed-in employee an auditable history of leave balance credits, deductions and corrections. Each row represents one recorded movement for one leave type, with its signed change and recorded balance immediately afterward. Do not generate history by subtracting today’s balances or by treating a request status as evidence that a balance posting occurred.

## Authentication and scope

Use the existing shared bearer client, `Accept: application/json` and selected `X-Company-ID`. Paths below are relative to the API base ending in `/api/v1`.

Resolve the linked employee from the authenticated session. Reuse the existing own-leave-balance read policy and company/tenant checks. Do not introduce role grants in this package. Reject employee_id, employee_uuid and user_id as owner overrides. HR access does not turn this endpoint into an all-employee ledger; a future HR ledger requires a separately authorized scope.

Both endpoints must return `Cache-Control: private, no-store`.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/leave-ease/my/balance-ledger` | Paginated own balance movements and filter options |
| GET | `/leave-ease/my/balance-ledger/{uuid}` | One owned movement with available audit details |

No create, edit, delete or adjustment action belongs to this read-only screen. Continue using existing balance-adjustment workflows elsewhere.

## Listing request

```http
GET /api/v1/leave-ease/my/balance-ledger?page=1&per_page=20&leave_type_uuid=877f0a7c-001a-4000-a000-000000000020&movement=debit&date_from=2026-12-01&date_to=2026-12-31&search=annual
Authorization: Bearer <session-token>
Accept: application/json
X-Company-ID: <selected-company-uuid>
```

| Parameter | Contract |
| --- | --- |
| page | Positive integer, default 1 |
| per_page | Integer 1–100, default 20 |
| search | Optional literal case-insensitive substring, maximum 200 characters |
| leave_type_uuid | Optional exact owned ledger leave-type UUID |
| movement | Optional `credit` or `debit`; omit for all movements |
| date_from | Optional inclusive YYYY-MM-DD |
| date_to | Optional inclusive YYYY-MM-DD; cannot precede date_from |

Filters combine with AND. Search matches leave type name/code, action label/key and independently verified public leave request UUID; do not search private administrative notes. Percent and underscore are literal characters. Movement refers to the signed posted balance change, not a guessed label.

Dates filter company-local posting time; effective_date is the posting date because the existing ledger has no separate effective date. Either boundary may be supplied independently. Sort by posting timestamp DESC, then internal ledger ID DESC for stable pagination. Apply ownership and filters before counting and paginating. A page beyond the end returns an empty array while retaining the matching total and last_page.

## Listing response — HTTP 200

All UUIDs and values below are illustrative.

```json
{
  "success": true,
  "message": "Leave balance ledger retrieved successfully.",
  "data": [
    {
      "uuid": "877f0a7c-001a-4000-a000-000000000010",
      "effective_date": "2026-12-06",
      "recorded_at": "2026-12-06T10:30:00+05:00",
      "leave_type": {
        "uuid": "877f0a7c-001a-4000-a000-000000000020",
        "name": "Annual leave",
        "code": "AL"
      },
      "balance_year": 2026,
      "event_key": "leave_deduction",
      "event_label": "Approved leave deduction",
      "movement": "debit",
      "unit": "days",
      "change": "-1.00",
      "balance_after": "13.00",
      "reference": "LR-2026-0012",
      "can_view_details": true
    },
    {
      "uuid": "877f0a7c-001a-4000-a000-000000000011",
      "effective_date": "2026-12-01",
      "recorded_at": "2026-12-01T08:00:00+05:00",
      "leave_type": {
        "uuid": "877f0a7c-001a-4000-a000-000000000020",
        "name": "Annual leave",
        "code": "AL"
      },
      "balance_year": 2026,
      "event_key": "opening_allocation",
      "event_label": "Opening allocation",
      "movement": "credit",
      "unit": "days",
      "change": "14.00",
      "balance_after": "14.00",
      "reference": null,
      "can_view_details": true
    }
  ],
  "meta": {
    "current_page": 1,
    "last_page": 1,
    "per_page": 20,
    "total": 2,
    "from": 1,
    "to": 2,
    "timezone": "Asia/Karachi"
  },
  "filters": {
    "leave_types": [
      {
        "value": "877f0a7c-001a-4000-a000-000000000020",
        "label": "Annual leave (AL)",
        "unit": "days"
      }
    ],
    "movements": [
      {"value": "credit", "label": "Credits"},
      {"value": "debit", "label": "Deductions"}
    ]
  },
  "coverage": {
    "complete_history": false,
    "available_from": "2026-12-01",
    "note": "Earlier balance movements were not recorded in the ledger."
  }
}
```

Filter options cover the employee’s accessible ledger history, independent of the current search, movement or date filters. They must remain stable for empty results. Empty results use data: [], total: 0, last_page: 1, from: null and to: null. A past-end page can have data: [] with a nonzero total. Preserve that total.

The example is an unfiltered response. A debit-filtered request would return only the first row and matching pagination totals.

## Detail response — HTTP 200

```json
{
  "success": true,
  "message": "Leave balance movement retrieved successfully.",
  "data": {
    "uuid": "877f0a7c-001a-4000-a000-000000000010",
    "effective_date": "2026-12-06",
    "recorded_at": "2026-12-06T10:30:00+05:00",
    "leave_type": {
      "uuid": "877f0a7c-001a-4000-a000-000000000020",
      "name": "Annual leave",
      "code": "AL"
    },
    "balance_year": 2026,
    "event_key": "leave_deduction",
    "event_label": "Approved leave deduction",
    "movement": "debit",
    "unit": "days",
    "change": "-1.00",
    "balance_before": "14.00",
    "balance_after": "13.00",
    "reference": "LR-2026-0012",
    "reason": "Leave taken on 6 December 2026.",
    "source": {
      "type": "leave_request",
      "uuid": "877f0a7c-001a-4000-a000-000000000030",
      "can_view": true
    },
    "reverses_entry_uuid": null,
    "can_view_details": true
  }
}
```

Detail extends the list row. Additional fields can be null where unavailable. Only include an employee-visible reason; do not expose private HR notes, arbitrary metadata, tokens or raw workflow payloads. Source UUID access must be independently checked; a ledger row does not grant request-detail or approval permission. The current UI needs only the read-only modal and does not require a source link.

## Units, amounts and history integrity

- `change`, `balance_before` and `balance_after` are decimal strings or null. Null means unknown; never replace it with zero. Display a known zero as 0.00. Preserve recorded negative balances.
- Credits have positive change and debits negative change. A zero adjustment must not be mislabelled as a deduction; exclude no-op postings from the movement ledger or confirm a separate neutral-event contract before adding them.
- `unit` is days in the supplied ledger, including day-equivalent short-leave adjustments. The frontend still displays the returned unit and preserves unknown values. There is no separate minute balance in this contract.
- balance_after is the recorded result of that posting for that employee/type/year/unit. It is not today’s balance. balance_before must also be recorded or provably recoverable; do not calculate it from incomplete historical data.
- Suggested event keys include opening_allocation, accrual, carry_forward, leave_deduction, leave_reversal, encashment and manual_adjustment. Map actual persisted engine events and return their human labels. Do not infer event type merely from request status.
- Record a ledger movement atomically with the actual balance mutation. Retries must not create duplicate movements; use the existing source operation identity or an equivalent unique posting key.
- The reads preserve existing recorded corrections and reversals. The current store has no entry-level reversal linkage, so reverses_entry_uuid is null. An approval that has not posted a balance change must not create a deduction row.
- If history is incomplete, return truthful coverage metadata and only recoverable records. Do not manufacture an opening allocation to explain today’s stored balance. If a migration establishes a baseline, label it explicitly as a baseline snapshot with unknown prior history, not as an earned credit.
- The backend reuses the existing leave_ease_balance_transactions store and existing writers. Do not return an empty successful history to hide a backend failure.

## Errors

Use the existing shared API error envelope and error registry.

- 401: existing session-expiry handling.
- 403: permission or company-scope denial.
- 404: missing linked employee under the existing LeaveEase convention, or unavailable/not-owned entry.
- 422: invalid pagination, UUID, movement, date range or owner override. Include field-specific validation errors.
- Temporary server failures: retryable error state; never substitute sample movements.

Example validation shape (reuse the established code):

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "The to date must be on or after the from date.",
    "field_errors": {
      "date_to": ["The to date must be on or after the from date."]
    }
  }
}
```

## Frontend wiring after backend delivery

1. Add typed list/detail methods to the shared LeaveEase client and forward AbortSignal.
2. Scope query keys by signed-in user, company, filters and pagination. Clear old company data and close details on scope changes.
3. Debounce search by 350 ms. Reset page on search, dates, leave type, movement or page-size changes. Fetch one server page; never download all rows for local filtering.
4. Populate leave types from filters.leave_types using UUID values and labels. Render effective dates without timezone shifts; format recorded_at in meta.timezone.
5. Use AppLoader, distinct empty/error states and inline Retry. Disable duplicate detail reads while loading and honor can_view_details.
6. Open detail by source row uuid. Display signed changes, unit, recorded before/after balances, reason/reference and history coverage where available. Never recompute balances from the visible page.
7. Invalidate ledger queries after relevant balance adjustments, opening allocations and posted leave changes. A read-only ledger does not itself trigger mutations.
8. Replace fixtures and preview labels only after authenticated list/detail verification. Retain the shared table, Poppins/theme variables, compact filters and instant modal opening.

## Acceptance checks

- Own ledger only; foreign company and another employee’s detail UUID are denied.
- Empty history, incomplete history and an employee without a linked profile are distinct states.
- Page two, per_page=100 and past-end pages retain accurate matching totals and stable order.
- Date, type, movement and literal search filters affect both rows and total; options stay available when no rows match.
- Null, zero, negative balances and minute/day units render correctly.
- Opening, accrual, deduction, reversal, encashment and manual adjustment match actual balance postings.
- Replayed mutations do not duplicate history. Failed/rolled-back mutations do not leave successful ledger entries.
- Detail/list parity under unchanged data, and before/after reconciliation for a complete recorded sequence.
- Company-local dates around midnight and inclusive end dates.
- Measure query count, payload bytes and p95 against production-size history before deciding on indexes.

Backend developer should return the final endpoint contract, redacted authenticated list/detail responses and any migration/deployment steps. No backend deployment is performed or implied by this handoff.

## Confirmed backend handoff

The existing ledger stores day-balance changes, including short-leave day-equivalent adjustments; it does not provide a separate minute balance. Opening snapshots are activation baselines reflected in coverage, not credits. Zero postings are excluded. Coverage is conservatively incomplete; earlier history is not synthesized. Only independently verified owned request source/reason data is returned. Reversal links are null because no entry-level linkage exists. Missing ledger storage is an error. Existing /my/ledger and write workflows remain unchanged. Existing migration 2026_10_27_000001_create_leave_ease_portal_tables.php is required; no backend deployment was performed here.

Frontend query keys use the leave-balances prefix with separate ledger list/detail keys, user/company scope and AbortSignal. Current balance writes and leave-request changes invalidate that prefix. Filter search is debounced 350 ms and all filtering/pagination is server-side. Production response, scope and performance acceptance still require authenticated verification.
