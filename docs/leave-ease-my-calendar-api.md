# LeaveEase — My Calendar API handoff

Frontend route: `/leave-ease/my-calendar`

Status: frontend now calls the supplied monthly endpoint. Authenticated production verification and backend deployment remain pending. The live path has no fixture fallback; shared demo files remain available for other preview pages.

## Goal

Return the linked employee’s leave requests and applicable company holidays for one month. The calendar grid and monthly agenda must use the same result. Preserve the existing leave request workflow and holiday eligibility rules; do not introduce a second approval flow.

## Endpoint and authentication

```http
GET /api/v1/leave-ease/my/calendar?month=2026-12
Authorization: Bearer <session-token>
Accept: application/json
X-Company-ID: <selected-company-uuid>
```

Use the shared client; its base already includes `/api/v1`. Reuse the existing self-service leave access policy. Resolve employee identity from the authenticated session and enforce company/tenant isolation. Do not accept employee_id or user_id as an owner override. An HR permission must not make this endpoint return another employee’s events. Return `Cache-Control: private, no-store`.

## Query parameters

| Parameter | Required | Contract |
| --- | --- | --- |
| month | Yes | Strict YYYY-MM, year 2000–2100. |
| status | No | Exact stored leave status key from filters.statuses; only filters leave events; status alone retains holidays. |
| event_type | No | `leave` or `holiday`; omit for both. |

Return every authorized event overlapping the month in one response; no pagination. Do not obtain a single page of leave requests and infer that it is the complete calendar. Order by start_date, end_date, then stable event id.

The frontend’s single Filter selector maps All events to no filters, Holiday to event_type=holiday, and a leave status to event_type=leave plus its stored status key. Generate its options from the response rather than hard-coding three statuses. Other existing statuses, such as cancelled, returned, revoked or draft, must follow the established employee visibility policy and use their actual stored keys.

## Success response — HTTP 200

Illustrative UUIDs and values; use actual persisted records. Holiday below is an example configured company holiday, not an assertion about an official holiday calendar.

```json
{
  "success": true,
  "message": "Leave calendar retrieved successfully.",
  "data": {
    "employee": {
      "uuid": "877f0a7c-001a-4000-a000-000000000001",
      "employee_code": "EMP-001",
      "name": "Ali Khan"
    },
    "month": "2026-12",
    "from": "2026-12-01",
    "to": "2026-12-31",
    "today": "2026-12-14",
    "timezone": "Asia/Karachi",
    "generated_at": "2026-12-14T14:30:00+05:00",
    "filters": {
      "statuses": [
        {"value": "approved", "label": "Approved leave"},
        {"value": "pending", "label": "Pending leave"},
        {"value": "rejected", "label": "Rejected leave"}
      ],
      "event_types": [
        {"value": "leave", "label": "Leave"},
        {"value": "holiday", "label": "Holidays"}
      ]
    },
    "events": [
      {
        "id": "leave:877f0a7c-001a-4000-a000-000000000010",
        "uuid": "877f0a7c-001a-4000-a000-000000000010",
        "event_type": "leave",
        "title": "Annual leave",
        "leave_type": {"uuid": "877f0a7c-001a-4000-a000-000000000020", "name": "Annual leave", "code": "AL"},
        "status": "pending",
        "status_label": "Pending",
        "start_date": "2026-12-10",
        "end_date": "2026-12-11",
        "visible_dates": ["2026-12-10", "2026-12-11"],
        "request_unit": "days",
        "quantity": "2.00",
        "is_half_day": false,
        "half_day_session": null,
        "start_time": null,
        "end_time": null,
        "reason": "Family time",
        "note": null,
        "can_view_request": true
      },
      {
        "id": "holiday:877f0a7c-001a-4000-a000-000000000030",
        "uuid": "877f0a7c-001a-4000-a000-000000000030",
        "event_type": "holiday",
        "title": "Company holiday",
        "leave_type": null,
        "status": null,
        "status_label": "Holiday",
        "start_date": "2026-12-23",
        "end_date": "2026-12-23",
        "visible_dates": ["2026-12-23"],
        "request_unit": null,
        "quantity": null,
        "is_half_day": false,
        "half_day_session": null,
        "start_time": null,
        "end_time": null,
        "reason": null,
        "note": "Configured company holiday.",
        "can_view_request": false
      }
    ]
  }
}
```

