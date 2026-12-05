> Integration update (4 December 2026): the redesigned dashboard now reads the authenticated overview endpoint via the existing client. New sections use the confirmed backend contract, including `trend_available` / `trend_note`, nullable failed-login/adoption KPIs and health score, unavailable password compliance, and nullable actor identity. Fixtures are removed from the live path. Query keys include user and company, requests pass AbortSignal, and the events listing contract remains unchanged. The proposal below is historical where it differs from the confirmed integration.

# Connect Central Dashboard — Backend API Handoff

Date: 4 December 2026  
Frontend route: `/connect-central/security` (sidebar label: Dashboard)  
Status: proposed contract for the redesigned dummy dashboard. Not connected to live APIs yet.

## Existing endpoints and implementation approach

The frontend already has these APIs in `lib/api/connect-central/security.ts`:

- GET `/connect-central/security-dashboard/overview`
- GET `/connect-central/security-dashboard/events`

Prefer extending the existing overview endpoint with the dashboard sections below. Preserve its existing flat fields for older consumers. The events endpoint can remain available for the full security-event listing; the dashboard can include a bounded recent-activity sample in its overview response. No new endpoint is required if the existing overview can supply this data.

The response below is a **proposed extension**, not a statement that these keys are deployed. Confirm the final shape before connecting the frontend.

## Request

```http
GET {{base_url}}/connect-central/security-dashboard/overview
Authorization: Bearer {{authToken}}
Accept: application/json
X-Company-ID: {{selected_company_uuid_or_numeric_id}}
```

`base_url` ends in `/api/v1`. No dashboard filters, employee selectors or request body are needed. Resolve company context and apply existing security overview authorization. Never aggregate unrelated tenants. Do not add role grants as part of this dashboard work.

## Response example

Numbers are illustrative. `trend` must contain seven chronological dates ending on the reporting date; the example shortens the list for readability. Preserve existing legacy flat fields in addition to the new sections shown here.

```json
{
  "success": true,
  "message": "Connect Central dashboard retrieved successfully.",
  "data": {
    "generated_at": "2026-12-04T10:45:00+05:00",
    "timezone": "Asia/Karachi",
    "reporting_date": "2026-12-04",
    "kpi": {
      "total_users": 192,
      "active_sessions": 84,
      "locked_accounts": 3,
      "failed_logins": 12,
      "two_factor_adoption": 88.02,
      "suspicious_sessions": 2
    },
    "health": {
      "score": 86,
      "method": "existing_security_health_policy",
      "checks": [
        {
          "key": "two_factor",
          "name": "2FA adoption",
          "percentage": 88.02,
          "note": "169 of 192 users enrolled",
          "available": true
        },
        {
          "key": "password",
          "name": "Password compliance",
          "percentage": null,
          "note": "Password compliance cannot be measured from stored credential metadata.",
          "available": false
        },
        {
          "key": "sessions",
          "name": "Session safety",
          "percentage": 97.62,
          "note": "2 of 84 sessions flagged",
          "available": true
        }
      ]
    },
    "devices": [
      {
        "key": "web",
        "name": "Web",
        "count": 52
      },
      {
        "key": "mobile",
        "name": "Mobile",
        "count": 24
      },
      {
        "key": "api",
        "name": "API",
        "count": 6
      },
      {
        "key": "cli",
        "name": "CLI",
        "count": 2
      }
    ],
    "trend": [
      {
        "date": "2026-12-03",
        "day": "3 Dec",
        "success": 183,
        "failed": 8
      },
      {
        "date": "2026-12-04",
        "day": "4 Dec",
        "success": 154,
        "failed": 12
      }
    ],
    "attention": [
      {
        "key": "locked_accounts",
        "label": "Locked accounts",
        "count": 3,
        "note": "Review account locks and recovery requests.",
        "href": "/connect-central/access/locks",
        "available": true
      },
      {
        "key": "suspicious_sessions",
        "label": "Suspicious sessions",
        "count": 2,
        "note": "Review flagged active sessions.",
        "href": "/connect-central/sessions/company",
        "available": true
      },
      {
        "key": "two_factor_missing",
        "label": "2FA not enabled",
        "count": 23,
        "note": "Users who have not enrolled in two-factor authentication.",
        "href": "/connect-central/authentication",
        "available": true
      }
    ],
    "activity": [
      {
        "id": "event-1",
        "name": "Ayesha Khan",
        "email": "ayesha@example.com",
        "event_key": "login_success",
        "event": "Login successful",
        "device": "Chrome \u00b7 Windows",
        "created_at": "2026-12-04T10:42:00+05:00",
        "status": "Success"
      }
    ]
  }
}
```

