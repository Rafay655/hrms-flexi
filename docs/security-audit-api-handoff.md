# Security Audit API — backend handoff

Date: 7 December 2026  
Frontend route: `/audit-trail/security`  
Base URL: `{{base_url}} = https://YOUR-DOMAIN/api/v1`

## Latest backend handoff

Backend patch has been built and checked locally; production deployment and authenticated verification are still pending. Read access requires `view-security-audit`; export and security export status additionally require `export-audit-logs` and the requesting user. The company header is optional on the backend, but the shared frontend client sends it; mismatched scope returns 403.

Successful sign-ins use persisted action `login`, not `login_success`. Summary windows include today plus the preceding `days - 1` company-local dates. High risk includes high and critical. Lock and revocation metrics count events today; revoking all sessions is one event. Metadata is intentionally `{}`, and old/new values are exposed only for role/permission changes.

The Security Audit page now sends canonical `action` and `search` for both listing and export. Legacy export aliases remain accepted by the backend. Conflicting alias/canonical values return 422. Production verification is required before marking search, pagination or export delivery fixed.

## Purpose and verification status

The UI is connected, but results-per-page, search and filters need end-to-end verification. This document describes the **current frontend requests and expected responses**. It is not proof that the deployed backend implements every behavior below. Proposed fixes and compatibility requirements are identified explicitly.

Do not rename request keys without coordinating the frontend. In particular, listing and export now use canonical `action` and `search`; legacy aliases remain supported by the backend.

## Authentication and company scope

All requests use the shared authenticated client:

```http
Authorization: Bearer {{authToken}}
Accept: application/json
X-Company-ID: {{selected_company_uuid}}
```

JSON POST requests additionally send `Content-Type: application/json`. Resolve company scope from the authenticated context/header; do not require `company_id` in the query or body. Enforce existing security-audit read and audit-export authorization on the server. Confirm the exact deployed read permission; the export client expects `export-audit-logs`. User relationships and exports must remain within authorized company scope.

## 1. List security events

```http
GET {{base_url}}/audit-trail/security
```

Example with all filters:

```http
GET {{base_url}}/audit-trail/security?page=1&per_page=20&search=ali%40example.com&action=login_failed&risk_level=high,critical&ip_address=203.0.113.10&date_from=2026-12-01&date_to=2026-12-07
```

### Query parameters

| Key | Type | Expected behavior |
| --- | --- | --- |
| `page` | Integer, minimum 1 | Requested server page; default 1. |
| `per_page` | Integer | Use requested page size. UI offers 10, 20, 30, 50, 100; default request is 20. Validate/cap at 100. |
| `search` | String, optional | Search email or IP address. Frontend trims and debounces this value by 350 ms. |
| `action` | String, optional | Exact persisted event action. Do not expect `event_type` on the listing request. |
| `risk_level` | String, optional | Comma-separated risk values. Multiple values mean OR, e.g. `high,critical`. |
| `ip_address` | String, optional | Dedicated IP filter. Recommended contract: exact match. Confirm current implementation. |
| `date_from` | `YYYY-MM-DD`, optional | Include events from the start of this company-local date. |
| `date_to` | `YYYY-MM-DD`, optional | Include the entire company-local end date. |

The UI omits empty parameters. Omitted/empty filters should not constrain the result. Apply different filters together using **AND**. Group the search alternatives in parentheses so email/IP OR matching cannot bypass company scope or another filter.

Minimum search compatibility: match `email_attempted` and `ip_address`. Recommended extension: also match the related company user's email, because successful sign-ins can have a user email without `email_attempted`. The UI currently says “Search email or IP address”; name search is not promised.

Example logic:

```text
company scope
AND action filter
AND risk_level IN selected values
AND dedicated IP filter
AND date range
AND (email_attempted matches search OR ip_address matches search
     OR related authorized user's email matches search)
```

Use parameterized queries. Treat user-entered `%` and `_` consistently; preferably escape them when searching for literal text. Validate risk values against `critical`, `high`, `medium`, `low`. Reject invalid dates, a reversed range and malformed pagination with HTTP 422.

### Pagination and ordering

Apply filters **before** counting and paginating. Order by `created_at DESC, id DESC` for stable page boundaries. Return `meta.total` for the complete filtered result, not the current page count. Return JSON integers in pagination metadata.

Laravel implementation pattern (adapt to existing request validation):

```php
$perPage = (int) $request->query('per_page', 20);
// Validate page >= 1 and per_page between 1 and 100 first.
$logs = $query
    ->orderByDesc('created_at')
    ->orderByDesc('id')
    ->paginate($perPage);
```

Do not hardcode `paginate(50)`, slice a previously fetched collection, or ignore `per_page`. The frontend uses the response's `meta.per_page` for its selector and serial numbers, so incorrect metadata makes the control appear stuck.

### Response shape

The frontend expects a flat `data` array with top-level `meta`, not `data.data`:

```json
{
  "success": true,
  "message": "Security events retrieved successfully.",
  "data": [
    {
      "id": 1201,
      "batch_uuid": null,
      "action": "role_changed",
      "description": "Employee role assignments updated.",
      "risk_level": "high",
      "ip_address": "203.0.113.10",
      "user_agent": "Example browser user agent",
      "device_type": "web",
      "session_uuid": null,
      "old_value": "[\"employee\"]",
      "new_value": "[\"employee\",\"manager\"]",
      "metadata": {},
      "created_at": "2026-12-07T10:30:00+05:00",
      "user": {
        "id": 23,
        "name": "Example User",
        "email": "ali@example.com"
      },
      "email_attempted": null
    }
  ],
  "meta": {
    "current_page": 1,
    "last_page": 3,
    "per_page": 20,
    "total": 41
  }
}
```

