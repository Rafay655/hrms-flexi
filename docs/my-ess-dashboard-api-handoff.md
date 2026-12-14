# My ESS Dashboard — API Handoff and Response

Updated: 14 December 2026. Frontend route: `/my-ess`.

## Integration status

The dashboard, layout and employee shortcuts are connected to the existing ESS services. This document describes the consumed snapshot and the **requested leave/announcement additions**. The frontend now supports those additions, but their presence in authenticated production responses must be verified. Examples are illustrative and do not establish backend deployment.

The additions are `announcements.items[].image_url`, `image_alt`, optional Markdown `body`, `importance`, `expires_at`, and leave `summary.used_days`, `summary.exhausted_types`, per-type `used_days`, `total_days`, `is_exhausted` and `href`. Backend should add them to the existing snapshot rather than create duplicate dashboard calculations.

## Authentication and scope

Paths are relative to the shared base ending in `/api/v1`.

```http
GET {{base_url}}/people-hub/ess/dashboard
Authorization: Bearer {{authToken}}
Accept: application/json
X-Company-ID: {{selected_company_uuid}}
```

Resolve the linked employee from the session. Never accept another employee/user/company owner selector in the body. Enforce company scope and existing ESS/module authorization server-side. Return `Cache-Control: private, no-store` for personal data and amounts. Query keys include signed-in user and selected company; discard old state on scope change and cancel obsolete reads.

## Dashboard response example

```json
{
  "success": true,
  "message": "Your workspace retrieved successfully.",
  "data": {
    "generated_at": "2026-12-14T14:00:00+05:00",
    "reporting_date": "2026-12-14",
    "timezone": "Asia/Karachi",
    "employee": {
      "uuid": "877f0a7c-001a-4000-a000-000000000001",
      "name": "Example Employee"
    },
    "company": {
      "name": "Example Company"
    },
    "attendance": {
      "status": "present",
      "worked_minutes": 223,
      "live_endpoint": "/time-sync/attendance/today",
      "week": [
        {
          "date": "2026-12-14",
          "status": "present"
        }
      ]
    },
    "leave": {
      "year": 2026,
      "summary": {
        "used_days": 19,
        "exhausted_types": 1
      },
      "balances": [
        {
          "id": "annual-balance-uuid",
          "leave_type": {
            "uuid": "annual-type-uuid",
            "name": "Annual leave",
            "code": "AL"
          },
          "total_days": 20,
          "available_days": 14,
          "used_days": 6,
          "is_exhausted": false,
          "href": "/my-ess/leave"
        },
        {
          "id": "sick-balance-uuid",
          "leave_type": {
            "uuid": "sick-type-uuid",
            "name": "Sick leave",
            "code": "SL"
          },
          "total_days": 10,
          "available_days": 0,
          "used_days": 10,
          "is_exhausted": true,
          "href": "/my-ess/leave"
        },
        {
          "id": "casual-balance-uuid",
          "leave_type": {
            "uuid": "casual-type-uuid",
            "name": "Casual leave",
            "code": "CL"
          },
          "total_days": 10,
          "available_days": 7,
          "used_days": 3,
          "is_exhausted": false,
          "href": "/my-ess/leave"
        }
      ]
    },
    "payslip": {
      "uuid": "payslip-uuid",
      "period_label": "November 2026",
      "status": "paid",
      "can_reveal": true,
      "can_download": true
    },
    "requests": {
      "total_pending": 1,
      "items": [
        {
          "id": "leave:request-uuid",
          "title": "Annual leave",
          "status": "pending",
          "status_label": "Awaiting approval"
        }
      ]
    },
    "announcements": {
      "unread_count": 1,
      "items": [
        {
          "uuid": "announcement-uuid",
          "title": "Quaid-e-Azam Day",
          "published_at": "2026-12-14T09:00:00+05:00",
          "is_pinned": true,
          "is_read": false,
          "image_url": "https://cdn.example.com/announcements/quaid-day.png",
          "image_alt": "Quaid-e-Azam Day — 25 December",
          "body": "Our office will observe the announced company holiday.",
          "href": "/notify-pro/announcements"
        }
      ]
    },
    "services": [
      {
        "id": "leave",
        "label": "My leave",
        "module": "leave-ease",
        "href": "/my-ess/leave",
        "icon": "CalendarDays",
        "available": true
      }
    ],
    "availability": {
      "attendance_today": {
        "available": true,
        "reason": null
      },
      "leave_balances": {
        "available": true,
        "reason": null
      },
      "latest_payslip": {
        "available": true,
        "reason": null
      },
      "my_requests": {
        "available": true,
        "reason": null
      },
      "announcements": {
        "available": true,
        "reason": null
      },
      "ask_flexi": {
        "available": false,
        "reason": "Employee assistant is not available."
      }
    }
  }
}
```

