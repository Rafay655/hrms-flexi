# My ESS Dashboard — backend API handoff

Date: 11 December 2026  
Frontend module: **My ESS**  
Dashboard route: `/my-ess`

## 1. Current status and scope

The dashboard and its employee sidebar exist with **sample data**. Dashboard widget order, visibility and width currently use a dummy browser-storage adapter, scoped by signed-in user and selected company. This document is a **proposed backend contract**, not evidence that these endpoints exist or are deployed.

Deliver two capabilities:

1. A company-scoped, employee-owned dashboard snapshot assembled from existing HRMS services.
2. Persistent dashboard layout preferences with company defaults and reset support.

Reuse existing attendance, leave, payroll, document, loan, expense, asset, ticket and notification logic. Do not duplicate their calculations or let the dashboard write directly to their tables. The sample sidebar destination screens are not complete API-connected modules; this handoff primarily covers the dashboard and layout.

Suggested API namespace below: `/api/v1/people-hub/ess`. Confirm final routes before frontend integration. The shared frontend API base already includes `/api/v1`.

## 2. Authentication, employee identity and scope

```http
Authorization: Bearer {{authToken}}
Accept: application/json
X-Company-ID: {{selected_company_uuid}}
Content-Type: application/json
```

Use Sanctum/session authentication and the authorized company UUID or numeric ID convention already used by the application. Resolve the employee from the authenticated user/company association. **Do not accept `employee_id`, `user_id` or `company_id` in dashboard or layout requests.** A foreign company must not expose another employee's dashboard, payroll, layout or documents.

Apply the existing ESS read permissions and individual module/document capabilities server-side. Confirm the actual permissions with the backend team; this proposal does not introduce grants or a permission bypass. Hiding a widget does not authorize its API or actions. The frontend has no new My ESS-specific permission gate at present.

Return a clear employee-not-linked state (recommended HTTP 409 with a stable application error code) rather than showing another employee or fake zero balances. Profile/session identity can still be shown in that state.

Use `Cache-Control: private, no-store` for personal dashboard data, payslip amounts and downloads. Never put payroll/CNIC/bank values in browser persistent storage, URL query strings or logs.

## 3. Proposed endpoints

| Method | Relative path | Purpose |
| --- | --- | --- |
| GET | `/people-hub/ess/dashboard` | Employee dashboard snapshot, widget availability, navigation and action capabilities. |
| GET | `/people-hub/ess/dashboard/layout` | Effective layout, company defaults, widget catalogue and layout version. |
| PUT | `/people-hub/ess/dashboard/layout` | Replace the signed-in user's complete layout preference. |
| DELETE | `/people-hub/ess/dashboard/layout` | Remove the user's override and return the current company default layout. |
| GET | `/people-hub/ess/dashboard/payslips/{uuid}/amounts` | Proposed optional endpoint to reveal an owned payslip's amounts on demand. |
| GET | `/people-hub/ess/dashboard/payslips/{uuid}/download` | Proposed optional owned payslip download; existing equivalent may be reused. |

There is no dashboard-wide create/update employee endpoint. Use existing module action APIs or navigate to their existing employee workflows. Ask Flexi requires a separate approved assistant contract; the current preview is not a real AI integration.

## 4. Dashboard snapshot

```http
GET {{base_url}}/people-hub/ess/dashboard
```

No date, employee or company query filters are required for the initial dashboard. Determine today and the current week using the company timezone. Return ISO timestamps with offsets and date-only strings where appropriate.

### Suggested response

Values below are examples only, not production records:

```json
{
  "success": true,
  "message": "Employee dashboard retrieved successfully.",
  "data": {
    "generated_at": "2026-12-11T12:00:00+05:00",
    "reporting_date": "2026-12-11",
    "timezone": "Asia/Karachi",
    "currency": "PKR",
    "employee": {
      "uuid": "877f0a7c-001a-4000-a000-000000000001",
      "name": "Example Employee",
      "employee_code": "EMP-0009",
      "avatar_url": null,
      "designation": "HR Operations Executive",
      "department": "Human Resources"
    },
    "company": {
      "uuid": "6eca7723-dee6-411b-918a-830915d8605a",
      "name": "Example Company",
      "branch_name": "Lahore"
    },
    "attention_count": 3,
    "attendance": {
      "date": "2026-12-11",
      "status": "checked_in",
      "worked_minutes": 223,
      "unpaid_break_minutes": 30,
      "first_in_at": "2026-12-11T09:07:00+05:00",
      "last_out_at": null,
      "shift": {
        "uuid": "11111111-2222-4333-8444-555555555555",
        "name": "General shift",
        "starts_at": "2026-12-11T09:00:00+05:00",
        "ends_at": "2026-12-11T18:00:00+05:00"
      },
      "location": {
        "label": "Head office, Lahore",
        "geofence_status": "unverified"
      },
      "capabilities": {
        "can_clock_in": false,
        "can_clock_out": true,
        "requires_location": true,
        "blocked_reason": null
      },
      "week": [
        {"date": "2026-12-07", "status": "present", "is_today": false},
        {"date": "2026-12-08", "status": "present", "is_today": false},
        {"date": "2026-12-09", "status": "present", "is_today": false},
        {"date": "2026-12-10", "status": "present", "is_today": false},
        {"date": "2026-12-11", "status": "checked_in", "is_today": true},
        {"date": "2026-12-12", "status": "weekly_off", "is_today": false},
        {"date": "2026-12-13", "status": "weekly_off", "is_today": false}
      ]
    },
    "attention": [
      {
        "id": "document:contract-uuid",
        "kind": "document_signature",
        "title": "Employment contract",
        "note": "Signature required",
        "due_at": "2026-12-12T23:59:59+05:00",
        "action_label": "Review and sign",
        "href": "/my-ess/documents",
        "can_act": true
      }
    ],
    "quick_actions": [
      {"key": "apply_leave", "label": "Apply leave", "href": "/my-ess/leave", "available": true, "reason": null},
      {"key": "attendance", "label": "Check in/out", "href": "/my-ess/attendance", "available": true, "reason": null}
    ],
    "leave": {
      "year": 2026,
      "pending_requests_count": 2,
      "balances": [
        {
          "leave_type_uuid": "22222222-3333-4444-8555-666666666666",
          "name": "Annual",
          "code": "AL",
          "available_days": 14,
          "total_entitlement_days": 20,
          "pending_deduction_days": 1,
          "projected_days": 13
        }
      ],
      "can_apply": true
    },
    "payslip": {
      "uuid": "33333333-4444-4555-8666-777777777777",
      "period_label": "November 2026",
      "status": "published",
      "published_at": "2026-12-02T10:00:00+05:00",
      "currency": "PKR",
      "net_pay_display": "masked",
      "can_reveal": true,
      "can_download": true,
      "current_period_note": "December payslip is not published yet."
    },
    "requests": {
      "total_pending": 4,
      "items": [
        {
          "id": "leave:request-uuid",
          "module": "leave_ease",
          "title": "Annual leave",
          "status": "pending",
          "status_label": "Awaiting approval",
          "waiting_on": "Manager",
          "submitted_at": "2026-12-10T11:00:00+05:00",
          "href": "/my-ess/requests"
        }
      ]
    },
    "money": {
      "expenses": {"pending_count": 2, "pending_amount": "18500.00", "currency": "PKR"},
      "loan": {"active_count": 1, "outstanding_amount": "91663.00", "next_installment_amount": "8333.00", "next_due_date": "2026-12-25", "currency": "PKR"},
      "statutory": {"period_label": "Tax year to date", "income_tax_amount": "67250.00", "currency": "PKR", "note": "Based on posted payroll records"}
    },
    "assets_tickets": {
      "assigned_assets_count": 4,
      "pending_acknowledgments_count": 1,
      "open_tickets_count": 2,
      "latest_ticket": {"uuid": "ticket-uuid", "reference": "IT-4821", "subject": "Laptop performance", "status_label": "In progress"}
    },
    "announcements": {
      "unread_count": 5,
      "items": [
        {"uuid": "announcement-uuid", "title": "Year-end leave reminder", "published_at": "2026-12-10T09:00:00+05:00", "is_pinned": true, "is_read": false, "href": "/my-ess/services"}
      ]
    },
    "upcoming": [
      {"id": "holiday:holiday-uuid", "kind": "holiday", "title": "Quaid-e-Azam Day", "date": "2026-12-25", "href": "/my-ess/leave"}
    ],
    "services": [
      {"key": "leave", "label": "Leave", "href": "/my-ess/leave", "available": true, "reason": null},
      {"key": "help_desk", "label": "Help desk", "href": "/my-ess/help", "available": true, "reason": null}
    ],
    "assistant": {"available": false, "reason": "Assistant service is not connected.", "suggestions": []},
    "availability": {
      "attendance_today": {"available": true, "reason": null},
      "needs_attention": {"available": true, "reason": null},
      "quick_actions": {"available": true, "reason": null},
      "leave_balances": {"available": true, "reason": null},
      "latest_payslip": {"available": true, "reason": null},
      "my_requests": {"available": true, "reason": null},
      "ask_flexi": {"available": false, "reason": "Assistant service is not connected."},
      "money_compliance": {"available": true, "reason": null},
      "assets_tickets": {"available": true, "reason": null},
      "announcements": {"available": true, "reason": null},
      "upcoming": {"available": true, "reason": null},
      "your_services": {"available": true, "reason": null}
    }
  }
}
```