Return `metadata` as an object, including `{}` when empty. `user` may be null; `email_attempted` can identify a failed-login attempt. Optional details can be null. Return ISO timestamps with timezone offsets. Do not include passwords, tokens, recovery codes or other secrets in metadata or old/new values.

Empty results: `data: []`, `total: 0`, `current_page: 1`, `last_page: 1`, and the requested `per_page`.

### Current action dropdown values

```text
login_failed, login, logout, role_changed, permission_changed,
password_changed, password_reset, 2fa_enabled, 2fa_disabled, 2fa_failed,
session_revoked, session_expired, account_locked, account_unlocked,
oauth_login, oauth_failed, ip_blocked
```

The UI can display additional action names returned by the server, but these are the current dropdown options. For `role_changed` / `permission_changed`, details read `old_value` and `new_value` directly from the row; no extra diff endpoint is called. JSON string arrays are preferred; comma-separated strings are also handled by the current frontend.

## 2. Security summary

```http
GET {{base_url}}/audit-trail/security/summary?days=7
```

The period selector sends `days=7`, `14` or `30`.

```json
{
  "success": true,
  "message": "Security summary retrieved successfully.",
  "data": {
    "failed_logins_count": 72,
    "unique_ips_count": 18,
    "high_risk_events": 4,
    "locked_accounts_today": 2,
    "sessions_revoked_today": 3
  }
}
```

| Response field | UI card / window |
| --- | --- |
| `failed_logins_count` | Failed logins, selected number of days. |
| `unique_ips_count` | Unique IPs, selected number of days. |
| `high_risk_events` | High-risk events, selected number of days. Includes both critical and high. |
| `locked_accounts_today` | Locked accounts today, independent of period selection. Counts lock events, not distinct accounts. |
| `sessions_revoked_today` | Sessions revoked today, independent of period selection; an all-sessions revocation counts as one event. |

Summary is company-scoped and independent of listing search/filters. Define day boundaries using the company timezone. These labels preserve the existing frontend/backend field contract; if backend semantics differ, agree the correct label before changing it. Return measured zero as `0`; return `null` for unavailable metrics instead of fabricating zero. Current UI renders null/missing values as a dash.

## 3. Queue a CSV export

```http
POST {{base_url}}/audit-trail/security/export
Content-Type: application/json
```

Current frontend body:

```json
{
  "action": "login_failed",
  "risk_level": "high,critical",
  "ip_address": "203.0.113.10",
  "search": "ali@example.com",
  "date_from": "2026-12-01",
  "date_to": "2026-12-07"
}
```

Compatibility mapping that must be verified:

| Listing request | Current export request |
| --- | --- |
| `action` | `action` (legacy `event_type` accepted) |
| `search` | `search` (legacy `user` accepted) |
| `risk_level`, `ip_address`, `date_from`, `date_to` | Same names |
| `page`, `per_page` | Omitted; export all matching records. |

The backend handoff confirms aliases are supported. The current page uses canonical keys for both requests. Numeric actor filtering uses explicit `user_id`, not `search` or `user`. Backend validation rejects conflicting aliases.

Expected HTTP 202:

```json
{
  "success": true,
  "message": "Export queued.",
  "data": { "export_uuid": "11111111-2222-4333-8444-555555555555" }
}
```

## 4. Poll export status

```http
GET {{base_url}}/audit-trail/exports/{{export_uuid}}/status
```

Frontend polls every 2 seconds until `complete` or `failed`:

```json
{
  "success": true,
  "data": {
    "status": "complete",
    "record_count": 41,
    "download_url": "https://YOUR-DOMAIN/secure-signed-export-url",
    "error_message": null,
    "expires_at": "2026-12-07T12:00:00+05:00"
  }
}
```

Allowed statuses: `pending`, `processing`, `complete`, `failed`. On failure provide `error_message`. Only provide a download URL when ready. The UI follows the URL directly, so it must be a secure signed URL or otherwise downloadable using browser session credentials; a URL requiring a custom Bearer header alone will not work. Protect job ownership/company scope and expiry. Ensure the configured audit export queue worker is running.

## Errors

Use existing shared error handling: HTTP 401 for expired authentication; 403 for denied access/company scope; 422 for invalid parameters. Return the standard error envelope with `error.message`, `error.field_errors`, and/or `errors`. Do not return successful empty results when authorization or validation failed.

## Backend acceptance checks

1. Request `per_page=10`, `20`, `50`, `100`; confirm row count and `meta.per_page` change, including after filtering.
2. Navigate page 2; confirm no duplicate/missing rows for equal timestamps and correct filtered total.
3. Search a known attempted email, related user email and IP, then clear search. Confirm results and totals change appropriately.
4. Filter one action, one risk, then `risk_level=high,critical`; verify OR within risk and AND across other filters.
5. Combine search, action, IP and date filters. No search alternative may bypass company scope.
6. Include events late on `date_to`; exclude events on the following company-local date. Reject a reversed range.
7. Verify no matches return a valid empty pagination envelope, not old/unfiltered rows.
8. Check summary keys and period semantics; preserve measured zeros and unavailable nulls.
9. Compare an exported CSV with the complete filtered listing, across every page. Verify listing/export naming compatibility.
10. Confirm role/permission details include old/new values and no secrets; verify another company cannot read events or export jobs.

Please send back the deployed request validation/filter implementation and one real filtered listing response, summary response and export response after verification. This will resolve whether remaining failures are in backend query handling or frontend parameter mapping.
