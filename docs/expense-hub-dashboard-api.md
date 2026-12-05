> Integration update — 5 December 2026: The frontend now calls the packaged backend endpoint described in the combined Flexi dashboards handoff. Preview fixtures have been removed from rendering. Shared month/scope/cancellation/error handling is implemented in `components/shared/module-dashboard.tsx` and `hooks/useModuleDashboard.ts`. Section availability and per-metric notes take precedence over the original example/definitions below. Live target-tenant deployment and authorized response verification are still required.

# Expense Hub dashboard — backend API handoff

Date: 5 December 2026  
Frontend route: `/expense-hub`  
Status: dummy UI only. The redesigned dashboard is not connected to live aggregates yet.

## Existing endpoint

Extend `expenseHubService.dashboard` in `services/expense-hub.ts` using the existing endpoint:

```http
GET /api/v1/expense-hub/dashboard?month=2026-12
Authorization: Bearer <session_token>
Accept: application/json
X-Company-ID: <selected_company_uuid_or_numeric_id>
```

The shared base already contains `/api/v1`. The optional month parameter and new sections below are proposed extensions, not confirmation of deployed backend support. Validate YYYY-MM and default to the company-local current month. Current-month totals are month to date through generated_at; historical months cover the full month. Approval, payment and receipt queues remain current snapshots independently of selected month.

Preserve the existing optional employee, operations and management blocks in `ExpenseDashboard` (`types/expense-hub.ts`) and their access rules. They contain personal pending claims/reimbursement/advances, operational queues and management spend. Do not silently change legacy metric definitions or broaden employee visibility while adding company sections.

## Scope and authorization

Apply existing Expense Hub authorization and company scope on the server. Return resolved `{type,label}` scope. Personal users must not receive other employees' claims or company spend. Apply approval, management and travel permissions per section. Return explicit unavailable notes when denied/unsupported; never fall back to wider scope. No new role grants are requested here.

All aggregates and lists must share a declared authorized population. If a personal and an operations section coexist, label the scope of each explicitly rather than mixing company amounts with personal claim counts. The example below represents company scope only.

## Response mapping and definitions

| Field inside data | UI / counting rule |
| --- | --- |
| generated_at, timezone, reporting_date | One ISO snapshot timestamp with offset, company IANA timezone and local YYYY-MM-DD date. |
| month, month_label, is_current_month | Resolved reporting month. |
| currency | PKR for the current UI. Convert through persisted authorized accounting FX rules or mark unsupported; do not sum mixed currencies. |
| scope | `{type,label}` for company/team/self scope. |
| kpi.claimed | Sum claim amounts first submitted in selected month, excluding unsubmitted drafts and avoiding duplicate submissions after return/resubmit. Requested amounts, not necessarily approved or paid. Document treatment of cancelled/rejected claims; suggested value retains the original submitted cohort while indicating current status separately. |
| kpi.reimbursed | Actual posted reimbursement payments in selected month, net of reversals/refunds according to backend accounting policy. Exclude approved-but-unpaid claims and payment-file generation. May include claims submitted in earlier months. |
| kpi.claims | Number of claims created in selected month, including drafts. Counts claims, not expense lines or attachments. This creation cohort intentionally differs from the submitted-amount window. |
| kpi.pending_approvals | Current submitted claims waiting for a decision in accessible approval queues, counted once per claim rather than per approver stage. |
| kpi.awaiting_payment | Current approved claims with an unpaid/partially unpaid balance. Count claims, not scheduled payments. State the policy for partial reimbursements. |
| kpi.receipt_issues | Distinct current claims with unresolved missing/flagged required receipts. Count affected claims once even with multiple receipt issues. Do not call ordinary optional missing attachments issues. |
| trend[] | Six consecutive months ending in selected month, `{month,label,claimed,reimbursed}`. Uses first-submission amount and posted-payment windows matching the cards. Current month partial; measured empty months return zero. |
| statuses[] | `{key,name,count}` current mutually exclusive status of selected-month created claims. Sum equals kpi.claims. Include all real backend states, not only the sample. |
| attention[] | `{key,label,count,note,href,available}` for approvals, payment, receipts, travel. First three match the corresponding KPI snapshots. Travel counts pending travel requests under its existing workflow, not claim count. |
| categories[] | `{key,name,amount}` submitted claim amounts allocated by expense-line category in the selected submission cohort. Multi-category claims must split line amounts once rather than duplicate full claim totals. Sum equals kpi.claimed under the same currency and amount basis. Include Other/Unclassified if needed. |
| travel[] | Up to five upcoming authorized travel requests starting in next 30 local dates, ordered due_on then stable ID. `{id,name,due_on,kind,note,href}`. Exclude cancelled/rejected travel. Keep pending approval distinct from confirmed approval; estimated budgets are not actual paid expenses. Prefer separate numeric estimated_budget and date range fields when implementing instead of embedding all facts in note. |
| configuration[] | `{label,value,href}` current active categories, policies, per-diem rate schedules, mileage rate schedules and company settings. Use persisted effective configuration; no calculation formulas are needed in this response. |
| claims[] | Up to ten newest accessible claims, ordered submitted timestamp descending with stable ID tie-breaker. `{id,reference,employee,code,category,amount,submitted_on,status}`. Amount is the current requested amount; include a readable Multiple categories label for multi-category claims instead of an arbitrary first category. Draft submitted_on can be null if drafts are intentionally included; otherwise limit this sample to submitted records. |
| availability | Per-section `{available,note}` keyed by kpi, trend, statuses, attention, categories, travel, configuration, claims. |
| metric_notes | Per-KPI explanation when only one metric is unavailable. |

