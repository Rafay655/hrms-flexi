# LeaveEase Encashment — My Requests and Team Requests

Frontend route: `/leave-ease/encashment`

Status: frontend aligned to the confirmed backend scope handoff. Production deployment and authenticated verification remain unconfirmed. Existing unscoped callers remain supported by the frontend service.

## List endpoint

Use the shared bearer client, `Accept: application/json` and selected `X-Company-ID`. Paths below are relative to the base ending in `/api/v1`.

```http
GET /leave-ease/encashment?scope=mine&page=1&per_page=20
GET /leave-ease/encashment?scope=team&page=1&per_page=20
```

- `mine`: linked employee’s records by employee ownership, including records HR created on their behalf. Resolve the employee from the session, never from a client-selected employee filter.
- `team`: authorized reportees in the same company. Exclude the caller’s own requests. An authorized company-wide reader may see all other company employees only if that is explicitly granted by backend policy.
- Apply scope and company restrictions before search, filtering, count and pagination. Team read access is not approval or delegated-creation permission.
- Echo exact requested scope in `meta.scope`. The frontend rejects missing/mismatched scope metadata and does not fall back to an unscoped list. This prevents an older backend ignoring scope from being presented as My Requests.
- Keep the no-scope behavior for existing clients, with existing access checks. Explicit scoped calls must follow the contract here.

## Filters and pagination

Keep supported filters: status (`pending`, `approved`, `rejected`, `paid`), leave_type_id, year, payroll_included (0/1), sort_by and sort_dir. Team additionally supports employee_id within its authorized scope. In mine scope reject owner-changing employee_id filters rather than widening access. The frontend omits employee_id on personal reads.

Add server-side `search` (maximum 200 characters), literal case-insensitive substring across employee name/code, leave type name/code, year and status. Escape literal percent and underscore. Search must change the returned rows and matching total. Scoped frontend calls fetch one page only and never download the complete dataset for local search.

page is a positive integer; per_page defaults to 20 and accepts 1–100. sort_by retains created_at, year, days_encashed, amount and status. sort_dir accepts asc/desc. Add internal ID as a deterministic tie-breaker. Malformed filters return 422. A past-end page preserves its matching total. Empty from/to are null.

## Example response — HTTP 200

Illustrative values; preserve the existing row shape. Flat data and top-level meta are preferred; the adapter also accepts the existing nested resource collection with data.meta.

```json
{
  "success": true,
  "message": "Encashment requests retrieved successfully.",
  "data": [
    {
      "uuid": "877f0a7c-001a-4000-a000-000000000010",
      "employee": {
        "id": "877f0a7c-001a-4000-a000-000000000001",
        "name": "Ali Khan",
        "employee_code": "EMP-001"
      },
      "leave_type": {
        "id": "877f0a7c-001a-4000-a000-000000000020",
        "name": "Annual leave",
        "code": "AL"
      },
      "year": 2026,
      "days_encashed": 2,
      "rate_per_day": 3500,
      "amount": 7000,
      "status": "pending",
      "approved_by": null,
      "approved_at": null,
      "payroll_included": false,
      "rejection_reason": null,
      "created_at": "2026-12-14T10:30:00+05:00"
    }
  ],
  "meta": {
    "scope": "team",
    "current_page": 1,
    "last_page": 1,
    "per_page": 20,
    "total": 1,
    "from": 1,
    "to": 1
  }
}
```

Empty authorized team is HTTP 200 with data: [], total: 0, last_page: 1 and scope: team. A caller without team read authorization gets 403. Return private, no-store for personal data. Null financial values remain unknown and zero remains a numeric result. Do not expose broader payroll data in team rows.

## Confirmed read authorization

`encashment.view` grants company-wide team reads, excluding the caller’s employee records. Without it, a manager with same-company direct reportees can read those reportees only. A caller with neither authorization gets 403. Team employee_id UUID filters narrow the authorized scope and return an empty collection outside it. No new role grants or proposed view-team/view-all permissions are required.

