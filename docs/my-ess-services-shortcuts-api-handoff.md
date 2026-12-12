# My ESS — Employee services and personal shortcuts

Date: 11 December 2026  
Frontend: `/my-ess`  
Status: Backend handoff received; frontend connected. Live authenticated staging verification is pending.

## Product behaviour

- **Employee services** is the standard module directory, managed by the system/company, not individual employees.
- **Quick shortcuts** is the employee's own custom link list. Employees supply a name, app path or external HTTP/HTTPS URL, and an icon. They can edit/remove links and save the list. Empty is valid. Links are independent of the standard module catalogue.
- Keep both widget IDs unchanged: `your_services` and `quick_actions`. Widget position/size/visibility remains owned by the existing dashboard layout API; shortcuts have separate persistence and versioning.
- Frontend now loads shortcuts from GET and saves the complete list through PUT. Browser preferences are no longer read or written, and are not silently imported.

## Authentication and scope

Base URL: `{{base_url}}` already includes `/api/v1`.

```http
Authorization: Bearer {{authToken}}
Accept: application/json
Content-Type: application/json
X-Company-ID: {{selected_company_uuid}}
```

Reuse existing ESS access rules and resolve the user, employee and company server-side. Never accept employee/user/company IDs in a write body. Service visibility must respect enabled company modules and the user's existing effective access. Showing a link does not grant access to its destination. Return `Cache-Control: private, no-store`.

## 1. Service catalogue

`GET /people-hub/ess/dashboard/services`

```json
{
  "success": true,
  "message": "Employee services retrieved.",
  "data": {
    "catalogue_version": 1,
    "items": [
      {"id":"profile","label":"My profile","module":"People Hub","href":"/people-hub/ess-profile","icon":"user","available":true,"reason":null},
      {"id":"leave","label":"Leave","module":"Leave Ease","href":"/leave-ease/my-requests","icon":"calendar","available":true,"reason":null},
      {"id":"attendance","label":"Attendance","module":"TimeSync","href":"/time-sync/punch-attendance","icon":"clock","available":true,"reason":null},
      {"id":"schedule","label":"My schedule","module":"TimeSync","href":"/time-sync/my-schedule","icon":"calendar-clock","available":true,"reason":null},
      {"id":"payroll","label":"Payroll","module":"PayEdge","href":"/pay-edge/my-payroll","icon":"wallet","available":true,"reason":null},
      {"id":"expenses","label":"Expenses","module":"Expense Hub","href":"/expense-hub/claims","icon":"wallet","available":true,"reason":null},
      {"id":"loans","label":"Loans","module":"Loan Hub","href":"/loan-hub/my-loans","icon":"wallet","available":true,"reason":null},
      {"id":"documents","label":"Documents & letters","module":"DMS / Letter Forge","href":null,"icon":"file","available":false,"reason":"Employee document destination is not connected."},
      {"id":"assets","label":"My assets","module":"Assets","href":null,"icon":"package","available":false,"reason":"Employee assets destination is not connected."},
      {"id":"help","label":"Help desk","module":"Support","href":null,"icon":"headphones","available":false,"reason":"Employee help desk destination is not connected."}
    ]
  }
}
```

This example is illustrative, not a statement that all modules are enabled for every employee. Return authorised services only. A permitted service awaiting connection may return `available:false`, `href:null`, with a reason; render disabled. Do not expose HR/admin pages as employee destinations. Review Expenses' employee scoping before enabling that destination.

Current backend catalogue includes permission-gated profile, leave, attendance, schedule, payroll and loans. Expenses, documents, assets and help are omitted pending destination verification. The frontend renders only returned catalogue entries; it adds no fixed service links. The illustrative larger catalogue above describes possible future additions, not the current release.

Use stable IDs; labels can change without breaking saved shortcuts. `href` must be a server-maintained, same-origin relative path. No arbitrary URLs, HTML, icon SVG or executable content. Icon is an allowlisted frontend identifier; unknown icons use a generic fallback.

Also populate the existing dashboard snapshot's `services` with the same catalogue items and set `availability.your_services` to available when connected. If snapshot embeds the full catalogue, the client can use it instead of issuing an extra catalogue request. Keep both representations consistent.

## 2. Read personal shortcuts

`GET /people-hub/ess/dashboard/shortcuts`

```json
{
  "success": true,
  "message": "Your shortcuts retrieved.",
  "data": {
    "version": 0,
    "catalogue_version": 1,
    "max_items": 8,
    "items": []
  }
}
```

Initial list is empty. A configured example:

