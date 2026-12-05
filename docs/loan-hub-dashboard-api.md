> Integration update — 5 December 2026: The frontend now calls the packaged backend endpoint described in the combined Flexi dashboards handoff. Preview fixtures have been removed from rendering. Shared month/scope/cancellation/error handling is implemented in `components/shared/module-dashboard.tsx` and `hooks/useModuleDashboard.ts`. Section availability and per-metric notes take precedence over the original example/definitions below. Live target-tenant deployment and authorized response verification are still required.

# Loan Hub dashboard — backend API handoff

Date: 5 December 2026  
Frontend route: `/loan-hub`  
Status: dummy dashboard. The new UI is not connected to the live API yet.

## Existing endpoint

Extend the endpoint already used by `loanHubService.dashboard` in `services/loan-hub.ts`:

```http
GET /api/v1/loans/dashboard?month=2026-12
Authorization: Bearer <session_token>
Accept: application/json
X-Company-ID: <selected_company_uuid_or_numeric_id>
```

The API prefix is **`/loans`**, while frontend routes use `/loan-hub`. The shared client base already includes `/api/v1`. The endpoint exists in the service; the optional month parameter and new response sections below are proposed extensions, not confirmed deployed behavior.

Optional month is YYYY-MM, defaulting to the company-local current month. Current-month transaction totals are month to date through generated_at; historical months cover the full month. Current portfolio and approval queues remain current snapshots even when selecting a historical reporting month.

Preserve legacy dashboard fields and semantics from `types/loan-hub.ts`: `active_count`, `total_outstanding`, `avg_emi`, `default_count`, `outstanding_by_type`, `recovery_this_month`, `top_borrowers`, and `upcoming_closures`. In particular, do not silently change the legacy recovery_this_month meaning to the selected historical month. Add the new sections under the existing data envelope.

## Scope and authorization

Apply existing Loan Hub permissions server-side and resolve authorized company/employee scope. A user with only My Loans access must not receive company portfolio totals or other employees' applications. Return `{type,label}` scope and per-section availability. Counts and lists must use the same permitted population. This document does not request new role grants.

Use the shared bearer client. Send the selected authorized company header, reject mismatched company access, and never trust a query employee_id to widen scope. The dashboard is read-only: no approve, disburse, recover, waive or reschedule action is needed.

## Response fields and definitions

| Field inside data | Mapping / counting rule |
| --- | --- |
| generated_at, timezone, reporting_date | One ISO snapshot instant with offset, company IANA timezone, company-local YYYY-MM-DD date. |
| month, month_label, is_current_month | Resolved transaction reporting month. |
| currency | PKR for the current dashboard. Do not aggregate mixed currencies. |
| scope | `{type,label}` for authorized company/team/self population. |
| kpi.outstanding | Current sum of persisted outstanding balances across the authorized open portfolio. Use ledger/service source of truth; document whether balances include principal, charges or interest. Do not calculate requested amount minus scheduled EMI in the browser. |
| kpi.recovered | Posted actual repayments within selected month, net of reversals under server ledger policy. Exclude expected deductions, queued payroll recoveries and unposted transactions. |
| kpi.active_loans | Current open/disbursed loans, including overdue or recovery-paused loans until closed. Count loans, not employees. Approved applications not yet disbursed are excluded. |
| kpi.pending_applications | Current submitted applications awaiting a decision, excluding drafts and completed decisions. Use actual workflow stages. |
| kpi.overdue_installments | Unpaid/partially unpaid installments with due date before reporting_date and remaining payable amount. Count installments, not loans; distinguish policy-approved deferrals. |
| kpi.pending_disbursements | Current approved applications whose disbursement remains pending, once per application. Do not classify approval alone as funds issued. |
| trend[] | Six consecutive months ending in selected month. Each `{month,label,disbursed,recovered}` from actual posted ledger transactions, using transaction effective dates and reversal policy. Current month is partial; fill measured empty months with zeros. |
| portfolio[] | `{key,name,count}` for current mutually exclusive loan groups: current/on schedule, overdue, paused. Sum equals active_loans. Document precedence (e.g. paused first, then overdue, then current) so a paused overdue loan is counted once. |
| attention[] | `{key,label,count,note,href,available}` for applications, disbursements, overdue, paused. First three match KPI counts. Paused is a loan count; overdue is installment count, so the two must not be equated. |
| loan_types[] | `{key,name,amount}` current outstanding by loan type, including Other/Unknown where necessary. Sum equals kpi.outstanding under the same balance definition. |
| configuration[] | `{label,value,href}` active loan types, active policies, distinct current borrowers and reporting month. Current borrowers can be less than active loans when employees have multiple loans. |
| recoveries[] | Up to five upcoming scheduled recovery groups, ordered due_on then stable ID, over next 30 local dates. `{id,name,due_on,kind,note,href}`. Preview notes show installment count and expected amount; prefer additional numeric `installments` and `scheduled_amount` fields in the backend for reliable rendering. A schedule is not proof of receipt. |
| applications[] | Up to ten newest submitted applications, ordered submitted timestamp descending with stable ID tie-breaker. `{id,reference,employee,code,type,amount,installments,submitted_on,status}`. `amount` is requested amount, not approved/disbursed amount. Scope and redact employee labels normally. Return actual lifecycle status labels. |
| availability | Per-section `{available,note}` keyed by kpi, trend, portfolio, attention, loan_types, recoveries, configuration, applications. |
| metric_notes | Per-KPI explanation if one value is unavailable while others are measurable. |