The example arrays are abbreviated. `attention_count`, `requests.total_pending` and `announcements.unread_count` represent complete owned totals; they must not be calculated from the limited preview arrays. Return, for example, the first 3 attention items, 4 requests, 3 announcements and 4 upcoming items in a documented deterministic order.

## 5. Widget calculation and data rules

| Widget | Source and semantics |
| --- | --- |
| Attendance today | Existing TimeSync employee attendance/punch service, effective shift and break rules. Support overnight shifts and already clocked-out employees. Never hardcode check-in time, office-zone validity or worked minutes. |
| Needs your attention | Only actions assigned to this employee: signatures, acknowledgments, attendance exceptions or existing approval tasks. Use composite IDs and count each source action once. |
| Quick actions | Existing employee workflow destinations with server capabilities; hide/disable unavailable actions with a useful reason. |
| Leave balances | Existing LeaveEase balances. Keep available, entitlement, pending and projected amounts distinct; support fractions and zero denominators. |
| Latest payslip | Most recent employee-visible published payslip, not the most recently created draft payroll record. No payslip means null plus a useful note. |
| My requests | Owned leave, letter, expense, asset and support requests. Preserve source status and provide a human label; do not treat every module's lifecycle as identical. |
| Ask Flexi | Return unavailable until a real assistant integration exists. Do not fabricate authoritative answers. |
| Money & compliance | Existing posted expense/loan/payroll/statutory data. Distinguish pending reimbursement from paid amounts and posted tax from estimates. |
| My assets & tickets | Employee assignments and owned support tickets only. Acknowledgment count is not total assets count. |
| Announcements | Published, unexpired, audience-eligible employee announcements and true unread state. Do not return HR drafts. |
| Upcoming | Employee schedule changes, applicable holidays and privacy-approved workplace celebrations. Do not expose birth years or hidden personal dates. |
| Your services | Available employee services and safe frontend links. The reference includes leave, expenses, attendance, documents/letters, assets, help desk, policies/forms and directory. |

General rules:

- Return measured zero as `0`; unavailable metrics as null with `availability` reasons. Empty available lists are `[]`.
- Amounts should be decimal strings with currency; durations are integer minutes. Do not convert a missing amount into zero.
- Availability can be refined within a combined widget, e.g. loan data available but statutory data unavailable. Include per-part availability if access differs; avoid hiding an entire useful widget because one source is unavailable.
- A hidden layout widget is a presentation choice, not an authorization state. An unavailable widget may remain in a stored layout without rendering forbidden data.
- Use batch/aggregate queries to avoid one query per card item. Do not let an optional missing module crash all other sections.
- Return only approved relative application routes in `href`; no arbitrary JavaScript or external redirects. Frontend will validate destinations. Current `/my-ess/*` pages are previews and require integration before real actions are enabled.
- The layout controls do not change financial, attendance or employee records.

## 6. Layout widget catalogue and stable IDs

**Current frontend stores English widget titles as IDs.** Before connecting a backend, migrate through an adapter to stable keys below; UI labels must not be permanent database identifiers. Old browser preferences can be mapped using this table. Do not automatically upload an old browser layout over a server-saved layout.

| Stable API ID | Current UI ID/title | Default width |
| --- | --- | --- |
| `attendance_today` | Attendance today | half |
| `needs_attention` | Needs your attention | half |
| `quick_actions` | Quick actions | full |
| `leave_balances` | Leave balances | half |
| `latest_payslip` | Latest payslip | half |
| `my_requests` | My requests | half |
| `ask_flexi` | Ask Flexi | half |
| `money_compliance` | Money & compliance | half |
| `assets_tickets` | My assets & tickets | half |
| `announcements` | Announcements | half |
| `upcoming` | Upcoming | half |
| `your_services` | Your services | full |

Default order is the table order. All widgets are initially visible; availability still controls data/action access. Greeting/header is fixed and is not a draggable widget.

Company defaults may later be managed by an authorized administrator. No company-default editor endpoint is requested in this first employee phase. Seed/configure those defaults server-side and return them through layout GET.

### GET effective layout

```http
GET {{base_url}}/people-hub/ess/dashboard/layout
```

