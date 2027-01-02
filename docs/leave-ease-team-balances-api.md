> Frontend integration update: connected to the delivered `/leave-ease/team/v2/balances` and `/leave-ease/team/v2/employees/{uuid}/balances/summary` endpoints. The proposal below is retained as design background; the delivered backend handoff governs live behavior. Sample data has been removed from the live page. Authenticated production verification remains pending.

# LeaveEase Team Balances — backend developer handoff

Frontend: `/leave-ease/team-balances`  
Status: redesigned page uses sample data. The endpoints below are a proposed contract for implementation, not verified deployed routes.

## Reuse and access

Reuse the existing employee summary/breakdown balance engine used by All Balances. Do not duplicate entitlement or projected-balance calculations. Add team-scoped reads without changing the authorization of existing company-wide endpoints.

Use the shared bearer client, `Accept: application/json` and selected `X-Company-ID` (UUID or supported numeric ID). API base ends in `/api/v1`. Responses must use `Cache-Control: private, no-store`.

Resolve the linked employee and authorized same-company team on the server. Proposed default: manager's direct reports, excluding the manager. Wider company access requires the existing approved balance-view ability; confirm its actual permission key with the frontend developer before integration. Do not auto-grant access or let query parameters widen team scope. An authorized manager with no reports returns an empty collection. Missing linked employee follows the existing LeaveEase convention. Team read access grants no adjustment, approval, import or opening-balance write capability.

## Endpoints

| Method | Relative path | Purpose |
| --- | --- | --- |
| GET | `/leave-ease/team/balances?year=2027&page=1&per_page=20` | One row per authorized employee, collective day totals and full-scope summary |
| GET | `/leave-ease/team/employees/{employee_uuid}/balances/summary?year=2027` | All leave-type balances for one authorized report |

If existing endpoints can safely support explicit team scope with this response, agree on final paths before frontend integration. Do not replace the current All Balances company-wide contract.

## Listing parameters

- `year`: required integer 2000–2100.
- `page`: positive integer, default 1.
- `per_page`: 1–100, default 20.
- `search`: optional, max 200, case-insensitive literal substring over employee name, code and department. Percent and underscore are literal.
- `lock_status`: optional `locked`, `unlocked` or `mixed`; computed from all initialized type balances for the employee/year.

Sort by resolved name then internal employee ID. Paginate employees, never leave types. Return employees once even when they have many balances. Proposed behavior consistent with All Balances: include employees with initialized balances only. Expose `scope.team_size` before balance availability/search/lock filtering, and `meta.total` for matching employees with initialized balances. Keep the filtered total on out-of-range pages; empty pages use null `from`/`to`. No all-employee browser fetch.

## Proposed list response

```json
{
  "success": true,
  "message": "Team leave balances retrieved successfully.",
  "data": [
    {
      "employee": {"uuid":"employee-uuid","employee_code":"EMP-001","name":"Ali Khan","department":"Operations"},
      "year": 2027,
      "unit": "days",
      "leave_type_count": 3,
      "totals": {
        "opening_balance":"40.00",
        "earned_balance":"0.00",
        "carried_forward":"0.00",
        "total_entitlement":"40.00",
        "used_balance":"18.00",
        "encashed_balance":"0.00",
        "available_balance":"22.00",
        "pending_deduction":"2.00",
        "projected_balance":"20.00"
      },
      "lock_status": "mixed",
      "locked_leave_type_count": 1,
      "unlocked_leave_type_count": 2,
      "totals_complete": true,
      "coverage": {"day_leave_type_count":3,"excluded_leave_type_count":0},
      "capabilities": {"can_view_breakdown":true}
    }
  ],
  "meta": {"current_page":1,"last_page":1,"per_page":20,"total":1,"from":1,"to":1,"year":2027,"unit":"days"},
  "scope": {"kind":"direct_reports","includes_self":false,"team_size":1},
  "summary": {
    "employees":1,
    "available_balance":"22.00",
    "used_balance":"18.00",
    "pending_deduction":"2.00",
    "total_entitlement":"40.00",
    "unit":"days",
    "totals_complete":true,
    "scope":"filtered_employees_full_year",
    "coverage":{"day_leave_type_count":3,"excluded_leave_type_count":0}
  },
  "filters": {
    "lock_statuses": [
      {"value":"locked","label":"All balances locked"},
      {"value":"unlocked","label":"All balances unlocked"},
      {"value":"mixed","label":"Mixed lock status"}
    ]
  },
  "timezone":"Asia/Karachi",
  "generated_at":"2027-01-05T10:00:00+05:00"
}
```

