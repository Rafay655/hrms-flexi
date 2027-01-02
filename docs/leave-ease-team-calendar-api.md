> Frontend integration update: connected to the delivered `/leave-ease/team/v2/calendar` endpoints. The proposal below is retained as design background; the delivered backend handoff governs live behavior. Sample data has been removed from the live page. Authenticated production verification remains pending.

# LeaveEase Team Calendar — backend API proposal

Frontend: `/leave-ease/team-calendar`  
Status: redesigned UI uses local sample data. The contract below is proposed, not a claim that this endpoint is deployed. Preserve existing consumers if the team calendar endpoint already exists; extend compatibly or version the response.

## Authentication and scope

Use the shared bearer API client, `Accept: application/json` and selected `X-Company-ID` (UUID or supported numeric ID). Paths below are relative to the base ending `/api/v1`. Return `Cache-Control: private, no-store`.

Resolve the caller and authorized employee scope on the server. Managers should see their authorized same-company reports; company-wide access requires the existing approved team-leave read ability. Confirm the actual permission key with the frontend developer before integration; do not introduce automatic role grants. Team read access does not grant request detail, editing or approval access. Define whether the manager's own employee record is included and return `scope.includes_self`; default proposal: false. Do not accept user/employee owner overrides that widen the scope.

## Request

```http
GET /leave-ease/team/calendar?month=2027-01&page=1&per_page=20&search=ali&status=approved&event_type=leave
```

| Parameter | Rules |
| --- | --- |
| month | Required `YYYY-MM`, years 2000–2100. Entire company-local month. |
| page | Positive integer, default 1. Paginate employees, not events or days. |
| per_page | Integer 1–100, default 20. |
| search | Optional, max 200; literal case-insensitive substring of authorized employee name, code or department. `%` and `_` are literal. |
| status | Optional persisted leave status from returned `filters.statuses`. Filters leave only; holidays remain visible. |
| event_type | Optional `leave` or `holiday`; omit for both. |

Do not fetch the complete employee directory to render one page. Include eligible team employees with no matching events so the calendar remains stable as event filters change. Search narrows employee rows; event/status filters narrow events only. Sort employees by resolved name then internal employee ID. Preserve matching total on past-end pages; `from`/`to` are null for empty pages. If configurable names require in-memory resolution, measure this and batch event loading for the selected page; never query once per employee/day.

## Proposed success response

```json
{
  "success": true,
  "message": "Team calendar retrieved successfully.",
  "data": {
    "month": "2027-01",
    "from": "2027-01-01",
    "to": "2027-01-31",
    "today": "2027-01-05",
    "timezone": "Asia/Karachi",
    "generated_at": "2027-01-05T10:00:00+05:00",
    "scope": {"kind":"direct_reports","includes_self":false},
    "summary": {
      "employees": 1,
      "approved_requests": 1,
      "pending_requests": 0,
      "holiday_dates": 1,
      "scope": "filtered_employees_full_month",
      "filters_applied": true
    },
    "filters": {
      "statuses": [{"value":"approved","label":"Approved"},{"value":"pending","label":"Pending"}],
      "event_types": [{"value":"leave","label":"Leave"},{"value":"holiday","label":"Holidays"}]
    },
    "employees": [
      {
        "uuid": "employee-uuid",
        "name": "Ali Khan",
        "employee_code": "EMP-001",
        "department": "Operations",
        "events": [
          {
            "id": "leave:request-uuid",
            "uuid": "request-uuid",
            "event_type": "leave",
            "title": "Annual leave",
            "leave_type": {"uuid":"leave-type-uuid","name":"Annual leave","code":"AL"},
            "status": "approved",
            "status_label": "Approved",
            "start_date": "2027-01-11",
            "end_date": "2027-01-12",
            "visible_dates": ["2027-01-11","2027-01-12"],
            "request_unit": "days",
            "quantity": "2.00",
            "is_half_day": false,
            "half_day_session": null,
            "start_time": null,
            "end_time": null,
            "can_view_request": false,
            "href": null
          },
          {
            "id": "holiday:holiday-uuid:2027-01-23",
            "uuid": "holiday-uuid",
            "event_type": "holiday",
            "title": "Illustrative company holiday",
            "leave_type": null,
            "status": null,
            "status_label": null,
            "start_date": "2027-01-23",
            "end_date": "2027-01-23",
            "visible_dates": ["2027-01-23"],
            "request_unit": null,
            "quantity": null,
            "is_half_day": false,
            "half_day_session": null,
            "start_time": null,
            "end_time": null,
            "can_view_request": false,
            "href": null
          }
        ]
      }
    ]
  },
  "meta": {"current_page":1,"last_page":1,"per_page":20,"total":1,"from":1,"to":1}
}
```

The sample response assumes no event filters. UUID strings and the sample holiday/date are illustrative, not records to seed. Return all stable filter options even for empty results.

## Calendar rules and privacy

- Use employee-specific working dates from the existing leave/roster engine, with company and branch holiday precedence consistent with My Calendar. Deduplicate applicable holidays to at most one holiday event per employee/date. Do not fabricate holidays on the 23rd as the UI sample does.
- Preserve original cross-month start/end dates and full request quantity; `visible_dates` contains only effective dates inside the requested month. One event can occupy multiple cells. Keep overlapping events separately and show a count/menu for multiple events in one cell.
- Half-day events include the recorded session. Minute leave uses decimal-string minutes and optional recorded `HH:mm` start/end times. Null means unknown; zero remains zero. Do not infer balance deductions from calendar overlays.
- Pending leave is visibly pending, never confirmed absence. Empty cells mean no matching event, not present/absent. Weekend column tint is a visual aid, not employee roster classification.
- Summary counts unique requests over all matching authorized employees for the entire month, independent of employee pagination. Count holiday dates distinctly across that scope, not one count per employee. Apply the same event/status filters as the grid. Never sum a multi-day request more than once. Return measured zeros.
- Return only calendar-safe metadata. Omit medical information, private leave reasons, attachments and arbitrary request metadata. Resolve names only inside the company. `can_view_request` and `href` require a separate authorized detail destination; null/false when unavailable. No approval actions are part of this read-only API.

## Errors

Use the shared error envelope and field validation messages: 401 session expiry, 403 missing permission/company scope, 404 missing linked employee where applicable, 422 malformed month/filter/page. An authorized manager with an empty team should receive HTTP 200 with empty employees, zero summary and stable filter catalogues. No fallback sample data after a live API error.

## Frontend wiring after backend delivery

Replace `sampleEvents` and `previewPeople` in `app/(system)/leave-ease/team-calendar/page.tsx`. Add a typed service and React Query read scoped by signed-in user, company, month, search, status, event type, page and size. Forward AbortSignal, debounce search 350 ms, reset page on filter/month changes, and clear previous company rows and dialogs immediately. Use AppLoader, retryable error and separate empty states. Use `data.summary`, `meta.total` and server date strings directly. Keep per-employee events from the same active response for dialogs; do not add an unguarded document/request fetch. Invalidate after leave/holiday changes.

## Acceptance

Verify manager and company-wide reader scopes, employee with no events, empty team, employee on page 2, same-name ordering and past-end pagination. Check literal `%`/`_` search, status filter retaining holidays, stable options, cross-month/half-day/minute leave, overlapping events, company and branch holidays, null/zero quantities and summary parity across pages. Reject foreign company access and owner overrides. Confirm no sensitive reason/attachment leakage. Measure production query count, response bytes and p95 with large teams. Backend route registration and deployment commands must be supplied by the backend developer after implementation.
