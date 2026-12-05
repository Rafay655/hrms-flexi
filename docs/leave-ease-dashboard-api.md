> Integration update — 5 December 2026: The frontend now calls the packaged backend endpoint described in the combined Flexi dashboards handoff. Preview fixtures have been removed from rendering. Shared month/scope/cancellation/error handling is implemented in `components/shared/module-dashboard.tsx` and `hooks/useModuleDashboard.ts`. Section availability and per-metric notes take precedence over the original example/definitions below. Live target-tenant deployment and authorized response verification are still required.

# LeaveEase dashboard — backend handoff

Date: 5 December 2026  
Frontend: `/leave-ease`  
Status: dummy UI only. No dashboard API is connected by this change.

## Endpoint to implement or confirm

```http
GET /api/v1/leave-ease/dashboard?month=2026-12
Authorization: Bearer <session_token>
Accept: application/json
X-Company-ID: <selected_company_uuid_or_numeric_id>
```

The shared base already includes `/api/v1`. This path is proposed, not verified as deployed. Optional month must be YYYY-MM; default to the company-local current month. For historical months use full-month figures; for the current month use month-to-date through generated_at. Use current snapshots for queues, balances, configuration and year-end status, labelled separately from monthly figures. The preview currently fixes December 2026; add a month selector only when connecting the endpoint.

## Authorization and scope

Apply the existing LeaveEase permissions on the server. Return the resolved scope (`company`, `team`, or `self`) and its label, and never combine team/company counts with personal records without declaring that scope. Do not expose company balances or other employees to self-only users. Return unavailable sections with explanations for denied capabilities. Decide the endpoint entry permission using existing backend policy; this document does not request new role grants.

Use standard success/message/data envelopes. Include the signed-in user, selected company and month in the frontend query key, pass AbortSignal, clear previous-scope data during changes, and retain the shared loader/error/retry/session handling. No sensitive balance/profile data should be persisted in browser storage. HTTP 403 indicates denied access/company scope; standard 422 indicates invalid month/company input.

## Sections and counting rules

| Field | Meaning / UI |
| --- | --- |
| generated_at, timezone, reporting_date | ISO timestamp with offset, IANA company timezone, local YYYY-MM-DD. |
| month, month_label, is_current_month | Resolved reporting month and display label. |
| scope | `{type, label}` identifying the authorized employee population. All section scopes must follow this. |
| kpi.requests | Number of leave requests created in the selected month, including draft/cancelled; count requests, not days. |
| kpi.pending_requests | Current approval backlog across dates; exclude drafts and nominee-only waiting states unless explicitly part of approval. |
| kpi.approved_days | Approved chargeable days whose actual leave dates fall within the selected month, respecting partial days, holidays, schedules and cancellations/revocations. Split cross-month requests using server day allocations. |
| kpi.on_leave_today | Distinct employees with approved leave on reporting_date, including applicable half-days. Current snapshot independent of selected month. |
| kpi.pending_comp_off, pending_encashments | Current pending record counts, scoped to the caller's accessible queue. |
| statuses[] | `{key,name,count}` for selected-month request creation cohort, using current mutually exclusive statuses. Include all backend statuses, not only preview examples. Sum equals kpi.requests. |
| trend[] | Six consecutive reporting months ending in selected month; `{month,label,requests,approved}`. Approved is current approved count among requests created in that month, not approval actions during the month. Latest requests equals kpi.requests; latest approved equals Approved status count. |
| leave_types[] | `{key,name,days}` approved day allocations in selected month. Include all groups or Other; sum equals kpi.approved_days. |
| attention[] | `{key,label,count,note,href,available}` current queue counts for requests, comp_off, encashment, adjustments. Use backend eligibility/approval rules. Match corresponding KPI queues. |
| balances | `{year,available,pending_deduction,projected,locked_accounts}` current balance year scoped totals across employee/type records. Projected follows server rules; do not clamp or recalculate in browser. locked_accounts counts balance records, despite the legacy-style field name. Prefer `locked_records` if backend naming is still open and update UI mapping. |
| configuration[] | `{key,label,count,href}` current active leave types, policies, accrual rules and active carry-forward rules. Count records, not employees. Only authorized configuration counts. |
| upcoming[] | `{id,kind,name,starts_on,ends_on,scope,href}` next 30 local dates including active overlapping blackouts and applicable holidays. Return up to five, chronological with deterministic ID tie-breaker; preserve overlapping entries. Composite IDs across sources. |
| year_end | `{closing_year,status,last_trial_at,carried_days,lapsed_days}` latest accessible close/trial for current balance year. Status `not_started` when absent; trial totals null before calculation. No confirm/close action from dashboard. |
| requests[] | Up to ten latest requests created in selected month, descending created_at with ID tie-break. `{id,employee,employee_code,leave_type,from_date,to_date,days,status}`. Date-only fields stay YYYY-MM-DD; days is total request days and may span months. Match scope and redaction policies. |
| availability | Object keyed by section (kpi, statuses, trend, leave_types, attention, balances, configuration, upcoming, year_end, requests), each `{available,note}`. |
| metric_notes | Explanations keyed by individual KPI when one metric is unavailable but others can be returned. |

