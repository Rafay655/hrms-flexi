> Integration update — 5 December 2026: The frontend now calls the packaged backend endpoint described in the combined Flexi dashboards handoff. Preview fixtures have been removed from rendering. Shared month/scope/cancellation/error handling is implemented in `components/shared/module-dashboard.tsx` and `hooks/useModuleDashboard.ts`. Section availability and per-metric notes take precedence over the original example/definitions below. Live target-tenant deployment and authorized response verification are still required.

# PayEdge dashboard — backend API handoff

Date: 5 December 2026  
Frontend route: `/pay-edge`  
Status: dummy UI only. No dashboard API is connected by this change.

## Proposed endpoint

```http
GET /api/v1/pay-edge/dashboard?month=2026-12
Authorization: Bearer <session_token>
Accept: application/json
X-Company-ID: <selected_company_uuid_or_numeric_id>
```

The shared API base already contains `/api/v1`. The endpoint is proposed; this frontend checkout has no identified dashboard service to reuse. Confirm the backend route before integration. Optional month is YYYY-MM and defaults to the company-local current month.

Resolve the reporting payroll period server-side. If multiple periods overlap a month, return the selected authoritative period and expose a supported period selector rather than silently merging unrelated periods. An optional future `period_id` must use the existing period identifier contract and validate company ownership. Define precedence explicitly if supporting both period_id and month.

Use the standard `{success,message,data}` envelope. This endpoint is read-only and does not calculate, approve, post, release or pay payroll.

## Payroll scope and source of truth

Apply existing payroll dashboard and section permissions. Use authorized company/entity/group scope consistently across aggregates, employee coverage and run rows. Do not expose company payroll amounts to users with only personal payslip access. Return resolved scope and mark denied sections unavailable. Navigation visibility does not grant access; this proposal does not request new role grants.

Use authoritative persisted payroll results for the selected period. Count only the latest applicable result per employee/payroll obligation according to backend revision policy. Exclude voided/superseded runs. Do not count an employee twice because payroll was recalculated. Draft/review results may be included in a preview, but describe this clearly and never present a bank-file export or payroll approval as evidence of payment.

## Response mapping

| Field in data | UI / definition |
| --- | --- |
| generated_at, timezone, reporting_date | Snapshot ISO timestamp with offset, IANA company timezone, company-local YYYY-MM-DD date. |
| month, month_label | Resolved reporting month and display label. |
| currency | PKR in the current UI. Do not sum mixed currencies. |
| scope | `{type,label}` for authorized company/entity/group population. |
| period | `{id,name,status,starts_on,ends_on,is_current}` from the actual payroll period. |
| kpi.gross_pay | Sum persisted gross earnings from authoritative selected-period employee results, including applicable approved additions per payroll engine rules. Not employer cost. |
| kpi.net_pay | Sum persisted net payable for the same result population and revision basis as gross_pay. Not paid-to-bank amount. |
| kpi.employees | Distinct eligible employees in selected period, including unprocessed employees represented in coverage. |
| kpi.open_exceptions | Unresolved blocking/review exception records for selected period. Count records, not employees. |
| kpi.pending_adjustments | Current adjustment approval backlog within authorized scope, independent of selected month. |
| kpi.pending_bank_files | Current generated bank-file jobs awaiting an authorized review/release step. Use actual workflow states. Return null/note if no such persisted state exists. |
| trend[] | Six consecutive payroll months ending at selected month. `{month,label,gross,net,deductions}` from the same authoritative result basis as the cards. Current period may be a preview; do not interpret it as month-to-date salary accrual. |
| coverage[] | `{key,name,count}` for ready, review, unprocessed. Mutually exclusive selected-period employee groups. Sum equals kpi.employees. Ready means backend prerequisites/checks passed, not paid. Review groups employees with unresolved exceptions; unprocessed means no applicable computed result. Backend must document precedence to avoid overlap. |
| attention[] | `{key,label,count,note,href,available}` for exceptions, adjustments, bank, settlements. First three match corresponding cards and windows. Settlements counts accessible pending final settlements using existing lifecycle rules. |
| department_costs[] | `{key,name,amount}` selected-period gross payroll by effective payroll department. Sum equals gross_pay, including Unassigned/Other when needed. Label is gross payroll, not total employer cost. |
| configuration[] | `{label,value,href}` safe current configuration summaries: period, salary structures, salary assignments, pay heads, payroll groups and default payslip layout. Use persisted active records and applicable effective dates. |
| milestones[] | Up to five upcoming company payroll calendar events, ordered due_on then ID. `{id,name,due_on,kind,note,href}`. Include the next 30 local dates; do not infer statutory deadlines from sample dates. |
| runs[] | Up to ten recent authoritative runs in selected period, ordered updated_at descending with ID tie-break. `{id,reference,group,period,employees,gross,net,status}`. Employees are run-specific counts; only sum rows when results are disjoint and complete. Dashboard samples need not sum to period totals. |
| availability | Per-section `{available,note}` keyed by kpi, trend, coverage, attention, department_costs, milestones, configuration, runs. |
| metric_notes | Explanation keyed by KPI property when only one metric is unavailable. |