```json
{
  "success": true,
  "data": {
    "schema_version": 1,
    "version": 3,
    "source": "user",
    "catalogue_version": 1,
    "widgets": [
      {"id": "attendance_today", "label": "Attendance today", "allowed_widths": ["half", "full"], "available": true},
      {"id": "quick_actions", "label": "Quick actions", "allowed_widths": ["half", "full"], "available": true}
    ],
    "layout": {
      "order": ["attendance_today", "needs_attention", "quick_actions", "leave_balances", "latest_payslip", "my_requests", "ask_flexi", "money_compliance", "assets_tickets", "announcements", "upcoming", "your_services"],
      "hidden": [],
      "wide": ["quick_actions", "your_services"]
    },
    "defaults": {
      "order": ["attendance_today", "needs_attention", "quick_actions", "leave_balances", "latest_payslip", "my_requests", "ask_flexi", "money_compliance", "assets_tickets", "announcements", "upcoming", "your_services"],
      "hidden": [],
      "wide": ["quick_actions", "your_services"]
    },
    "can_customize": true,
    "updated_at": "2026-12-11T10:00:00+05:00"
  }
}
```

`widgets` is abbreviated in the example; return the complete catalogue. `source` is `user`, `company_default` or `system_default`. A user without a saved override receives resolved defaults immediately, not 404. Layout and catalogue should be normalized to the same version.

### PUT complete layout

```http
PUT {{base_url}}/people-hub/ess/dashboard/layout
```

```json
{
  "schema_version": 1,
  "expected_version": 3,
  "layout": {
    "order": ["leave_balances", "attendance_today", "needs_attention", "quick_actions", "latest_payslip", "my_requests", "ask_flexi", "money_compliance", "assets_tickets", "announcements", "upcoming", "your_services"],
    "hidden": ["ask_flexi"],
    "wide": ["quick_actions", "your_services", "latest_payslip"]
  }
}
```

Respond HTTP 200 with the normalized effective layout, incremented version and updated timestamp, using the same shape as GET. Store only layout settings, not dashboard record contents or sensitive financial values.

Validation and concurrency:

- Unique `order` entries from the known catalogue; include all current widget IDs exactly once, including hidden widgets.
- `hidden` and `wide` are unique subsets of `order`. A hidden widget can retain its width for later restoration.
- Validate allowed widths; reject unknown IDs, malformed arrays and unsupported schema versions with 422. Return current catalogue/version if a client needs to refresh.
- On read, migrate retired IDs and append newly introduced widget IDs deterministically using company defaults. Do not duplicate widgets or fail an entire dashboard because a widget was retired.
- Reject stale `expected_version` with 409 and return/allow fetching the current layout. Do not silently overwrite another device's newer settings.
- Scope storage by authenticated user **and company**. Never accept an arbitrary target user in this employee API.
- Saving an unchanged layout is safe; avoid creating needless history entries. Decide whether no-op saves retain the version and document it.

### Reset to company default

```http
DELETE {{base_url}}/people-hub/ess/dashboard/layout
Content-Type: application/json
```

```json
{"expected_version": 4}
```

Remove only this user's override. Return HTTP 200 with the current effective company/system default layout and `source` set accordingly. Maintain an effective-layout revision so stale requests remain detectable after reset. A repeated reset is safe and must not affect other users or company defaults.

**Current modal interaction:** Reset to default changes the modal draft; Cancel discards it. Backend reset should execute only after the user clicks Apply changes. Keep a client-side `reset_requested` intent: reset then additional edits must become a PUT of the edited default layout, while applying an untouched reset draft can use DELETE. Do not send DELETE immediately when Reset is clicked.

### Dragging and half-width gaps

- Dashboard is one column on small screens and two columns on desktop.
- A full-width widget spans both desktop columns; all widgets use one column on mobile.
- Persist order and width, not browser pixel coordinates, grid row heights, transient transforms or drag-overlay dimensions.
- When a half slot is empty before a full-width row or at the end, the UI creates a temporary `ess-gap:*` drop target.
- Dropping into a gap inserts the widget at that location; dropping a full-width widget there also removes it from `wide` so it fits as half width.
- Gap IDs are **never persisted or sent to the API**. The UI recomputes them from visible order/width.
- Drag cancellation must not save anything. Save once on a completed drop, not on pointer movement.
- Drag layout saves and modal Apply both use the same version-aware persistence service. Coalesce/serialize rapid changes so late responses cannot overwrite newer local edits.
- Layout must load across devices after backend integration. Browser storage is only the current dummy implementation, not the future source of truth.

## 7. Real employee actions

### Attendance

Reuse the existing web punch endpoint if it remains the approved contract:

```http
POST {{base_url}}/time-sync/punches/web
```

