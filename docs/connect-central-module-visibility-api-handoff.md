# Connect Central — Module Access API Handoff

Date: 14 December 2026  
Frontend route: `/connect-central/access/modules`

## Purpose and implementation status

List every company-accessible role and let an authorised administrator choose the modules visible in its workspace module dropdowns. Only selected modules are shown for configured roles. Existing page/action/API permissions remain authoritative.

**Frontend integration is implemented. Backend bundle deployment and authenticated production verification remain pending.** The listing uses the module catalogue/role APIs and versioned PUT requests. Both module menus use `/access/my-modules`, seeded from the login user’s `module_visibility` when available. Browser preview rules are ignored and are never uploaded automatically.

## Base and headers

`{{base_url}}` includes `/api/v1`. Do not append another `/api/v1`.

```http
Authorization: Bearer {{authToken}}
Accept: application/json
Content-Type: application/json
X-Company-ID: {{selected_company_uuid}}
```

Resolve user/company from the authenticated session and validate selected company access. Do not accept owner user/company IDs in bodies. Reuse `view-roles` for reads and `manage-roles` for changes, subject to existing backend policy. A manage-authorised account must be able to read the form it manages.

## API list

| Method | Relative endpoint | Purpose |
|---|---|---|
| GET | `/connect-central/access/module-visibility` | Complete module catalogue and all visible company roles |
| PUT | `/connect-central/access/roles/{role_id}/modules` | Replace one role's complete module selection |
| GET | `/connect-central/access/my-modules` | Effective modules for the signed-in user in the selected company |
| POST | Existing `/auth/login` | Extend the existing user response with effective visibility; do not change login credentials/body |

All examples use `{success,message,data}`. Numeric IDs are illustrative except module IDs 40 (My ESS) and 9 (ConnectCentral), which reflect the current frontend catalogue. Role IDs must come from the backend.

## 1. Load role/module listing

```http
GET {{base_url}}/connect-central/access/module-visibility
```

No request body. Return the full catalogue and all authorised roles, including roles with no users or no selected modules. This proposed small configuration response is unpaginated; do not silently truncate roles. Frontend handles role search and listing pagination locally.

HTTP 200:

```json
{
  "success": true,
  "message": "Module access retrieved successfully.",
  "data": {
    "catalogue_version": 1,
    "can_manage": true,
    "modules": [
      {"id":40,"name":"My ESS","icon":"UserRound","admin":false},
      {"id":9,"name":"ConnectCentral","icon":"ShieldCheck","admin":false}
    ],
    "roles": [
      {"id":7,"name":"employee","display_name":"Employee","users_count":12,"configured":true,"version":1,"module_ids":[40],"can_manage":true},
      {"id":8,"name":"hr_manager","display_name":"HR Manager","users_count":3,"configured":true,"version":2,"module_ids":[40,9],"can_manage":true},
      {"id":10,"name":"custom_role","display_name":"Custom role","users_count":0,"configured":false,"version":0,"module_ids":[40,9],"can_manage":true}
    ]
  }
}
```

The `modules` example is abbreviated. Implement the complete catalogue using stable IDs from `lib/sidebarData.ts` (`modules` export). **These IDs are not the permission-group IDs returned by `/access/matrix`.** Do not derive module visibility from similarly named permission groups.

| Field | Contract |
|---|---|
| `catalogue_version` | Integer revision of the module catalogue; changes when IDs are added/retired |
| `modules[].id` | Stable integer matching frontend module identity |
| `name`, `icon`, `admin` | Display name, allowlisted icon identifier, normal vs Admin Center dropdown |
| `roles[].id`, `name` | Stable backend role ID and exact role key |
| `configured` | Whether an explicit role selection has been saved |
| `version` | Role configuration revision; initially 0 |
| `module_ids` | Complete current selection, unique subset of catalogue IDs |
| `can_manage` | Current user's ability to edit this record; false for server-protected rows |

An explicit `configured:true,module_ids:[]` means no modules. It must never fall back to all modules. An unconfigured record follows the rollout default described below; return its resolved defaults in module_ids so the form has a meaningful starting selection.