All counts are JSON integers; day totals allow decimals. Render measured zero as zero, unknown/unavailable values as null/dash. Do not return synthetic sample records when data is missing. Empty authorized sections return empty arrays. Request status labels and counts must include nominee/returned/escalated statuses if persisted. Dashboard search/status filters only operate on the returned recent sample. Full listings stay in their existing modules; no fake pagination or write actions are needed.

## Example response

The data below matches the illustrative frontend fixtures, with backend-only scope/availability fields added. The sample is not production data.

```json
{
  "success": true,
  "message": "LeaveEase dashboard retrieved successfully.",
  "data": {
    "generated_at": "2026-12-05T10:30:00+05:00",
    "timezone": "Asia/Karachi",
    "reporting_date": "2026-12-05",
    "month": "2026-12",
    "month_label": "December 2026",
    "kpi": {
      "requests": 84,
      "pending_requests": 12,
      "approved_days": 146.5,
      "on_leave_today": 8,
      "pending_comp_off": 5,
      "pending_encashments": 3
    },
    "statuses": [
      {
        "key": "approved",
        "name": "Approved",
        "count": 60
      },
      {
        "key": "pending",
        "name": "Pending",
        "count": 12
      },
      {
        "key": "rejected",
        "name": "Rejected",
        "count": 6
      },
      {
        "key": "cancelled",
        "name": "Cancelled",
        "count": 4
      },
      {
        "key": "draft",
        "name": "Draft",
        "count": 2
      }
    ],
    "trend": [
      {
        "month": "2026-07",
        "label": "Jul",
        "requests": 124,
        "approved": 96
      },
      {
        "month": "2026-08",
        "label": "Aug",
        "requests": 138,
        "approved": 110
      },
      {
        "month": "2026-09",
        "label": "Sep",
        "requests": 119,
        "approved": 92
      },
      {
        "month": "2026-10",
        "label": "Oct",
        "requests": 152,
        "approved": 121
      },
      {
        "month": "2026-11",
        "label": "Nov",
        "requests": 141,
        "approved": 113
      },
      {
        "month": "2026-12",
        "label": "Dec",
        "requests": 84,
        "approved": 60
      }
    ],
    "leave_types": [
      {
        "key": "annual",
        "name": "Annual leave",
        "days": 78
      },
      {
        "key": "sick",
        "name": "Sick leave",
        "days": 32.5
      },
      {
        "key": "casual",
        "name": "Casual leave",
        "days": 24
      },
      {
        "key": "study",
        "name": "Study leave",
        "days": 12
      }
    ],
    "attention": [
      {
        "key": "requests",
        "label": "Leave requests",
        "count": 12,
        "note": "Requests waiting for a decision.",
        "href": "/leave-ease/approvals-inbox"
      },
      {
        "key": "comp_off",
        "label": "Comp-off requests",
        "count": 5,
        "note": "Credits awaiting approval.",
        "href": "/leave-ease/comp-off"
      },
      {
        "key": "encashment",
        "label": "Encashment requests",
        "count": 3,
        "note": "Requests awaiting review.",
        "href": "/leave-ease/encashment"
      },
      {
        "key": "adjustments",
        "label": "Balance adjustments",
        "count": 2,
        "note": "Pending balance corrections.",
        "href": "/leave-ease/balance-adjustments"
      }
    ],
    "balances": {
      "year": 2026,
      "available": 1248.5,
      "pending_deduction": 42,
      "projected": 1206.5,
      "locked_accounts": 0
    },
    "configuration": [
      {
        "key": "types",
        "label": "Active leave types",
        "count": 6,
        "href": "/leave-ease/leave-types"
      },
      {
        "key": "policies",
        "label": "Active policies",
        "count": 4,
        "href": "/leave-ease/leave-policies"
      },
      {
        "key": "accrual",
        "label": "Active accrual rules",
        "count": 3,
        "href": "/leave-ease/accrual-rules"
      },
      {
        "key": "carry",
        "label": "Carry-forward rules",
        "count": 3,
        "href": "/leave-ease/carry-forward"
      }
    ],
    "upcoming": [
      {
        "id": "holiday-1",
        "kind": "Holiday",
        "name": "Quaid-e-Azam Day",
        "starts_on": "2026-12-25",
        "ends_on": "2026-12-25",
        "scope": "All branches",
        "href": "/leave-ease/holiday-calendar"
      },
      {
        "id": "blackout-1",
        "kind": "Blackout",
        "name": "Year-end financial close",
        "starts_on": "2026-12-24",
        "ends_on": "2026-12-31",
        "scope": "All branches",
        "href": "/leave-ease/blackout"
      }
    ],
    "year_end": {
      "closing_year": 2026,
      "status": "Not started",
      "last_trial_at": null,
      "carried_days": null,
      "lapsed_days": null
    },
    "requests": [
      {
        "id": "request-1",
        "employee": "Ayesha Khan",
        "employee_code": "FLEXI-IT-0012",
        "leave_type": "Annual leave",
        "from_date": "2026-12-08",
        "to_date": "2026-12-10",
        "days": 3,
        "status": "Pending"
      },
      {
        "id": "request-2",
        "employee": "Hassan Ali",
        "employee_code": "FLEXI-IT-0018",
        "leave_type": "Sick leave",
        "from_date": "2026-12-04",
        "to_date": "2026-12-05",
        "days": 2,
        "status": "Approved"
      },
      {
        "id": "request-3",
        "employee": "Sara Ahmed",
        "employee_code": "FLEXI-IT-0021",
        "leave_type": "Casual leave",
        "from_date": "2026-12-07",
        "to_date": "2026-12-07",
        "days": 0.5,
        "status": "Pending"
      },
      {
        "id": "request-4",
        "employee": "Usman Raza",
        "employee_code": "FLEXI-IT-0026",
        "leave_type": "Annual leave",
        "from_date": "2026-12-14",
        "to_date": "2026-12-18",
        "days": 5,
        "status": "Approved"
      },
      {
        "id": "request-5",
        "employee": "Mariam Asif",
        "employee_code": "FLEXI-IT-0030",
        "leave_type": "Study leave",
        "from_date": "2026-12-10",
        "to_date": "2026-12-11",
        "days": 2,
        "status": "Rejected"
      }
    ],
    "is_current_month": true,
    "scope": {
      "type": "company",
      "label": "Selected company"
    },
    "availability": {
      "kpi": {
        "available": true,
        "note": null
      },
      "statuses": {
        "available": true,
        "note": null
      },
      "trend": {
        "available": true,
        "note": null
      },
      "leave_types": {
        "available": true,
        "note": null
      },
      "attention": {
        "available": true,
        "note": null
      },
      "balances": {
        "available": true,
        "note": null
      },
      "configuration": {
        "available": true,
        "note": null
      },
      "upcoming": {
        "available": true,
        "note": null
      },
      "year_end": {
        "available": true,
        "note": null
      },
      "requests": {
        "available": true,
        "note": null
      }
    },
    "metric_notes": {}
  }
}
```