```json
{"success":true,"data":{"version":2,"catalogue_version":1,"max_items":8,"items":[{"id":"32b3d80e-6f78-4a33-8a09-e33bd16b99d8","label":"My schedule","href":"/time-sync/my-schedule","icon":"calendar"}]}}
```

Array order defines display order. Each item has `id` (UUID), `label`, `href` and `icon`. These are private employee bookmarks, independent of module catalogue IDs. Do not fetch or preview external websites on the server.

## 3. Save complete personal list

`PUT /people-hub/ess/dashboard/shortcuts`

```json
{
  "expected_version": 2,
  "items": [
    {"id":"32b3d80e-6f78-4a33-8a09-e33bd16b99d8","label":"My schedule","href":"/time-sync/my-schedule","icon":"calendar"},
    {"id":"b9d09a67-c2c6-46c5-b745-790adcc20ec1","label":"Company portal","href":"https://example.com/portal","icon":"globe"}
  ]
}
```

GET and successful PUT return the same canonical `items` objects. The earlier service-ID-only shortcut proposal is superseded by this custom-link contract.

Validation:

- `expected_version`: required non-negative integer.
- `items`: required array, maximum 8; empty clears all shortcuts.
- `items.*.id`: required distinct UUID, generated by the frontend when adding a link. Scope storage to the authenticated user and company; an ID never authorises access to another user's record.
- `items.*.label`: required trimmed string, 1–40 characters, plain text escaped on output.
- `items.*.href`: required trimmed string, maximum 2048 characters. Accept an app path starting with a single `/`, or a full HTTP/HTTPS URL with a hostname. Reject protocol-relative links (`//`), backslashes, control/whitespace characters, URL credentials, and all other schemes including javascript/data/file. Reject duplicate normalised destinations.
- `items.*.icon`: required allowlisted identifier: `link`, `star`, `user`, `calendar`, `clock`, `wallet`, `file`, `package`, `headphones`, `book`, `briefcase`, `heart`, `globe`. Never accept arbitrary SVG or HTML.
- Reject unknown fields and client-supplied owner/company IDs.
- A custom link never bypasses destination permissions or ownership checks.
- External links open in a new tab with `noopener noreferrer`; internal paths use normal app navigation.
- Do not make server-side HTTP requests to these links, create previews, or follow redirects during validation.
- Return 200 with the complete canonical read response and current version.
- Apply atomically with a version check. Increment on change; unchanged saves retain version.
- Store by authenticated user + company; shortcuts are private, not role-wide shared configuration.

No separate POST or DELETE is needed: PUT replaces the complete ordered list. Reset-to-empty is a PUT with `items:[]` and the current expected version. Employee services remains an access-aware module catalogue; do not add a custom shortcut to that catalogue.

## Errors

Use the existing standard envelope and field errors (`error.field_errors` plus `errors`).

- 401: existing session-expiry handling.
- 403: denied ESS access or company mismatch.
- 409 `ESS_EMPLOYEE_NOT_LINKED`: existing unlinked-employee state.
- 409 `ESS_SHORTCUTS_CONFLICT`: include the current canonical configuration in `data`; refresh and ask the user to review before saving again. Never blindly overwrite.
- 422: field errors such as `items.0.label`, invalid URL/icon, duplicate destination or more than 8 entries.
- Temporary failure: leave editor open, preserve draft, show inline Retry.

## Frontend connection

Files: `app/(system)/my-ess/employee-services.tsx`, `live-dashboard.tsx`.

Implemented: shared bearer API client, user/company-scoped React Query keys and AbortSignal for reads and writes. Scope switch clears the view and aborts pending writes. Save only on modal Save; Cancel makes no write. Duplicate writes are blocked. Conflict handling refetches the saved list and requires explicit draft/saved-list review before resubmission. Personal shortcuts remain independent from the dashboard layout version. Standard services use snapshot services when present, otherwise the catalogue endpoint. Disable entries through `ess-dashboard.disabled_services`, keyed by numeric company ID and containing service IDs; the frontend does not duplicate these rules.

## Acceptance

1. Two employees have independent shortcuts; the same user in another company has a different list.
2. Employee services contains only permitted company-enabled destinations, with stable IDs.
3. Add/edit/remove custom links and icons; save, refresh and another-device read preserve the list and order.
4. Cancel does not persist. Empty list is accepted. Duplicate IDs/links, unsafe URLs, unknown icons, ninth item and 41-character name return 422.
5. Concurrent saves produce a 409 with the latest configuration.
6. Catalogue services respect access; custom links cannot bypass destination checks; foreign company headers are denied.
7. Link destinations independently enforce ownership and permissions; no HR-only records leak through employee routes.