No permission arrays or employee details are needed in this response. If catalogue entries are unavailable to the company, omit or explicitly disable them with a documented extension; never return modules from another tenant.

## 2. Save one role's selection

```http
PUT {{base_url}}/connect-central/access/roles/7/modules
```

Request body (entire selected set, not a toggle/delta):

```json
{
  "expected_version": 1,
  "catalogue_version": 1,
  "module_ids": [40,9]
}
```

HTTP 200:

```json
{
  "success": true,
  "message": "Module access updated successfully.",
  "data": {
    "role_id": 7,
    "name": "employee",
    "configured": true,
    "version": 2,
    "catalogue_version": 1,
    "module_ids": [40,9],
    "updated_at": "2026-12-14T12:30:00+05:00"
  }
}
```

Clear all selections with the current revision:

```json
{"expected_version":2,"catalogue_version":1,"module_ids":[]}
```

After success return configured true and an incremented version. No-op saves retain the version. Saving the current default selection for a previously unconfigured role still creates explicit configuration and increments from 0 to 1. No separate create/delete endpoint is needed for the current UI.

### Validation and transaction rules

- `expected_version`: required non-negative integer, compared atomically with persisted role configuration.
- `catalogue_version`: required current integer. If stale, return 409 and a current catalogue hint; do not silently accept retired IDs.
- `module_ids`: required array, unique known integers, maximum catalogue size. Empty is valid.
- Each selected module must be company-available. Do not grant disabled/unlicensed modules through this configuration.
- Role must belong to the authorised company context or be an explicitly supported shared role. Do not mutate a global role's grants for every tenant by writing a single company's choice.
- Reject unknown fields, arbitrary links, icon payloads and client-supplied owner IDs.
- Use a transaction/version lock, record the before/after selection in audit history, and invalidate effective-visibility caches for users of the role.
- Preserve all existing permission assignments. This operation must not rewrite `/permissions-sync` grants.

## 3. Effective modules for the signed-in user

```http
GET {{base_url}}/connect-central/access/my-modules
```

No body or user_id/role selector. Available to authenticated users in a valid company context, not only role administrators; otherwise normal employees cannot populate their module dropdown.

HTTP 200:

```json
{
  "success": true,
  "message": "Your module access retrieved successfully.",
  "data": {
    "configured": true,
    "version": 5,
    "catalogue_version": 1,
    "module_ids": [40,9],
    "default_module_id": 40
  }
}
```

`version` here is an **effective user/company visibility revision**, not a single role's revision. It must change when any contributing role selection, role membership or relevant company catalogue availability changes.

Multiple roles use the union of their allowed module IDs, intersected with the company's available module catalogue. Never use role names as a frontend authorisation bypass. A protected/support/admin bypass, if needed, must be explicit in server policy and the effective response.

A configured user with no modules gets `module_ids:[],default_module_id:null`. Provide a neutral "No modules assigned; contact your administrator" workspace state. Do not route to the first hidden module.

### Rollout defaults

The current preview preserves the existing all-company-module view for any unconfigured role; because role selections are unioned, one unconfigured role can keep all modules visible. Use this only as an explicitly documented compatibility rollout policy. Confirm/change this policy before production rather than guessing.

Choose and document no-role behaviour and any protected management role. Newly added module IDs must not be auto-added to explicitly configured role selections. Removed modules are normalized out on read; stale writes must be rejected for reconciliation. Avoid administrator lockout through a deliberate backend policy, not a hidden frontend exception.

## 4. Existing login response extension

Keep existing login request and response fields unchanged. Add the following inside the existing authenticated `user` object:

```json
{
  "module_visibility": {
    "configured": true,
    "version": 5,
    "catalogue_version": 1,
    "module_ids": [40,9],
    "default_module_id": 40
  }
}
```

This is a **user-object extension**, not a complete replacement login envelope. The frontend should store it with the current Redux/session data just as login permissions are stored. Both module dropdowns use this canonical server selection. Missing module_visibility in an old login response is an unconfigured rollout case; an explicit empty list is not.

