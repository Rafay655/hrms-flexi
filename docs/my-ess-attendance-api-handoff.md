# My ESS Attendance — Backend API Handoff

Date: 12 December 2026  
Frontend route: `/my-ess/attendance`  
API base: `{{base_url}}` already ends in `/api/v1`.

## Current implementation and requested backend work

The frontend uses the existing employee attendance history and today APIs. It converts Monthly, Yearly and Custom dates into an inclusive `date_from` / `date_to` range. It now fetches one history page at a time with server-side search/status filtering and reads period statistics independently from `/time-sync/attendance/my/period-summary`.

**Backend web handoff received; frontend integration completed.** Cross-month/year date ranges, server pagination/search and the full-period summary are connected. Live authenticated production verification remains pending.

Keep TimeSync as the owner of attendance data; do not create duplicate ESS attendance tables or a second attendance engine.

## Authentication and ownership

```http
Authorization: Bearer {{authToken}}
Accept: application/json
X-Company-ID: {{selected_company_uuid}}
```

Use the existing employee self-attendance authorization (`attendance.view_self`, as documented by the current client) and company scope. Resolve the linked employee from the authenticated session. Do not accept employee/user/company IDs to change the owner of a self-service read. Keep existing permissions intact; any permission-policy change needs a separate agreement.

A foreign company header must never expose another company's data. Use existing session-expiry handling for 401, 403 for denied access, and the shared `409 ESS_EMPLOYEE_NOT_LINKED` state if supported for an account with no linked employee. Return profile/attendance responses with `Cache-Control: private, no-store`.

## Endpoints

| Method | Relative path | Status / purpose |
|---|---|---|
| GET | `/time-sync/attendance/my` | Existing; own recorded daily attendance |
| GET | `/time-sync/attendance/today` | Existing; live current attendance |
| GET | `/time-sync/attendance/my/period-summary` | Connected full date-range aggregates |

The existing monthly `/time-sync/attendance/my/summary?month=YYYY-MM` remains unchanged. Do not silently reinterpret it as a yearly/custom summary.

The attendance screen links to the existing punch workflow and My regularizations. It does not create or edit attendance through these GET endpoints.

## 1. History: existing endpoint

```http
GET {{base_url}}/time-sync/attendance/my?date_from=2026-01-01&date_to=2026-12-31&page=1&per_page=50
```

| Parameter | Requirement |
|---|---|
| `date_from`, `date_to` | ISO calendar dates, inclusive. Support ranges crossing months and years. Current ESS always sends both. Reject invalid/reversed dates with 422. |
| `month` | Existing optional `YYYY-MM` filter for other callers. ESS range requests omit it. Do not apply an implicit current-month restriction when explicit range dates are supplied. |
| `status` | Existing optional exact recorded status; see enum below. |
| `page`, `per_page` | Positive integers. Current ESS defaults to 20 and supports 10/20/30/50/100. It fetches one page per query. Return actual size in meta. |
| `search` | Connected: literal substring match on attendance date, recorded status key and shift name/code. Combine with other filters using AND. |

Return rows in a stable order, preferably `attendance_date DESC, id DESC`. Filtering must affect both returned rows and `meta.total`. Do not return fake rows for missing days. For attendance-date columns use inclusive calendar-date comparisons, not UTC conversion of a date-only field.

Preserve the current **flat** response: `data` is an array; `meta` and `employee` are top-level. Do not nest another resource collection under `data.data`.

Illustrative response (all IDs and amounts are examples):

```json
{
  "success": true,
  "message": "Attendance retrieved successfully.",
  "employee": {
    "id": "877f0a7c-001a-4000-a000-000000000001",
    "employee_code": "EMP-0060",
    "name": "Example Employee"
  },
  "data": [
    {
      "id": "877f0a7c-001a-4000-a000-000000000002",
      "attendance_date": "2026-12-11",
      "status": "late_in",
      "shift": {
        "id": "877f0a7c-001a-4000-a000-000000000003",
        "internal_id": 1,
        "name": "General shift",
        "code": "GEN",
        "shift_type": "fixed",
        "start_time": "09:00:00",
        "end_time": "18:00:00",
        "is_night_shift": false
      },
      "first_in": "2026-12-11 09:15:00",
      "last_out": "2026-12-11 18:00:00",
      "work_minutes": 465,
      "overtime_minutes": 0,
      "late_minutes": 15,
      "early_out_minutes": 0,
      "night_minutes": 0,
      "break_minutes": 60,
      "is_geofence_valid": true,
      "geofence_violation_meters": null,
      "is_regularized": false,
      "is_locked": false
    }
  ],
  "meta": {
    "current_page": 1,
    "per_page": 50,
    "last_page": 1,
    "total": 1
  }
}
```

`shift`, `first_in`, `last_out`, minute fields and geofence values can be null. Preserve measured zero. `id` must be a stable unique row key. Do not expose another employee's punch or sensitive metadata.

Recorded statuses currently used by the UI:

`present`, `absent`, `late_in`, `early_out`, `half_day`, `out_missing`, `present_holiday`, `present_off_day`, `weekend`, `holiday`, `on_leave`.

## 2. Date selection

| UI selection | Query sent |
|---|---|
| December 2026 | `date_from=2026-12-01&date_to=2026-12-31` |
| Year 2026 | `date_from=2026-01-01&date_to=2026-12-31` |
| Custom cross-month range | `date_from=2026-11-15&date_to=2026-12-12` |

Use the company's timezone for "today" and timestamp formatting. A year/month selection may include dates later than today; return only actual recorded data, never infer future absence. Support leap years. If a maximum permitted range is introduced, document it and return 422 rather than truncating silently; the frontend needs the limit to mirror validation.

