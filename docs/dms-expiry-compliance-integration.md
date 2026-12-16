# DMS expiry compliance — frontend integration

Updated 16 December 2026. Frontend `/document-ms/compliance`; backend API base already includes `/api/v1`.

The page now has Documents, Reminder policies and Legacy requirements tabs. Legacy requirement CRUD remains separate. No notification-send or browser dry-run endpoint was added.

## Connected APIs

- GET `/dms/compliance/policies`: data.roles and data.document_types. Exact role keys are sent back unchanged. Unconfigured types are labeled legacy; explicitly saved disabled policies are labeled Disabled. DMS management access is enforced by backend. Existing frontend manage-documents grants allow preloading policy options; opening the policies tab still receives authoritative server access handling.
- PUT `/dms/compliance/policies/{document_type_uuid}`: full JSON `{enabled:boolean,rules:[{days:number,recipients:[],roles:[]}]}`. Disabled saves retain rules unless the operator removes them. UI validates 20 maximum rules, unique integer days 0–365, at least one recipient/role and up to 25 roles per rule. Enabled policies need a rule. Day zero is expiry day. Server nested field errors remain beside the edited row; rejected writes do not close the editor.
- GET `/dms/compliance/documents`: status upcoming/expired/missing_expiry/all, upcoming-only days, optional document_type_uuid and server page/per_page. Defaults upcoming, 30 days and 20 rows. Read paginator from the envelope data object, rows from that object's data array. Use server totals, preserve null employee/type/date/remaining days, show negative days overdue. Reset page on filter changes. Search is explicitly limited to the currently returned page because the endpoint has no search parameter.

Reads use the shared bearer/company client, AbortSignal and user/company-scoped query keys. Changing scope remounts the page and clears the prior view. Policy success invalidates policy/document lists and ESS snapshot queries. Shared AppLoader and inline Retry/error states distinguish pending, successful empty, 403 and 422 responses. No fake empty data on failures.

The ESS Action Centre already renders generic attention items, including document_expiry; it uses the server ID, due_at in company timezone, and returned href only when can_act is true. The expiry action links to `/my-ess/documents`. Do not derive actions from quick_actions or profile CNIC dates. Existing API availability flags remain authoritative.

Backend migration/routes were reported verified in the supplied handoff. Authenticated production checks and notification delivery remain pending: save/reload a 10-day employee/manager/hr_manager rule, check actual upcoming/expired/missing-expiry documents and pagination, test another account/company, confirm the owner's action, then verify server-scheduled notifications separately. Reminder-window visibility does not mean a notification is sent on every day. No scan or deployment command was executed by this frontend change.
