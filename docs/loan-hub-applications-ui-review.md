# Loan Hub Applications — UI review and gaps

Scope: `/loan-hub/applications`. Listing and read-only quick view updated; the separate creation and detail pages have been inspected but not redesigned in this change.

## Updated

- Shared listing shell, Poppins/global theme tokens, underline tabs, fixed table height, Sr., searchable filter popover, three-dot actions and shared AppLoader.
- Clear loading, empty, 403 and retry states. Errors are no longer rendered as an empty dataset.
- All application states include `revision_requested`. Pending-queue status choices are limited to L1/L2 and are explicitly current-page filters.
- Server page requests now preserve pagination metadata when supplied. Supports flat `data` + `meta`, nested resource collections and Laravel paginator objects. Existing array-returning service methods remain available to other callers.
- Requests and caches include the signed-in user/company scope; obsolete reads accept cancellation. Old-company rows and open quick views are discarded when scope changes.
- Search and sorting are explicitly current-page operations. Application status and created-date filters use existing list parameters. Filters and tab changes return to page 1.
- Quick view displays amounts without turning missing values into zero, preserves zero, includes purpose/revision/rejection context and notes workflow ownership when returned.

## Evidence and verification limits

Frontend findings come from this working checkout. Backend observations below come from the previously fetched repository snapshot at `68aea09f86a53ff9184b98ba9cc749669167ca7a`, not a newly authenticated production API call. Verify the deployed response before treating those backend limitations as confirmed production behavior. No backend, database, live role grants or loan decisions were changed.

## Remaining gaps

### 1. Pagination contract and page-size support — backend follow-up

The reviewed `LoanApplicationController::index()` and `LoanApprovalController::pending()` both use fixed `paginate(25)`. The resource collection is nested inside `ApiResponse::success()` without explicitly passing pagination metadata. The original frontend discarded any metadata and repaginated the returned array, which could hide all later server pages.

The new listing requests server pages and retains metadata where available. With no metadata it uses the existing 25-row contract and previous/next navigation; a full page is only a hint that another page may exist. It never presents a fabricated total. Page size is displayed but disabled until the API supports changing it reliably.

Recommended response:

```json
{
  "success": true,
  "message": "Applications fetched successfully.",
  "data": [],
  "meta": {"current_page": 1, "last_page": 4, "per_page": 25, "total": 93}
}
```

Validate `page` and `per_page` (e.g. 1–100), return real metadata consistently on both endpoints, and use a deterministic tie-breaker. Once deployed, enable the page-size selector and pass `per_page`.

### 2. Global search and filter parity — backend follow-up

The reviewed list supports `status`, `employee_id`, `loan_type_id`, `from` and `to`, but no full-list search. The approval queue does not process equivalent filters. Search and sorting therefore stay local to the returned page; pending status filtering is local too. This limitation is stated in the UI.

Add validated company-scoped literal search for application number/employee code and authorized employee display name, plus documented sorting and filter support for both queues. Date boundaries/timezone semantics and invalid/reversed-date validation should be documented and tested. Do not implement global search by downloading every page.

### 3. Employee display names — response follow-up

The reviewed `LoanApplicationResource` returns employee id/UUID/code only. The UI uses a name if the deployed response supplies it, otherwise code; it does not manufacture names or make a People Hub lookup per row. Return an authorized display name when permitted for a cleaner employee column.

### 4. Detail errors and action capabilities — adjacent frontend follow-up

`applications/[uuid]/page.tsx` checks `isLoading || !app` without an error branch, so a failed detail request can look like indefinite loading. It offers decisions mainly by status, not returned per-record abilities/ownership/current decision level. The list deliberately adds no approve/delete mutation shortcuts.

Return capabilities such as `can_view`, `can_edit`, `can_submit`, `can_cancel` and decision/workflow ownership where applicable. Keep approval level, self-approval restrictions, company boundary and current workflow ownership authoritative on the server. Add an explicit retry/403/404 state and permission-aware controls to the detail page.

### 5. Legacy queue versus workflow inbox — workflow follow-up

The reviewed pending endpoint is a legacy L1/L2 queue. Applications owned by `approval_owner=system_flex` can use a separate workflow path; the legacy decision service rejects workflow-owned decisions. The previous DTO omitted `approval_owner`; it is now retained for display. The UI calls the tab My approvals but explains that it is not necessarily the unified workflow inbox.

Prefer a unified server-approved work queue, or return an authorized `decision_href`/owner/task reference so users reach the correct place. Do not guess a task URL or submit decisions through the wrong API.

### 6. Create-then-submit retry can create a second draft — adjacent form follow-up

`_components/ApplyForm.tsx` creates a draft and then submits it inside one mutation. If creation succeeds and submission fails, retry repeats creation. Keep the created UUID and retry submission of that same draft, or provide an idempotent server create-and-submit operation. Show separate draft-created/submission-failed feedback and invalidate relevant list queries.

### 7. Remaining UI flow work

New application and full detail still use the older Loan Hub form/detail styling and toast feedback. Review those routes next for shared modals or a deliberate multi-step form, inline errors, duplicate-submit prevention, draft recovery, scope isolation and consistent confirmation dialogs. No application delete endpoint is connected, so the listing intentionally offers only Quick view and Open application.

### 8. Team-only access scope — backend verification

In the reviewed snapshot, `LoanApplicationPolicy::viewAny()` accepts `loanhub.loan.view-team`, while `LoanApplicationController::index()` applies company filtering but no explicit direct-report/team constraint. Confirm the intended meaning and actual deployed behavior with a team-only account before treating it as a team-limited list. A frontend filter cannot secure this boundary; the API must apply the correct employee scope. This is a snapshot-based concern, not a claim that a live tenant has been exposed.

## Checks

15 focused parser/service/interaction tests pass and cover metadata retention, abort propagation, supported filters, null/zero money, malformed dates, current-page search and numeric sorting. Production endpoint/role testing and a live browser visual check are still required.

## Related update: `/loan-hub/active`

The loan register now uses the same shared listing, filter popover, modal, scoped queries and cancellation as Applications. Status options include Disbursed and Cancelled; status/category filters use the existing list parameters. Money retains two decimals. Installment completion uses `emis_paid / total_emis` and explicitly is not a percentage of money recovered. No destructive account actions were added to the listing.

The reviewed `LoanController::index()` also uses fixed `paginate(25)` and a resource collection inside the success envelope. Pagination metadata is preserved where returned; otherwise navigation uses the same documented fixed-size fallback. Global search, server sorting, configurable page size, employee names and authoritative capabilities remain backend follow-ups. Existing `getLoans()` array consumers remain compatible.
