# Activity Audit API integration

Updated: 7 December 2026  
Frontend: `/audit-trail/activity`  
Status: frontend aligned with the supplied backend handoff. Backend patch checked locally by backend team; production deployment and authenticated verification remain pending.

## Access and scope

Use bearer auth, `Accept: application/json`, and the authenticated company UUID or numeric ID in `X-Company-ID`. A mismatched company header returns 403. JSON POST requests use `Content-Type: application/json`.

| Method | Path (base includes `/api/v1`) | Permissions |
| --- | --- | --- |
| GET | `/audit-trail/activity` | `view-activity-audit` |
| POST | `/audit-trail/activity/export` | `view-activity-audit` and `export-audit-logs` |
| GET | `/audit-trail/exports/{uuid}/status` | Same permissions and requesting user for Activity exports |

## Listing

```http
GET /api/v1/audit-trail/activity?page=1&per_page=20&search=export%20employees&user_id=23&module=people-hub&action=export_employees&date_from=2026-12-01&date_to=2026-12-07
```

- `page`: integer >= 1; default 1.
- `per_page`: integer 1–100; default 20. UI sizes: 10, 20, 30, 50, 100.
- `search`: literal substring across scoped user name/email, event key, event key with spaces in place of underscores, module key, file name and IP. `export_employees` and `export employees` both match. Custom/localized display labels remain in the Action selector.
- `user_id`: separate exact positive numeric actor ID; numeric strings accepted. It is not an employee UUID or free-text search.
- `module`, `action`: exact stored keys.
- `date_from`, `date_to`: company-local dates; end date includes its entire local day.
- Filters combine with AND. Invalid IDs, dates, reversed ranges or malformed pagination return 422.

Frontend top input sends debounced `search`; exact User ID is inside Filter. Changing filters or page size resets to page 1. Requests and exports use the same filter object; pagination is excluded from export.

Response: standard success envelope with flat `data: []` and top-level `meta` containing integer `current_page`, `last_page`, `per_page`, `total`. Keep zero record counts visible. Events include `id`, nullable `user_id`/`user`, `module`, `action`, nullable `record_count`, `file_name`, `ip_address`, `created_at` and redacted `metadata: {}`. No arbitrary metadata should be exposed.

## Cards

Cards remain current-page event counts: exports (`export_`), downloads (`download_`), sensitive views (`view_`), and bulk/processing actions (`bulk_`, `run_payroll`, `generate_report`, `print_report`). They are not global totals or sums of affected record counts. No summary endpoint is called.

## Export

```http
POST /api/v1/audit-trail/activity/export
Content-Type: application/json
```

```json
{
  "search": "export employees",
  "user_id": "23",
  "module": "people-hub",
  "action": "export_employees",
  "date_from": "2026-12-01",
  "date_to": "2026-12-07"
}
```

Omit blank filters. Export supports the same filters, ignores pagination and writes every matching event. HTTP 202 returns `data.export_uuid`. Queue runs on `audit`. Redact fields consistently with listing and escape formula-like CSV values. Job `record_count` is the number of CSV rows written.

Poll `/audit-trail/exports/{uuid}/status` with the requesting account and same company. Frontend polls every 2 seconds until `complete` or `failed`. Status data contains `status`, `record_count`, `download_url`, `error_message`, `expires_at`. Completed signed private URLs open directly in the browser until expiry; no custom Bearer header is added to that navigation. Restrict jobs by user/company.

## Deployment (backend team)

When Security Audit v1 or v2 is installed, apply `activity-audit-upgrade.patch` from `Activity-Audit-API-Backend.zip` after `git apply --check`. When neither is installed, use the supplied `activity-audit-combined.patch` instead. Do not apply both. Restart queue workers and confirm they consume `audit`. No migration required according to backend handoff.

## Verification after deployment

1. Search a visible user's name/email, event key with underscores/spaces, file name and IP.
2. Combine search with exact User ID, module, action and date filters; verify AND semantics and company-local inclusive end date.
3. Verify page 2, page size 100, filtered totals, no matches and stable ordering.
4. Compare exported CSV row count to the listing total across all pages without new events being inserted between checks.
5. Check 422 validation, foreign company rejection, another user's export UUID and expired signed links.
6. Capture redacted listing, HTTP 202 and completed status responses before marking production integration verified.
