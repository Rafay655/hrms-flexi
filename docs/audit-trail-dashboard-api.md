# Audit Trail Dashboard — Backend API Handoff

Date: 4 December 2026  
Dashboard route: `/audit-trail/dashboard`  
Combined Feed route: `/audit-trail` (retained separately)  
Status: frontend connected to the existing dashboard endpoint on 4 December 2026. Dummy data removed from the live path. The backend deployment remains an operational step for the backend team.

Integration follows the deployed handoff: per-stream availability, null combined totals when a stream is missing, own accessible export jobs, company-local seven-day risk/trend windows, and ISO timestamp formatting. Export outcomes use status-update timestamps; the legacy high-risk cutoff remains unchanged.

## Existing endpoint

The Combined Feed already calls GET `/audit-trail/dashboard` for these flat KPI fields:

- `business_events_today`
- `security_events_today`
- `activity_actions_today`
- `high_risk_events_last_7_days`

Extend this endpoint to supply the dashboard sections below. Preserve the existing flat fields for the Combined Feed consumer. Do not remove or redirect the existing Combined Feed, Security Logs, Activity Logs, Business Logs or export endpoints.

```http
GET {{base_url}}/audit-trail/dashboard
Authorization: Bearer {{authToken}}
Accept: application/json
X-Company-ID: {{selected_company_uuid_or_numeric_id}}
```

Base URL already ends in `/api/v1`. No request body, employee selector or dashboard filters are needed for this version. Resolve authorized company context from the authenticated account and selected company header.

## Proposed response

Merge these new sections into the existing `data` object while keeping its legacy flat KPIs. Counts are illustrative. Return seven trend dates; only two are shown below to keep the example shorter.

```json
{
  "success": true,
  "message": "Audit Trail dashboard retrieved successfully.",
  "data": {
    "generated_at": "2026-12-04T10:45:00+05:00",
    "timezone": "Asia/Karachi",
    "reporting_date": "2026-12-04",
    "kpi": {
      "events_today": 1290,
      "security_today": 126,
      "business_today": 480,
      "activity_today": 684,
      "high_risk_7d": 18,
      "completed_exports_24h": 3
    },
    "trend": [
      {
        "date": "2026-12-03",
        "day": "3 Dec",
        "business": 510,
        "security": 122,
        "activity": 660
      },
      {
        "date": "2026-12-04",
        "day": "4 Dec",
        "business": 480,
        "security": 126,
        "activity": 684
      }
    ],
    "streams": [
      {
        "key": "business",
        "name": "Business",
        "count": 480,
        "href": "/audit-trail/business"
      },
      {
        "key": "security",
        "name": "Security",
        "count": 126,
        "href": "/audit-trail/security"
      },
      {
        "key": "activity",
        "name": "Activity",
        "count": 684,
        "href": "/audit-trail/activity"
      }
    ],
    "modules": [
      {
        "key": "time_sync",
        "name": "TimeSync",
        "count": 360
      },
      {
        "key": "people_hub",
        "name": "People Hub",
        "count": 310
      },
      {
        "key": "leave_ease",
        "name": "LeaveEase",
        "count": 240
      },
      {
        "key": "pay_edge",
        "name": "PayEdge",
        "count": 220
      },
      {
        "key": "connect_central",
        "name": "Connect Central",
        "count": 126
      },
      {
        "key": "flexi_hq",
        "name": "Flexi HQ",
        "count": 34
      }
    ],
    "risks": [
      {
        "key": "critical",
        "name": "Critical",
        "count": 4
      },
      {
        "key": "high",
        "name": "High",
        "count": 14
      },
      {
        "key": "medium",
        "name": "Medium",
        "count": 82
      },
      {
        "key": "low",
        "name": "Low",
        "count": 666
      }
    ],
    "attention": [
      {
        "key": "critical",
        "label": "Critical security events",
        "count": 4,
        "note": "Critical events recorded in the last seven days.",
        "href": "/audit-trail/security",
        "available": true
      },
      {
        "key": "high",
        "label": "High-risk security events",
        "count": 14,
        "note": "High-severity events in the last seven days.",
        "href": "/audit-trail/security",
        "available": true
      },
      {
        "key": "exports",
        "label": "Failed exports",
        "count": 2,
        "note": "Export jobs that failed in the last 24 hours.",
        "href": "/audit-trail",
        "available": true
      }
    ],
    "exports": [
      {
        "id": "export-uuid",
        "name": "Security audit",
        "stream": "Security",
        "requested_by": "Ayesha Khan",
        "requested_at": "2026-12-04T10:20:00+05:00",
        "status": "Completed",
        "rows": 126
      }
    ],
    "events": [
      {
        "id": "security-123",
        "description": "Account locked after failed login attempts",
        "actor": "Hassan Ali",
        "module": "Connect Central",
        "stream": "Security",
        "risk": "High",
        "created_at": "2026-12-04T10:42:00+05:00"
      },
      {
        "id": "business-123",
        "description": "Leave request approved",
        "actor": "Sara Ahmed",
        "module": "LeaveEase",
        "stream": "Business",
        "risk": null,
        "created_at": "2026-12-04T10:18:00+05:00"
      }
    ],
    "availability": {
      "business": {
        "available": true,
        "note": null
      },
      "security": {
        "available": true,
        "note": null
      },
      "activity": {
        "available": true,
        "note": null
      },
      "exports": {
        "available": true,
        "note": null
      },
      "risk": {
        "available": true,
        "note": null
      }
    }
  }
}
```

