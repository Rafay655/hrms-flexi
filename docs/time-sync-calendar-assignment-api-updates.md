# TimeSync Calendar Assignment — integrated API contract

Frontend `/time-sync/calendar-assignment` uses the existing shared bearer client and selected company header. This document replaces the earlier proposal. The supplied backend handoff is now wired in the web frontend; backend deployment, permissions and production performance remain to be verified.

## Employee selection

`GET /time-sync/attendance/calendar/employees?search=ali&page=1&per_page=20` relative to `/api/v1`.

Remote SearchableSelect debounces name/code/department search for 350 ms. It requests 20 lightweight employee records per page and fetches another page only on Load more employees. It does not walk the entire directory. The selected UUID and label are held independently of the lookup results, including when a new search excludes the selected employee. No department_id is sent to this lookup.

The response has flat data `{uuid,employee_code,name,department}` and top-level meta `{current_page,last_page,per_page,total,from,to}`. Scope is controlled by existing attendance.view and active employees in the selected company. Lookup includes eligible employees without attendance records.

## Monthly view

No calendar is fetched until an employee is selected. Then the request is:

```http
GET /time-sync/attendance/calendar?date_from=2026-12-01&date_to=2026-12-31&employee_uuid=EMPLOYEE_UUID
```

Only that employee’s month is requested; the frontend does not load team-month pages to fill the picker. It uses the returned employee UUID/id to match the selection and does not silently substitute another employee. Employee selection survives month changes and lookup searches. The legacy employee_id alias is not sent, avoiding identifier conflicts.

## Team overview

```http
GET /time-sync/attendance/calendar?month=2026-12&search=operations&page=2&per_page=20
```

Team search is debounced and server-side. Pagination state is separate from lookup pagination. Team page resets on month, view, page-size or search changes. No local substring filtering or second pagination is applied. Employee-code ordering for an unfiltered team and name/ID ordering for search are preserved from the server. Department filtering remains supported by the API but is not exposed by this UI because no department picker is needed for this integration.

## Display and scope

Uses existing day fields, shift legend and summaries. `total_work_minutes=null` displays unknown (—); zero displays `0h 0m`. Null attendance/status are not inferred as absence. Company-local month initializes from the session timezone; returned meta.timezone formats recorded timestamps. Plain shift times remain clock values.

Requests use AbortSignal and user/company/view/month/employee/search/page scoped query keys. Cache stays in memory with 30-second freshness and gcTime 0. Do not add personal attendance to persistent caches. Previous company/user state is discarded by the keyed page. Day dialogs close on employee/month/view/page/search changes and are gated against the currently active response; no compact/detail endpoint is used.

## Errors

Use shared session handling and API error states. 403: permission/company denied. 404: unavailable employee. 422: malformed dates, UUIDs, ranges or conflicting aliases. No sample calendar fallback and no automatic retry of denied requests.

## Verification

Local tests cover selected UUID requests, independent team pagination, remote lookup page 2, literal search parameters, retained selection across lookup searches, no calendar before selection, null work totals and stale dialog closure. Verify live lookup search for an employee outside page 1, empty employee month, legacy employee_id compatibility, foreign-company denial, invalid dates and measured zero. Measure actual response bytes, query count and p50/p95 after deploying the backend package; no production performance claim is made here.
