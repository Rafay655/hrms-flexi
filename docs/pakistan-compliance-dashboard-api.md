> Integration update — 5 December 2026: The frontend now calls the packaged backend endpoint described in the combined Flexi dashboards handoff. Preview fixtures have been removed from rendering. Shared month/scope/cancellation/error handling is implemented in `components/shared/module-dashboard.tsx` and `hooks/useModuleDashboard.ts`. Section availability and per-metric notes take precedence over the original example/definitions below. Live target-tenant deployment and authorized response verification are still required.

# Pakistan Compliance dashboard — backend API handoff

Date: 5 December 2026  
Frontend route: `/compliance/dashboard`  
Status: dummy UI only; this redesign does not call the dashboard API yet.

## Existing endpoint and client

Extend the existing statutory summary endpoint. Do not use `/dms/compliance/dashboard`, which belongs to DMS document compliance.

```http
GET /api/v1/compliance/dashboard/summary?month=2026-12
Authorization: Bearer <session_token>
Accept: application/json
X-Company-ID: <selected_company_uuid_or_numeric_id>
```

The shared API base already contains `/api/v1`. The endpoint path exists in the frontend service; the optional `month` parameter and new sections below are **proposed extensions**, not verified deployed behavior. Default the month to the company-local current month and validate YYYY-MM. Historical months cover the full month; the current month is month to date through generated_at.

Reuse `getComplianceSummary` in `services/compliance-summary.service.ts` and `useComplianceDashboard` in `hooks/useComplianceDashboard.ts`. Extend their types and add month support. The current hook key is global; replace it with a user/company/month-scoped key before connecting the new UI. Preserve legacy fields and semantics for existing consumers: `compliance_seal`, `metrics`, `active_tax_year`, `pending_by_fund`, `upcoming_deadlines`, and `area_status`.

## Scope and behavior

Use the existing backend dashboard authorization and section permissions. Resolve company from the authenticated account and selected header; reject unauthorized company switching. Do not invent new role grants for this UI. Counts and lists must share the authorized employee/entity population. When a section is denied or unsupported, return explicit availability and a note rather than global counts or synthetic zeros.

Use `{success,message,data}`. Counts are JSON integers; monetary values are JSON numbers in PKR with decimal precision supported by the backend. All calculations and rounding belong on the server. Display measured zero numerically, unknown values as null/dash, and measured empty lists as empty arrays. Never use sample financial figures in the live path.

## Response mapping and metric definitions

| Field inside data | Dashboard use / counting rule |
| --- | --- |
| generated_at, timezone, reporting_date | One ISO snapshot timestamp with offset, IANA company timezone, local YYYY-MM-DD reporting date. |
| month, month_label, is_current_month | Resolved financial reporting month. |
| currency | PKR for these monetary panels. |
| scope | `{type,label}` for the authorized company/entity scope. |
| kpi.statutory_profiles | Distinct eligible employees with a current saved statutory profile, including incomplete profiles. Count employees, not profile versions. |
| kpi.missing_profiles | Eligible employees without a current profile. Define eligibility using existing backend employee rules. |
| kpi.pending_remittances | Current open recorded obligations, including overdue. Count obligations, not money or payment attempts. |
| kpi.overdue_remittances | Subset of current open obligations with persisted due date earlier than reporting_date. Do not mark paid obligations overdue. Missing due dates remain unclassified, not automatically overdue. |
| kpi.minimum_wage_exceptions | Persisted unresolved exceptions from the latest finalized comparison for selected payroll month. Use server evaluation and applicable persisted rules; do not compare wages client-side. Return null/note if no authoritative comparison exists. |
| kpi.pending_certificates | Current certificate requests awaiting preparation/issue according to existing statuses, counted once per request. Do not count unrequested potential certificates. |
| trend[] | Six consecutive months ending in selected month: `{month,label,eobi,social_security,income_tax}`. Sum recorded ledger amounts by payroll/contribution period, not payment creation month. EOBI and social security include their recorded employee plus employer liabilities; income_tax is recorded withholding. No browser tax calculation. |
| profiles[] | `{key,name,count}` for complete, incomplete, missing. Mutually exclusive current employee groups. Complete + incomplete equals statutory_profiles; missing equals missing_profiles. Completeness must follow required-field policy, not just non-null CNIC. |
| attention[] | `{key,label,count,note,href,available}` for profiles, wages, overdue, certificates. Values match the corresponding KPIs and windows. |
| province_costs[] | `{key,name,amount}` employer-only recorded EOBI, social security, provident fund and gratuity costs for selected payroll month. Use province effective for that ledger period. Include Unknown if attribution is absent; no client inference from present address. These totals need not match trend, which contains different components and includes withholding. |
| configuration[] | `{label,value,href}` safe display summary for active tax year, entity profiles, EOBI, social security, provident fund and gratuity setup. Use persisted effective configuration. No rates are required in this snapshot. |
| deadlines[] | Up to five upcoming accessible reminders or obligation deadlines, ordered due_on then ID. `{id,name,due_on,kind,note,href}`. Include today and next 30 dates; source real persisted targets/rules. `kind` distinguishes Internal target from Statutory deadline. Do not infer legal due dates from the illustrative fixtures. |
| remittances[] | Up to ten latest accessible recorded obligations, newest record first with stable ID tie-break. `{id,reference,area,period,entity,amount,due_on,status}`. Keep paid/open rows distinct and return actual status labels. `amount` is the recorded obligation amount; dashboard has no pay/confirm action. Nullable due_on is allowed and displays a dash. |
| availability | Object keyed by kpi, trend, profiles, attention, province_costs, deadlines, configuration, remittances. Each `{available,note}`. |
| metric_notes | Per-KPI explanation when only one metric is unavailable. |

