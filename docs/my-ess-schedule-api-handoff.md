# My ESS Schedule — Backend API Handoff

Date: 12 December 2026  
Frontend route: `/my-ess/schedule`  
Shared API base: `{{base_url}}` already ends in `/api/v1`.

## Endpoint and status

```http
GET {{base_url}}/time-sync/attendance/my/schedule?month=2026-12
Authorization: Bearer {{authToken}}
Accept: application/json
X-Company-ID: {{selected_company_uuid}}
```

This is an **existing endpoint already consumed by the frontend**. The ESS page reuses `services/my-schedule.service.ts`; no duplicate schedule API or roster engine is needed. Backend handoff received and frontend aligned. Authenticated production verification is still pending.

`month` is required by the frontend in `YYYY-MM` format, including historic and future months. Validate malformed months with 422 rather than silently using the current month. The backend resolves the linked employee from the session, uses existing self-schedule authorization and enforces company scope. Do not accept another employee's ID in this self-service query. Return private/no-store responses.

## Approved leave and public holidays

**Yes: both are supported by the page, provided this API includes the applicable records.** The calendar does not invent holidays, assume weekends or fetch an unscoped company directory to fill gaps.

- Join approved leave by employee ownership and date overlap with the selected month. Include all relevant dates for multi-day, half-day and hourly requests, not only their start date. Use current final status; remove the approved overlay when cancelled/revoked according to existing policy.
- Return applicable active public/company holidays from the configured holiday calendar, respecting employee/company/branch eligibility and effective dates. Set `day_type:"holiday"` and supply `holiday.name`. Never hardcode national or lunar holiday dates in the browser.
- The current controller retains shift metadata on holidays while effective holiday minutes are zero. The frontend labels it as a reference shift, displays zero scheduled minutes, and excludes it from upcoming working shifts. Roster-classified holidays may have `holiday:null`; display Holiday without inventing a named record.
- Keep the underlying shift metadata and use `leaves` as calendar overlays, not new `day_type` values. The frontend renders `scheduled_minutes` directly and does not derive it from leave fractions. Approved leave fractions are calendar overlays and are not leave balance deductions.
- Pending leave is displayed as awaiting approval and **does not replace or reduce the effective shift**. Rejected/cancelled/revoked leave must not be returned as approved.
- Holiday/leave overlaps must not double-deduct scheduled work minutes or leave balance. Apply existing Leave Ease/TimeSync policy; the frontend does not calculate deductions.
- Approval events are not pushed by this GET. Return current effective data on refresh/revisit. The UI refetches on normal query lifecycle/manual Refresh; no live push is promised.

## Standard response format

Use `{ success, message, data }`. `data.days` is an array and `data.summary` an object. Return the requested `data.month` exactly; the current client validates it.

The following example includes representative dates only for readability. **Its summary covers the complete month**, whose full 31-day example is supplied in `my-ess-schedule-response.example.json`. All names, IDs, holiday and assignments are illustrative.

