# LeaveEase — All Balances integration

Frontend: `/leave-ease/my-balance` → **All Balances**.

The employee-level listing and breakdown now use the shared authenticated client, including bearer session and selected `X-Company-ID`. My Balances and existing opening/adjustment endpoints remain in use. No sample balances remain in the live All Balances path.

## Requests

Paths are relative to the shared `/api/v1` base.

- `GET /leave-ease/balances/employee-summary?year=2026&page=1&per_page=20&search=ali&lock_status=mixed`
- `GET /leave-ease/employees/{employee_uuid}/balances/summary?year=2026`

Year is required (2000–2100). Listing supports page, per_page (maximum 100), literal name/code/department search, exact employee_uuid and lock_status (`locked`, `unlocked`, `mixed`). The UI debounces search by 350 ms, resets pagination on filters, and fetches one server page. Query keys include user, company, year and filters; reads forward AbortSignal. Scope changes clear the selected breakdown.

## Response contract

Listing: `{success, message, data: EmployeeSummary[], meta}`. Meta contains current_page, last_page, per_page, total, from, to, year and unit. Total counts matching initialized employees, including on an empty page past the end. Empty from/to are null.

EmployeeSummary contains:

- employee: uuid, employee_code, name, nullable department
- year, unit, leave_type_count
- totals: opening_balance, earned_balance, carried_forward, total_entitlement, used_balance, encashed_balance, available_balance, pending_deduction, projected_balance
- lock_status, locked_leave_type_count, unlocked_leave_type_count
- totals_complete, coverage (day_leave_type_count, excluded_leave_type_count), capabilities

Detail returns `{success, message, data: EmployeeSummary & {balances: [...]}}`. Each balance contains uuid, leave_type (uuid/name/code), unit, locked, can_adjust and the nine metric keys above. The UI checks that the returned employee UUID and year match the request.

Metrics are two-decimal strings or null. Zero renders as `0.00`, recorded negatives remain negative and null renders as a dash. Totals are authoritative server results; the frontend does not sum a visible page or recalculate projected availability. Projected totals sum the engine’s per-type floored-at-zero results.

Day totals exclude minute-based and unknown-unit types. Incomplete totals display a warning and coverage counts. Every returned type remains visible in the breakdown with its actual unit and nullable metrics. An authorized employee without initialized balances returns an empty breakdown with unknown totals and is omitted from the listing.

## Adjustments and errors

Only individual types with `can_adjust: true` expose Adjust balance. The existing `POST /leave-ease/balances/adjust` receives employee_id (employee UUID), leave_type_id (type UUID), year, signed adjustment and the required 10–500 character audit reason. Duplicate writes are disabled. Success invalidates both grouped summaries and detail queries. Collective totals cannot be adjusted.

AppLoader and shared inline API errors/retry states are used. Backend 401/403/404/422 handling remains with the shared client/error renderer. Backend enforces view/adjust authorization and tenant isolation; both GET endpoints should return private, no-store.

## Verification status

Local TypeScript, lint and regression tests cover page wiring, deferred breakdown loading, capability restrictions, server pagination, cancellation forwarding and mismatched detail responses. Authenticated production requests, tenant isolation, mixed locks, page two and list/detail parity still require verification after backend deployment. No backend deployment was performed from this workspace.
