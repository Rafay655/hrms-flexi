# Flexi HQ Employee Hierarchy — backend API proposal

Frontend route: `/flexi-hq/employee-hierarchy`  
Sidebar: Flexi HQ → Employee Hierarchy  
Status: dummy read-only preview with 18 sample employees; no employee API calls or changes to reporting assignments. These endpoints are proposed, not deployed.

## Purpose and scope

Show employees connected by their configured reporting-manager assignment. This is separate from `/flexi-hq/org-chart`, which shows company/division/department/designation structure. Resolve the current PeopleHub employee field mapping rather than hardcoding a profile field key. Every employee in the authorized scope should be discoverable, including employees without a manager.

Use the existing bearer client, `Accept: application/json`, and selected `X-Company-ID` UUID or supported numeric ID. Paths below are relative to `/api/v1`. Return `Cache-Control: private, no-store`. Determine the existing HR/company employee-read ability with the frontend developer before wiring access; no automatic role grants. Server authorization must cover company, employee nodes, edges, ancestor paths and counts. A caller's role or submitted employee UUID cannot widen access. Never include salary, CNIC, date of birth, personal contact details or arbitrary profile values.

## Proposed scalable endpoints

| Method | Path | Result |
| --- | --- | --- |
| GET | `/flexi-hq/employee-hierarchy?status=active&page=1&per_page=20` | Summary and paginated root employees (no reporting manager) |
| GET | `/flexi-hq/employee-hierarchy/{employee_uuid}/reports?status=active&page=1&per_page=20` | Paginated immediate reports only |
| GET | `/flexi-hq/employee-hierarchy/search?search=ali&status=active&page=1&per_page=20` | Matching employees and authorized ancestor paths |
| GET | `/flexi-hq/employee-hierarchy/{employee_uuid}` | Read-only node details and reporting path |

`page` positive integer; `per_page` 1–100 default 20. `status` defaults to active; supported values come from the response catalogue. Decide inactive visibility explicitly, with authorization, rather than silently excluding all history. Search is required on the search endpoint, max 200, literal case-insensitive name/code/designation/department matching. Treat `%` and `_` literally. Use stable resolved name then internal ID ordering. Public IDs must be employee UUIDs throughout; hide internal IDs.

Avoid one huge recursive response. Roots and each manager's children have independent pagination. Indicate remaining children and implement Load more; never report a partially loaded chart as complete. The dummy Expand all loads all local samples, but live Expand all must be bounded to loaded nodes or replaced by explicit staged loading. Do not fetch all pages of the employee directory in the browser. Keep selected labels independent of loaded pages.

## Root response example

```json
{
  "success": true,
  "message": "Employee hierarchy retrieved successfully.",
  "data": {
    "company": {"uuid":"company-uuid","name":"Example Company"},
    "generated_at":"2027-01-05T10:00:00+05:00",
    "timezone":"Asia/Karachi",
    "revision":"hierarchy-revision-token",
    "summary":{"employees":250,"managers":35,"roots":2,"unresolved_relationships":1},
    "filters":{"statuses":[{"value":"active","label":"Active"}]},
    "nodes":[
      {
        "uuid":"employee-uuid",
        "name":"Ayesha Malik",
        "employee_code":"EMP-001",
        "designation":{"id":12,"name":"Chief Executive Officer"},
        "department":{"id":1,"name":"Executive"},
        "branch":{"uuid":"branch-uuid","name":"Lahore Head Office"},
        "avatar_url":null,
        "employment_status":"active",
        "manager_uuid":null,
        "relationship_status":"root",
        "direct_reports_count":4,
        "total_reportees_count":249,
        "has_children":true,
        "capabilities":{"can_view_details":true,"can_expand":true}
      }
    ]
  },
  "meta":{"current_page":1,"last_page":1,"per_page":20,"total":2,"from":1,"to":1}
}
```

Numbers above are illustrative. Totals must describe the authorized filtered scope, not the currently loaded nodes. Optional counts that cannot be measured should be null with an explanation, never a fabricated zero. Empty roots remain a successful response with empty nodes and stable metadata. Out-of-range pages retain total and use null from/to.