## Frontend files and integration

- `app/(system)/leave-ease/page.tsx`: lazy dashboard shell with shared AppLoader.
- `app/(system)/leave-ease/components/leave-dashboard.tsx`: Poppins dashboard, six aligned KPI cards, charts, queue cards, balances, dates, setup, year-end overview and shared recent-request table.
- `app/(system)/leave-ease/components/dashboard-preview.ts`: isolated fixtures; remove from live data path upon API integration.

On integration, render actual year-end status and trial details instead of the preview's fixed Not started message. Wire capability-aware shortcuts and known internal paths; do not trust arbitrary external hrefs. Keep sensitive fields and hidden sections out of the DOM when unavailable. Use company timezone for ISO timestamps and format date-only strings without browser timezone conversion. Preserve reduced-motion support and avoid artificial loading delays.

Current links: my-requests, approvals-inbox, comp-off, encashment, my-balance, team-balances, team-calendar, holiday-calendar, blackout, balance-adjustments, leave-types, leave-policies, accrual-rules, carry-forward and year-end under `/leave-ease`. Navigation is not an authorization mechanism.

## Verification

1. Status counts sum to 84 preview requests; approved days by type sum to 146.5; latest trend requests/approved match current cohort counts.
2. Current projected balance follows server calculation (preview 1248.5 - 42 = 1206.5), preserving negative balances if allowed.
3. Verify cross-month leave, partial days, revoked/cancelled requests, all approval stages and distinct employee counting.
4. Test zero data, denied sections, null metrics, timezone midnight and historical month selection. Queue snapshots must not silently switch to monthly cohorts.
5. Confirm company/team/self isolation, restricted balance visibility and new scope loading behavior.
6. Dashboard must not approve requests, adjust balances, run accrual or confirm a year-end close. Those remain existing module actions.