Counts are JSON integers; amounts are server-rounded JSON numeric values computed with decimal arithmetic. Null means unavailable and displays a dash; zero is a measured value. Empty authorized arrays mean no records. Unavailable sections must not be disguised as zero activity.

Preview reconciliation: 34 on-schedule + 6 overdue loans + 2 paused = 42 active loans. Overdue installments happens to also equal 6 in the sample but is a different unit. Outstanding type amounts sum to PKR 4,850,000. Recovered this month equals the latest trend recovery, PKR 620,000. Active borrowers is 38 employees, so it does not equal the loan count.

## Example response extension

Merge these new fields into the existing data object, preserving legacy fields. All records below are illustrative and must not be used as live balances or repayment evidence.

```json
{
  "success": true,
  "message": "Loan Hub dashboard retrieved successfully.",
  "data": {
    "month": "2026-12",
    "month_label": "December 2026",
    "reporting_date": "2026-12-05",
    "currency": "PKR",
    "kpi": {
      "outstanding": 4850000,
      "recovered": 620000,
      "active_loans": 42,
      "pending_applications": 8,
      "overdue_installments": 6,
      "pending_disbursements": 3
    },
    "trend": [
      {
        "month": "2026-07",
        "label": "Jul",
        "disbursed": 900000,
        "recovered": 420000
      },
      {
        "month": "2026-08",
        "label": "Aug",
        "disbursed": 750000,
        "recovered": 480000
      },
      {
        "month": "2026-09",
        "label": "Sep",
        "disbursed": 1100000,
        "recovered": 510000
      },
      {
        "month": "2026-10",
        "label": "Oct",
        "disbursed": 800000,
        "recovered": 540000
      },
      {
        "month": "2026-11",
        "label": "Nov",
        "disbursed": 1250000,
        "recovered": 590000
      },
      {
        "month": "2026-12",
        "label": "Dec",
        "disbursed": 700000,
        "recovered": 620000
      }
    ],
    "portfolio": [
      {
        "key": "current",
        "name": "On schedule",
        "count": 34
      },
      {
        "key": "overdue",
        "name": "Overdue",
        "count": 6
      },
      {
        "key": "paused",
        "name": "Recovery paused",
        "count": 2
      }
    ],
    "attention": [
      {
        "key": "applications",
        "label": "Applications to review",
        "count": 8,
        "note": "Submitted applications waiting for a decision.",
        "href": "/loan-hub/applications"
      },
      {
        "key": "disbursements",
        "label": "Pending disbursements",
        "count": 3,
        "note": "Approved applications awaiting disbursement.",
        "href": "/loan-hub/applications"
      },
      {
        "key": "overdue",
        "label": "Overdue installments",
        "count": 6,
        "note": "Unpaid installments past their due date.",
        "href": "/loan-hub/recovery"
      },
      {
        "key": "paused",
        "label": "Paused recoveries",
        "count": 2,
        "note": "Active loans with recovery currently paused.",
        "href": "/loan-hub/active"
      }
    ],
    "loan_types": [
      {
        "key": "personal",
        "name": "Personal loan",
        "amount": 2450000
      },
      {
        "key": "emergency",
        "name": "Emergency loan",
        "amount": 1300000
      },
      {
        "key": "salary",
        "name": "Salary advance",
        "amount": 750000
      },
      {
        "key": "education",
        "name": "Education loan",
        "amount": 350000
      }
    ],
    "configuration": [
      {
        "label": "Active loan types",
        "value": "4",
        "href": "/loan-hub/settings/types"
      },
      {
        "label": "Active loan policies",
        "value": "5",
        "href": "/loan-hub/settings/policies"
      },
      {
        "label": "Active borrowers",
        "value": "38 employees",
        "href": "/loan-hub/active"
      },
      {
        "label": "Portfolio reporting",
        "value": "December 2026",
        "href": "/loan-hub/reports"
      }
    ],
    "recoveries": [
      {
        "id": "rec1",
        "name": "Head Office payroll recovery",
        "due_on": "2026-12-26",
        "kind": "Scheduled recovery",
        "note": "18 installments \u00b7 PKR 245,000 scheduled; not yet recovered.",
        "href": "/loan-hub/recovery"
      },
      {
        "id": "rec2",
        "name": "Operations payroll recovery",
        "due_on": "2026-12-28",
        "kind": "Scheduled recovery",
        "note": "12 installments \u00b7 PKR 180,000 scheduled; not yet recovered.",
        "href": "/loan-hub/recovery"
      }
    ],
    "applications": [
      {
        "id": "a1",
        "reference": "LA-2026-0142",
        "employee": "Ayesha Khan",
        "code": "FLEXI-IT-0012",
        "type": "Personal loan",
        "amount": 250000,
        "installments": 12,
        "submitted_on": "2026-12-05",
        "status": "Pending"
      },
      {
        "id": "a2",
        "reference": "LA-2026-0141",
        "employee": "Hassan Ali",
        "code": "FLEXI-IT-0018",
        "type": "Emergency loan",
        "amount": 120000,
        "installments": 6,
        "submitted_on": "2026-12-04",
        "status": "Approved"
      },
      {
        "id": "a3",
        "reference": "LA-2026-0140",
        "employee": "Sara Ahmed",
        "code": "FLEXI-IT-0021",
        "type": "Salary advance",
        "amount": 60000,
        "installments": 3,
        "submitted_on": "2026-12-03",
        "status": "Disbursed"
      },
      {
        "id": "a4",
        "reference": "LA-2026-0139",
        "employee": "Usman Raza",
        "code": "FLEXI-IT-0026",
        "type": "Education loan",
        "amount": 180000,
        "installments": 12,
        "submitted_on": "2026-12-02",
        "status": "Rejected"
      }
    ],
    "generated_at": "2026-12-05T10:30:00+05:00",
    "timezone": "Asia/Karachi",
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
      "trend": {
        "available": true,
        "note": null
      },
      "portfolio": {
        "available": true,
        "note": null
      },
      "attention": {
        "available": true,
        "note": null
      },
      "loan_types": {
        "available": true,
        "note": null
      },
      "recoveries": {
        "available": true,
        "note": null
      },
      "configuration": {
        "available": true,
        "note": null
      },
      "applications": {
        "available": true,
        "note": null
      }
    },
    "metric_notes": {}
  }
}
```