## 3. Period statistics: connected endpoint

```http
GET {{base_url}}/time-sync/attendance/my/period-summary?date_from=2026-01-01&date_to=2026-12-31
```

This endpoint takes **date range only**. It computes aggregates across the linked employee's entire range, independently of table search, exact status and pagination.

```json
{
  "success": true,
  "message": "Attendance period summary retrieved successfully.",
  "data": {
    "date_from": "2026-01-01",
    "date_to": "2026-12-31",
    "timezone": "Asia/Karachi",
    "recorded_days": 3,
    "days_attended": 2,
    "days_absent": 1,
    "late_arrivals": 1,
    "early_departures": 1,
    "work_minutes": 720,
    "overtime_minutes": 0,
    "on_leave_days": 0,
    "half_days": 0,
    "missing_clock_out_days": 0,
    "work_minutes_recorded_days": 2,
    "work_minutes_missing_days": 1,
    "overtime_minutes_recorded_days": 2,
    "overtime_minutes_missing_days": 1
  }
}
```

### Definitions matching the current frontend

- **Recorded days:** number of persisted daily attendance records in range. Enforce employee/date uniqueness or aggregate by daily attendance record consistently; never count punches as days.
- **Days attended:** statuses `present`, `late_in`, `early_out`, `half_day`, `out_missing`, `present_holiday`, `present_off_day`. This is a count of attendance-bearing days, not full-day equivalent entitlement. A half day counts as one recorded attended day.
- **Days absent:** exact status `absent`.
- **Late arrivals:** `status=late_in OR late_minutes>0`, once per row.
- **Early departures:** `status=early_out OR early_out_minutes>0`, once per row.
- **Hours worked / overtime:** sum available stored minute values. The frontend formats integers as hours/minutes. Do not return decimal-hour strings or recompute raw punches with different policy rules.
- **On leave / half day / missing clock-out:** exact statuses `on_leave`, `half_day`, `out_missing`.
- Categories may overlap. Do not promise they sum to recorded days. Do not infer missing dates as absent, weekly off, holiday or leave.
- Empty range: measured counts and totals are 0. A nonempty range with every minute value null returns null for that minute aggregate. If only some values exist, sum those values and report coverage using the recorded/missing-day fields. Zero minutes is a known value, not missing.

The frontend now fetches paginated history and this full-range summary separately. Search, exact status, page and page size do not refetch or filter summary statistics. Recorded/missing-day coverage is shown when minutes are missing. No client-side aggregation of a visible page is used.

## 4. Today: existing endpoint

```http
GET {{base_url}}/time-sync/attendance/today
```

Preserve the existing `{ success, message, data }` contract and full live attendance payload. The attendance screen consumes:

- `data.date`, `status`, `punch_state`;
- `data.clock_in_at` / `first_in`, `clock_out_at` / `last_out`;
- `data.work_minutes` and `data.shift.name`.

The dashboard and punch workflow additionally use the current shift, geofence, action flags, progress and break information, so do not remove those fields. `data:null` means no available record. Today is separate from the historical period and refreshes every 60 seconds in the UI.

Support overnight shifts using the established TimeSync business date. The frontend must not infer clock actions from a calendar-day attendance row. Existing `/time-sync/punches/web` remains the write workflow.

Date-only `attendance_date` is a company business date. Existing SQL-style timestamps are treated as local wall-clock time. ISO timestamps carrying an offset are formatted using the company timezone. Do not silently change timestamp semantics in this update.

## Errors

Use the project's standard error envelope. For 422, include field errors for `date_from`, `date_to`, `status`, `page`, `per_page` or `search`. Reject malformed pagination/status/dates; do not ignore invalid filters. Preserve read-only scope and existing role grants.

Frontend states: shared AppLoader, recorded empty result, retryable request failure, restricted access and unlinked employee. Never replace failed statistics with sample values or zero.

## Frontend files

- `app/(system)/my-ess/attendance-page.tsx` — employee attendance view, period controls, stats, table and read-only day modal.
- `services/ess-attendance.service.ts` — paginated date-range history and period-summary requests with AbortSignal.
- `services/attendance-timeline.service.ts` — existing today request.
- `lib/my-ess/attendance.ts` — current period conversion and aggregation definitions.
- `types/ess-attendance.ts` — history contract.

All queries are scoped by tenant, session user and selected company. Changing a period cancels obsolete reads. No employee ID is sent. Search/status are sent only to history; summary receives only date_from and date_to. Today and the existing monthly summary/punch workflow are unchanged. This integration does not establish overnight correctness of the existing live endpoint.

## Verification checklist

1. Test monthly, full-year, leap-February, cross-year and custom inclusive end dates.
2. Confirm a range outside the current month returns the full range, with no implicit month restriction.
3. Compare all paginated rows with `meta.total`; use stable ordering and verify page 2 and page size 50.
4. Verify every statistic against persisted records, including late/early overlaps, half days, missing clock-outs, null minute fields, zero overtime and empty ranges.
5. Confirm table status/search change rows/total while period-summary statistics remain unchanged.
6. Test company-local midnight boundaries and an overnight shift. No future or unrecorded date should become absent automatically.
7. Verify two employee logins cannot see each other's attendance, and reject a foreign company header.
8. Check 401, restricted access, missing employee link, reversed/invalid dates and invalid pagination.
9. Capture redacted history, today and period-summary responses after deployment. Confirm summary fields and coverage against the recorded rows.

Backend installation uses the supplied package and existing tables; no migration is required per the backend handoff. Register attendance/my/period-summary inside the TimeSync group before attendance wildcard routes, then refresh route cache and verify route:list. The frontend task does not deploy or modify the Laravel backend.