Summary covers all matching authorized employees for the selected year, independent of page and page size. Do not calculate top summary from the current page. Empty scopes return measured zero totals where meaningful and explicit coverage; unknown/uninitialized values remain null. Stable filter options remain available on empty results.

## Proposed detail response

```json
{
  "success": true,
  "message": "Team employee balance breakdown retrieved successfully.",
  "data": {
    "employee":{"uuid":"employee-uuid","employee_code":"EMP-001","name":"Ali Khan","department":"Operations"},
    "year":2027,
    "unit":"days",
    "leave_type_count":1,
    "totals":{
      "opening_balance":"20.00","earned_balance":"0.00","carried_forward":"0.00",
      "total_entitlement":"20.00","used_balance":"11.00","encashed_balance":"0.00",
      "available_balance":"9.00","pending_deduction":"2.00","projected_balance":"7.00"
    },
    "lock_status":"unlocked",
    "locked_leave_type_count":0,
    "unlocked_leave_type_count":1,
    "totals_complete":true,
    "coverage":{"day_leave_type_count":1,"excluded_leave_type_count":0},
    "capabilities":{"can_view_breakdown":true},
    "balances":[
      {
        "uuid":"balance-uuid",
        "leave_type":{"uuid":"leave-type-uuid","name":"Annual leave","code":"AL"},
        "unit":"days",
        "locked":false,
        "can_adjust":false,
        "opening_balance":"20.00","earned_balance":"0.00","carried_forward":"0.00",
        "total_entitlement":"20.00","used_balance":"11.00","encashed_balance":"0.00",
        "available_balance":"9.00","pending_deduction":"2.00","projected_balance":"7.00"
      }
    ]
  }
}
```

List and detail examples illustrate separate datasets; production responses for the same employee/year at unchanged data must match. Return all initialized type balances in detail, not only a fixed AL/CL/SL set. Labels and codes come from company configuration.

## Metric semantics

Use the existing balance engine for all nine metric keys. Numeric metrics are two-decimal strings or null. Preserve recorded negative availability and distinguish zero from unknown. Never recalculate stored available balances in the browser.

Day-based totals must exclude minute/unknown units. Include those types in detail with their actual unit and engine-supported metrics; return null for unavailable day equivalents. Set `totals_complete=false` and report coverage when totals are partial. Do not mix minutes and days or fabricate conversions. Pending and projected values must follow existing engine/year rules. Projected total is the sum of returned per-type projected balances, including the existing floor-at-zero rule; do not subtract aggregate pending from aggregate availability as a replacement.

Usage indicators can divide known used by known positive entitlement for display only. Clamp visual widths to 0–100%; show unknown for null/zero denominator and keep actual quantities visible. This indicator is not performance or attendance.

Detail uses a public employee UUID and must reauthorize every call. Return 404 for a report outside the authorized scope, even if a caller guesses its UUID. Do not expose private leave reasons, attachments, salary or medical data. Authorized employees without initialized balances should follow the existing summary engine's empty breakdown/null-total behavior, not synthetic zero balances.

## Errors and frontend integration

Use shared error envelope: 401 session expiry, 403 permission/company denial, 404 unauthorized/unavailable employee, 422 invalid year/filter/pagination. Preserve existing missing-linked-employee convention.

Replace `sampleBalances`/`previewPeople` in `app/(system)/leave-ease/team-balances/page.tsx` with a typed service and React Query. Key list by session user, company, year, search, lock, page and size; detail separately by user/company/employee/year. Forward AbortSignal, debounce search 350 ms, reset page on filter changes, and clear previous scope rows, summary and dialogs immediately on scope change. Use shared AppLoader/retry/empty states. Never fall back to samples on API failure. Use returned `summary`, `meta.total`, capabilities and leave-type catalogue. Invalidate team balances after relevant leave, adjustment, accrual, encashment or year-end mutations. This screen remains read-only.

## Acceptance and performance

Verify manager scope, wider authorized reader, empty team, missing employee link, foreign company and guessed employee UUID denial. Check multiple types yielding one employee row, same-name ordering, literal search, year/lock filtering, page 2 and past-end totals. Confirm summary is page-independent, list/detail parity, dynamic leave types, mixed locks, unknown/zero/negative values and exclusion of minute balances. Batch policies and pending deductions for the selected page; avoid employee/type N+1 queries. Measure query count, response bytes and p95 with production-scale teams. Backend developer supplies deployment instructions after implementation; no migration or role grant is assumed by this proposal.