The example contains only one attendance-week entry for readability. Return the actual week as supported by the existing endpoint. Catalogue items, leave types, dates, IDs and links are supplied by the backend; do not copy the example values into production.

## Leave balances and exhausted leave

- Return every employee-eligible leave type in `leave.balances`; do not hardcode Annual/Sick/Casual or assume exactly three entries. The frontend wraps additional types into rows.
- Supply stable balance/type identifiers, the actual name/code and optional per-type `href`. Each View details action uses that returned link. Use existing verified employee destinations; query parameters should only be supplied if the destination supports them.
- `available_days`: current recorded availability. `used_days`: consumed leave days for this employee/type/year, including fractional days when applicable. `total_days`: authoritative entitlement if available, otherwise null. The dashboard never reconstructs payroll/leave ledger arithmetic.
- `summary.used_days`: authoritative total consumed days across the eligible types in the snapshot. It is not a count of requests.
- `summary.exhausted_types`: number of eligible leave types whose usable balance is exhausted under company policy. It is a count of types, not the total days used. Backend decides eligibility, negative balances, zero entitlement and other policy details.
- `is_exhausted`: authoritative per-type status, independently returned by backend. Do not infer exhaustion merely from a missing balance.
- Numeric zero must render as zero. Null/missing usage/counts render a dash; unavailable balances must not become fake zeroes. Legacy available_balance/used_balance and flat name/code remain supported by the frontend.
- Internal hrefs use application navigation. External links must be HTTP(S), open a new tab and use noopener noreferrer. Never return javascript/data links or storage paths.

## Announcement image modal

Clicking an announcement row opens an in-app modal with its title, full image and optional Markdown body. It no longer immediately redirects the user away. The modal intentionally has no More details action. `href` is not used as a substitute for image_url.

`image_url` must resolve to an employee-visible image or a short-lived signed image URL. It may point to an authenticated endpoint on the configured API origin; the frontend retrieves that file through the bearer client and uses a temporary blob URL. External image URLs load without forwarding the API bearer token. Preserve access checks at the file endpoint; do not expose HR-only images or internal storage locations. Signed URLs must live long enough for the user to open the modal; refreshing the snapshot should issue a fresh URL when necessary.

Keep the complete banner visible with object-contain. Show loading and image errors in the modal. Missing image_url shows No announcement image is available, with no invented sample image. image_alt falls back to the announcement title. Publication dates use data.timezone. Opening the modal does not silently mark an announcement read: no read mutation was supplied in this contract, so unread_count/is_read stay server-authoritative.

## Existing companion endpoints

| Method | Relative path | Purpose |
| --- | --- | --- |
| GET | `/people-hub/ess/dashboard/layout` | Widget catalogue, effective layout, defaults and versions |
| PUT | `/people-hub/ess/dashboard/layout` | Save the complete layout |
| DELETE | `/people-hub/ess/dashboard/layout` | Reset employee override to company defaults |
| GET | `/people-hub/ess/dashboard/services` | Employee service catalogue |
| GET | `/people-hub/ess/dashboard/shortcuts` | Personal ordered shortcuts |
| PUT | `/people-hub/ess/dashboard/shortcuts` | Save full shortcut list with expected_version |
| GET | `/people-hub/ess/dashboard/payslips/{uuid}/amounts` | Reveal owned latest payslip amounts |
| GET | `/people-hub/ess/dashboard/payslips/{uuid}/download` | Authenticated latest payslip attachment |