Counts are JSON integers; money is a JSON number computed and rounded on the server using decimal arithmetic. Null means unavailable, zero is a real measurement. Format full PKR values in tables and compact millions in KPI cards; never send preformatted strings for calculation fields.

`deductions` must use persisted total deductions from the engine, not a browser subtraction. The illustrative sample has gross - deductions = net; if the real engine includes separate reimbursements/rounding/adjustment components, return an explanatory breakdown or note so totals reconcile under the documented formula. Do not force a misleading equality.

## Example response

This example matches the current preview. All values and schedule dates are illustrative and do not represent completed payroll or payments.

```json
{
  "success": true,
  "message": "PayEdge dashboard retrieved successfully.",
  "data": {
    "month": "2026-12",
    "month_label": "December 2026",
    "reporting_date": "2026-12-05",
    "currency": "PKR",
    "kpi": {
      "gross_pay": 18600000,
      "net_pay": 15900000,
      "employees": 200,
      "open_exceptions": 9,
      "pending_adjustments": 6,
      "pending_bank_files": 2
    },
    "trend": [
      {
        "month": "2026-07",
        "label": "Jul",
        "gross": 17200000,
        "net": 14700000,
        "deductions": 2500000
      },
      {
        "month": "2026-08",
        "label": "Aug",
        "gross": 17400000,
        "net": 14900000,
        "deductions": 2500000
      },
      {
        "month": "2026-09",
        "label": "Sep",
        "gross": 17800000,
        "net": 15200000,
        "deductions": 2600000
      },
      {
        "month": "2026-10",
        "label": "Oct",
        "gross": 18100000,
        "net": 15400000,
        "deductions": 2700000
      },
      {
        "month": "2026-11",
        "label": "Nov",
        "gross": 18400000,
        "net": 15700000,
        "deductions": 2700000
      },
      {
        "month": "2026-12",
        "label": "Dec",
        "gross": 18600000,
        "net": 15900000,
        "deductions": 2700000
      }
    ],
    "coverage": [
      {
        "key": "ready",
        "name": "Ready",
        "count": 182
      },
      {
        "key": "review",
        "name": "Needs review",
        "count": 9
      },
      {
        "key": "unprocessed",
        "name": "Unprocessed",
        "count": 9
      }
    ],
    "attention": [
      {
        "key": "exceptions",
        "label": "Payroll exceptions",
        "count": 9,
        "note": "Open issues requiring review before approval.",
        "href": "/pay-edge/exception-center"
      },
      {
        "key": "adjustments",
        "label": "Pending adjustments",
        "count": 6,
        "note": "Changes waiting for an approval decision.",
        "href": "/pay-edge/adj-approvals"
      },
      {
        "key": "bank",
        "label": "Bank files awaiting review",
        "count": 2,
        "note": "Generated files waiting for review or release.",
        "href": "/pay-edge/bank-files"
      },
      {
        "key": "settlements",
        "label": "Pending settlements",
        "count": 3,
        "note": "Final settlements awaiting completion.",
        "href": "/pay-edge/fnf-settlements"
      }
    ],
    "department_costs": [
      {
        "key": "engineering",
        "name": "Engineering",
        "amount": 7200000
      },
      {
        "key": "operations",
        "name": "Operations",
        "amount": 4600000
      },
      {
        "key": "sales",
        "name": "Sales",
        "amount": 3800000
      },
      {
        "key": "finance",
        "name": "Finance & HR",
        "amount": 3000000
      }
    ],
    "configuration": [
      {
        "label": "Payroll period",
        "value": "December 2026 \u00b7 Open",
        "href": "/pay-edge/payroll-periods"
      },
      {
        "label": "Active salary structures",
        "value": "5",
        "href": "/pay-edge/salary-structures"
      },
      {
        "label": "Salary assignments",
        "value": "200 active",
        "href": "/pay-edge/salary-assignments"
      },
      {
        "label": "Active pay heads",
        "value": "18",
        "href": "/pay-edge/pay-heads"
      },
      {
        "label": "Payroll groups",
        "value": "4 active",
        "href": "/pay-edge/payroll-groups"
      },
      {
        "label": "Payslip layout",
        "value": "Default company layout",
        "href": "/pay-edge/payslip-designer"
      }
    ],
    "milestones": [
      {
        "id": "m1",
        "name": "Attendance and adjustment cutoff",
        "due_on": "2026-12-22",
        "kind": "Company schedule",
        "note": "Complete attendance checks and approved payroll changes.",
        "href": "/pay-edge/payroll-calendar"
      },
      {
        "id": "m2",
        "name": "Payroll review and approval",
        "due_on": "2026-12-26",
        "kind": "Company schedule",
        "note": "Review payroll results and exceptions before final approval.",
        "href": "/pay-edge/payroll-processing"
      },
      {
        "id": "m3",
        "name": "Bank file preparation",
        "due_on": "2026-12-28",
        "kind": "Company schedule",
        "note": "Prepare payment files for authorized review.",
        "href": "/pay-edge/bank-files"
      }
    ],
    "runs": [
      {
        "id": "run1",
        "reference": "PAY-DEC-001",
        "group": "Head Office",
        "period": "December 2026",
        "employees": 120,
        "gross": 11200000,
        "net": 9580000,
        "status": "Draft"
      },
      {
        "id": "run2",
        "reference": "PAY-DEC-002",
        "group": "Operations",
        "period": "December 2026",
        "employees": 50,
        "gross": 4600000,
        "net": 3930000,
        "status": "Review"
      },
      {
        "id": "run3",
        "reference": "PAY-DEC-003",
        "group": "Sales",
        "period": "December 2026",
        "employees": 30,
        "gross": 2800000,
        "net": 2390000,
        "status": "Approved"
      }
    ],
    "generated_at": "2026-12-05T10:30:00+05:00",
    "timezone": "Asia/Karachi",
    "scope": {
      "type": "company",
      "label": "Selected company"
    },
    "period": {
      "id": "payroll-period-uuid",
      "name": "December 2026",
      "status": "open",
      "starts_on": "2026-12-01",
      "ends_on": "2026-12-31",
      "is_current": true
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
      "coverage": {
        "available": true,
        "note": null
      },
      "attention": {
        "available": true,
        "note": null
      },
      "department_costs": {
        "available": true,
        "note": null
      },
      "milestones": {
        "available": true,
        "note": null
      },
      "configuration": {
        "available": true,
        "note": null
      },
      "runs": {
        "available": true,
        "note": null
      }
    },
    "metric_notes": {}
  }
}
```