## Six KPI cards

| Field | Definition |
| --- | --- |
| `kpi.total_users` | Non-deleted company user accounts in scope. Specify exclusions consistently across adoption metrics. |
| `kpi.active_sessions` | Valid, unrevoked and unexpired sessions using the existing session-activity policy. Do not count every stored token as active. |
| `kpi.locked_accounts` | Accounts with an effective lock at snapshot time; exclude expired or released locks. |
| `kpi.failed_logins` | Recorded failed login attempts during the company-local reporting date, not a cumulative unresolved-attempt counter. |
| `kpi.two_factor_adoption` | Percent of eligible company users with confirmed/enabled 2FA, on a 0–100 scale. Use the same denominator in its health check and unenrolled count. |
| `kpi.suspicious_sessions` | Active sessions flagged by the backend's existing risk/inactivity policy. This is a subset of active sessions. |

The current legacy `failed_logins_24h` field is documented locally as a cumulative unresolved counter. Do not relabel it as today's attempts. If daily event records are unavailable, return `failed_logins: null`, explain the unavailability, and do not invent a daily count. The frontend adapter will need to render a dash for unavailable KPIs.

For users with no eligible adoption population, return a null adoption percentage with an explanation rather than inventing 100% adoption.

## Security health

- Reuse the current server-side health score methodology (`health_score.total` in the existing API). Return a score from 0 to 100, or null when it cannot be measured. `method` identifies that policy/version; it is not a new arbitrary formula.
- Keep the existing penalties (`locked_penalty`, `mfa_penalty`, `suspicious_penalty`) in legacy fields. Do not replace the score with the average of display check percentages unless that is the agreed existing formula.
- `health.checks[]`: stable `key`, display `name`, `percentage` (0–100 or null), `note`, and `available`.
- 2FA adoption must match its KPI. Session safety is `(active_sessions - suspicious_sessions) / active_sessions * 100`; if no sessions exist, use null with a “No active sessions” note.
- Password compliance must use auditable existing policy metadata. Never inspect plaintext passwords, expose hashes, or infer complexity from hashes. If the backend cannot measure compliance, return `available: false`, `percentage: null`, and a clear note. The current dummy 94% value is illustrative only.

## Sessions by device

`devices[]` groups the same active-session population used by the KPI. Keys: `web`, `mobile`, `api`, `cli`, and `other` if the backend has unknown channels. Include zero known categories or return an empty list when none exist. The sum must equal `kpi.active_sessions`; never split the total using fixed percentages.

## Login activity trend

- Seven consecutive calendar dates in company timezone, oldest first, ending on `reporting_date`.
- Each row: `date` (`YYYY-MM-DD`, stable chart key), `day` (short display label), integer `success`, integer `failed`.
- Count actual persisted successful and failed login attempts. Deduplicate duplicate logging of the same attempt where applicable; count repeated distinct attempts separately.
- Today's row is month-independent and partial through `generated_at`. Include zero rows for days without events.
- Last row's failed count must match `kpi.failed_logins` when both are available.
- Anonymous failed attempts must only be attributed to a company where backend event data provides trustworthy company scope. Do not leak cross-tenant attempts or infer tenant ownership from user-supplied email alone.
- If the source does not support the trend, return an availability explanation agreed with frontend; no fabricated series.

## Needs attention