```json
{
  "success": true,
  "message": "Your schedule retrieved successfully.",
  "data": {
    "month": "2026-12",
    "month_label": "December 2026",
    "timezone": "Asia/Karachi",
    "today": "2026-12-12",
    "employee": {
      "id": "877f0a7c-001a-4000-a000-000000000010",
      "employee_code": "EMP-0060",
      "name": "Example Employee"
    },
    "summary": {
      "scheduled_days": 24,
      "scheduled_minutes": 11205,
      "weekly_off_days": 4,
      "holiday_days": 1,
      "unassigned_days": 1,
      "approved_leave_days": 1.59375,
      "pending_leave_requests": 1,
      "pending_swap_requests": 1
    },
    "days": [
      {
        "date": "2026-12-13",
        "day_type": "weekly_off",
        "roster_id": null,
        "shift": null,
        "location": null,
        "breaks": [],
        "scheduled_minutes": 0,
        "holiday": null,
        "leaves": [],
        "pending_swaps": [],
        "roster_change": null,
        "notes": null
      },
      {
        "date": "2026-12-14",
        "day_type": "working",
        "roster_id": null,
        "shift": {
          "id": "877f0a7c-001a-4000-a000-000000000001",
          "name": "General shift",
          "code": "GEN",
          "start_time": "09:00:00",
          "end_time": "18:00:00",
          "is_night_shift": false,
          "ends_next_day": false
        },
        "location": {
          "id": "877f0a7c-001a-4000-a000-000000000003",
          "name": "Head office"
        },
        "breaks": [
          {
            "label": "Lunch",
            "start_time": "13:00:00",
            "end_time": "14:00:00",
            "paid": false,
            "duration_minutes": 60
          }
        ],
        "scheduled_minutes": 0,
        "holiday": null,
        "leaves": [
          {
            "id": "877f0a7c-001a-4000-a000-000000000004",
            "leave_type": "Annual leave",
            "status": "approved",
            "portion": "full_day",
            "day_fraction": 1,
            "start_time": null,
            "end_time": null
          }
        ],
        "pending_swaps": [],
        "roster_change": null,
        "notes": null
      },
      {
        "date": "2026-12-15",
        "day_type": "working",
        "roster_id": null,
        "shift": {
          "id": "877f0a7c-001a-4000-a000-000000000001",
          "name": "General shift",
          "code": "GEN",
          "start_time": "09:00:00",
          "end_time": "18:00:00",
          "is_night_shift": false,
          "ends_next_day": false
        },
        "location": {
          "id": "877f0a7c-001a-4000-a000-000000000003",
          "name": "Head office"
        },
        "breaks": [
          {
            "label": "Lunch",
            "start_time": "13:00:00",
            "end_time": "14:00:00",
            "paid": false,
            "duration_minutes": 60
          }
        ],
        "scheduled_minutes": 240,
        "holiday": null,
        "leaves": [
          {
            "id": "877f0a7c-001a-4000-a000-000000000005",
            "leave_type": "Sick leave",
            "status": "approved",
            "portion": "first_half",
            "day_fraction": 0.5,
            "start_time": null,
            "end_time": null
          }
        ],
        "pending_swaps": [],
        "roster_change": null,
        "notes": null
      },
      {
        "date": "2026-12-16",
        "day_type": "working",
        "roster_id": null,
        "shift": {
          "id": "877f0a7c-001a-4000-a000-000000000001",
          "name": "General shift",
          "code": "GEN",
          "start_time": "09:00:00",
          "end_time": "18:00:00",
          "is_night_shift": false,
          "ends_next_day": false
        },
        "location": {
          "id": "877f0a7c-001a-4000-a000-000000000003",
          "name": "Head office"
        },
        "breaks": [
          {
            "label": "Lunch",
            "start_time": "13:00:00",
            "end_time": "14:00:00",
            "paid": false,
            "duration_minutes": 60
          }
        ],
        "scheduled_minutes": 480,
        "holiday": null,
        "leaves": [
          {
            "id": "877f0a7c-001a-4000-a000-000000000006",
            "leave_type": "Annual leave",
            "status": "pending",
            "portion": "full_day",
            "day_fraction": 1,
            "start_time": null,
            "end_time": null
          }
        ],
        "pending_swaps": [],
        "roster_change": null,
        "notes": null
      },
      {
        "date": "2026-12-17",
        "day_type": "working",
        "roster_id": null,
        "shift": {
          "id": "877f0a7c-001a-4000-a000-000000000001",
          "name": "General shift",
          "code": "GEN",
          "start_time": "09:00:00",
          "end_time": "18:00:00",
          "is_night_shift": false,
          "ends_next_day": false
        },
        "location": {
          "id": "877f0a7c-001a-4000-a000-000000000003",
          "name": "Head office"
        },
        "breaks": [
          {
            "label": "Lunch",
            "start_time": "13:00:00",
            "end_time": "14:00:00",
            "paid": false,
            "duration_minutes": 60
          }
        ],
        "scheduled_minutes": 480,
        "holiday": null,
        "leaves": [],
        "pending_swaps": [
          {
            "id": "877f0a7c-001a-4000-a000-000000000007",
            "status": "pending_target",
            "role": "requester",
            "colleague": {
              "id": "877f0a7c-001a-4000-a000-000000000008",
              "name": "Example Colleague"
            },
            "proposed_shift": {
              "id": "877f0a7c-001a-4000-a000-000000000002",
              "name": "Night shift",
              "code": "NIGHT",
              "start_time": "22:00:00",
              "end_time": "06:00:00",
              "is_night_shift": true,
              "ends_next_day": true
            }
          }
        ],
        "roster_change": null,
        "notes": null
      },
      {
        "date": "2026-12-18",
        "day_type": "working",
        "roster_id": null,
        "shift": {
          "id": "877f0a7c-001a-4000-a000-000000000002",
          "name": "Night shift",
          "code": "NIGHT",
          "start_time": "22:00:00",
          "end_time": "06:00:00",
          "is_night_shift": true,
          "ends_next_day": true
        },
        "location": {
          "id": "877f0a7c-001a-4000-a000-000000000003",
          "name": "Head office"
        },
        "breaks": [
          {
            "label": "Night break",
            "start_time": "02:00:00",
            "end_time": "02:30:00",
            "paid": false,
            "duration_minutes": 30
          }
        ],
        "scheduled_minutes": 450,
        "holiday": null,
        "leaves": [],
        "pending_swaps": [],
        "roster_change": null,
        "notes": null
      },
      {
        "date": "2026-12-19",
        "day_type": "working",
        "roster_id": null,
        "shift": {
          "id": "877f0a7c-001a-4000-a000-000000000001",
          "name": "General shift",
          "code": "GEN",
          "start_time": "10:00:00",
          "end_time": "19:00:00",
          "is_night_shift": false,
          "ends_next_day": false
        },
        "location": {
          "id": "877f0a7c-001a-4000-a000-000000000003",
          "name": "Head office"
        },
        "breaks": [
          {
            "label": "Lunch",
            "start_time": "14:00:00",
            "end_time": "15:00:00",
            "paid": false,
            "duration_minutes": 60
          }
        ],
        "scheduled_minutes": 480,
        "holiday": null,
        "leaves": [],
        "pending_swaps": [],
        "roster_change": {
          "changed_at": "2026-12-11T09:00:00+05:00",
          "changed_by": {
            "name": "HR Operations"
          },
          "previous_shift": {
            "id": "877f0a7c-001a-4000-a000-000000000001",
            "name": "General shift",
            "code": "GEN",
            "start_time": "09:00:00",
            "end_time": "18:00:00",
            "is_night_shift": false,
            "ends_next_day": false
          },
          "reason": "Updated team coverage."
        },
        "notes": null
      },
      {
        "date": "2026-12-25",
        "day_type": "holiday",
        "roster_id": null,
        "shift": {
          "id": "877f0a7c-001a-4000-a000-000000000001",
          "name": "General shift",
          "code": "GEN",
          "start_time": "09:00:00",
          "end_time": "18:00:00",
          "is_night_shift": false,
          "ends_next_day": false
        },
        "location": {
          "id": "877f0a7c-001a-4000-a000-000000000003",
          "name": "Head office"
        },
        "breaks": [],
        "scheduled_minutes": 0,
        "holiday": {
          "id": "877f0a7c-001a-4000-a000-000000000009",
          "name": "Configured public holiday",
          "type": "public"
        },
        "leaves": [],
        "pending_swaps": [],
        "roster_change": null,
        "notes": "Illustrative company holiday; use the configured holiday calendar."
      },
      {
        "date": "2026-12-26",
        "day_type": "working",
        "roster_id": null,
        "shift": {
          "id": "877f0a7c-001a-4000-a000-000000000001",
          "name": "General shift",
          "code": "GEN",
          "start_time": "09:00:00",
          "end_time": "18:00:00",
          "is_night_shift": false,
          "ends_next_day": false
        },
        "location": {
          "id": "877f0a7c-001a-4000-a000-000000000003",
          "name": "Head office"
        },
        "breaks": [
          {
            "label": "Lunch",
            "start_time": "13:00:00",
            "end_time": "14:00:00",
            "paid": false,
            "duration_minutes": 60
          }
        ],
        "scheduled_minutes": 435,
        "holiday": null,
        "leaves": [
          {
            "id": "877f0a7c-001a-4000-a000-000000000011",
            "leave_type": "Personal time",
            "status": "approved",
            "portion": "short_leave",
            "day_fraction": 0.09375,
            "duration_minutes": 45,
            "start_time": "13:00:00",
            "end_time": "13:45:00"
          }
        ],
        "pending_swaps": [],
        "roster_change": null,
        "notes": null
      },
      {
        "date": "2026-12-31",
        "day_type": "unassigned",
        "roster_id": null,
        "shift": null,
        "location": null,
        "breaks": [],
        "scheduled_minutes": 0,
        "holiday": null,
        "leaves": [],
        "pending_swaps": [],
        "roster_change": null,
        "notes": null
      }
    ]
  }
}
```

