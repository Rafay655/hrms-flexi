# Role Access Studio — UI prototype and implementation proposal

Frontend: `/connect-central/access/role-access-preview`  
Navigation: Connect Central → Access → Role Access Studio

## Current prototype

The page is deliberately isolated from live authorization. It has six fictional/sample role configurations and an inventory drawn from the current sidebar, including nested sub-modules and Admin Center entries. Known screens have sample available actions; other screens expose a proposed View choice and explicitly say their action mapping needs review. Disabled and unlinked pages cannot be granted.

Choose a role, select a module, enable access, then choose View, Add, Edit, Delete, Approve or Export where listed. Adding an action automatically selects View. Removing View removes the page's actions. Disabling a module clears its page choices in that draft. Bulk actions affect only the selected module. Copy uses another sample role as a starting point; source-role choices stay unchanged. Drafts are kept separately per role while this page is mounted. Review & save shows the additions/removals and saves to page memory only. Reset returns to the last sample save. Reload restores all samples.

**No role-management API is called. No real permissions, login state, module visibility, browser storage or backend grants are modified.** The preview is not impersonation. The existing parent Connect Central route guard still applies.

## Recommended production design

1. Keep one backend-owned catalogue of modules, nested resources/pages and supported capabilities. Each row needs a stable ID, friendly label, route pattern, module/group, availability and actual permission requirements. The UI must not infer actions from page names or manufacture permission keys.
2. Use role-based grants rather than hard-coded role names. Distinguish permission to view a module/page from the ability to create, edit, delete, approve, export or read sensitive fields. Model special actions explicitly: revoke sessions, sign documents, reveal identity, resolve tickets, process payroll and publish records are not generic Edit.
3. Keep company subscriptions/feature availability separate from role grants. The current Module Access feature controls presentation; hiding a menu alone cannot be the authorization decision. Establish one authoritative effective-access response that both navigation and frontend guards consume, and enforce the same capabilities on API endpoints.
4. Support own/team/company data scope per capability where the backend supports it. A single global scope dropdown would be misleading. Payroll, grievances and identity data need additional privacy rules; approval must preserve self-approval restrictions and other server workflow policies.
5. Start with explicit allow grants and default deny for registered capabilities. Multiple-role grants can combine by union within company scope. Document platform-support exceptions explicitly. Do not introduce competing per-role deny rules without defining precedence. Preserve existing policy exceptions, including the agreed own-profile access, intentionally rather than silently changing them.
6. Some backend keys authorize several actions, such as a single `manage` grant for create/edit/delete. The final catalogue must expose these linked capability groups. The production UI must not offer independent checkboxes if the API cannot enforce independence. The current sample matrix is a proposal, not a verified endpoint-by-endpoint capability registry.
7. Require permission to manage grants, protect platform/system roles and prevent privilege escalation. Invalidate sessions or refresh effective permissions after an approved change. The current login snapshot remains stale until re-login without a refresh contract.
8. Save atomically with catalogue version and role revision checks. A stale save returns 409 with latest state; preserve the draft and require review. Audit actor, company, target role, additions/removals, time and reason. Consider second-person approval for highly privileged grants. Avoid granting everyone full access through a Select all shortcut.

## Suggested API surface — proposed, not implemented

Reuse or extend the existing Connect Central access APIs rather than creating a competing role store.

| Request | Purpose |
| --- | --- |
| GET `/connect-central/access/catalogue` | Versioned available modules, resources, supported actions, permission mappings, shared-capability groups, supported scopes and company constraints. |
| GET `/connect-central/access/roles/{role}/policy` | Current role revision, editable flags, grants/scopes and module choices. |
| POST `/connect-central/access/roles/{role}/policy/preview` | Validate a proposed change and return normalized changes, linked-grant effects, conflicts and warnings without saving. |
| PUT `/connect-central/access/roles/{role}/policy` | Atomically save the reviewed change using expected role revision and catalogue version. |
| GET `/connect-central/access/effective` | Signed-in user's effective capabilities and navigation, scoped to selected company and authorization version. |

All requests use the shared bearer client and company header. Return `{success, message, data}`. The catalogue is authoritative; role grants must never enable unavailable modules or unknown capabilities. Include `can_manage`, protected-role reasons and unsupported scopes in responses. Standard 401/403 handling applies; 422 errors belong near the relevant control; 409 must preserve drafts. Do not accept client-provided user identities as ownership selectors.

Example save shape for discussion (IDs are illustrative, not existing backend keys):

```json
{
  "expected_version": 7,
  "catalogue_version": 3,
  "module_ids": ["people-hub"],
  "grants": [
    {"capability_id": "employees.view", "scope": "company"},
    {"capability_id": "employees.edit", "scope": "company"}
  ],
  "reason": "HR operations responsibilities"
}
```

After the backend catalogue is agreed, replace the sample page model with its IDs and capabilities. Apply the same effective capabilities to module dropdowns, recursive sidebar groups, direct page rendering and actions, and retain server enforcement for every endpoint. Roll out module by module with viewer/editor/approver tests and company-boundary checks.

## Validation notes

The prototype has 10 passing model/interaction tests covering role isolation, dependent grants, reset/change calculations, unavailable capabilities and memory-only saves. TypeScript and targeted lint checks pass. An earlier read-only audit also found three existing failures in `store/authSlice.test.ts` concerning cookie/storage behavior and stale company context; that code was not changed by this prototype and needs separate review before production authorization rollout.