```json
{
  "punch_type": "out",
  "client_idempotency_key": "44444444-5555-4666-8777-888888888888",
  "lat": 31.53129,
  "lng": 74.35296,
  "accuracy_meters": 15
}
```

Resolve employee identity server-side. Detect location on explicit click if required, handle denial/timeouts and use existing geofence/company rules. Use a new idempotency key for each intentional action; preserve it for retries of that action. The server must validate sequence and duplicate punches regardless of button state. Refresh dashboard attendance after success. The current sample check-out toggle must be removed from the live path.

### Payslip reveal and download

Preferred privacy model: the dashboard contains only published payslip metadata. On explicit reveal, fetch owned amounts from the proposed amounts endpoint or an existing equivalent:

```json
{
  "success": true,
  "data": {
    "payslip_uuid": "33333333-4444-4555-8666-777777777777",
    "currency": "PKR",
    "net_pay": "125000.00"
  }
}
```

Reveal does not authorize unpublished/other-employee payslips. Keep amounts in component/query memory with no persistent storage and clear them when user/company changes. Hide values initially. Download uses an authenticated binary request with attachment filename or a private time-limited signed URL. No public permanent payroll links.

### Tasks, requests, documents and services

Dashboard attention items should navigate to an approved existing detail/action workflow. Do not sign documents, approve requests, acknowledge policies or submit leave through an arbitrary `href`. Existing action endpoints keep their validations and authorization. A visible count is not permission to act.

Ask Flexi remains explicitly unavailable until a separate safe assistant API exists. Suggestions must not imply a live AI response while using sample strings.

## 8. Errors, loading and availability

Use the application's standard success/error envelope with real HTTP statuses:

- 401: session expired; shared session handling.
- 403: permission or company-scope denial.
- 409: employee not linked or layout revision conflict, with distinguishable codes.
- 422: invalid layout/action fields, including field errors.
- Retryable 5xx: temporary source/API failure; do not render fabricated data.

Use shared loaders instead of skeletons. Initial dashboard failure needs Retry. Optional widget failures can be isolated with availability/retry notes. Do not reuse the prior company/employee's data during a scope switch. Do not show “saved” before the backend confirms a layout write.

## 9. Frontend integration points

Current files:

- `app/(system)/my-ess/page.tsx`: module dashboard entry.
- `app/(system)/my-ess/workspace.tsx`: sample dashboard widget content and sample section screens; replace fixtures only in the live data path.
- `app/(system)/my-ess/dashboard-layout.tsx`: dragging, empty-half drop targets, modal draft, width and visibility controls.
- `lib/my-ess/dashboard-layout.ts`: default/normalization/reordering rules.
- `services/ess-layout.service.ts`: **dummy adapter using localStorage**, to replace with agreed backend calls and async save/conflict handling.
- `lib/sidebarData.ts`: My ESS module and sidebar destinations.

Add a dashboard service/hook with keys containing signed-in user and company, AbortSignal support, no previous-scope placeholder data, and no sample fallback after API errors. Adapt stable API widget keys to current UI titles or refactor the frontend to use stable IDs before integration. Preserve the current global font/color tokens and layout behavior.

## 10. Backend verification checklist

1. Linked employee receives only their own data; unlinked user gets the documented state. Foreign company and foreign payslip IDs are denied.
2. Empty balances/requests/assets/tickets work; measured zero, fractional leave days and unavailable nulls remain distinct.
3. Attendance correctly handles workdays, weekly off, holidays, overnight shifts, breaks, duplicates and location failure. A read-only dashboard request never creates a punch.
4. Counts match source modules across the complete result set, not limited preview lists. Published/audience restrictions are respected.
5. Payslip values start masked, only authorized published amounts can be revealed/downloaded, and private data is not cached publicly or persisted client-side.
6. Default layout returns for a new user; drag order, hide/show, full/half widths and gap placement round-trip correctly.
7. Reset restores current company defaults only after Apply; Cancel leaves server settings unchanged. Other user/company layouts are unaffected.
8. Unknown/duplicate widget IDs and stale versions return 422/409. Newly added/retired widgets migrate safely. Temporary gap IDs are never saved.
9. Test parallel tabs, rapid drags, scope changes, slow/failing saves and reload persistence. Do not let old responses overwrite newer layouts.
10. Return one redacted dashboard response, GET/PUT/reset layout responses, conflict response and the actual action endpoint contracts for frontend integration.

No backend deployment commands are prescribed here because the implementation and migration names have not been supplied. Backend team should confirm endpoint names, authorization, source metric semantics, supported widget catalogue and deployment requirements before the frontend switches off dummy mode.