## KPI definitions

| Field | Counting rule |
| --- | --- |
| `kpi.events_today` | Sum of business, security and activity events recorded today in company timezone. Counts source audit records, not distinct underlying real-world actions. |
| `kpi.business_today` | Persisted business audit records recorded today. Match legacy `business_events_today`. |
| `kpi.security_today` | Persisted security records recorded today. Match legacy `security_events_today`. |
| `kpi.activity_today` | Persisted activity records recorded today. Match legacy `activity_actions_today`. |
| `kpi.high_risk_7d` | Critical plus High security events over the six preceding local dates and reporting date, through `generated_at`. Match the existing legacy risk metric if its window agrees; otherwise retain its semantics and document the difference before integration. |
| `kpi.completed_exports_24h` | Authorized export jobs completed during the rolling 24 hours ending at `generated_at`. Count jobs, not files or exported rows. |

A business action can appear in multiple audit streams. Preserve the same counting semantics as the Combined Feed; do not silently deduplicate unrelated stream records into a different total.

All measured counts are non-negative JSON integers. Zero is a real result; unavailable metrics must not pretend to be zero.

## Trend and stream distribution

### `trend[]`

- Seven consecutive dates ending on `reporting_date`, oldest first.
- Each row: stable ISO `date`, short display `day`, and integer counts `business`, `security`, `activity`.
- Group using event recording timestamps and the company timezone. Today's values are partial through `generated_at`.
- Include zero dates. Last-day values must match the three corresponding KPIs.

### `streams[]`

- Today's event counts by `business`, `security` and `activity`.
- Their sum equals `kpi.events_today` when all sources are available.
- Internal destination paths are shown in the example; frontend should map stable keys rather than trust arbitrary URLs.

## Module activity

`modules[]` counts today's audit records by canonical module across the same available streams. Use actual recorded module attribution or a documented server-side mapping. Include an `Other` or `Unassigned` group for unmapped records so the sum equals today's total. Do not infer a module from untrusted description text.

Return stable `key`, display `name`, and `count`. Return all groups or an explicitly aggregated Other group; do not silently truncate totals. The current UI uses horizontal bars.

## Security risk levels

- `risks[]`: stable `key`, display `name`, integer `count`.
- Use the same seven-calendar-date window as the high-risk KPI.
- Return Critical, High, Medium and Low groups, including zeros where appropriate.
- Use existing persisted severity/classification rules. Do not invent severity from client-side text matching.
- Include `Unclassified` when relevant, or return an explicit classified total/note if unclassified records are excluded. Make the total shown in this panel unambiguous.
- Critical + High must equal `kpi.high_risk_7d`.

## Needs attention

| Stable key | Value | Destination |
| --- | --- | --- |
| `critical` | Critical security events in the seven-date window | `/audit-trail/security` |
| `high` | High security events in that window | `/audit-trail/security` |
| `exports` | Export jobs that failed in the last rolling 24 hours | `/audit-trail` |

Return `label`, `note`, `href`, `count`, and `available`. These counts are recorded events/jobs, not an invented open-incident queue. Critical and High counts match the risk panel. For an unavailable metric use `available: false`, `count: null`, with an explanatory note.

## Recent exports

Return up to three recent export jobs, newest request first with a stable identifier tie-break. Only include jobs the requester is authorized to see; if export access is owner-only, aggregate and list only their own jobs consistently.

Fields:

- `id`: existing export job UUID/identifier.
- `name`: safe human-readable export label.
- `stream`: Business, Security or Activity.
- `requested_by`: nullable requester display name.
- `requested_at`: ISO 8601 timestamp with offset.
- `status`: existing status mapped to display labels, e.g. Queued, Processing, Completed, Failed or Expired. Do not mark queued jobs Completed.
- `rows`: actual exported row count when known; null otherwise. Zero-row completed exports are valid.

