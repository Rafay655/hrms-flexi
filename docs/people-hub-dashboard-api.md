> Connected: the dashboard now calls GET `/people-hub/dashboard` through the shared authenticated client. It uses the company-local current month by default, scoped user/company/month query keys, and no preview fixtures. The backend guide supersedes the proposal below: workforce includes active, inactive, probation, notice-period and suspended records; drafts, pre-joining and terminated records are excluded. Profile-change counts can be null. Exit trends use completed last-working dates, deduplicated by employee per period.

# People Hub Dashboard — Backend Handoff

Status: proposed API contract, not yet connected. The `/people-hub` page currently renders isolated dummy fixtures. Implement or extend the existing People Hub dashboard endpoint if one is already available; confirm its contract before frontend connection.

## Request

```http
GET {{base_url}}/people-hub/dashboard?month=2026-12
Authorization: Bearer {{authToken}}
Accept: application/json
X-Company-ID: {{selected_company_uuid_or_numeric_id}}
```

Base URL includes `/api/v1`. Optional `month` accepts `YYYY-MM`, defaulting to the current month in the company timezone. No employee ID or company ID in query/body. Resolve company context and enforce existing backend permissions. Do not return unrelated company data.

## Example response

Illustrative values only. Return six chronological trend periods ending in the selected month; the example shortens this array for readability.

```json
{
  "success": true,
  "message": "People Hub dashboard retrieved successfully.",
  "data": {
    "month": "2026-12",
    "month_label": "December 2026",
    "timezone": "Asia/Karachi",
    "is_current_month": true,
    "kpi": {
      "total_employees": 192,
      "active_employees": 184,
      "new_joiners": 8,
      "on_probation": 16,
      "pending_profile_changes": 5,
      "exits_in_progress": 3
    },
    "trend": [
      {
        "month": "Jul",
        "period": "2026-07",
        "joined": 5,
        "exited": 2
      },
      {
        "month": "Dec",
        "period": "2026-12",
        "joined": 8,
        "exited": 2
      }
    ],
    "employment_types": [
      {
        "name": "Permanent",
        "count": 142
      },
      {
        "name": "Contract",
        "count": 28
      },
      {
        "name": "Intern",
        "count": 14
      },
      {
        "name": "Other",
        "count": 8
      }
    ],
    "departments": [
      {
        "name": "Engineering",
        "count": 68
      },
      {
        "name": "Other departments",
        "count": 124
      }
    ],
    "attention": [
      {
        "key": "profile_changes",
        "label": "Profile corrections",
        "count": 5,
        "note": "Employee changes awaiting review.",
        "href": "/people-hub/profile-change-requests",
        "available": true
      },
      {
        "key": "probation",
        "label": "Probation ending soon",
        "count": 4,
        "note": "Review periods ending in the next 30 days.",
        "href": "/people-hub/probation",
        "available": true
      },
      {
        "key": "movements",
        "label": "Transfers & promotions",
        "count": 3,
        "note": "Pending employee movement requests.",
        "href": "/people-hub/transfer-promotion",
        "available": true
      },
      {
        "key": "exits",
        "label": "Exit clearance",
        "count": 3,
        "note": "Open employee exit processes.",
        "href": "/people-hub/exits",
        "available": true
      }
    ],
    "recent_employees": [
      {
        "uuid": "employee-uuid",
        "employee_code": "FLEXI-0192",
        "name": "Ayesha Khan",
        "department": "Engineering",
        "designation": "Software Engineer",
        "joining_date": "2026-12-03",
        "status": "active"
      }
    ]
  }
}
```

## Counts and scope

| Field | Definition |
| --- | --- |
| `kpi.total_employees` | Current non-deleted employee records, excluding exited employees. Include inactive and probation records. |
| `kpi.active_employees` | Current employees with active status. Probation is a separate lifecycle condition and may overlap active status. |
| `kpi.new_joiners` | Non-deleted employees whose joining date is in the selected month up to the reporting date. Count each once. |
| `kpi.on_probation` | Distinct current employees with an open probation period. |
| `kpi.pending_profile_changes` | Pending profile correction requests, not employee count. |
| `kpi.exits_in_progress` | Open, non-cancelled, non-completed exit cases. |
| `trend[].joined` | Non-deleted employee joining dates in each calendar month. |
| `trend[].exited` | Actual completed exits by effective exit date, not date a case was opened. |
| `employment_types` | Current workforce grouped by employment type, including Other/Unspecified. Sum equals total employees. |
| `departments` | Current workforce by primary department, counting each employee once; include Unassigned. Return all departments or explicitly aggregate remaining rows as Other departments. Sum equals total employees. |
| `recent_employees` | Up to 10 most recent joining dates in the selected month, newest first with a stable UUID tie-break. |

Inventory KPIs and attention are current snapshots; new joiners and recent joiners use the selected month. Return `month_label`, `timezone`, and `is_current_month` so the frontend can explain the reporting period. Do not interpret current inventory as historical headcount.

The initial preview is fixed to December 2026 and has no month picker; frontend will use the backend default month on connection and replace the sample label. The proposed optional month supports future filtering without changing inventory semantics.

## Attention rules

- `profile_changes`: pending profile correction requests.
- `probation`: distinct employees whose open probation end date is between today and 30 days ahead, inclusive, in company timezone.
- `movements`: pending transfer/promotion requests; exclude approved, rejected, cancelled and completed requests.
- `exits`: open exit cases awaiting clearance/completion, consistent with the exits KPI.
- Return stable keys and internal paths from the example. Use `available: false`, `count: null`, and an explanatory note if the underlying capability cannot be measured. The frontend adapter must handle this before live connection; never invent zero for unavailable data.
- Counts of zero are valid measured values. No metric needs a new workflow or role grant merely to populate a dashboard.

## Data rules

- Integers for counts, not numeric strings or null measured counts. Empty collections are `[]`; no sample fallback data.
- Include null for unavailable employee department/designation and render as a dash. Keep date-only joining dates as `YYYY-MM-DD` without timezone conversion.
- Return employee status using the directory's actual status enum. The preview displays Active/Probation; the live adapter must support actual labels rather than map every other status to Probation.
- Keep pending requests distinct from the number of affected employees. Deduplicate employees in headcount aggregations.
- No salary, CNIC, bank details or unnecessary personal data in this aggregate endpoint.
- Use standard error envelope: 401 session expiry, 403 unauthorized scope/access, 422 invalid month/company context, retryable server errors for temporary failures.

## Frontend behaviour on connection

Replace `components/people-hub/dashboard-preview.ts` with an authenticated service and scoped query. Use user and selected company in query keys; clear previous company data during company switch. Show the shared AppLoader, retry/error state and genuine empty sections. Preserve the current dashboard shortcuts.

Current UI: six KPI cards (one row at 1280px and above), joiner/exit area chart, employment-type donut, attention panel, department headcount chart, and recent-joiner table. Search filters only the returned recent-joiner sample, not the full employee directory. No dashboard pagination, write API or export API is required.

## Acceptance checks

- Company scope is consistent across every section.
- Employment-type and department sums equal total current workforce.
- Trend includes six periods, chronological, including zero months.
- New joiners KPI matches selected-month joined count; historical months are complete, current month is month-to-date.
- Attention counts match the relevant People Hub queues and probation window.
- Recent employee list sorts consistently and handles missing department/designation.
- Zero, empty lists, unavailable metrics, expired sessions, and company switching are verified.