Snapshot queues and coverage are current independently of the selected month. Financial charts and wage comparison are selected-month metrics. Label these periods explicitly. `pending_remittances` already includes `overdue_remittances`; do not add the cards together.

## Example response extension

Merge these fields into the existing data object, retaining all legacy summary fields unchanged. These amounts, profile counts and dates are illustrative; they are not legal rates or payment instructions.

```json
{
  "success": true,
  "message": "Pakistan Compliance dashboard retrieved successfully.",
  "data": {
    "month": "2026-12",
    "month_label": "December 2026",
    "reporting_date": "2026-12-05",
    "timezone": "Asia/Karachi",
    "kpi": {
      "statutory_profiles": 192,
      "missing_profiles": 8,
      "pending_remittances": 6,
      "overdue_remittances": 2,
      "minimum_wage_exceptions": 4,
      "pending_certificates": 7
    },
    "trend": [
      {
        "month": "2026-07",
        "label": "Jul",
        "eobi": 180000,
        "social_security": 240000,
        "income_tax": 420000
      },
      {
        "month": "2026-08",
        "label": "Aug",
        "eobi": 185000,
        "social_security": 245000,
        "income_tax": 438000
      },
      {
        "month": "2026-09",
        "label": "Sep",
        "eobi": 188000,
        "social_security": 250000,
        "income_tax": 446000
      },
      {
        "month": "2026-10",
        "label": "Oct",
        "eobi": 192000,
        "social_security": 258000,
        "income_tax": 462000
      },
      {
        "month": "2026-11",
        "label": "Nov",
        "eobi": 198000,
        "social_security": 265000,
        "income_tax": 478000
      },
      {
        "month": "2026-12",
        "label": "Dec",
        "eobi": 90000,
        "social_security": 120000,
        "income_tax": 218000
      }
    ],
    "profiles": [
      {
        "key": "complete",
        "name": "Complete",
        "count": 184
      },
      {
        "key": "incomplete",
        "name": "Incomplete",
        "count": 8
      },
      {
        "key": "missing",
        "name": "Missing",
        "count": 8
      }
    ],
    "attention": [
      {
        "key": "profiles",
        "label": "Missing statutory profiles",
        "count": 8,
        "note": "Employees without a statutory profile.",
        "href": "/compliance/employee-statutory"
      },
      {
        "key": "wages",
        "label": "Minimum wage exceptions",
        "count": 4,
        "note": "Review recorded payroll comparison exceptions.",
        "href": "/compliance/minimum-wages"
      },
      {
        "key": "overdue",
        "label": "Overdue remittances",
        "count": 2,
        "note": "Recorded obligations past their configured due date.",
        "href": "/compliance/ledger"
      },
      {
        "key": "certificates",
        "label": "Pending certificates",
        "count": 7,
        "note": "Certificates awaiting preparation or issue.",
        "href": "/compliance/tax-certificates"
      }
    ],
    "province_costs": [
      {
        "key": "punjab",
        "name": "Punjab",
        "amount": 245000
      },
      {
        "key": "sindh",
        "name": "Sindh",
        "amount": 178000
      },
      {
        "key": "kp",
        "name": "Khyber Pakhtunkhwa",
        "amount": 96000
      },
      {
        "key": "ict",
        "name": "Islamabad",
        "amount": 64000
      }
    ],
    "configuration": [
      {
        "label": "Tax year",
        "value": "2026\u20132027",
        "href": "/compliance/tax-years"
      },
      {
        "label": "Entity profiles",
        "value": "3 active",
        "href": "/compliance/entity-profiles"
      },
      {
        "label": "EOBI configuration",
        "value": "Configured",
        "href": "/compliance/eobi"
      },
      {
        "label": "Social security",
        "value": "3 provinces configured",
        "href": "/compliance/social-security"
      },
      {
        "label": "Provident fund",
        "value": "Configured",
        "href": "/compliance/provident-fund"
      },
      {
        "label": "Gratuity",
        "value": "Configured",
        "href": "/compliance/gratuity"
      }
    ],
    "deadlines": [
      {
        "id": "d1",
        "name": "EOBI remittance review",
        "due_on": "2026-12-10",
        "kind": "Internal target",
        "note": "Illustrative company target, not a statutory due date.",
        "href": "/compliance/ledger"
      },
      {
        "id": "d2",
        "name": "Social security reconciliation",
        "due_on": "2026-12-12",
        "kind": "Internal target",
        "note": "Illustrative company target, not a statutory due date.",
        "href": "/compliance/ledger"
      }
    ],
    "remittances": [
      {
        "id": "r1",
        "reference": "REM-2026-121",
        "area": "EOBI",
        "period": "November 2026",
        "entity": "Head Office",
        "amount": 98000,
        "due_on": "2026-12-03",
        "status": "Overdue"
      },
      {
        "id": "r2",
        "reference": "REM-2026-122",
        "area": "Social security",
        "period": "November 2026",
        "entity": "Lahore Branch",
        "amount": 125000,
        "due_on": "2026-12-10",
        "status": "Pending"
      },
      {
        "id": "r3",
        "reference": "REM-2026-123",
        "area": "Income tax",
        "period": "November 2026",
        "entity": "Head Office",
        "amount": 218000,
        "due_on": "2026-12-02",
        "status": "Paid"
      },
      {
        "id": "r4",
        "reference": "REM-2026-124",
        "area": "Social security",
        "period": "November 2026",
        "entity": "Karachi Branch",
        "amount": 84000,
        "due_on": "2026-12-04",
        "status": "Overdue"
      }
    ],
    "generated_at": "2026-12-05T10:30:00+05:00",
    "is_current_month": true,
    "currency": "PKR",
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
      "profiles": {
        "available": true,
        "note": null
      },
      "attention": {
        "available": true,
        "note": null
      },
      "province_costs": {
        "available": true,
        "note": null
      },
      "deadlines": {
        "available": true,
        "note": null
      },
      "configuration": {
        "available": true,
        "note": null
      },
      "remittances": {
        "available": true,
        "note": null
      }
    },
    "metric_notes": {}
  }
}
```

