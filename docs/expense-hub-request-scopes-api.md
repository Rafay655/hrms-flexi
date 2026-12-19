# Expense Hub request scopes and delegated creation

## Web routes

- /expense-hub/claims
- /expense-hub/travel

Both pages have **New request** and **Team** views. New request shows the employee's own records and opens the create modal from the toolbar. Team shows authorized employee records. Frontend controls use the signed-in session permissions. The server must enforce each permission independently.

Use the existing bearer authentication, Accept: application/json and X-Company-ID. Resolve company membership and the linked employee from the session.

## Permissions

| Key | Expected access |
| --- | --- |
| expense.claim | Create a claim for the linked employee |
| travel.request | Create a travel request for the linked employee |
| expense.claim-on-behalf | Create a claim or travel request for an explicitly selected employee in the authenticated company. Keep the existing key and apply it to Travel as well. |
| expense.view-team | Read requests owned by direct reports within the company |
| expense.view-all | Read company-wide records under the Team view |
| expense.approve | Decide requests assigned to the approver through the existing approval workflow |

The delegated picker uses GET /api/v1/expense-hub/eligible-employees with search, page and per_page. It requires expense.claim-on-behalf and returns active employees in the authenticated company. Use the flat data array with top-level pagination meta. Each row provides uuid, name and employee_code.

## List requests

| Method and API path | Parameters |
| --- | --- |
| GET /api/v1/expense-hub/ess/my-claims | Existing self-only claim list. Support page, per_page, search, status and claim_type. Preserve its existing response. |
| GET /api/v1/expense-hub/claims | Add scope=team with page, per_page, search, status and claim_type. Preserve legacy behavior when scope is omitted. |
| GET /api/v1/expense-hub/travel-requests | Add scope=mine and scope=team with page, per_page, search, status and trip_type. Preserve legacy behavior when scope is omitted. |

Apply scope before filtering or counting. A team viewer without company-wide access sees direct reports only. A team viewer with no eligible reports receives an empty list. Return 403 when the requested scope is unauthorized and 422 for an invalid scope. Apply the same company and ownership rules on detail and mutation endpoints. Team viewing alone grants read access.

Keep the existing flat list envelope. The two explicitly scoped endpoints must echo the applied scope in top-level meta.scope, including on empty results. The frontend checks this for scoped calls to avoid rendering results from a backend that ignores the scope parameter. Keep existing row objects and include the employee display name and code where available.

```json
{
  "success": true,
  "message": "Requests retrieved.",
  "data": [],
  "meta": {
    "scope": "team",
    "current_page": 1,
    "per_page": 20,
    "last_page": 1,
    "total": 0,
    "from": null,
    "to": null
  }
}
```

## Create requests

Continue using POST /api/v1/expense-hub/claims and POST /api/v1/expense-hub/travel-requests. When employee_id is omitted, resolve the signed-in linked employee. When it is supplied, the browser sends the employee UUID as a string. Resolve it within the authenticated company and require expense.claim-on-behalf when it targets another employee. Maintain numeric-ID support for existing callers if already accepted. Reject unauthorized or out-of-company targets and prevent owner changes on updates. Record the signed-in actor separately from the employee receiving the request.

Claim example for self service:

```json
{
  "title": "Client visit",
  "claim_type": "regular",
  "line_items": [
    {
      "category_id": "<category_uuid>",
      "line_type": "expense",
      "expense_date": "2026-12-14",
      "amount_claimed": 5000,
      "payment_method": "cash"
    }
  ]
}
```

Travel example on behalf of an employee:

```json
{
  "employee_id": "<employee_uuid>",
  "trip_type": "domestic",
  "destination_country": "Pakistan",
  "destination_city": "Lahore",
  "purpose": "Client meeting",
  "start_date": "2026-12-14",
  "end_date": "2026-12-15"
}
```

Return the existing success/message/data envelope with the created draft under data. Keep submission, approval, finance verification and reimbursement endpoints. Claim approval actions in Team use the existing pending approval queue. Support standard 403, 422 and the existing linked-employee error contract.

## Verification

- Verify self creation without an employee ID and delegated creation with a UUID on both endpoints.
- Verify a self-service account cannot submit a different employee's UUID or read Team.
- Verify direct-report scope, company-wide scope, empty pages, search totals and page two.
- Verify a foreign-company employee and a forged company header cannot expose or create requests.
- Verify access to claim approval follows the existing approver assignment and decision rules.