Amounts must be server-calculated JSON numbers using decimal arithmetic and consistent rounding. Counts are integers. Preserve measured zero. Return null/dash for unavailable metrics, empty arrays for measured empty sections, and availability explanations for denied sections. Do not invent payments or receipt flags when their source is unavailable.

Claimed and reimbursed amounts use different event windows and are not a reconciliation formula. Their difference is **not** automatically the outstanding reimbursement balance. Reimbursement cards must never imply a transfer completed merely because a claim was approved.

## Example response extension

Merge these fields into existing data while preserving legacy blocks. Figures and records are illustrative.

```json
{
  "success": true,
  "message": "Expense Hub dashboard retrieved successfully.",
  "data": {
    "month": "2026-12",
    "month_label": "December 2026",
    "reporting_date": "2026-12-05",
    "currency": "PKR",
    "kpi": {
      "claimed": 1240000,
      "reimbursed": 780000,
      "claims": 48,
      "pending_approvals": 12,
      "awaiting_payment": 7,
      "receipt_issues": 5
    },
    "trend": [
      {
        "month": "2026-07",
        "label": "Jul",
        "claimed": 1850000,
        "reimbursed": 1620000
      },
      {
        "month": "2026-08",
        "label": "Aug",
        "claimed": 2120000,
        "reimbursed": 1780000
      },
      {
        "month": "2026-09",
        "label": "Sep",
        "claimed": 1940000,
        "reimbursed": 1820000
      },
      {
        "month": "2026-10",
        "label": "Oct",
        "claimed": 2350000,
        "reimbursed": 2100000
      },
      {
        "month": "2026-11",
        "label": "Nov",
        "claimed": 2180000,
        "reimbursed": 1960000
      },
      {
        "month": "2026-12",
        "label": "Dec",
        "claimed": 1240000,
        "reimbursed": 780000
      }
    ],
    "statuses": [
      {
        "key": "paid",
        "name": "Paid",
        "count": 24
      },
      {
        "key": "pending",
        "name": "Pending approval",
        "count": 12
      },
      {
        "key": "approved",
        "name": "Awaiting payment",
        "count": 7
      },
      {
        "key": "rejected",
        "name": "Rejected",
        "count": 3
      },
      {
        "key": "draft",
        "name": "Draft",
        "count": 2
      }
    ],
    "attention": [
      {
        "key": "approvals",
        "label": "Claims to approve",
        "count": 12,
        "note": "Submitted claims awaiting an approval decision.",
        "href": "/expense-hub/approvals"
      },
      {
        "key": "payment",
        "label": "Awaiting reimbursement",
        "count": 7,
        "note": "Approved claims not yet recorded as paid.",
        "href": "/expense-hub/claims"
      },
      {
        "key": "receipts",
        "label": "Receipt issues",
        "count": 5,
        "note": "Missing or flagged supporting receipts to review.",
        "href": "/expense-hub/receipts"
      },
      {
        "key": "travel",
        "label": "Travel requests to review",
        "count": 4,
        "note": "Travel requests awaiting an approval decision.",
        "href": "/expense-hub/travel"
      }
    ],
    "categories": [
      {
        "key": "travel",
        "name": "Travel & transport",
        "amount": 520000
      },
      {
        "key": "accommodation",
        "name": "Accommodation",
        "amount": 360000
      },
      {
        "key": "meals",
        "name": "Meals",
        "amount": 210000
      },
      {
        "key": "office",
        "name": "Office expenses",
        "amount": 150000
      }
    ],
    "configuration": [
      {
        "label": "Active categories",
        "value": "8",
        "href": "/expense-hub/categories"
      },
      {
        "label": "Active expense policies",
        "value": "4",
        "href": "/expense-hub/policies"
      },
      {
        "label": "Per-diem rate schedules",
        "value": "3 active",
        "href": "/expense-hub/per-diem-rates"
      },
      {
        "label": "Mileage rate schedules",
        "value": "2 active",
        "href": "/expense-hub/mileage-rates"
      },
      {
        "label": "Expense configuration",
        "value": "Company settings",
        "href": "/expense-hub/settings"
      }
    ],
    "travel": [
      {
        "id": "t1",
        "name": "Client visit \u00b7 Karachi",
        "due_on": "2026-12-09",
        "kind": "Approved travel",
        "note": "Ayesha Khan \u00b7 9\u201311 December \u00b7 PKR 85,000 estimated budget.",
        "href": "/expense-hub/travel"
      },
      {
        "id": "t2",
        "name": "Branch operations review \u00b7 Islamabad",
        "due_on": "2026-12-14",
        "kind": "Pending approval",
        "note": "Hassan Ali \u00b7 14\u201315 December \u00b7 PKR 48,000 estimated budget.",
        "href": "/expense-hub/travel"
      }
    ],
    "claims": [
      {
        "id": "c1",
        "reference": "EXP-2026-0248",
        "employee": "Ayesha Khan",
        "code": "FLEXI-IT-0012",
        "category": "Travel & transport",
        "amount": 42000,
        "submitted_on": "2026-12-05",
        "status": "Pending"
      },
      {
        "id": "c2",
        "reference": "EXP-2026-0247",
        "employee": "Hassan Ali",
        "code": "FLEXI-IT-0018",
        "category": "Accommodation",
        "amount": 68000,
        "submitted_on": "2026-12-04",
        "status": "Approved"
      },
      {
        "id": "c3",
        "reference": "EXP-2026-0246",
        "employee": "Sara Ahmed",
        "code": "FLEXI-IT-0021",
        "category": "Meals",
        "amount": 12500,
        "submitted_on": "2026-12-03",
        "status": "Paid"
      },
      {
        "id": "c4",
        "reference": "EXP-2026-0245",
        "employee": "Usman Raza",
        "code": "FLEXI-IT-0026",
        "category": "Office expenses",
        "amount": 18000,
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
      "statuses": {
        "available": true,
        "note": null
      },
      "attention": {
        "available": true,
        "note": null
      },
      "categories": {
        "available": true,
        "note": null
      },
      "travel": {
        "available": true,
        "note": null
      },
      "configuration": {
        "available": true,
        "note": null
      },
      "claims": {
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

- `app/(system)/expense-hub/page.tsx`: dynamic shell with shared AppLoader.
- `app/(system)/expense-hub/components/expense-dashboard.tsx`: six aligned KPI cards, amount trend, claim status, review queues, category amounts, upcoming travel, configuration and shared claim table.
- `app/(system)/expense-hub/components/dashboard-preview.ts`: isolated fixtures; remove from live rendering when connected.
- `services/expense-hub.ts`: extend the existing dashboard method with month and AbortSignal.
- `types/expense-hub.ts`: extend ExpenseDashboard, retaining employee/operations/management compatibility.

Use the shared authenticated client and query keys including signed-in user, selected company and month. Pass AbortSignal and clear previous-scope data immediately during company changes. No sensitive claim data should be persisted in browser storage.

Use shared session expiry for 401, permission/company state for 403, invalid month/company guidance for 422, and retry for temporary failures. Never fall back to dummy amounts after an error. Render the actual response scope and month. The current preview fixes December 2026; add a real month selector on API integration.

Honor section availability before rendering rows or restricted monetary values. Guard missing blocks during deployment. Format date-only values without browser timezone shifts and ISO timestamps in the company timezone. Null submitted dates display a dash. Show known statuses with appropriate badges and unknown states neutrally. Do not equate Approved with Paid.

Search and status filters apply only to the returned recent claim sample. Full search, pagination and inspection stay in Claims; no fake pagination, approve, reject or payment action is needed on the dashboard.

Map stable keys to existing internal destinations: `/expense-hub/claims`, `/expense-hub/approvals`, `/expense-hub/travel`, `/expense-hub/receipts`, `/expense-hub/reports`, `/expense-hub/categories`, `/expense-hub/policies`, `/expense-hub/per-diem-rates`, `/expense-hub/mileage-rates`, `/expense-hub/settings`. Navigation does not replace server authorization.

Do not include receipt file bodies, bank details, card numbers, private travel documents or unnecessary employee personal information in this snapshot. Per-diem, mileage, policy and currency rules remain backend responsibilities.

## Verification

1. Status counts sum to 48 preview claims; latest trend claimed/reimbursed matches cards: PKR 1,240,000 / 780,000.
2. Category amounts sum to claimed amount. Verify multi-category claims, line adjustments, taxes and FX rounding without duplicate joins.
3. Verify first submission versus creation windows, resubmissions, returns, cancellations, rejections and partial reimbursement policy.
4. Confirm actual posted payments and reversals determine reimbursed, not approval timestamps, bank files or scheduled transfers.
5. Receipt issues count affected claims, not attachments; review queues count each claim once even with multiple approvers.
6. Test company/team/self visibility, management sections, travel access and permission-sensitive cache keys.
7. Test empty data, measured zero, unavailable/null values, historical months and company-local midnight boundaries.
8. Confirm recent sample ordering and neutral unknown statuses; preserve existing employee/operations/management consumers.

No migration or seeding requirement is assumed by this UI proposal. The backend team should provide deployment steps with the implemented response contract.