Mine resolves the linked employee from the session, includes HR-created owned records and rejects employee_id. Missing employee linkage follows existing LeaveEase 404. Existing unscoped reads require encashment.view and retain default per_page=15. Scoped reads default to page=1/per_page=20.

The frontend presents both tabs and renders backend denial through the shared error state. Create and decide permissions remain separate. Legacy decision controls are limited to pending Team records and their existing permissions. When approval_owner identifies system_flex, legacy actions are suppressed and details direct the operator to the assigned workflow task. The supplied row contract does not specify task IDs or a task URL; no new task endpoint or automatic decision fallback is invented. Confirm owner metadata is returned for those records before release. A 409 refreshes lists and blocks another decision in the stale dialog until it is closed and reopened.

## Existing writes — retained

```http
POST /leave-ease/encashment
Content-Type: application/json
```

```json
{
  "employee_id": "877f0a7c-001a-4000-a000-000000000001",
  "leave_type_id": "877f0a7c-001a-4000-a000-000000000020",
  "year": 2026,
  "days_encashed": 2,
  "rate_per_day": null
}
```

The existing create modal and employee picker are retained; this change does not introduce a new self/delegated creation contract. Backend must enforce which employee the actor may create for. A company-wide employee picker is not authorization. If self-service creation or a separate delegated-creation permission is desired, provide that contract before changing this flow. Never trust a submitted amount, approval status or payroll inclusion; backend calculates/validates them. Preserve explicit zero rate and distinguish it from omitted/null server-derived rate.

Existing decision endpoints remain:

```http
POST /leave-ease/encashment/{uuid}/approve
{}
POST /leave-ease/encashment/{uuid}/reject
{"rejection_reason":"Not eligible under the current leave policy."}
```

Rejection reason follows the existing 5–500 character validation. Do not add a parallel decision path for SystemFlex-owned records; retain the established owner/task contract if applicable.

## Frontend behavior

- My Requests sends scope=mine; Team Requests sends scope=team. The legacy `?view=approvals` URL opens Team Requests with pending status; `?scope=team` also opens Team.
- Switching tabs resets page, search, employee and status and closes create/detail/decision dialogs. Other selected filters and page size remain available.
- Debounce search 350 ms and reset page on filters. Scope, filters, user and company are part of query keys. Forward AbortSignal and do not reuse the previous tab/company result as placeholder data.
- Employee list filter is available only on Team Requests. Both tabs use the same listing/table/pagination UI.
- Existing create/decision success invalidates encashments, leave dashboard and balance/ledger reads.
- 401 uses shared session handling; 403 denied scope; 404 unavailable record/linked employee according to existing LeaveEase convention; 422 field errors; 409 stale workflow/state must be refreshed and not automatically retried.

## Acceptance checks

1. Own records appear only under mine, including delegated creations. A Team filter cannot turn mine into another employee’s list.
2. Manager sees only authorized reportees; unrelated/foreign employee selection cannot expose records. Company-wide visibility requires explicit policy.
3. Scope echoed for populated, empty, filtered and past-end responses. Frontend refuses an older response without scope.
4. Search and page-two totals stay scoped; literal % and _ work; ordering is stable.
5. Switching tabs/company does not retain prior rows or stale dialogs.
6. Permission-only team readers cannot create or approve. Self-approval and invalid workflow decisions are denied.
7. Existing create/rejection validation, zero rate, paid rows and no-scope clients continue to work.

No backend deployment or role-grant changes were performed. Backend developer should supply redacted authenticated mine/team responses before production verification.

## Confirmed backend semantics

Scoped list responses use top-level meta.scope, pagination bounds and employee_code. Financial values are numbers or null. Search uses configurable employee profile names plus code, type name/code, year and status; percent/underscore are literal. Sort uses the requested field and internal ID ties. Both empty and past-end pages preserve filtered totals with null from/to. Responses are private, no-store. Existing create requires encashment.create and a target employee in the selected company; existing decision permission, ownership, workflow and separation-of-duty checks remain authoritative. No new write routes or grants are needed.