## Field contract

| Field | Meaning / rendering |
|---|---|
| `month`, `month_label` | Requested month and readable label |
| `timezone`, `today` | Company IANA timezone and company-local current date, not browser timezone |
| `employee` | Linked employee identity only |
| `days[].date` | Unique ISO business date in selected month; ascending order preferred |
| `day_type` | `working`, `weekly_off`, `holiday`, `unassigned` only |
| `roster_id` | Effective assignment identifier or null |
| `shift` | Effective assigned shift or null; UUID ID, name, optional code, H:i or H:i:s start/end, `is_night_shift`, `ends_next_day` |
| `location` | Employee-visible location ID/name or null (current controller can return null) |
| `breaks` | Actual breaks applicable to this date; empty array if none |
| `scheduled_minutes` | Backend-computed net scheduled work minutes, including policy effects; integer, measured zero preserved |
| `holiday` | Applicable holiday ID/name/type or null; display name is backend-owned |
| `leaves` | Employee leave overlays; empty array if none |
| `pending_swaps` | Employee-visible pending swap summaries; empty array if none |
| `roster_change` | Current relevant change metadata or null (current controller can return null); not a separate assignable schedule |
| `notes` | Employee-visible plain text or null; never private HR notes |

Leave entries contain `id`, backend `leave_type` label, `status`, `portion`, `day_fraction`, nullable `start_time` and `end_time`. Supported portions are `full_day`, `first_half`, `second_half`, `short_leave` (and existing legacy `hours` where returned). Short leave supplies `duration_minutes`; display these recorded minutes instead of inferring duration from day_fraction. Preserve decimal day fractions. Hourly leave uses actual time boundaries. Types and labels come from Leave Ease, never frontend constants.