## Frontend integration

Current files:

- `app/(system)/compliance/dashboard/page.tsx`: lazy shell with shared AppLoader.
- `app/(system)/compliance/dashboard/dashboard.tsx`: six KPI cards, charts, attention, review targets, configuration and shared remittance table.
- `app/(system)/compliance/dashboard/dashboard-preview.ts`: isolated dummy data to remove from the live rendering path.
- `services/compliance-summary.service.ts`: existing shared bearer API client.
- `hooks/useComplianceDashboard.ts`: existing hook to extend with user/company/month scope.

Pass the query AbortSignal to the service. Clear previous-company data immediately during scope changes. Use the shared session-expiry flow for 401, a scope/permission state for 403, invalid month/company guidance for 422, and retry for temporary failures. No API errors should fall back to dummy records.

The preview is fixed to December 2026; introduce a real month selector during connection, scoped to supported periods. Render unavailable sections using API notes. Format ISO timestamps in the returned company timezone. Keep date-only values as local calendar dates without browser timezone shifts. Normalize backend statuses for badge colors without turning unknown statuses into successful outcomes.

Search and status filters apply only to the returned recent remittance sample. Full search, pagination, inspection and payment workflows remain at `/compliance/ledger`. Do not add fake export/payment functionality or store CNIC, bank details or statutory identifiers in dashboard/browser storage.

Map stable section keys to known internal destinations. Current links include employee-statutory, ledger, tax-certificates, entity-profiles, calculator, tax-years, eobi, social-security, provident-fund, gratuity and minimum-wages under `/compliance`. Navigation visibility is not authorization.

For deadlines, replace the preview's Internal target descriptions with the returned kind/note and adjust the panel heading when actual statutory deadlines are supplied. If no reliable deadline source exists, mark the section unavailable. No arbitrary health score is needed for this redesign; preserve any legacy score without inventing a replacement formula.

## Backend acceptance checks

1. Complete + incomplete + missing equals the eligible employee population; saved and missing counts match KPI cards without duplicate profile versions.
2. Overdue is a subset of pending; paid/reversed obligations are excluded from open counts. Test due-date midnight, missing due date, partial payments and server status policy.
3. Verify contribution-period grouping, current-month partial data, Decimal rounding, withholding versus employer-cost distinctions and effective province attribution.
4. Avoid double-counting amended/reversed ledger entries, retry jobs and multiple salary runs for the same authoritative obligation.
5. Test unsupported wage evaluation, empty datasets, unavailable sections and nullable metrics.
6. Verify company/entity isolation and section access for both authorized and restricted accounts. Cache keys must include scope and permission-dependent context.
7. Return only safe labels and amounts; no CNIC, bank identifiers, secret payloads or unnecessary employee PII in this aggregate response.
8. Confirm legacy summary consumers still work. No migration/seed requirement is assumed by this frontend proposal; the backend team determines deployment needs.
