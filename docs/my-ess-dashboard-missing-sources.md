# My ESS — Remaining Dashboard Sources

Updated: 14 December 2026. Existing endpoint: `GET /api/v1/people-hub/ess/dashboard`.

## Why the widgets are unavailable

The supplied live response explicitly returns attention:[], attention_count:null, money:null, assets_tickets:null, with availability false for needs_attention, money_compliance and assets_tickets. This is a backend source limitation, not a missing request or a frontend permission failure.

The frontend now renders these three snapshot sections. It honors availability flags and preserves null versus measured zero. It does not call administrative module listings, invent financial counts or infer personal action items from requests waiting on other people. Coming Up and Ask Flexi remain outside this update.

## Backend response required

Populate the following fields on the existing response, keeping other connected sections. This example shows the affected fields only and uses illustrative data; it is not a deployed response.

```json
{
  "success": true,
  "message": "Your workspace retrieved successfully.",
  "data": {
    "attention_count": 1,
    "attention": [
      {
        "id": "document:request-uuid",
        "kind": "document_signature",
        "title": "Employment contract",
        "note": "Signature required",
        "due_at": "2026-12-20T23:59:59+05:00",
        "action_label": "Review and sign",
        "href": "/document-ms/pending-signatures",
        "can_act": true
      }
    ],
    "money": {
      "expenses": {
        "pending_count": 2,
        "pending_amount": "18500.00",
        "currency": "PKR",
        "href": null
      },
      "loan": {
        "active_count": 1,
        "outstanding_amount": "91663.00",
        "next_installment_amount": "8333.00",
        "next_due_date": "2026-12-25",
        "currency": "PKR",
        "href": "/loan-hub/my-loans"
      },
      "statutory": {
        "period_label": "Tax year to date",
        "income_tax_amount": "67250.00",
        "currency": "PKR",
        "note": "Based on posted payroll records",
        "href": null
      }
    },
    "assets_tickets": {
      "assigned_assets_count": 4,
      "pending_acknowledgments_count": 1,
      "open_tickets_count": 2,
      "assets_href": null,
      "tickets_href": null,
      "latest_ticket": {
        "uuid": "ticket-uuid",
        "reference": "IT-4821",
        "subject": "Laptop performance",
        "status_label": "In progress",
        "href": null
      }
    },
    "availability": {
      "needs_attention": {
        "available": true,
        "reason": null
      },
      "money_compliance": {
        "available": true,
        "reason": null
      },
      "assets_tickets": {
        "available": true,
        "reason": null
      },
      "ask_flexi": {
        "available": false,
        "reason": "Assistant service is not connected."
      },
      "upcoming": {
        "available": false,
        "reason": "Not included in this update."
      }
    }
  }
}
```

## Sources and calculation rules

- Action centre: employee-owned actions the current user can actually perform, such as pending DMS signatures. A pending leave/loan request waiting on another approver is not a user action. Scope signatories and documents through the existing backend policy; can_act and href require verified destination access. attention_count is the complete action total, independent of a limited preview array. If the source is connected with no actions, return count:0, attention:[] and available:true.
- Expenses: own unreimbursed approved amounts under the existing reimbursement rules. Backend must document the exact included statuses; do not sum a single paginated preview or double count paid/rejected/cancelled claims. pending_count/pending_amount are employee totals, not company totals.
- Loans: own active loans, outstanding balance and next actual scheduled installment/date from the existing Loan Hub calculation. No browser EMI calculation or inference from total outstanding. Return next installment/date as null when there is no scheduled next repayment.
- Statutory: own posted payroll tax for the labeled period. If that source cannot be measured, return statutory:null instead of a fabricated zero. Do not expose CNIC or bank identifiers.
- Assets: current employee assignments and outstanding acknowledgments using AMS ownership/return/disposal state. Software seats should not be silently mixed into the physical asset count unless the backend documents that policy.
- Tickets: own open FlexiDesk tickets with a small latest-ticket preview. Preserve employee-safe visibility and exclude private/internal comments. Counts must reflect all matching records, not one page.
- Each money subsection can be null independently. Exclude a denied/unavailable subsection instead of returning company-wide values. Aggregate widget availability should be true when at least one authorized source is connected, with missing parts represented as null.
- Optional links must be verified employee destinations, never admin-only list routes. A null href produces no link. The DMS frontend prefix is now /document-ms; backend DMS API paths stay /dms.
- Currency must be the actual currency or null; the frontend must not assume PKR for an unlabelled metric. Zero is measured zero, null is unavailable. Amounts use decimal strings.

Use the existing bearer/company scope, no owner selectors. Preserve private/no-store and deny foreign companies. Keep Coming Up and Ask Flexi unavailable. This frontend repository contains no Laravel controller to change or deploy; these backend source additions must be implemented in the API service.

## Verification

Test empty and populated sources, partial financial availability, zero/null metrics, ownership/permission isolation, expired or revoked document actions, returned assets, ticket closed states and source failures. Set available:true only after connecting the actual source. No fake placeholder numbers should be sent merely to remove the unavailable message.