Pending swaps contain `id`, `status`, `role` and optional colleague/proposed shift. Include only information the employee is allowed to see. Pending colleague/HR approval does not change `shift`; final approval updates the effective assignment through the existing workflow.

For overnight shifts, `date` means **shift start business date** and `ends_next_day:true` marks the next-day end. The example's 02:00 break on an overnight shift is placed within that shift by the backend. Day-wise break eligibility follows the shift-start weekday. Break `paid:true` means it is not deducted from net work minutes; `duration_minutes` and `scheduled_minutes` are computed server-side. Do not make the browser infer midnight offsets or overlapping deductions.

Return one day object for every calendar date when the engine can classify it. Known no-assignment is `unassigned`, not an omitted date. Missing dates currently render "No data", never inferred as absence, weekly off or holiday. A successful empty schedule is `days:[]` with measured summary zero values. Invalid/unavailable data is an error, not sample data.

## Monthly summary definitions

The API owns these metrics; the frontend does not sum calendar badges to calculate them.

- `scheduled_days`: dates with effective net scheduled work after approved leave and day rules; in the example, dates with `scheduled_minutes > 0`.
- `scheduled_minutes`: sum of effective daily net scheduled minutes, deducting eligible unpaid breaks and approved leave once.
- `weekly_off_days`, `holiday_days`, `unassigned_days`: effective day-type counts. Day types are mutually exclusive so the UI can add weekly off + holiday without double-counting a date.
- `approved_leave_days`: backend-provided calendar overlay day-equivalents. These are not balance deductions; do not recalculate or convert them from minute leave.
- `pending_leave_requests`, `pending_swap_requests`: distinct relevant requests, not repeated day overlays. One pending multi-day request counts once in the summary.