### Layout save request and response

```json
{"schema_version":1,"expected_version":2,"layout":{"order":["Attendance today","Leave balances","Announcements"],"hidden":[],"wide":["Announcements"]}}
```

The shortened order above illustrates the payload shape only. A real save sends the complete ordered widget list returned by the catalogue. IDs are existing stable widget identifiers, even if their displayed headings change.

```json
{"success":true,"message":"Layout saved.","data":{"schema_version":1,"catalogue_version":1,"version":3,"source":"employee","widgets":[{"id":"Announcements","label":"Company announcements"}],"layout":{"order":["Attendance today","Leave balances","Announcements"],"hidden":[],"wide":["Announcements"]},"defaults":{"order":["Attendance today","Leave balances","Announcements"],"hidden":[],"wide":[]},"can_customize":true,"updated_at":"2026-12-14T14:05:00+05:00"}}
```

Layout GET/save/reset return the same record shape. Example widget catalogue/layout is shortened; production returns its complete supported catalogue. Reset uses DELETE with JSON `{ "expected_version": 3 }`. Preserve draft and review current state on version conflicts; never blindly replay stale writes.

### Shortcuts save request and response

```json
{"expected_version":0,"items":[{"id":"877f0a7c-001a-4000-a000-000000000090","label":"My schedule","href":"/my-ess/schedule","icon":"CalendarDays"}]}
```
```json
{"success":true,"message":"Shortcuts saved.","data":{"version":1,"catalogue_version":1,"max_items":8,"items":[{"id":"877f0a7c-001a-4000-a000-000000000090","label":"My schedule","href":"/my-ess/schedule","icon":"CalendarDays"}]}}
```

Return the actual max_items, not an assumed constant. Save on modal Save only, retain drafts on error, and handle ESS_SHORTCUTS_CONFLICT by reviewing current state. See `my-ess-services-shortcuts-api-handoff.md` for full details.

### Latest payslip amount response

```json
{"success":true,"message":"Payslip amounts retrieved.","data":{"net_pay":129000,"currency":"PKR"}}
```

No amounts in the initial snapshot. Reveal only after user action and clear on hide/scope change. Binary downloads honor attachment filename. The separate full payslip screen uses `/people-hub/ess/payslips`; see `my-ess-payslip-api-handoff.md`.

## Errors and acceptance checks

```json
{"success":false,"error":{"code":"ESS_EMPLOYEE_NOT_LINKED","message":"No linked employee is available.","status":409}}
```

Use shared 401 session handling. Show distinct denied company/access (403), unlinked employee (409), unavailable UUID (404), inline field errors (422) and retryable temporary failures. Unavailable widgets use availability.available:false and its reason, rather than fabricated counts.

Verify dynamic leave types (including more than three), fractional used days, available zero, null metrics, exhausted type count, backend-provided links, image modal open/close, missing/expired images, private image authentication, company switching, scoped layout/shortcut conflicts, no preloaded pay amounts and no fake read acknowledgments. Production verification requires linked employee accounts and the updated backend snapshot.

### Announcement formatting

Body stays Markdown in create/update payloads. The shared creation preview, Notify Pro details and ESS modal render bold, italic, strikethrough, safe links, headings, numbered/bullet lists, quotes, inline code, fenced code, dividers and line breaks. Raw HTML is shown as text, never executed. Basic toolbar tools insert the same Markdown; no new write endpoint or payload format is introduced. ESS also displays importance, pinned state and expiry when returned. Failed attachments show a compact retry state without hiding the formatted text; this does not repair a missing backend image or network configuration.

## Additional snapshot widgets

Action centre now consumes attention/attention_count; Money & benefits consumes money.expenses/loan/statutory; Assets & support consumes assets_tickets. All three honor their availability flags. See [remaining source contract](my-ess-dashboard-missing-sources.md) for the exact response and source/ownership rules. The supplied production response has these sources unavailable, so backend aggregation is still required. Coming Up and Ask Flexi remain unchanged.