Use `/access/my-modules` to refresh active sessions after role changes, on company changes and on relevant session revalidation. Without that endpoint, explicitly require sign-out/sign-in for other users; do not promise immediate cross-device updates. No polling frequency is mandated by this proposal.

On a scope change, clear old company visibility while reading the new scope. If the currently selected module becomes hidden, use default_module_id or the neutral empty state. Existing page/API permission checks remain in place. Hiding a dropdown item is not a security boundary; if actual module route denial is required, add server enforcement and coordinated frontend route guards separately.

## 5. Conflict response

HTTP 409 when a role selection changed elsewhere:

```json
{
  "success": false,
  "error": {
    "code": "MODULE_VISIBILITY_CONFLICT",
    "message": "Module access changed. Review the latest selection before saving again.",
    "status": 409
  },
  "data": {
    "role_id": 7,
    "name": "employee",
    "configured": true,
    "version": 3,
    "catalogue_version": 1,
    "module_ids": [40]
  }
}
```

Keep the user's unsaved selection, show current server data, and require explicit review before resubmitting with the new version. Never blindly replay the stale write. For catalogue changes use a documented 409 code such as `MODULE_CATALOGUE_CHANGED` and refetch the listing/catalogue before another save. Coordinate these proposed error codes with the existing backend error registry before implementation.

## 6. Validation error response

HTTP 422:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "The selected module is invalid.",
    "status": 422,
    "field_errors": {
      "module_ids.0": ["The selected module is invalid."]
    }
  },
  "errors": {
    "module_ids.0": ["The selected module is invalid."]
  }
}
```

Keep the module-selection modal open and preserve checkbox selections. Show field/general errors inline. Reuse existing shared 401 handling; 403 for denied access/company context; 404 for an unavailable role; transient failures offer Retry. Do not report failed reads as a successful empty configuration.

## Implemented frontend integration

- `hooks/use-module-visibility.ts` reads the canonical server selection and refreshes on window focus. It is scoped by tenant, user and the selected company used by the shared client.
- `/connect-central/access/modules` loads the complete server catalogue and roles, paginates/searches roles locally and sends the selected role revision and catalogue revision on save.
- Store keys by tenant, user and company. Pass AbortSignal to obsolete reads; clear old scope. Save only on modal Save, block duplicate writes, close only after confirmed success.
- Keep the module IDs stable and include normal and Admin Center modules. Filter both `DashboardHeader` module panels.
- Use returned can_manage flags and existing grants to present edit controls. Backend remains authoritative.
- Browser preview data is not automatically uploaded. Do not overwrite backend role grants from stale local configuration.

## Acceptance checks

1. Every authorised role is listed, including zero-user roles. Every company-supported module is selectable.
2. Single-role users see only checked modules after effective-state refresh; multiple-role users see the union.
3. Empty selection stays empty; no-role/unconfigured defaults and protected roles follow the documented backend policy.
4. Save/cancel, no-op versions, duplicate IDs, unknown IDs, stale catalogue/version and role deletion are handled correctly.
5. Foreign-company writes/reads are denied and a company-specific rule cannot alter another tenant's shared role behaviour.
6. Login + refresh return identical effective grants for the same revision, with a valid landing module or null.
7. API/action permissions do not change merely because a module is visible; hidden navigation does not replace backend authorisation.
8. Test two accounts, two browsers and two companies to verify real persistence, refresh and scope separation.

No backend schema/routes have been implemented by this frontend task. Backend may add role-company module configuration storage and revision tracking through its normal migration/deployment process. Share the implemented contracts and redacted responses before replacing the preview adapter.

## Frontend verification status

Local tests cover empty selections, ignoring browser preview rules, protected/zero-user roles, validation errors, stale-version review, response-shape validation, selected-company changes and scoped Redux persistence. A missing or denied effective-module API is shown as a retryable access-loading error rather than an all-module fallback. Deploy the backend endpoints before using this frontend in production. Live two-account/company verification still requires authenticated deployed backend access.