The dashboard is read-only and does not need a download, retry or export-creation action. Its Open audit feed link goes to the existing Combined Feed, where export actions remain.

Existing export APIs remain unchanged:

```text
POST /audit-trail/security/export
POST /audit-trail/activity/export
POST /audit-trail/business/export
GET  /audit-trail/exports/{uuid}/status
```

If export history is not persisted or cannot be queried safely, mark it unavailable; do not fabricate completed-job totals or infer history from files in storage.

## Recent events

Return up to ten newest company-authorized records across available streams. Order by recording timestamp descending and use a stable tie-break.

- `id`: composite stream-prefixed ID such as `security-123`. IDs may collide across source tables; never use only the raw numeric ID.
- `description`: readable event description, nullable if absent.
- `actor`: nullable display name; frontend renders Unknown actor/System as appropriate.
- `module`: nullable module display label.
- `stream`: Business, Security or Activity.
- `risk`: severity label where applicable, otherwise null. Do not invent Low severity for business/activity records.
- `created_at`: ISO 8601 timestamp with offset; frontend formats in company timezone.

Dashboard search filters only this returned sample. Use the existing Combined Feed for full searching, filtering, inspection and exports. No dashboard pagination is required.

Do not include raw tokens, passwords, secret property payloads or unnecessary personal data. Apply the same masking/redaction policies as the dedicated audit lists.

## Authorization, availability and errors

- Apply existing audit permissions per source; never let the dashboard expose a stream or export job that the caller cannot access through its normal endpoint.
- All sections must share the same authorized company and snapshot context. Do not accept company/employee selectors in query/body to bypass scope.
- `availability` explicitly reports supported and authorized source availability. Null counts and empty lists must be distinguishable from measured zero/no events.
- For a missing or denied source, either follow the existing endpoint's whole-request denial policy or return explicit unavailable sections. Do not silently return global data or synthetic zeros. Confirm this policy before connection.
- A combined total is null if one of its required sources is unavailable, unless the response explicitly describes a permitted-stream-only total and the UI label is adapted accordingly.
- Use existing session handling for HTTP 401; HTTP 403 for denied company/access; standard 422 errors for a malformed company header; retryable application errors for temporary server failures.
- This work does not request new role grants, incident workflows, source migrations, or export write endpoints.

## Frontend mapping and integration

Current files:

- `app/(system)/audit-trail/dashboard/page.tsx`: lazy dashboard shell using shared AppLoader.
- `app/(system)/audit-trail/dashboard/dashboard.tsx`: cards, charts, attention, recent exports and searchable events.
- `hooks/useAuditDashboard.ts`: user/company-scoped cancellable dashboard query.
- `services/audit-trail.service.ts`: typed dashboard request; existing export endpoints preserved.
- `app/(system)/audit-trail/page.tsx`: existing Combined Feed and legacy dashboard KPI consumer.
- `services/audit-trail.service.ts`: existing export actions/status calls.

The proposed response intentionally adds stable keys, ISO timestamps, timezone and availability metadata beyond the current fixtures. Extend frontend types and adapt these fields on connection: replace `time` with formatted `created_at`, format `requested_at`, render null KPIs as dashes, and show notes for unavailable panels. Preserve measured zero and genuine empty states.

Use the shared authenticated API client. Query keys must include signed-in user and company; pass AbortSignal and clear the previous company's visible data on a scope switch. Keep the current loader, equal-height cards, responsive layout, short Framer Motion transitions and reduced-motion support. Do not add artificial loading delays.

## Acceptance checks

- Existing Combined Feed legacy KPI keys and routes keep working.
- Today stream counts sum to the total, and match the last trend row.
- Trend contains exactly seven ordered company-local dates, including zero days.
- Module counts reconcile with today's total, including Other/Unassigned.
- Critical + High matches the high-risk KPI; attention values use matching windows.
- Export metrics distinguish completed, failed and processing jobs and respect owner/company scope.
- Composite event IDs are unique; sorting is stable across streams.
- No unauthorized source data or sensitive raw properties are exposed.
- Null/unavailable values, empty arrays, zeros, expired sessions, errors and company switching are handled.

## Card window update

Security events and Activity actions cards now read the existing flat `data.security_events_24h` and `data.activity_24h` fields and display Last 24 hours. Events today, Business events, stream distribution and trend retain their company-local daily windows. The mixed-window cards must not be summed to derive Events today. Missing 24-hour values display a dash.