Each row returns a stable `key`, `label`, `count`, `note`, internal `href`, and `available`.

| Key | Count | Destination |
| --- | --- | --- |
| `locked_accounts` | Same effective locked-account count as KPI | `/connect-central/access/locks` |
| `suspicious_sessions` | Same flagged active-session count as KPI | `/connect-central/sessions/company` |
| `two_factor_missing` | Eligible users without confirmed 2FA, matching adoption denominator | `/connect-central/authentication` |

Zero is a valid count. An unavailable metric must use `available: false`, `count: null` and a note. It must not hide measured items in the same panel. Only return known internal frontend paths; frontend should map stable keys or validate paths.

## Recent login activity

Return up to 10 newest login/security events, ordered by `created_at` descending with stable ID tie-break. Keep the same authorization scope as the overview.

- `id`: unique event identifier, string or number.
- `name`, `email`: linked account display values, nullable for an unknown actor. Return only data allowed by current security-event policy.
- `event_key`: canonical event key; `event`: human-readable label.
- `device`: human-readable device/browser summary, nullable if unavailable. Do not expose raw session tokens or fingerprints.
- `created_at`: ISO 8601 timestamp with offset. Frontend formats it using company timezone; do not require parsing a formatted date label.
- `status`: `Success`, `Failed` or `Warning`. Map actual event outcomes; do not classify an unknown event as successful by default.
- Search on the dashboard filters only this recent sample. The full View all events link uses the existing events listing; no dashboard pagination is needed.

## Legacy compatibility

| Existing overview field | New dashboard mapping |
| --- | --- |
| `total_users` | `kpi.total_users` |
| `active_sessions` | `kpi.active_sessions` |
| `locked_accounts` | `kpi.locked_accounts` |
| `mfa_adoption_percent` | `kpi.two_factor_adoption` |
| `mfa_adoption_rate` | Remains 0–1 in the legacy field; do not mistake it for a percent. |
| `suspicious_sessions` | `kpi.suspicious_sessions` |
| `health_score.total` | `health.score` |
| `sessions_by_device` | `devices[]` |
| `failed_logins_unresolved`, `failed_logins_24h` | Retain their real semantics; not a substitute for a reporting-day event count. |

Keep `active_oauth_configs` if other consumers need it. It is not currently a dashboard KPI.

## Frontend integration and failure states

Current files:

- `app/(system)/connect-central/security/page.tsx`: lazy dashboard shell with shared AppLoader.
- `app/(system)/connect-central/security/dashboard.tsx`: dashboard layout, Framer Motion and recent-event search.
- `app/(system)/connect-central/security/dashboard-preview.ts`: local fixtures to remove from the live path.
- `lib/api/connect-central/security.ts`: existing overview/events API client and types.

On connection, use the shared authenticated client, user/company-scoped query keys, AbortSignal, and no previous-company placeholder data. Preserve the existing access controls. Replace the sample date with `reporting_date` and `generated_at`.

The live adapter must support nullable/unavailable values before integration. Render a dash in KPI slots, the backend note for unavailable checks, genuine empty states for empty lists, the shared loader during requests, and retryable errors. Keep transitions short and respect reduced-motion preferences. Do not introduce artificial loading delays.

Use existing session handling for 401, a clear access/company-context state for 403, standard field errors for an invalid company header (422), and Retry for temporary server failures. Preserve the standard application error envelope. No security writes, account unlocks or session revocations should happen from fetching this dashboard.

## Acceptance checks

- Every section uses the same authorized company scope and snapshot time.
- Device counts sum to active sessions; suspicious sessions do not exceed them.
- Adoption percentage and missing-2FA count share a denominator.
- Daily failed-login KPI matches the final trend row; cumulative counters remain separate.
- Seven trend dates are chronological, include zero days and respect company timezone.
- Empty arrays, measured zeros and unavailable metrics remain distinct.
- Recent events show actual outcomes without sensitive session data.
- Company switching clears the previous overview from view.
- Existing overview/events consumers continue working with preserved legacy fields.