## Event and date semantics

- `id` is a stable namespaced key so a leave and holiday cannot collide. `uuid` is the actual source record UUID.
- Dates are company-local YYYY-MM-DD values, inclusive. Preserve the request’s original start/end dates even when it crosses month boundaries. `visible_dates` contains working dates inside the month with applicable holidays excluded for day leave, and the recorded date for minute leave. A leave with no visible working dates still appears in the agenda. This avoids the frontend inventing weekend, holiday or leave-day applicability rules.
- Each event appears once in events and once in the agenda, even when it is rendered on several calendar dates. Distinct overlapping events remain distinct.
- `quantity` is the authoritative full-request quantity as a decimal string, or null if unavailable; it is not a monthly balance deduction. `request_unit` is days or minutes for leave. Preserve zero and distinguish it from unknown. Never total minute and day quantities together.
- Half-day session uses the existing stored morning/afternoon key. Short leave uses minutes and optional company-local HH:mm times. Do not guess times or display a half-day as a full day.
- Return holidays applicable to the employee’s actual company/calendar/assignment using existing rules. Do not fabricate holidays for every company or assume all weekends are holidays.
- Pending and rejected events are visual information and do not imply approved leave or a balance deduction. Do not change attendance or balances when reading the calendar.
- Nullable fields remain null. Render a dash or omit optional notes; never show null as text. Render labels as plain text.
- Empty month/filter results return HTTP 200 with events: [], valid date metadata and the complete available filter catalogue. Filter options must not disappear just because the selected result is empty.

## Details and existing workflow

The response includes the date, leave type, status, duration, reason and note required by the current read-only event dialog. No new details endpoint is required for that dialog. For any later edit or approval feature, load the current request using the existing leave-request service and capabilities; calendar status is not authorization to mutate it. Holiday entries have no leave action.

## Errors

Use the existing shared error envelope and error registry; do not invent new registry codes just for this screen.

- 401: shared session-expiry handling.
- 403: permission or company-scope denial.
- 404: missing linked employee, following the existing LeaveEase contract.
- 422: malformed month, unsupported filter or rejected owner selector. Include field-specific errors.
- Temporary failure: retryable error, never substitute sample events or a fabricated empty month.

## Frontend integration

1. Add a method to the existing LeaveEase service with AbortSignal. Query key includes user, company, month, status and event_type.
2. Default month and highlight today using the company date/timezone, not the browser’s timezone. Display date-only values without UTC date shifts.
3. Fetch on month/filter changes; cancel obsolete reads. Clear the previous company’s events and close the event dialog on scope changes. Close a stale dialog when changing the month.
4. Keep the month grid and agenda on the same response. Place events using visible_dates, and use id as React key. Disable opening stale event details while a replacement result is loading.
5. Use AppLoader, distinct empty/error states and inline Retry. Keep the fixed six-week grid, shared Poppins/theme variables, mobile horizontal scrolling and reduced-motion support.
6. Remove the demo notice and fixture import only when authenticated backend integration has been verified. Invalidate calendar queries after leave create/update/decision/cancel/revoke, and after relevant holiday changes where applicable.

## Backend acceptance checks

- Linked employee with empty and populated months; employee/company isolation and unauthorized reads.
- Full month result contains all events without hidden pagination; deterministic ordering and unique namespaced IDs.
- Cross-month/year leave, leap February, overlapping events, half-days and minute-based requests.
- Configured holiday eligibility and no duplicate holiday when engine layers overlap.
- Stored status filters, holiday-only filtering, empty filtered results with unchanged options.
- Company-local today around midnight; original request range retained with correct visible_dates.
- No employee owner override and no sensitive data from other employees.
- No balance or attendance writes caused by this GET. Measure production queries, payload size and latency on a busy employee month.

This replaces the old self-calendar paged/range contract; Team Calendar remains unchanged. Repository search found no other caller of this self-calendar endpoint. Backend uses existing attendance holiday precedence (non-optional company-wide, then employee branch), at most one holiday per date. No backend deployment or authenticated production test was performed from this workspace.