## Immediate reports response

```json
{
  "success":true,
  "message":"Direct reports retrieved successfully.",
  "data":{
    "parent_uuid":"employee-uuid",
    "revision":"hierarchy-revision-token",
    "nodes":[
      {
        "uuid":"report-uuid","name":"Ali Khan","employee_code":"EMP-002",
        "designation":{"id":18,"name":"Engineering Lead"},
        "department":{"id":3,"name":"Technology"},
        "branch":{"uuid":"branch-uuid","name":"Lahore Head Office"},
        "avatar_url":null,"employment_status":"active","manager_uuid":"employee-uuid",
        "relationship_status":"resolved","direct_reports_count":5,
        "total_reportees_count":12,"has_children":true,
        "capabilities":{"can_view_details":true,"can_expand":true}
      }
    ]
  },
  "meta":{"current_page":1,"last_page":1,"per_page":20,"total":1,"from":1,"to":1}
}
```

Preserve node shape across all endpoints. `has_children` and counts must reflect accessible filtered children. No edge may reference an unauthorized employee. Filtering inactive employees must not falsely promote reports into CEO roots: return a safe unresolved/grouped relationship or a permitted intermediary placeholder, with explicit relationship status.

## Search and detail

Search envelope uses `data.items`, each containing `employee` (the same node shape) and `ancestor_uuids` ordered from root to immediate manager. Include only authorized paths; no foreign employee identifiers. Client expands/fetches these ancestors then scrolls to the result, even when the employee was not initially loaded. Search must cover the whole authorized scope, not loaded nodes. Detail returns `data.employee` and `data.ancestors` (node summaries). Recheck authorization on every call.

## Data integrity and safety

Resolve reporting manager via the configured PeopleHub field mapping. Support legacy values only through the verified backend resolver. Do not infer reporting lines from job title, department or grade. Emit true roots, and separately identify authorized orphan/unresolved relationships with a safe `relationship_status` and issue note. Detect self-manager relationships, cycles and managers outside the company. Break traversal safely, preserve employee discoverability, and never expose foreign manager identity. Duplicate/cyclic edges must not cause infinite recursion. Multiple roots and employees with no assignment must remain accessible. Do not silently omit records to make a tidy chart.

Use `revision` (opaque token) to detect hierarchy changes during incremental reads. On mismatch, refresh the affected tree and counts; do not append incompatible graph snapshots. Optional signed avatar URLs should follow existing protected-image conventions and never be logged. The screen is read-only: drag/pan must not update reporting assignments.

## Frontend integration

Replace local `employees` in `app/(system)/flexi-hq/employee-hierarchy/page.tsx` with a typed service. Key root/report/search/detail reads by signed-in user, selected company, filters and parent/employee UUID; include each branch's page independently. Forward AbortSignal, debounce search 350 ms and cancel obsolete reads. Clear old graph, details and search on company/account change. Use AppLoader, separate empty states and retryable errors; never restore dummy employees after failure.

Keep theme/font variables, expand/collapse, keyboard-accessible buttons, zoom bounds and read-only details. Persist expansion locally only if user/company-scoped and without sensitive employee data. Avoid treating a collapsed branch as missing data. Virtualize or bound rendering for large charts. Honor reduced motion for animated focus/scroll. Invalid parameters:422; missing/unauthorized employee:404; company/permission denial:403; session expiry:401 through shared handling. The sidebar entry is already added; frontend visibility and direct-route guards must use the finalized authorization contract during integration.

## Acceptance and performance

Verify multi-level and multi-root reporting, zero-report employees, an employee with no manager, missing/deleted manager, self-manager, cycles and a foreign manager. Test duplicate names, search outside the first page, literal search, root and child page two, independent branch Load more, inactive filtering, empty company, stale revision and foreign company denial. Check graph counts against the authoritative employee scope. Measure query count, response bytes and p95 on large companies; batch configurable profile/manager resolution and avoid N+1 node queries. Backend developer supplies route registration, tests and deployment instructions after implementation. No schema migration is assumed by this proposal.