## Frontend integration

- `app/(system)/loan-hub/page.tsx`: dynamic shell using shared AppLoader.
- `app/(system)/loan-hub/components/loan-dashboard.tsx`: six aligned cards, transaction trend, portfolio donut, attention, outstanding by type, upcoming recoveries, configuration and shared application table.
- `app/(system)/loan-hub/components/dashboard-preview.ts`: isolated dummy fixture to remove from the live rendering path.
- `services/loan-hub.ts`: reuse and extend `loanHubService.dashboard` with month and AbortSignal.
- `types/loan-hub.ts`: extend LoanDashboard while preserving the old contract.

Use a React Query hook keyed by signed-in user, company and month. Cancel obsolete requests using AbortSignal and clear the old company's displayed data during scope changes. Use shared session-expiry handling for 401, denied company/permission state for 403, input guidance for 422 and retry for temporary errors. Never fall back to fictitious loan balances after an API failure.

The preview fixes December 2026; add a real month selector upon integration. Keep current portfolio figures separate from selected-month transaction figures. Display API scope and snapshot time. Use compact currency in KPI cards and full PKR amounts in tables. Handle nulls without toLocaleString/toFixed errors. Format date-only values without browser timezone shifts; ISO timestamps use the returned company timezone.

The current applications search/status filters only the returned sample, with no fake pagination. Use the existing Applications listing for full search and pagination. Keep unknown statuses readable and neutral; Approved must remain distinct from Disbursed. Do not invent a repayment or disbursement confirmation from a status label.

Known frontend destinations: `/loan-hub/applications`, `/loan-hub/active`, `/loan-hub/recovery`, `/loan-hub/reports`, `/loan-hub/my-loans`, `/loan-hub/settings/types`, `/loan-hub/settings/policies`. Map stable keys to known internal paths. Capability-aware navigation complements server authorization but never replaces it.

Do not return bank account details, CNIC, private application attachments or unnecessary employee personal information in this aggregate payload. Do not persist sensitive loan information in browser storage. Do not implement client-side EMI, eligibility or interest formulas for these cards.

## Verification

1. Confirm current outstanding matches ledger/source-of-truth balances and loan-type totals; include unknown types and avoid duplicate ledger joins.
2. Verify posted recoveries/disbursements, reversals, partial repayments and payroll deductions pending posting. Scheduled amounts must not inflate recovered totals.
3. Verify portfolio groups partition active loans; multiple loans per employee must not inflate borrower counts.
4. Test overdue date boundaries in company timezone, waived/paid installments, paused schedules and approved rescheduling policy.
5. Verify partial disbursement semantics. If supported, document whether pending_disbursements counts partly funded applications and how remaining amounts are represented.
6. Verify zero/empty data, unavailable sections, null amounts and historical month selection without changing current queue windows.
7. Verify cross-company denial, team/self restrictions and permission-sensitive cache keys. No request may expose a wider population than its dedicated listing.
8. Preserve existing dashboard consumers and legacy metric windows. No migration or seed requirement is assumed; backend deployment instructions must accompany the actual implementation.