The four compact UI totals are Scheduled days, Scheduled time, Days off & holidays and Approved leave days. Arrays may contain overlapping holiday/leave/request notices, but summary work minutes must not be deducted twice. These are planned schedule metrics, not actual punch attendance or payroll amounts.

## Day details and employee actions

The page includes calendar/agenda modes, month navigation, Today, a selected-day panel and the next three working shifts returned in the viewed month. It shows location, actual date-specific paid/unpaid breaks, approved/pending leave, pending swap and relevant schedule updates. Upcoming shifts are limited to the selected month, not a promise of cross-month results.

Links open existing My Attendance, My Leave and Shift Swap workflows. This GET cannot approve leave, perform a swap, assign shifts or edit rosters. Do not grant mutation rights through a readable schedule.

## Errors and frontend scope

Use shared 401 session handling, 403 denied self/company access, 404 for a missing linked active employee (and legacy `409 ESS_EMPLOYEE_NOT_LINKED` if returned), 422 field validation and Retry for transient failures. No employee-owned data should leak through a foreign company header.

React Query keys contain session user, company and month. Pass AbortSignal, cancel obsolete reads, clear the previous month's schedule while loading and show the shared AppLoader. Do not replace failed requests with empty summary zeros. On successful leave/swap changes, invalidate relevant schedule queries; external approvals become visible on refresh/refetch.

## Frontend files

- `app/(system)/my-ess/schedule-page.tsx` — ESS calendar, agenda and day details.
- `services/my-schedule.service.ts` — existing GET contract and types; also used by TimeSync My Schedule.
- `app/(system)/my-ess/[section]/page.tsx` — schedule route selection.
- `docs/my-ess-schedule-response.example.json` — complete illustrative 31-day response.

## Verification

1. Confirm each calendar date and summary field for a known month, including a leap February.
2. Verify assigned working day, weekly off, configured public holiday, explicitly worked holiday and no assignment.
3. Approve full/half/hour leave; verify all affected dates, net minutes and cross-month day fractions. Revoke/cancel and refetch to confirm removal.
4. Confirm pending leave/swap does not replace the current shift; final approval updates effective data.
5. Verify holiday + leave overlap does not double-deduct hours or balance and retains appropriate notices.
6. Check Friday-specific breaks, paid vs unpaid windows, overnight end times and overnight break placement.
7. Compare summary totals with the effective day rows; count multi-day pending requests once.
8. Test ownership with two employees, foreign company denial, no linked employee, malformed month, missing data, empty month and refresh after an external approval.
9. Share one redacted authenticated response after deployment. No new endpoint is required. The backend package replaces MonthlyScheduleController.php, adds private/no-store to successful responses and rejects user_id as an owner selector. No migration or route registration is needed. Back up the controller and deploy using the normal backend process; production verification is still pending.

## Short-leave overlay example (current controller contract)

```json
{
  "id": "877f0a7c-001a-4000-a000-000000000011",
  "leave_type": "Personal time",
  "status": "approved",
  "portion": "short_leave",
  "day_fraction": 0.09375,
  "duration_minutes": 45,
  "start_time": "13:00:00",
  "end_time": "13:45:00"
}
```

This object belongs inside `days[].leaves`. Its fraction and scheduled-minute effects are illustrative server values, not a balance-conversion formula. Render duration_minutes directly. The complete JSON example remains a fixture, not a claim about the signed-in employee's production schedule.