## Frontend integration

Files:

- `app/(system)/pay-edge/page.tsx`: dynamic dashboard shell using shared AppLoader.
- `app/(system)/pay-edge/components/pay-dashboard.tsx`: Poppins dashboard, six equal-height KPIs, charts, attention queues, calendar milestones, configuration and shared recent-run table.
- `app/(system)/pay-edge/components/dashboard-preview.ts`: isolated fixtures; remove from live rendering when connected.

Create a typed service using the shared bearer client. Pass AbortSignal. Key the query by signed-in user, selected company and reporting period/month. Clear previous-company data immediately on scope changes and avoid persisting payroll data in browser storage. Use existing session-expiry handling for 401, permission/company state for 403, valid period/company guidance for 422, and retry for temporary errors. Do not fall back to sample payroll on failure.

The preview currently fixes December 2026. Add a genuine period/month selector when the endpoint is connected; do not simulate different month totals locally. Display the returned scope and period basis. Keep current queues explicitly separate from selected-period figures.

Render null as a dash and the availability/metric note; render zero numerically. Empty measured arrays need empty states. Hide denied financial sections and values from the DOM. Format date-only fields without browser timezone shifts; ISO timestamps use the returned timezone. Use known internal destinations rather than arbitrary external hrefs. Preserve unknown backend statuses as neutral readable badges instead of treating them as successful.

Search/status filters only operate on the returned recent-run sample. Use Payroll Processing for full filtering, inspection and payroll actions. No dashboard pagination, fake export, approval or payment buttons are needed.

Current destinations include `/pay-edge/payroll-processing`, `/pay-edge/exception-center`, `/pay-edge/adj-approvals`, `/pay-edge/bank-files`, `/pay-edge/fnf-settlements`, `/pay-edge/payroll-calendar`, `/pay-edge/payroll-periods`, `/pay-edge/salary-structures`, `/pay-edge/salary-assignments`, `/pay-edge/pay-heads`, `/pay-edge/payroll-groups`, `/pay-edge/payslip-designer` and `/pay-edge/payslip-viewer`.

## Backend verification

1. Verify preview coverage sums: 182 ready + 9 review + 9 unprocessed = 200 employees. Review employees and exception-record count are different metrics even if coincidentally equal.
2. Department gross totals sum to PKR 18,600,000; latest trend gross/net match the selected-period KPI basis. Preview runs are disjoint and also reconcile, but do not assume a truncated live sample will.
3. Verify superseded runs, recalculations, off-cycle payroll, reversals, joiners/exits and period-effective assignments are counted according to documented policy.
4. Confirm net payable is not labelled as paid and bank-file readiness is not bank settlement confirmation.
5. Test missing computed results, zero payroll, denied financial sections, null metrics, overlapping periods and historical periods.
6. Verify company/entity/group access and permission-sensitive cache scope. Avoid exposing account numbers, CNIC, detailed payslip components or unnecessary employee PII.
7. Verify server decimal rounding and any reimbursement/rounding adjustment reconciliation. No tax or salary formulas belong in the browser.
8. Confirm queue snapshots and payroll-period totals retain their distinct windows during month/period changes.

No migration or seeder requirement is assumed. Backend deployment requirements must be supplied by the backend team with the implemented contract.
